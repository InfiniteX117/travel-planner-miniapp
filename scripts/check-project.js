/* 不依赖微信开发者工具的静态检查：JS/JSON 语法、页面结构、WXML 绑定、WXSS 与云端同步。 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const errors = [];
const stats = { js: 0, json: 0, wxml: 0, wxss: 0 };
const ignoredDirs = new Set(['.git', 'node_modules', 'coverage']);

function fail(message) {
  errors.push(message);
}

function toPosix(value) {
  return value.split(path.sep).join('/');
}

function walk(dir) {
  const files = [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    if (entry.isDirectory()) {
      if (!ignoredDirs.has(entry.name)) files.push(...walk(path.join(dir, entry.name)));
    } else if (entry.isFile()) {
      files.push(path.join(dir, entry.name));
    }
  });
  return files;
}

function readJson(relative) {
  const absolute = path.join(root, relative);
  if (!fs.existsSync(absolute)) {
    fail('缺少 JSON 文件：' + relative);
    return null;
  }
  try {
    stats.json += 1;
    return JSON.parse(fs.readFileSync(absolute, 'utf8'));
  } catch (error) {
    fail(relative + ' 不是有效 JSON：' + error.message);
    return null;
  }
}

function checkInterpolation(relative, source) {
  const opens = (source.match(/\{\{/g) || []).length;
  const closes = (source.match(/\}\}/g) || []).length;
  if (opens !== closes) fail(relative + ' 的 {{ }} 不配对（' + opens + ' / ' + closes + '）');
}

function checkWxml(relative, source, pageJs) {
  const clean = source.replace(/<!--[\s\S]*?-->/g, '');
  if (clean.includes('<!--') || clean.includes('-->')) fail(relative + ' 有未闭合的注释');
  checkInterpolation(relative, clean);

  const stack = [];
  const tagRe = /<(\/?)([A-Za-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g;
  let match;
  let last = 0;
  while ((match = tagRe.exec(clean)) !== null) {
    const between = clean.slice(last, match.index);
    if (between.includes('<')) fail(relative + ' 在标签之间出现了未转义的 <');
    last = tagRe.lastIndex;
    const closing = Boolean(match[1]);
    const name = match[2];
    const attrs = match[3] || '';
    const selfClosing = Boolean(match[4]);
    if (closing) {
      if (attrs.trim()) fail(relative + ' 的结束标签 </' + name + '> 带有额外内容');
      if (!stack.length || stack[stack.length - 1] !== name) {
        fail(relative + ' 的 </' + name + '> 无法与最近的 <' + (stack[stack.length - 1] || '无') + '> 配对');
      } else {
        stack.pop();
      }
      continue;
    }

    if (/\bwx:for\s*=/.test(attrs) && !/\bwx:key\s*=/.test(attrs)) {
      fail(relative + ' 中带 wx:for 的 <' + name + '> 缺少 wx:key');
    }
    const eventRe = /\b(?:bind|catch|capture-bind|capture-catch):?([A-Za-z]+)\s*=\s*"([^"]+)"/g;
    let eventMatch;
    while ((eventMatch = eventRe.exec(attrs)) !== null) {
      const handler = eventMatch[2].trim();
      if (!handler || handler.includes('{{')) continue;
      const methodRe = new RegExp('(^|\\n)\\s*(?:async\\s+)?' + handler.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
      if (!methodRe.test(pageJs)) fail(relative + ' 绑定了未定义的事件方法：' + handler);
    }
    if (!selfClosing) stack.push(name);
  }
  if (clean.slice(last).includes('<')) fail(relative + ' 含有未闭合的标签或多余的 <');
  if (stack.length) fail(relative + ' 存在未闭合标签：<' + stack.join('> <') + '>');
}

function checkWxss(relative, source) {
  let depth = 0;
  let quote = '';
  let inComment = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    const next = source[i + 1];
    if (inComment) {
      if (char === '*' && next === '/') {
        inComment = false;
        i += 1;
      }
      continue;
    }
    if (quote) {
      if (char === '\\') i += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '/' && next === '*') {
      inComment = true;
      i += 1;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth < 0) {
        fail(relative + ' 出现了多余的 }');
        return;
      }
    }
  }
  if (inComment) fail(relative + ' 有未闭合的注释');
  if (depth !== 0) fail(relative + ' 的花括号不配对（剩余 ' + depth + ' 层）');
  const urlRe = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;
  let match;
  while ((match = urlRe.exec(source)) !== null) {
    const target = match[1].trim();
    if (/^(?:data:|https?:)/i.test(target)) continue;
    const resolved = path.resolve(path.dirname(path.join(root, relative)), target.split(/[?#]/)[0]);
    if (!fs.existsSync(resolved)) fail(relative + ' 引用了不存在的资源：' + target);
  }
}

function listRelative(dir) {
  if (!fs.existsSync(dir)) return [];
  return walk(dir).map((file) => toPosix(path.relative(dir, file))).sort();
}

const allFiles = walk(root);

// 1. Every JavaScript file must parse; every JSON file must be valid JSON.
allFiles.forEach((absolute) => {
  const relative = toPosix(path.relative(root, absolute));
  const extension = path.extname(absolute);
  if (extension === '.js') {
    try {
      new vm.Script(fs.readFileSync(absolute, 'utf8'), { filename: relative });
      stats.js += 1;
    } catch (error) {
      fail(relative + ' 语法错误：' + error.message);
    }
  } else if (extension === '.json') {
    readJson(relative);
  }
});

// 2. App and page manifest.
const projectConfig = readJson('project.config.json');
const app = readJson('miniprogram/app.json');
if (projectConfig) {
  if (projectConfig.compileType !== 'miniprogram') fail('project.config.json 的 compileType 应为 miniprogram');
  if (projectConfig.miniprogramRoot !== 'miniprogram/') fail('project.config.json 的 miniprogramRoot 应为 miniprogram/');
  if (projectConfig.cloudfunctionRoot !== 'cloudfunctions/') fail('project.config.json 的 cloudfunctionRoot 应为 cloudfunctions/');
  if (!projectConfig.appid || typeof projectConfig.appid !== 'string') fail('project.config.json 缺少 appid 占位');
  if (!fs.existsSync(path.join(root, 'miniprogram', 'sitemap.json'))) fail('缺少 miniprogram/sitemap.json');
  const sitemap = readJson('miniprogram/sitemap.json');
  if (sitemap && typeof sitemap.rules === 'undefined') fail('miniprogram/sitemap.json 缺少 rules');
}

let pageCount = 0;
if (app) {
  if (!Array.isArray(app.pages) || app.pages.length === 0) fail('app.json 的 pages 不能为空');
  const pages = Array.isArray(app.pages) ? app.pages : [];
  pages.forEach((pagePath) => {
    if (typeof pagePath !== 'string' || pagePath.includes('..')) {
      fail('app.json 中存在无效页面路径');
      return;
    }
    ['js', 'json', 'wxml', 'wxss'].forEach((extension) => {
      const target = path.join(root, 'miniprogram', pagePath + '.' + extension);
      if (!fs.existsSync(target)) fail('页面缺少文件：' + pagePath + '.' + extension);
    });
  });
  pageCount = new Set(pages).size;
  if (pages[0] !== 'pages/index/index') fail('app.json 的首页应为 pages/index/index');

  const tabBar = app.tabBar || {};
  const tabList = Array.isArray(tabBar.list) ? tabBar.list : [];
  if (tabList.length < 2 || tabList.length > 5) fail('tabBar.list 应包含 2–5 个页面');
  tabList.forEach((tab, index) => {
    if (!tab || pages.indexOf(tab.pagePath) === -1) fail('tabBar.list[' + index + '] 指向了未注册页面');
    ['iconPath', 'selectedIconPath'].forEach((key) => {
      const relative = tab && typeof tab[key] === 'string' ? tab[key] : '';
      const target = path.resolve(root, 'miniprogram', relative);
      if (!relative || !target.startsWith(path.join(root, 'miniprogram') + path.sep) || !fs.existsSync(target)) {
        fail('tabBar 图标不存在：' + (relative || '(空)'));
        return;
      }
      const buffer = fs.readFileSync(target);
      const isPng = buffer.length >= 24 && buffer.toString('hex', 0, 8) === '89504e470d0a1a0a';
      if (!isPng) fail('tabBar 图标不是有效 PNG：' + relative);
      else {
        const width = buffer.readUInt32BE(16);
        const height = buffer.readUInt32BE(20);
        if (width !== 81 || height !== 81) fail('tabBar 图标建议为 81×81：' + relative + ' 实际 ' + width + '×' + height);
      }
      if (buffer.length > 40 * 1024) fail('tabBar 图标超过 40 KB：' + relative);
    });
  });
}

// 3. Templates, bindings and styles.
const wxmlFiles = allFiles.filter((file) => file.endsWith('.wxml'));
const wxssFiles = allFiles.filter((file) => file.endsWith('.wxss'));
wxmlFiles.forEach((file) => {
  const relative = toPosix(path.relative(root, file));
  const pageBase = file.slice(0, -'.wxml'.length);
  const pageJs = fs.existsSync(pageBase + '.js') ? fs.readFileSync(pageBase + '.js', 'utf8') : '';
  checkWxml(relative, fs.readFileSync(file, 'utf8'), pageJs);
  stats.wxml += 1;
});
wxssFiles.forEach((file) => {
  const relative = toPosix(path.relative(root, file));
  checkWxss(relative, fs.readFileSync(file, 'utf8'));
  stats.wxss += 1;
});

// 4. Client config stays deployable with an empty cloud environment and no embedded key.
try {
  const clientConfig = require(path.join(root, 'miniprogram', 'config.js'));
  if (typeof clientConfig.cloudEnv !== 'string') fail('miniprogram/config.js 的 cloudEnv 应为字符串');
  if (typeof clientConfig.appName !== 'string' || typeof clientConfig.version !== 'string') {
    fail('miniprogram/config.js 缺少 appName 或 version');
  }
} catch (error) {
  fail('无法读取 miniprogram/config.js：' + error.message);
}
allFiles.forEach((file) => {
  if (!/\.(?:js|json|md|txt|env|yml|yaml)$/.test(file)) return;
  const relative = toPosix(path.relative(root, file));
  const source = fs.readFileSync(file, 'utf8');
  if (/\bsk-[A-Za-z0-9]{20,}\b/.test(source) || /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(source)) {
    fail(relative + ' 疑似包含真实密钥，请立即移除并轮换');
  }
});

// 5. Cloud deployment libraries must be byte-for-byte copies of the client core.
const cloudNames = fs.readdirSync(path.join(root, 'cloudfunctions'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
['parse-itinerary', 'recommend-places'].forEach((name) => {
  if (cloudNames.indexOf(name) === -1) {
    fail('缺少云函数目录：cloudfunctions/' + name);
    return;
  }
  ['core', 'data'].forEach((folder) => {
    const sourceDir = path.join(root, 'miniprogram', folder);
    const targetDir = path.join(root, 'cloudfunctions', name, 'lib', folder);
    const sourceFiles = listRelative(sourceDir);
    const targetFiles = listRelative(targetDir);
    if (JSON.stringify(sourceFiles) !== JSON.stringify(targetFiles)) {
      fail('cloudfunctions/' + name + '/lib/' + folder + ' 文件列表不一致，请运行 npm run sync:cloud');
      return;
    }
    sourceFiles.forEach((relative) => {
      const a = fs.readFileSync(path.join(sourceDir, relative));
      const b = fs.readFileSync(path.join(targetDir, relative));
      if (!a.equals(b)) fail('cloudfunctions/' + name + '/lib/' + folder + '/' + relative + ' 与小程序核心不一致，请运行 npm run sync:cloud');
    });
  });
});

if (errors.length) {
  console.error('项目静态检查失败：');
  errors.forEach((message) => console.error(' - ' + message));
  process.exit(1);
}

console.log('项目静态检查通过：');
console.log(' - JavaScript 语法：' + stats.js + ' 个文件');
console.log(' - JSON 配置：' + stats.json + ' 个文件');
console.log(' - 页面：' + pageCount + ' 个；WXML 标签／插值／事件绑定与 WXSS 花括号检查通过');
console.log(' - 云函数部署包：' + cloudNames.length + ' 个，核心库与小程序端完全一致');
