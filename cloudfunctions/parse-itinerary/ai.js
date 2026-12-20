const https = require('node:https');
const { cleanText, cloneTrip } = require('./lib/core/model');
const { PERIOD_ORDER } = require('./lib/core/time');

const SYSTEM_PROMPT = [
  '你是旅行文字整理助手。你的唯一任务是把用户提供的文字规划整理成 JSON，不要创造原文没有的景点、车站或酒店。',
  '输出必须是单个 JSON 对象，不要 Markdown 代码块、不要解释。结构如下：',
  '{"title":"行程标题，没有则为空字符串","days":[{"label":"第1天","subtitle":"当天主题，可空","periods":{"morning":{"activities":[{"title":"景点或活动名","detail":"补充说明","timeText":"上午","durationMinutes":0,"inferred":false}],"notes":[{"text":"备注原文","kind":"dining","inferred":false}]},"afternoon":{"activities":[],"notes":[]},"evening":{"activities":[],"notes":[]}}}]}',
  '规则：',
  '1. 必须输出 morning、afternoon、evening 三个键，对应上午、下午、晚上；没有内容用空数组。',
  '2. 只把值得游玩的景点、活动、演出、街区放入 activities，一项活动一个对象；标题尽量简洁，补充说明放 detail。',
  '3. 用餐、酒店入住/退房、交通接驳、建议和注意事项放 notes，不要放 activities。kind 只能是 dining、lodging、transport、advice。',
  '4. 用户明确写了上午/下午/晚上或钟点时按其归位；未写时由你根据语义和顺序合理安排，并把对应 inferred 设为 true。原文未写且无法判断时不要编造时间。',
  '5. 括号里的内容、时长、门票说明保留在 detail；不要把“第一天：西湖与老城”这样的当天概括当成景点。',
  '6. 最多保留 30 天。只输出 JSON。'
].join('\n');

function buildMessages(text) {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: '请整理以下文字规划：\n\n' + text }
  ];
}

function extractJson(content) {
  let value = String(content || '').trim();
  const fence = value.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) value = fence[1].trim();
  try {
    return JSON.parse(value);
  } catch (error) {
    const first = value.indexOf('{');
    const last = value.lastIndexOf('}');
    if (first !== -1 && last > first) return JSON.parse(value.slice(first, last + 1));
    throw new Error('AI 返回的内容不是有效 JSON');
  }
}

function normalizeKind(kind) {
  return ['dining', 'lodging', 'transport', 'advice'].indexOf(kind) !== -1 ? kind : 'advice';
}

function sanitizeAiDraft(raw, fallback) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.days) || raw.days.length === 0) {
    const error = new Error('AI 返回的行程结构无效');
    error.code = 'AI_INVALID_DRAFT';
    throw error;
  }
  const safeFallback = fallback || {};
  const days = raw.days.slice(0, 30).map((rawDay, index) => {
    const day = rawDay && typeof rawDay === 'object' ? rawDay : {};
    const sourcePeriods = day.periods && typeof day.periods === 'object' ? day.periods : {};
    const periods = {};
    PERIOD_ORDER.forEach((key) => {
      const sourcePeriod = sourcePeriods[key] && typeof sourcePeriods[key] === 'object' ? sourcePeriods[key] : {};
      const activities = (Array.isArray(sourcePeriod.activities) ? sourcePeriod.activities : [])
        .slice(0, 120)
        .map((item) => {
          if (typeof item === 'string') return { title: item };
          return item && typeof item === 'object' ? item : null;
        })
        .filter(Boolean)
        .map((item) => ({
          title: cleanText(item.title, 200),
          detail: cleanText(item.detail, 300),
          timeText: cleanText(item.timeText, 40),
          durationMinutes: Number.isFinite(Number(item.durationMinutes))
            ? Math.max(0, Math.min(1440, Math.round(Number(item.durationMinutes))))
            : 0,
          inferred: Boolean(item.inferred)
        }))
        .filter((item) => item.title);
      const notes = (Array.isArray(sourcePeriod.notes) ? sourcePeriod.notes : [])
        .slice(0, 120)
        .map((item) => (typeof item === 'string' ? { text: item, kind: 'advice' } : (item || {})))
        .map((item) => ({
          text: cleanText(item.text, 220),
          kind: normalizeKind(item.kind),
          inferred: Boolean(item.inferred)
        }))
        .filter((item) => item.text);
      periods[key] = { activities, notes };
    });
    return {
      label: cleanText(day.label, 40) || `第 ${index + 1} 天`,
      subtitle: cleanText(day.subtitle, 60),
      dateText: cleanText(day.dateText, 40),
      cityHint: cleanText(day.cityHint, 40) || (fallback && fallback.days && fallback.days[index] ? fallback.days[index].cityHint : ''),
      periods
    };
  });
  return {
    title: cleanText(raw.title, 60) || cleanText(safeFallback.title, 60),
    days,
    provided: cloneTrip(safeFallback.provided || { stations: [], hotels: [] }),
    cityHints: Array.isArray(safeFallback.cityHints) ? safeFallback.cityHints.slice(0, 8) : [],
    warnings: Array.isArray(safeFallback.warnings) ? safeFallback.warnings.slice() : []
  };
}

function postJson(request, payload, options) {
  return new Promise((resolve, reject) => {
    const req = request(payload.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + payload.apiKey
      },
      timeout: options.timeoutMs || 40000
    }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => {
        let body = null;
        try { body = JSON.parse(text); } catch (error) { body = null; }
        resolve({ statusCode: res.statusCode, body });
      });
    });
    req.on('timeout', () => req.destroy(new Error('AI 请求超时')));
    req.on('error', reject);
    req.end(JSON.stringify(payload.body));
  });
}

async function requestStructuredDraft(text, options) {
  const opts = options || {};
  const apiKey = opts.apiKey || process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    const error = new Error('未配置 DEEPSEEK_API_KEY');
    error.code = 'AI_NOT_CONFIGURED';
    throw error;
  }
  const url = opts.url || process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/chat/completions';
  const model = opts.model || process.env.DEEPSEEK_MODEL || 'deepseek-chat';
  const payload = {
    url,
    apiKey,
    body: {
      model,
      messages: buildMessages(text),
      response_format: { type: 'json_object' },
      temperature: 0.15,
      max_tokens: 6000,
      stream: false
    }
  };
  const request = opts.request || https.request;
  const response = await postJson(request, payload, opts);
  if (response.statusCode < 200 || response.statusCode >= 300 || !response.body) {
    const error = new Error('AI 服务返回异常状态');
    error.code = 'AI_HTTP_ERROR';
    throw error;
  }
  const content = response.body.choices
    && response.body.choices[0]
    && response.body.choices[0].message
    && response.body.choices[0].message.content;
  return extractJson(content);
}

module.exports = {
  SYSTEM_PROMPT,
  buildMessages,
  extractJson,
  sanitizeAiDraft,
  requestStructuredDraft
};

