const test = require('node:test');
const assert = require('node:assert/strict');
const { parseItinerary } = require('../miniprogram/core/parser');
const { recommendForDay } = require('../miniprogram/core/recommend');

const YANGZHOU_PROSE = `第1天上午乘高铁抵达扬州，先到三湾公园散步。这里生态湿地环境优美，适合休闲拍照，蚊虫较多，建议携带驱蚊用品。下午参观中国大运河博物馆，展馆免费但需预约，沉浸式展厅丰富，建议预留半天以上深度游览。随后前往扬州非遗珍宝馆，馆内汇聚玉雕、漆器、剪纸等精品馆藏及印刷博物馆分馆，展现“五馆合一”的工艺文化，室内参观时注意保护文物、勿触碰展品。

第2天上午游览瘦西湖，夏末初秋湖畔忽地笑与石蒜花开，黄白相映，可逛湖赏桥、探访清代古建，感受扬州古韵；花全株有毒切勿采摘，同时注意防晒补水。下午前往大明寺，千年古刹配翠竹繁花与灰瓦，含平山堂、鉴真纪念堂，雨中漫步随手拍如水墨画，建议备好雨具并防滑。随后到文汇阁，这里是清代皇家藏书楼之一，复建后入藏四库全书复制本，再现书阁合一胜景，古籍复制品珍贵，请勿触摸书籍。

第3天上午逛东关街，这是扬州著名历史老街，汇集众多老字号店铺与传统小吃，古色古香、氛围浓厚，雨天注意防滑，也可转至室内。下午视返程时间游览个园与南河下历史文化街区。个园以竹石取胜，四季假山设计精妙，复道回廊连接各景，展现清代盐商园林的高超技艺；南河下历史文化街区保留明清古街风貌和大量盐商宅院，石板路较滑，行走注意安全。最后根据车次时间，中午或下午乘高铁离开扬州。`;

function titles(day, key) {
  return day.periods.find((period) => period.key === key).activities.map((item) => item.title);
}

test('连续攻略：三天内联日头与描述段落分别归入正确的天和时段', () => {
  const trip = parseItinerary(YANGZHOU_PROSE, { now: 1 });
  assert.equal(trip.title, '扬州旅行计划');
  assert.equal(trip.days.length, 3);
  assert.deepEqual(trip.warnings, []);
  assert.deepEqual(trip.cityHints, ['yangzhou']);
  assert.deepEqual(trip.days.map((day) => titles(day, 'morning')), [
    ['三湾公园'],
    ['瘦西湖'],
    ['东关街']
  ]);
  assert.deepEqual(trip.days.map((day) => titles(day, 'afternoon')), [
    ['中国大运河博物馆', '扬州非遗珍宝馆'],
    ['大明寺', '文汇阁'],
    ['个园', '南河下历史文化街区']
  ]);
  trip.days.forEach((day) => assert.deepEqual(titles(day, 'evening'), []));
});

test('连续攻略：描述作为景点细节保留，不把提醒或“中午或下午”拆成景点', () => {
  const trip = parseItinerary(YANGZHOU_PROSE, { now: 1 });
  const first = trip.days[0];
  const morning = first.periods[0].activities[0];
  const afternoon = first.periods[1].activities;
  assert.match(morning.detail, /乘高铁抵达扬州/);
  assert.match(morning.detail, /适合休闲拍照/);
  assert.match(afternoon[1].detail, /玉雕、漆器、剪纸/);
  assert.match(trip.days[1].periods[0].activities[0].detail, /花全株有毒切勿采摘/);
  assert.match(trip.days[2].periods[1].activities[1].detail, /保留明清古街风貌/);
  const lastNotes = trip.days[2].periods[1].notes;
  assert.equal(lastNotes.some((note) => note.kind === 'transport' && /乘高铁离开扬州/.test(note.text)), true);
  const allTitles = trip.days.flatMap((day) => day.periods.flatMap((period) => period.activities.map((item) => item.title)));
  assert.equal(allTitles.length, 9);
  assert.equal(allTitles.some((title) => /这里生态|建议携带|黄白相映|雨天注意|或$/.test(title)), false);
});

test('连续攻略：保存后的扬州行程按当天片区推荐站点和酒店', () => {
  const trip = parseItinerary(YANGZHOU_PROSE, { now: 1 });
  const days = trip.days.map((day) => recommendForDay(trip, day));
  assert.deepEqual(days.map((rec) => rec.cityId), ['yangzhou', 'yangzhou', 'yangzhou']);
  assert.deepEqual(days[0].matchedAreas.map((area) => area.id), ['sanwan']);
  assert.deepEqual(days[1].matchedAreas.map((area) => area.id), ['shouxihu']);
  assert.deepEqual(days[2].matchedAreas.map((area) => area.id), ['dongguan']);
  days.forEach((rec) => {
    assert.deepEqual(rec.stations.items.map((item) => item.name), ['扬州东站']);
    assert.equal(rec.hotels.suppressed, false);
    assert.equal(rec.hotels.items.length, 3);
  });
  assert.equal(days[1].hotels.items[0].name, '扬州瘦西湖温泉度假村');
  assert.equal(days[2].hotels.items[0].name, '扬州东关街长乐客栈');
  assert.deepEqual(trip.provided, { stations: [], hotels: [] });
});
