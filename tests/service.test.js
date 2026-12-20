const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../miniprogram/config');
const service = require('../miniprogram/utils/service');

const originalEnv = config.cloudEnv;
const originalGetApp = global.getApp;
const originalWx = global.wx;

function installCloudStub(callFunction, ready) {
  config.cloudEnv = 'test-env';
  global.getApp = () => ({ globalData: { cloudReady: ready !== false } });
  global.wx = { cloud: { callFunction } };
}

function restoreGlobals() {
  config.cloudEnv = originalEnv;
  if (originalGetApp === undefined) delete global.getApp;
  else global.getApp = originalGetApp;
  if (originalWx === undefined) delete global.wx;
  else global.wx = originalWx;
}

test('导入服务：默认关闭在线增强，直接使用本地规则', async () => {
  config.cloudEnv = '';
  const result = await service.parseText('杭州\n上午：西湖\n下午：灵隐寺', { settings: {} });
  assert.equal(result.engine, 'local');
  assert.equal(result.fallbackReason, '');
  assert.deepEqual(result.trip.days[0].periods[0].activities.map((item) => item.title), ['西湖']);
});

test('导入服务：空文本与超长文本明确拒绝，不调用云函数', async () => {
  let called = false;
  installCloudStub(async () => { called = true; return {}; }, true);
  try {
    await assert.rejects(service.parseText('   ', { settings: { onlineParsing: true } }), (error) => error.code === 'EMPTY_TEXT');
    await assert.rejects(service.parseText('a'.repeat(20001), { settings: { onlineParsing: true } }), (error) => error.code === 'TEXT_TOO_LONG');
    assert.equal(called, false);
  } finally {
    restoreGlobals();
  }
});

test('导入服务：云环境就绪时返回清洗后的在线识别结果并回传原文', async () => {
  let request = null;
  const { parseItinerary } = require('../miniprogram/core/parser');
  const text = '杭州两日游\n高铁：杭州东站\n第一天\n上午：西湖漫步';
  const draft = parseItinerary(text, { now: 1 });
  installCloudStub(async (options) => { request = options; return { result: { ok: true, trip: draft, engine: 'online' } }; }, true);
  try {
    const result = await service.parseText(text, { settings: { onlineParsing: true } });
    assert.equal(request.name, 'parse-itinerary');
    assert.equal(request.data.preferAI, true);
    assert.equal(request.data.text, text);
    assert.equal(result.engine, 'online');
    assert.equal(result.trip.title, '杭州两日游');
    assert.equal(result.trip.sourceText, text);
    assert.equal(result.trip.days[0].periods[0].activities[0].done, false);
    assert.equal(result.trip.provided.stations[0].name, '杭州东站');
    assert.equal(result.trip.cityHints[0], 'hangzhou');
  } finally {
    restoreGlobals();
  }
});

test('导入服务：云函数明确拒绝的行程内容错误直接反馈，不静默回退', async () => {
  installCloudStub(async () => ({ result: { ok: false, code: 'NO_ACTIVITY', message: '没有识别到可勾选的游玩活动' } }), true);
  try {
    await assert.rejects(
      service.parseText('随便写一点', { settings: { onlineParsing: true } }),
      (error) => error.code === 'NO_ACTIVITY' && error.isTripInputError === true && /没有识别到/.test(error.message)
    );
  } finally {
    restoreGlobals();
  }
});

test('导入服务：模型或网络异常即使带平台错误码，也回退本地并说明原因', async () => {
  installCloudStub(async () => {
    const error = new Error('cloud.callFunction:fail -504002 functions execute fail');
    error.code = -504002;
    throw error;
  }, true);
  try {
    const result = await service.parseText('成都\n上午：宽窄巷子\n晚上：九眼桥', { settings: { onlineParsing: true } });
    assert.equal(result.engine, 'local');
    assert.match(result.fallbackReason, /在线识别暂时不可用/);
    assert.deepEqual(result.trip.days[0].periods[0].activities.map((item) => item.title), ['宽窄巷子']);
    assert.equal(result.trip.engine, 'local');
  } finally {
    restoreGlobals();
  }
});

test('导入服务：云环境未配置、未初始化或返回异常结构时都安全回退', async () => {
  config.cloudEnv = '';
  let result = await service.parseText('西安\n上午：兵马俑', { settings: { onlineParsing: true } });
  assert.equal(result.engine, 'local');
  assert.match(result.fallbackReason, /尚未配置微信云开发环境/);

  installCloudStub(async () => ({ result: { ok: true, trip: { days: [] }, engine: 'online' } }), true);
  try {
    result = await service.parseText('西安\n上午：兵马俑', { settings: { onlineParsing: true } });
    assert.equal(result.engine, 'local');
    assert.match(result.fallbackReason, /返回异常/);

    global.getApp = () => ({ globalData: { cloudReady: false } });
    result = await service.parseText('西安\n上午：兵马俑', { settings: { onlineParsing: true } });
    assert.equal(result.engine, 'local');
    assert.match(result.fallbackReason, /尚未配置微信云开发环境/);
  } finally {
    restoreGlobals();
  }
});

test('导入服务：推荐按天查询，未知日期返回空', () => {
  const { parseItinerary } = require('../miniprogram/core/parser');
  const trip = parseItinerary('杭州\n上午：西湖\n下午：雷峰塔');
  const day = trip.days[0];
  const recommendation = service.recommend(trip, day.id);
  assert.ok(recommendation.stations.items.length > 0);
  assert.equal(recommendation.stations.items[0].name, '杭州东站');
  assert.equal(service.recommend(trip, 'missing-day'), null);
});
