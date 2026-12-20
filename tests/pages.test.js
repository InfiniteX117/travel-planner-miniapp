const test = require('node:test');
const assert = require('node:assert/strict');

// 用最小的小程序运行时替身加载页面配置，验证页面事件、存储、推荐和 WXML 所需数据能串起来。
const storage = {};
const logs = { toasts: [], modals: [], switches: [], vibrations: 0 };
let failStorageOnce = false;

global.wx = {
  getStorageSync(key) { return storage[key]; },
  setStorageSync(key, value) {
    if (failStorageOnce) {
      failStorageOnce = false;
      throw new Error('storage full');
    }
    storage[key] = JSON.parse(JSON.stringify(value));
  },
  removeStorageSync(key) { delete storage[key]; },
  showToast(options) { logs.toasts.push(options); },
  showModal(options) {
    logs.modals.push(options);
    if (options.success) options.success({ confirm: true, cancel: false });
  },
  switchTab(options) { logs.switches.push(options.url); },
  pageScrollTo() {},
  vibrateShort() { logs.vibrations += 1; }
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function instantiate(definition) {
  const page = { data: clone(definition.data) };
  Object.keys(definition).forEach((key) => {
    if (key === 'data') return;
    if (typeof definition[key] === 'function') page[key] = definition[key];
    else page[key] = clone(definition[key]);
  });
  page.setData = function setData(patch) {
    this.data = Object.assign({}, this.data, patch);
  };
  return page;
}

function loadPage(modulePath) {
  let captured = null;
  global.Page = (definition) => { captured = definition; };
  delete require.cache[require.resolve(modulePath)];
  require(modulePath);
  assert.ok(captured, '页面应调用 Page() 注册：' + modulePath);
  return instantiate(captured);
}

let app = null;
let indexPage = null;
let itineraryPage = null;
let settingsPage = null;
let savedDefinition = null;

test.before(() => {
  let appDefinition = null;
  global.App = (definition) => { appDefinition = definition; };
  require('../miniprogram/app');
  app = Object.assign({}, appDefinition, { globalData: clone(appDefinition.globalData) });
  app.onLaunch.call(app);
  global.getApp = () => app;
  savedDefinition = {};
  let pageDefinition = null;
  global.Page = (definition) => { pageDefinition = definition; };
  require('../miniprogram/pages/index/index');
  savedDefinition.index = pageDefinition;
  require('../miniprogram/pages/itinerary/itinerary');
  savedDefinition.itinerary = pageDefinition;
  require('../miniprogram/pages/settings/settings');
  savedDefinition.settings = pageDefinition;
});

test.after(() => {
  delete global.App;
  delete global.Page;
  delete global.getApp;
  delete global.wx;
});

function withCapturedTimer(callback) {
  let pending = null;
  const original = global.setTimeout;
  global.setTimeout = (handler) => { pending = handler; return 0; };
  try {
    callback();
  } finally {
    global.setTimeout = original;
  }
  assert.equal(typeof pending, 'function', '保存后应安排跳转到行程页');
  return pending;
}

test('首页：选择示例、预览识别结果、保存并跳转', async () => {
  indexPage = loadPage('../miniprogram/pages/index/index');
  indexPage.onShow();
  assert.equal(indexPage.data.existing, null);
  assert.equal(indexPage.data.phase, 'input');

  global.wx.getClipboardData = (options) => options.success({ data: '杭州周末\n上午：西湖' });
  await indexPage.onPaste();
  assert.equal(indexPage.data.text, '杭州周末\n上午：西湖');
  assert.match(logs.toasts[logs.toasts.length - 1].title, /已粘贴/);

  indexPage.onUseExample({ currentTarget: { dataset: { id: 'hangzhou' } } });
  await indexPage.onRecognize();
  assert.equal(indexPage.data.isParsing, false);
  assert.equal(indexPage.data.phase, 'preview');
  assert.equal(indexPage.data.previewTrip.days.length, 3);
  assert.equal(indexPage.data.previewDays.length, 3);
  assert.equal(indexPage.data.previewSummary, '3 天 · 12 个可勾选活动');
  assert.equal(indexPage.data.previewEngine, '本地规则识别');
  assert.equal(indexPage.data.previewDays[0].periods.map((period) => period.label).join('/'), '上午/下午/晚上');
  assert.equal(indexPage.data.previewDays[0].periods[1].activities[0].title, '乘船游三潭印月');
  assert.equal(indexPage.data.previewDays[0].periods[1].notes[0].kindLabel, '餐饮');

  indexPage.onBackToEdit();
  assert.equal(indexPage.data.phase, 'input');
  assert.ok(indexPage.data.previewTrip);
  await indexPage.onRecognize();
  assert.equal(indexPage.data.phase, 'preview');

  // 首次保存不需要二次确认；跳转定时器被捕获，验证保存结果后再执行。
  const jump = withCapturedTimer(() => indexPage.onConfirmTrip());
  assert.match(logs.toasts[logs.toasts.length - 1].title, /行程已生成/);
  jump();
  assert.equal(logs.switches[logs.switches.length - 1], '/pages/itinerary/itinerary');
  assert.equal(indexPage.data.phase, 'input');
  assert.equal(indexPage.data.text, '');
  assert.equal(indexPage.data.existing.title, '杭州三日慢游');
  const stored = app.globalData.store.loadTrip();
  assert.equal(stored.error, null);
  assert.equal(stored.trip.title, '杭州三日慢游');
  assert.equal(stored.trip.days.length, 3);
});

test('行程页：按天切换、景点独立勾选、持久化、失败保护与城市覆盖', () => {
  itineraryPage = loadPage('../miniprogram/pages/itinerary/itinerary');
  itineraryPage.onShow();
  assert.equal(itineraryPage.data.hasTrip, true);
  assert.equal(itineraryPage.data.activeDayIndex, 0);
  assert.equal(itineraryPage.data.activeDay.subtitle, '西湖与老城');
  assert.equal(itineraryPage.data.dayTabs.length, 3);
  assert.equal(itineraryPage.data.dayTabs[0].tabLabel, '第 1 天');
  assert.deepEqual(itineraryPage.data.activeDay.periods.map((period) => period.key), ['morning', 'afternoon', 'evening']);
  assert.equal(itineraryPage.data.progress.total, 12);
  assert.equal(itineraryPage.data.progress.done, 0);
  assert.equal(itineraryPage.data.recommendation.cityName, '杭州');
  assert.equal(itineraryPage.data.recommendation.stations.suppressed, true);
  assert.equal(itineraryPage.data.recommendation.hotels.suppressed, true);
  assert.equal(itineraryPage.data.recommendation.stations.items.length, 0);
  assert.equal(itineraryPage.data.cityOptions[0].id, '');

  const day = itineraryPage.data.activeDay;
  const first = day.periods[0].activities[0];
  const event = { currentTarget: { dataset: { dayId: itineraryPage.data.trip.days[0].id, periodKey: 'morning', activityId: first.id } } };
  itineraryPage.onToggleActivity(event);
  let stored = app.globalData.store.loadTrip().trip;
  assert.equal(stored.days[0].periods[0].activities[0].done, true);
  assert.equal(typeof stored.days[0].periods[0].activities[0].doneAt, 'number');
  assert.equal(itineraryPage.data.activeDay.periods[0].activities[0].done, true);
  assert.equal(itineraryPage.data.progress.done, 1);
  assert.equal(itineraryPage.data.dayProgress.done, 1);
  assert.equal(itineraryPage.data.dayComplete, false);
  assert.equal(logs.vibrations, 1);

  // 再次点击同一模块取消完成，其他天的同名相似操作不受影响。
  itineraryPage.onToggleActivity(event);
  stored = app.globalData.store.loadTrip().trip;
  assert.equal(stored.days[0].periods[0].activities[0].done, false);
  assert.equal(stored.days[0].periods[0].activities[0].doneAt, null);
  assert.equal(itineraryPage.data.progress.done, 0);

  // 逐项勾完第一天，进度和完成态立即更新。
  const dayId = stored.days[0].id;
  const current = itineraryPage.data.trip.days[0];
  current.periods.forEach((period) => {
    period.activities.forEach((activity) => {
      itineraryPage.onToggleActivity({ currentTarget: { dataset: { dayId, periodKey: period.key, activityId: activity.id } } });
    });
  });
  assert.equal(itineraryPage.data.dayProgress.done, 4);
  assert.equal(itineraryPage.data.dayComplete, true);
  assert.equal(itineraryPage.data.dayTabs[0].complete, true);
  assert.equal(itineraryPage.data.dayTabs[1].complete, false);
  assert.equal(itineraryPage.data.progress.done, 4);
  assert.match(logs.toasts[logs.toasts.length - 1].title, /这一天的安排全部完成|整段行程全部完成/);

  // 切到第二天，只影响所选那一天的展示与推荐。
  itineraryPage.onSelectDay({ currentTarget: { dataset: { index: 1 } } });
  assert.equal(itineraryPage.data.activeDayIndex, 1);
  assert.equal(itineraryPage.data.activeDay.subtitle, '灵隐与龙井');
  assert.equal(itineraryPage.data.recommendation.cityName, '杭州');
  const secondTarget = itineraryPage.data.activeDay.periods[0].activities[0];
  const secondEvent = { currentTarget: { dataset: { dayId: itineraryPage.data.trip.days[1].id, periodKey: 'morning', activityId: secondTarget.id } } };

  // 本地存储失败时不播放成功反馈，也不把未保存的状态显示为已完成。
  failStorageOnce = true;
  const vibrationBefore = logs.vibrations;
  itineraryPage.onToggleActivity(secondEvent);
  assert.match(logs.toasts[logs.toasts.length - 1].title, /保存到本机失败/);
  assert.equal(logs.vibrations, vibrationBefore);
  assert.equal(itineraryPage.data.activeDay.periods[0].activities[0].done, false);
  assert.equal(app.globalData.store.loadTrip().trip.days[1].periods[0].activities[0].done, false);
  itineraryPage.onToggleActivity(secondEvent);
  assert.equal(itineraryPage.data.activeDay.periods[0].activities[0].done, true);

  // 手动选择推荐城市并恢复自动识别。
  const chengduIndex = itineraryPage.data.cityOptions.findIndex((city) => city.id === 'chengdu');
  assert.ok(chengduIndex > 0);
  itineraryPage.onCityChange({ detail: { value: chengduIndex } });
  stored = app.globalData.store.loadTrip().trip;
  assert.equal(stored.cityOverrides[itineraryPage.data.activeDay.id], 'chengdu');
  assert.equal(itineraryPage.data.recommendation.cityName, '成都');
  assert.equal(itineraryPage.data.selectedCityName, '成都');
  assert.equal(itineraryPage.data.citySourceLabel, '手动选择');
  itineraryPage.onCityChange({ detail: { value: 0 } });
  stored = app.globalData.store.loadTrip().trip;
  assert.ok(!stored.cityOverrides || !stored.cityOverrides[itineraryPage.data.activeDay.id]);
  assert.equal(itineraryPage.data.recommendation.cityName, '杭州');
  assert.equal(itineraryPage.data.cityPickerIndex, 0);

  // 离开再进入页面可以恢复勾选结果。
  itineraryPage.onShow();
  assert.equal(itineraryPage.data.activeDayIndex, 1);
  assert.equal(itineraryPage.data.progress.done, 5);
});

test('替换行程与推荐：原本未写的站点会推荐，已写的酒店继续抑制', async () => {
  indexPage.onShow();
  assert.equal(indexPage.data.existing.title, '杭州三日慢游');
  assert.equal(indexPage.data.existingPercent > 0, true);
  indexPage.onUseExample({ currentTarget: { dataset: { id: 'chengdu' } } });
  await indexPage.onRecognize();
  assert.equal(indexPage.data.previewTrip.title, '成都周末两日');
  assert.equal(indexPage.data.previewDays[1].label, 'Day2');
  const modalCountBefore = logs.modals.length;
  const jump = withCapturedTimer(() => {
    indexPage.onConfirmTrip();
  });
  assert.equal(logs.modals.length, modalCountBefore + 1);
  assert.match(logs.modals[logs.modals.length - 1].title, /替换当前行程/);
  jump();
  assert.equal(logs.switches[logs.switches.length - 1], '/pages/itinerary/itinerary');
  assert.equal(app.globalData.store.loadTrip().trip.title, '成都周末两日');

  itineraryPage.onShow();
  assert.equal(itineraryPage.data.activeDayIndex, 0);
  assert.equal(itineraryPage.data.recommendation.cityName, '成都');
  assert.equal(itineraryPage.data.recommendation.stations.suppressed, false);
  assert.ok(itineraryPage.data.recommendation.stations.items.length > 0);
  assert.equal(itineraryPage.data.recommendation.stations.items[0].order, 1);
  assert.equal(itineraryPage.data.recommendation.hotels.suppressed, true);
  assert.equal(itineraryPage.data.recommendation.hotels.items.length, 0);
});

test('设置页：在线增强开关、未配置云时的本地回退与清空行程', async () => {
  settingsPage = loadPage('../miniprogram/pages/settings/settings');
  settingsPage.onShow();
  assert.equal(settingsPage.data.settings.onlineParsing, false);
  assert.equal(settingsPage.data.cloudConfigured, false);
  assert.equal(settingsPage.data.hasTrip, true);
  assert.match(settingsPage.data.tripSummary, /2 天行程/);
  const modalsBefore = logs.modals.length;
  settingsPage.onToggleAI({ detail: { value: true } });
  assert.equal(settingsPage.data.settings.onlineParsing, true);
  assert.equal(app.globalData.store.loadSettings().settings.onlineParsing, true);
  assert.equal(logs.modals.length, modalsBefore + 1);
  assert.match(logs.modals[logs.modals.length - 1].title, /在线增强/);

  // 未配置云环境时开启在线增强，导入仍自动回退到本地规则并明确提示。
  indexPage.onShow();
  assert.equal(indexPage.data.onlineEnabled, true);
  indexPage.onTextInput({ detail: { value: '西安\n上午：兵马俑\n晚上：回民街' } });
  await indexPage.onRecognize();
  assert.equal(indexPage.data.phase, 'preview');
  assert.equal(indexPage.data.previewEngine, '本地规则识别');
  assert.match(logs.toasts[logs.toasts.length - 1].title, /尚未配置微信云开发环境/);

  settingsPage.onToggleAI({ detail: { value: false } });
  assert.equal(settingsPage.data.settings.onlineParsing, false);
  assert.equal(app.globalData.store.loadSettings().settings.onlineParsing, false);

  settingsPage.onClearTrip();
  assert.equal(app.globalData.store.loadTrip().trip, null);
  assert.equal(settingsPage.data.hasTrip, false);
  settingsPage.onShow();
  assert.equal(settingsPage.data.settings.onlineParsing, false);
  indexPage.onShow();
  assert.equal(indexPage.data.existing, null);
});
