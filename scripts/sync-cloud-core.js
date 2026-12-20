/* 把小程序端纯 JS 核心同步进各云函数，避免多个部署包各自维护一套规则。 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const sources = [
  { from: path.join(root, 'miniprogram', 'core'), to: 'core' },
  { from: path.join(root, 'miniprogram', 'data'), to: 'data' }
];
const targets = ['parse-itinerary', 'recommend-places'];

targets.forEach((name) => {
  const libRoot = path.join(root, 'cloudfunctions', name, 'lib');
  fs.rmSync(libRoot, { recursive: true, force: true });
  sources.forEach(({ from, to }) => {
    if (!fs.existsSync(from)) throw new Error('找不到核心目录：' + from);
    fs.cpSync(from, path.join(libRoot, to), { recursive: true });
  });
  console.log('已同步 ' + name + '/lib');
});

