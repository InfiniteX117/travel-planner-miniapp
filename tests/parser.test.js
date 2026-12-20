const test = require('node:test');
const assert = require('node:assert/strict');
const { parseItinerary, parseDraft, classifyNote } = require('../miniprogram/core/parser');
const { PERIOD_ORDER } = require('../miniprogram/core/time');

const SAMPLE = `杭州三日游
第一天：西湖与老城
上午：西湖骑行、断桥残雪
下午：灵隐寺、河坊街
晚上：西湖音乐喷泉
住宿：杭州西湖国宾馆
第二天
上午：西溪湿地
下午：中国美术学院象山校区
晚上：武林夜市
第三天
上午：良渚博物院，下午：小河直街，晚上：拱宸桥
高铁：上海虹桥站到杭州东站`;

function titles(day, key) {
  return day.periods.find((period) => period.key === key).activities.map((item) => item.title);
}

function notes(day, key) {
  return day.periods.find((period) => period.key === key).notes;
}

test('识别多天行程并将景点按上午、下午、晚上分组', () => {
  const trip = parseItinerary(SAMPLE, { now: 1700000000000 });
  assert.equal(trip.title, '杭州三日游');
  assert.equal(trip.days.length, 3);
  assert.deepEqual(trip.days[0].periods.map((period) => period.key), PERIOD_ORDER);
  assert.equal(trip.days[0].subtitle, '西湖与老城');
  assert.deepEqual(titles(trip.days[0], 'morning'), ['西湖骑行', '断桥残雪']);
  assert.deepEqual(titles(trip.days[0], 'afternoon'), ['灵隐寺', '河坊街']);
  assert.deepEqual(titles(trip.days[0], 'evening'), ['西湖音乐喷泉']);
  assert.deepEqual(titles(trip.days[2], 'afternoon'), ['小河直街']);
  assert.deepEqual(titles(trip.days[2], 'evening'), ['拱宸桥']);
  assert.equal(trip.days[0].periods.every((period) => period.activities.every((item) => item.done === false)), true);
  assert.match(trip.sourceText, /杭州三日游/);
  assert.equal(trip.engine, 'local');
});

test('餐饮、住宿、交通和提示进入备注，不成为可勾选景点', () => {
  const trip = parseItinerary(SAMPLE, { now: 1 });
  assert.equal(notes(trip.days[0], 'evening')[0].kind, 'lodging');
  assert.equal(notes(trip.days[2], 'evening')[0].kind, 'transport');
  assert.deepEqual(titles(trip.days[0], 'evening'), ['西湖音乐喷泉']);
  assert.equal(classifyNote('午餐吃烤鸭'), 'dining');
  assert.equal(classifyNote('18:30 吃晚饭'), 'dining');
  assert.equal(classifyNote('晚上吃晚饭'), 'dining');
  assert.equal(classifyNote('建议穿舒适的鞋'), 'advice');
  assert.equal(classifyNote('交通：打车去机场'), 'transport');
});

test('钟点与时段混排时按时间归位', () => {
  const trip = parseItinerary('Day 1\n09:00 故宫\n12:30 午餐吃烤鸭\n14:00 天坛\n19:30 前门大街', { now: 1 });
  const day = trip.days[0];
  assert.deepEqual(titles(day, 'morning'), ['故宫']);
  assert.deepEqual(titles(day, 'afternoon'), ['天坛']);
  assert.deepEqual(titles(day, 'evening'), ['前门大街']);
  assert.equal(notes(day, 'afternoon')[0].kind, 'dining');
});

test('未写上午/下午的钟点给出推断和警告，1–4 点按下午理解', () => {
  const trip = parseItinerary('西安\n第一天\n1点 回酒店休息\n3点 大唐不夜城\n8点 吃晚饭', { now: 1 });
  const day = trip.days[0];
  assert.deepEqual(titles(day, 'morning'), []);
  assert.deepEqual(titles(day, 'afternoon'), ['大唐不夜城']);
  assert.deepEqual(titles(day, 'evening'), []);
  assert.equal(notes(day, 'afternoon')[0].kind, 'lodging');
  assert.equal(notes(day, 'evening')[0].kind, 'dining');
  assert.equal(day.periods[1].activities[0].inferred, true);
  assert.match(trip.warnings.join(''), /未注明上午或下午/);
});

test('完全未标时段时保持顺序并尽量均匀分配，附提醒', () => {
  const trip = parseItinerary('北京\n故宫\n天坛\n颐和园\n国博\n王府井', { now: 1 });
  const day = trip.days[0];
  assert.deepEqual(titles(day, 'morning'), ['故宫', '国博']);
  assert.deepEqual(titles(day, 'afternoon'), ['天坛', '王府井']);
  assert.deepEqual(titles(day, 'evening'), ['颐和园']);
  assert.equal(day.periods[0].activities[0].inferred, true);
  assert.match(trip.warnings.join(''), /未标注时段/);
});

test('支持 Markdown、单行多时段、列表、分号和箭头', () => {
  const md = '## 长沙周末游\n- **第一天**：上午：橘子洲、岳麓山\n- 下午：湖南博物院；晚上：五一广场 → 超级文和友\n- 建议穿舒适的鞋';
  const trip = parseItinerary(md, { now: 1 });
  const day = trip.days[0];
  assert.deepEqual(titles(day, 'morning'), ['橘子洲', '岳麓山']);
  assert.deepEqual(titles(day, 'afternoon'), ['湖南博物院']);
  assert.deepEqual(titles(day, 'evening'), ['五一广场', '超级文和友']);
  assert.equal(notes(day, 'evening')[0].kind, 'advice');
});

test('保护括号中的内容并保留为标题细节', () => {
  const trip = parseItinerary('杭州\n上午：西湖游船（约2小时，三潭印月）', { now: 1 });
  const item = trip.days[0].periods[0].activities[0];
  assert.equal(item.title, '西湖游船');
  assert.match(item.title + item.detail, /三潭印月/);
});

test('真实示例：店名午餐、乘船游览和跨站高铁分别归入正确模块', () => {
  const example = require('../miniprogram/data/examples').find((item) => item.id === 'hangzhou');
  const trip = parseItinerary(example.text, { now: 1 });
  const first = trip.days[0];
  const last = trip.days[2];
  assert.deepEqual(titles(first, 'afternoon'), ['乘船游三潭印月', '雷峰塔']);
  assert.equal(notes(first, 'afternoon')[0].kind, 'dining');
  assert.match(notes(first, 'afternoon')[0].text, /楼外楼午餐/);
  assert.deepEqual(titles(last, 'afternoon'), ['小河直街']);
  const trainNote = notes(last, 'afternoon')[0];
  assert.equal(trainNote.kind, 'transport');
  assert.match(trainNote.text, /杭州东站 → 上海虹桥站/);
  assert.equal(classifyNote('楼外楼午餐'), 'dining');
  assert.equal(classifyNote('西湖边下午茶'), 'dining');
  assert.equal(classifyNote('午餐后去雷峰塔'), null);
  assert.equal(classifyNote('乘船游三潭印月'), null);
});

test('识别已写明的站点与酒店，不把泛称当已预订', () => {
  const trip = parseItinerary(SAMPLE, { now: 1 });
  assert.deepEqual(trip.provided.stations.map((item) => item.name), ['上海虹桥站', '杭州东站']);
  assert.deepEqual(trip.provided.hotels.map((item) => item.name), ['杭州西湖国宾馆']);
  const vague = parseDraft('北京\n上午：故宫\n下午：坐地铁去天坛，住附近');
  assert.deepEqual(vague.provided.stations, []);
  assert.deepEqual(vague.provided.hotels, []);
});

test('空文本、超长文本、无活动、超多天和超长输入有明确错误', () => {
  assert.throws(() => parseItinerary('   '), (error) => error.code === 'EMPTY_TEXT');
  assert.throws(() => parseItinerary('第一天\n上午：午餐\n晚上：住宿：酒店'), (error) => error.code === 'NO_ACTIVITY');
  assert.throws(() => parseItinerary('a'.repeat(20001)), (error) => error.code === 'TEXT_TOO_LONG');
  const days = Array.from({ length: 31 }, (_, i) => `Day ${i + 1}\n上午：故宫`).join('\n');
  assert.throws(() => parseItinerary(days), (error) => error.code === 'TOO_MANY_DAYS');
});

test('解析结果符合持久化结构', () => {
  const { isValidTrip } = require('../miniprogram/core/model');
  const trip = parseItinerary(SAMPLE, { now: 5 });
  assert.equal(isValidTrip(trip), true);
  assert.equal(isValidTrip({ ...trip, days: [] }), false);
  assert.equal(isValidTrip(null), false);
});
