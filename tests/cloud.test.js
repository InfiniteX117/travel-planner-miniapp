const test = require('node:test');
const assert = require('node:assert/strict');
const parseFunction = require('../cloudfunctions/parse-itinerary/index');
const { extractJson, sanitizeAiDraft, buildMessages, requestStructuredDraft } = require('../cloudfunctions/parse-itinerary/ai');
const recommendFunction = require('../cloudfunctions/recommend-places/index');

const TEXT = '杭州一日游\n上午：西湖\n下午：灵隐寺\n住宿：杭州西湖国宾馆\n高铁：杭州东站';

function aiDraft() {
  return {
    title: '杭州慢游',
    days: [{
      label: '第一天',
      subtitle: '湖山一日',
      periods: {
        morning: {
          activities: [{ title: '西湖漫步', detail: '断桥到白堤', timeText: '09:00', durationMinutes: 120 }],
          notes: []
        },
        afternoon: { activities: [{ title: '灵隐寺', detail: '', timeText: '14:00', inferred: false }], notes: [] },
        evening: { activities: [], notes: [{ text: '晚餐：杭帮菜', kind: 'not-valid' }] }
      }
    }]
  };
}

test('云函数解析：默认本地规则和结构化结果', async () => {
  const result = await parseFunction.handle({ text: TEXT, preferAI: false }, { now: 123, idFactory: (() => { let n = 0; return (p) => p + (++n); })() });
  assert.equal(result.ok, true);
  assert.equal(result.engine, 'local');
  assert.equal(result.trip.days[0].periods[0].activities[0].title, '西湖');
  assert.equal(result.trip.engine, 'local');
});

test('云函数解析：空文本和无效输入返回错误而非抛异常', async () => {
  const empty = await parseFunction.handle({ text: '  ' }, { now: 1 });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, 'EMPTY_TEXT');
  const noActivity = await parseFunction.handle({ text: '第一天\n上午：午餐' }, { now: 1 });
  assert.equal(noActivity.ok, false);
  assert.equal(noActivity.code, 'NO_ACTIVITY');
  const bad = await parseFunction.handle(null, { now: 1 });
  assert.equal(bad.ok, false);
});

test('云函数解析：AI 返回经清洗后成为线上引擎结果，保留原文已提供的酒店站点', async () => {
  const result = await parseFunction.handle({ text: TEXT, preferAI: true }, {
    now: 456,
    requestStructuredDraft: async () => aiDraft(),
    idFactory: (() => { let n = 0; return (p) => p + (++n); })()
  });
  assert.equal(result.ok, true);
  assert.equal(result.engine, 'online');
  assert.equal(result.fallbackReason, '');
  assert.equal(result.trip.title, '杭州慢游');
  assert.equal(result.trip.engine, 'online');
  assert.equal(result.trip.days[0].subtitle, '湖山一日');
  assert.equal(result.trip.days[0].periods[0].activities[0].detail, '断桥到白堤');
  assert.equal(result.trip.days[0].periods[2].notes[0].kind, 'advice');
  assert.deepEqual(result.trip.provided.stations.map((item) => item.name), ['杭州东站']);
  assert.deepEqual(result.trip.provided.hotels.map((item) => item.name), ['杭州西湖国宾馆']);
});

test('云函数解析：AI 异常、非法结构或未配置密钥均回退本地并说明原因', async () => {
  const thrown = await parseFunction.handle({ text: TEXT, preferAI: true }, {
    requestStructuredDraft: async () => { throw new Error('upstream failed'); }
  });
  assert.equal(thrown.ok, true);
  assert.equal(thrown.engine, 'local');
  assert.match(thrown.fallbackReason, /本地规则/);
  const invalid = await parseFunction.handle({ text: TEXT, preferAI: true }, {
    requestStructuredDraft: async () => ({ days: [] })
  });
  assert.equal(invalid.engine, 'local');
  assert.equal(invalid.ok, true);
  const saved = process.env.DEEPSEEK_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  try {
    const noKey = await parseFunction.handle({ text: TEXT, preferAI: true }, {});
    assert.equal(noKey.engine, 'local');
    assert.match(noKey.fallbackReason, /DEEPSEEK_API_KEY/);
  } finally {
    if (saved !== undefined) process.env.DEEPSEEK_API_KEY = saved;
  }
});

test('AI 结果提取兼容代码围栏和多余文字', () => {
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('说明：{"a":2} 结束'), { a: 2 });
  assert.throws(() => extractJson('not json'));
});

test('AI 草稿清洗限制天数、项目数、时长，并补全缺失时段与城市提示', () => {
  const fallback = { title: '原题', provided: { stations: [{ name: '杭州东站' }], hotels: [] }, cityHints: ['hangzhou'], warnings: ['提示'], days: [{ cityHint: 'hangzhou' }] };
  const raw = aiDraft();
  raw.days[0].periods.afternoon.activities.push({ title: '' }, { title: '长活动', durationMinutes: 99999 }, null, '直接写标题');
  const draft = sanitizeAiDraft(raw, fallback);
  assert.equal(draft.title, '杭州慢游');
  assert.equal(draft.cityHints[0], 'hangzhou');
  assert.deepEqual(draft.warnings, ['提示']);
  assert.equal(draft.days[0].cityHint, 'hangzhou');
  assert.equal(draft.days[0].periods.afternoon.activities.length, 3);
  assert.equal(draft.days[0].periods.afternoon.activities[2].title, '直接写标题');
  assert.equal(draft.days[0].periods.afternoon.activities[1].durationMinutes, 1440);
  assert.equal(Array.isArray(draft.days[0].periods.evening.activities), true);
  assert.equal(sanitizeAiDraft({ ...raw, title: '' }, fallback).title, '原题');
});

test('AI 请求封装：无密钥直接报错，提示词包含原文与禁止编造要求', async () => {
  const saved = process.env.DEEPSEEK_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  try {
    await assert.rejects(() => requestStructuredDraft('杭州'), (error) => error.code === 'AI_NOT_CONFIGURED');
  } finally {
    if (saved !== undefined) process.env.DEEPSEEK_API_KEY = saved;
  }
  const messages = buildMessages('原文');
  assert.match(messages[0].content, /不要创造原文没有/);
  assert.match(messages[1].content, /原文/);
  assert.match(messages[0].content, /morning/);
});

test('云端推荐与本地推荐同样遵循已写明抑制规则', async () => {
  const parsed = await parseFunction.handle({ text: TEXT, preferAI: false }, { now: 9, idFactory: (() => { let n = 0; return (p) => p + (++n); })() });
  const trip = parsed.trip;
  const result = await recommendFunction.handle({ trip, dayId: trip.days[0].id });
  assert.equal(result.ok, true);
  assert.equal(result.recommendation.cityId, 'hangzhou');
  assert.equal(result.recommendation.stations.suppressed, true);
  assert.equal(result.recommendation.hotels.suppressed, true);
  assert.deepEqual(result.recommendation.stations.items, []);
  assert.deepEqual(result.recommendation.hotels.items, []);
  assert.equal((await recommendFunction.handle({ trip, dayId: 'bad' })).code, 'DAY_NOT_FOUND');
  assert.equal((await recommendFunction.handle({ trip: {}, dayId: 'x' })).code, 'INVALID_TRIP');
});
