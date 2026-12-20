const test = require('node:test');
const assert = require('node:assert/strict');
const { parseItinerary } = require('../miniprogram/core/parser');
const { recommendForDay, listCities } = require('../miniprogram/core/recommend');
const { setDayCityOverride } = require('../miniprogram/core/trip');
const { getCity } = require('../miniprogram/data/catalog');

const HZ = `杭州两日游
第一天
上午：西湖骑行
下午：灵隐寺
第二天
上午：西溪湿地
下午：小河直街`;

test('推荐属于当天城市且最多三项，去重并解释匹配理由', () => {
  const trip = parseItinerary(HZ, { now: 1 });
  const rec = recommendForDay(trip, trip.days[0]);
  assert.equal(rec.cityId, 'hangzhou');
  assert.equal(rec.citySource, 'day-hint');
  const city = getCity('hangzhou');
  const ids = new Set(city.stations.map((item) => item.id));
  assert.ok(rec.stations.items.length > 0 && rec.stations.items.length <= 3);
  assert.ok(rec.hotels.items.length > 0 && rec.hotels.items.length <= 3);
  rec.stations.items.forEach((item) => {
    assert.ok(ids.has(item.id));
    assert.match(item.reason, /靠近|备选/);
  });
  assert.equal(new Set(rec.stations.items.map((item) => item.id)).size, rec.stations.items.length);
  assert.equal(new Set(rec.hotels.items.map((item) => item.id)).size, rec.hotels.items.length);
  assert.match(rec.disclaimer, /非实时|12306/);
});

test('站点推荐只包含高铁/动车枢纽，排除普通铁路站', () => {
  const trip = parseItinerary(HZ, { now: 1 });
  const rec = recommendForDay(trip, trip.days[0]);
  assert.equal(rec.stations.items.some((item) => item.name === '杭州站'), false);
  assert.equal(rec.stations.items.some((item) => item.name === '杭州东站'), true);
  const rec2 = recommendForDay(trip, trip.days[1]);
  assert.equal(rec2.cityId, 'hangzhou');
  assert.ok(rec2.hotels.items.length > 0);
});

test('文字规划中已写站点时不再推荐站点，但仍可推荐酒店', () => {
  const trip = parseItinerary(HZ + '\n高铁：上海虹桥站到杭州东站', { now: 1 });
  const rec = recommendForDay(trip, trip.days[0]);
  assert.equal(rec.stations.suppressed, true);
  assert.equal(rec.stations.reason, 'provided');
  assert.deepEqual(rec.stations.items, []);
  assert.deepEqual(rec.stations.providedNames, ['上海虹桥站', '杭州东站']);
  assert.equal(rec.hotels.suppressed, false);
  assert.ok(rec.hotels.items.length > 0);
});

test('文字规划中已写酒店时不再推荐酒店，但仍可推荐站点', () => {
  const trip = parseItinerary(HZ + '\n住宿：杭州西湖国宾馆', { now: 1 });
  const rec = recommendForDay(trip, trip.days[0]);
  assert.equal(rec.hotels.suppressed, true);
  assert.deepEqual(rec.hotels.items, []);
  assert.deepEqual(rec.hotels.providedNames, ['杭州西湖国宾馆']);
  assert.equal(rec.stations.suppressed, false);
  assert.ok(rec.stations.items.length > 0);
});

test('站点与酒店都已写明时两类均抑制', () => {
  const trip = parseItinerary(HZ + '\n高铁：杭州东站\n住宿：杭州西湖国宾馆', { now: 1 });
  const rec = recommendForDay(trip, trip.days[0]);
  assert.equal(rec.stations.suppressed, true);
  assert.equal(rec.hotels.suppressed, true);
  assert.deepEqual(rec.stations.items, []);
  assert.deepEqual(rec.hotels.items, []);
});

test('按天手动选择城市优先于自动识别，并可恢复自动', () => {
  const trip = parseItinerary(HZ, { now: 1 });
  const manual = setDayCityOverride(trip, trip.days[0].id, 'suzhou', 10).trip;
  const rec = recommendForDay(manual, manual.days[0]);
  assert.equal(rec.cityId, 'suzhou');
  assert.equal(rec.citySource, 'override');
  assert.ok(rec.hotels.items.every((item) => getCity('suzhou').hotels.some((hotel) => hotel.id === item.id)));
  const cleared = setDayCityOverride(manual, manual.days[0].id, '', 11).trip;
  assert.equal(recommendForDay(cleared, cleared.days[0]).cityId, 'hangzhou');
});

test('无法判断城市时两类推荐为空且可手动处理', () => {
  const trip = parseItinerary('第一天\n上午：逛老街\n下午：看展', { now: 1 });
  const rec = recommendForDay(trip, trip.days[0]);
  assert.equal(rec.cityId, null);
  assert.equal(rec.citySource, null);
  assert.equal(rec.hotels.suppressed, false);
  assert.equal(rec.stations.reason, 'no-city');
  assert.equal(rec.hotels.reason, 'no-city');
  assert.deepEqual(rec.hotels.items, []);
  assert.deepEqual(rec.stations.items, []);
});

test('城市已知但当天没有匹配到景点区域时给出市内备选', () => {
  const trip = parseItinerary('杭州\n上午：散步、喝茶', { now: 1 });
  const rec = recommendForDay(trip, trip.days[0]);
  assert.equal(rec.cityId, 'hangzhou');
  assert.deepEqual(rec.matchedAreas, []);
  assert.ok(rec.hotels.items.length > 0);
  assert.ok(rec.stations.items.length > 0);
  assert.ok(rec.hotels.items.every((item) => /备选/.test(item.reason)));
});

test('不同天的行程区域会影响排序', () => {
  const trip = parseItinerary('杭州\n第一天\n上午：西湖\n第二天\n上午：小河直街、拱宸桥', { now: 1 });
  const first = recommendForDay(trip, trip.days[0]);
  const second = recommendForDay(trip, trip.days[1]);
  assert.ok(first.matchedAreas.some((area) => area.id === 'westlake'));
  assert.ok(second.matchedAreas.some((area) => area.id === 'grandcanal' || area.id === 'canal'));
  assert.notDeepEqual(first.hotels.items.map((item) => item.id), second.hotels.items.map((item) => item.id));
});

test('候选城市列表来自目录且不含重复 ID', () => {
  const cities = listCities();
  assert.ok(cities.length >= 10);
  assert.equal(new Set(cities.map((city) => city.id)).size, cities.length);
  assert.ok(cities.some((city) => city.name === '重庆'));
});

