const test = require('node:test');
const assert = require('node:assert/strict');
const { parseItinerary } = require('../miniprogram/core/parser');
const { createTripStore, KEYS } = require('../miniprogram/core/store');
const { setActivityDone, getProgress } = require('../miniprogram/core/trip');

function memoryStorage(options) {
  const data = (options && options.data) || {};
  const opts = options || {};
  return {
    data,
    get(key) {
      if (opts.failGet) throw new Error('读取被拒绝');
      return data[key];
    },
    set(key, value) {
      if (opts.failSet) throw new Error('空间已满');
      data[key] = JSON.parse(JSON.stringify(value));
    },
    remove(key) {
      delete data[key];
    }
  };
}

test('行程保存后可恢复，包括完成状态', () => {
  const storage = memoryStorage();
  const store = createTripStore(storage);
  assert.deepEqual(store.loadTrip(), { trip: null, error: null });
  const trip = parseItinerary('杭州\n上午：西湖、灵隐寺', { now: 100 });
  const day = trip.days[0];
  const period = day.periods[0];
  const next = setActivityDone(trip, {
    dayId: day.id,
    periodKey: period.key,
    activityId: period.activities[1].id
  }, true, 200).trip;
  assert.deepEqual(store.saveTrip(next), { ok: true, error: null });
  const loaded = store.loadTrip();
  assert.equal(loaded.error, null);
  assert.equal(getProgress(loaded.trip).done, 1);
  assert.equal(loaded.trip.days[0].periods[0].activities[1].done, true);
  assert.equal(loaded.trip.days[0].periods[0].activities[1].doneAt, 200);
  assert.ok(storage.data[KEYS.trip]);
  store.clearTrip();
  assert.equal(store.loadTrip().trip, null);
});

test('损坏的本地行程不抛出未捕获异常，并返回可操作提示', () => {
  const storage = memoryStorage({ data: { [KEYS.trip]: { version: 1, days: 'bad' } } });
  const store = createTripStore(storage);
  const loaded = store.loadTrip();
  assert.equal(loaded.trip, null);
  assert.match(loaded.error, /无法读取|损坏/);
});

test('读取和保存失败均返回中文错误信息', () => {
  const trip = parseItinerary('杭州\n上午：西湖', { now: 1 });
  const readStore = createTripStore(memoryStorage({ failGet: true }));
  assert.match(readStore.loadTrip().error, /读取本地行程失败/);
  const writeStore = createTripStore(memoryStorage({ failSet: true }));
  const result = writeStore.saveTrip(trip);
  assert.equal(result.ok, false);
  assert.match(result.error, /保存到本机失败/);
  assert.equal(writeStore.saveTrip({}).ok, false);
});

test('设置默认关闭在线增强，并规范化持久化值', () => {
  const storage = memoryStorage();
  const store = createTripStore(storage);
  assert.deepEqual(store.loadSettings(), {
    settings: { onlineParsing: false, onlineRecommendations: false },
    error: null
  });
  assert.equal(store.saveSettings({ onlineParsing: true }).ok, true);
  assert.deepEqual(store.loadSettings().settings, { onlineParsing: true, onlineRecommendations: false });
  storage.data[KEYS.settings] = { onlineRecommendations: 1 };
  assert.equal(store.loadSettings().settings.onlineRecommendations, true);
});

