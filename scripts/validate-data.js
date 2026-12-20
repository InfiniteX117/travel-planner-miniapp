/* 检查内置参考目录与示例的结构、引用和唯一性；不访问网络。 */
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const { CITIES, CATALOG_VERSION } = require(path.join(root, 'miniprogram', 'data', 'catalog'));
const examples = require(path.join(root, 'miniprogram', 'data', 'examples'));
const { parseItinerary } = require(path.join(root, 'miniprogram', 'core', 'parser'));
const { LIMITS } = require(path.join(root, 'miniprogram', 'core', 'model'));

const errors = [];
function fail(message) {
  errors.push(message);
}

function checkText(value, label) {
  if (typeof value !== 'string' || !value.trim()) fail(label + ' 必须是非空字符串');
  else if (value !== value.trim()) fail(label + ' 首尾不应带空白');
}

if (!Array.isArray(CITIES) || CITIES.length === 0) fail('CITIES 不能为空');
if (typeof CATALOG_VERSION !== 'string' || !/^\d{4}\.\d{2}$/.test(CATALOG_VERSION)) {
  fail('CATALOG_VERSION 应形如 2026.12');
}

const cityIds = new Set();
const areaAliases = new Map();
const stationNames = new Set();
const hotelNames = new Set();
const placeIds = new Set();
let areaCount = 0;
let stationCount = 0;
let hotelCount = 0;

(Array.isArray(CITIES) ? CITIES : []).forEach((city, cityIndex) => {
  const cityLabel = '城市[' + cityIndex + ']' + (city && city.name ? '(' + city.name + ')' : '');
  if (!city || typeof city !== 'object') {
    fail(cityLabel + ' 不是对象');
    return;
  }
  checkText(city.id, cityLabel + '.id');
  checkText(city.name, cityLabel + '.name');
  if (cityIds.has(city.id)) fail(cityLabel + ' 的 id 重复：' + city.id);
  cityIds.add(city.id);

  if (!Array.isArray(city.aliases) || city.aliases.length === 0) {
    fail(cityLabel + '.aliases 不能为空');
  } else {
    city.aliases.forEach((alias, index) => checkText(alias, cityLabel + '.aliases[' + index + ']'));
  }
  if (!Array.isArray(city.areas) || city.areas.length === 0) {
    fail(cityLabel + '.areas 不能为空');
    return;
  }

  const localAreaIds = new Set();
  city.areas.forEach((area, areaIndex) => {
    areaCount += 1;
    const label = cityLabel + '.areas[' + areaIndex + ']';
    checkText(area && area.id, label + '.id');
    checkText(area && area.name, label + '.name');
    checkText(area && area.description, label + '.description');
    if (localAreaIds.has(area.id)) fail(label + ' 的 id 在同一城市内重复：' + area.id);
    localAreaIds.add(area.id);
    if (!Array.isArray(area.aliases) || area.aliases.length === 0) {
      fail(label + '.aliases 不能为空');
      return;
    }
    area.aliases.forEach((alias, aliasIndex) => {
      checkText(alias, label + '.aliases[' + aliasIndex + ']');
      const key = city.id + ':' + alias;
      if (areaAliases.has(key)) {
        fail(label + ' 的别名「' + alias + '」已属于同城的 ' + areaAliases.get(key) + '，会造成重复命中');
      } else {
        areaAliases.set(key, area.id);
      }
    });
  });

  ['stations', 'hotels'].forEach((group) => {
    const list = city[group];
    const names = group === 'stations' ? stationNames : hotelNames;
    if (!Array.isArray(list) || list.length === 0) {
      fail(cityLabel + '.' + group + ' 不能为空');
      return;
    }
    list.forEach((place, index) => {
      if (group === 'stations') stationCount += 1;
      else hotelCount += 1;
      const label = cityLabel + '.' + group + '[' + index + ']';
      checkText(place && place.id, label + '.id');
      checkText(place && place.name, label + '.name');
      checkText(place && place.area, label + '.area');
      checkText(place && place.note, label + '.note');
      if (placeIds.has(place.id)) fail(label + ' 的 id 全局重复：' + place.id);
      placeIds.add(place.id);
      if (names.has(place.name)) fail(label + ' 的名称重复：' + place.name);
      names.add(place.name);
      if (group === 'stations' && place.highSpeed !== undefined && typeof place.highSpeed !== 'boolean') {
        fail(label + '.highSpeed 只能是布尔值');
      }
      if (!Array.isArray(place.areaIds) || place.areaIds.length === 0) {
        fail(label + '.areaIds 不能为空');
      } else {
        place.areaIds.forEach((areaId) => {
          if (!localAreaIds.has(areaId)) fail(label + ' 引用了不存在的区域：' + areaId);
        });
      }
    });
  });

  const highSpeed = (city.stations || []).filter((station) => station.highSpeed !== false);
  if (highSpeed.length === 0) fail(cityLabel + ' 至少需要一个高铁／动车参考站');
});

if (!Array.isArray(examples) || examples.length === 0) {
  fail('examples 不能为空');
} else {
  const exampleIds = new Set();
  examples.forEach((example, index) => {
    const label = '示例[' + index + ']';
    checkText(example && example.id, label + '.id');
    checkText(example && example.label, label + '.label');
    checkText(example && example.hint, label + '.hint');
    checkText(example && example.text, label + '.text');
    if (exampleIds.has(example.id)) fail(label + ' 的 id 重复：' + example.id);
    exampleIds.add(example.id);
    if (typeof example.text !== 'string') return;
    if (example.text.length > LIMITS.textLength) fail(label + ' 超过文本长度上限');
    try {
      const trip = parseItinerary(example.text, { now: 0 });
      if (!trip.days.length || !trip.days.some((day) => day.periods.some((period) => period.activities.length))) {
        fail(label + ' 解析后没有可勾选活动');
      }
    } catch (error) {
      fail(label + ' 无法被本地解析器识别：' + error.message);
    }
  });
}

if (errors.length) {
  console.error('参考数据校验失败：');
  errors.forEach((message) => console.error(' - ' + message));
  process.exit(1);
}

console.log('参考数据校验通过：' + CITIES.length + ' 座城市（' + areaCount + ' 个片区）、' +
  stationCount + ' 个站点、' + hotelCount + ' 家酒店、' + examples.length + ' 个可解析示例。');
