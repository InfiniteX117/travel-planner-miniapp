const test = require('node:test');
const assert = require('node:assert/strict');
const { parseItinerary } = require('../miniprogram/core/parser');

// 用户反馈的小红书笔记：表情符号紧贴日标题、时段及正文，一天从中午开始。
const EMOJI_POST = `两天路线（准确说是一天半）
🗺️Day1
📍中午抵达：大运河博物馆
来之前看网上褒贬不一，实测下来还是值得来一趟的，是逛过最大、也很有特色巧思的一座博物馆，还🆓免费（更适合4+以上的娃来，如果太小也可以跟着我们的路线只逛精华的几个馆）
1号馆
（整体介绍，人不多可以绕一圈，人多就别挤了，娃看不懂也看不到）
3号馆（⭐⭐最推荐！）
（图3、4，娃周一去幼儿园逢人就说，从来没见过博物馆里下暴雨⛈的，很新奇的体验。博物馆里打造出的一条古街，虽然有人说商业化，但带娃的话我觉得增加体验感蛮好的，博物馆也不该只有一种样子）
6号馆
（图5，介绍湿地动物，娃可以看看昆虫🐞鱼类）
8号馆
（图6，360度环绕投影屏幕，逛累了可以去席地而坐，娃能聚精会神看好几遍，大人可以抽空歇脚）
楼顶花园
（图7，这个季节建议四点多上去走走吹吹风，夕阳下的塔和大运河里的倒影真的绝美）

📍晚上闲逛：彩衣街、东关街
从我们住的酒店🏨出发很近，扬州这几条街都是连着的，适合散步（如果买文创可以多逛几家店别急着下手，价格悬殊挺大）
🍽晚饭吃的“蒋家桥饺面”，图11，青椒肉丝拌面还不错，汤包和煎饺皮太厚了，不过整体价格便宜，适合简单吃吃，不出错。

🗺️Day2
📍上午：半日赏秋citywalk路线（可以移步主页看另一篇，附详细路线）
🍚午饭：怡园饭店（四望亭店）
不太推荐，性价比一般口味也一般，虽然韭香鳝丝还可以
📍下午：扬州茱萸湾动物园（图15-18）
🎫门票60/人，里面的海狮表演、马戏表演还要另外收费。就是普普通通一个动物园，有一些小巧思和设计。
天天吐槽合肥野生动物园，出来看看觉得合野真不错，下次还来。`;

function period(day, key) {
  return day.periods.find((item) => item.key === key);
}

function titles(day, key) {
  return period(day, key).activities.map((item) => item.title);
}

test('表情紧贴日标题时仍按天分组，从中午开始的行程不会把次日并到第一天', () => {
  const trip = parseItinerary(EMOJI_POST, { now: 1 });
  assert.equal(trip.days.length, 2);
  assert.deepEqual(trip.days.map((day) => day.label), ['Day1', 'Day2']);
  assert.deepEqual(titles(trip.days[0], 'morning'), []);
  assert.deepEqual(titles(trip.days[1], 'morning'), ['半日赏秋citywalk路线']);
  assert.deepEqual(titles(trip.days[1], 'afternoon'), ['扬州茱萸湾动物园']);
  assert.equal(trip.warnings.length, 0);
});

test('表情前缀不遮挡抵达、闲逛、用餐和门票信息，攻略描述归入对应模块', () => {
  const trip = parseItinerary(EMOJI_POST, { now: 1 });
  const first = trip.days[0];
  const second = trip.days[1];
  assert.deepEqual(titles(first, 'afternoon'), ['大运河博物馆', '1号馆', '3号馆', '6号馆', '8号馆', '楼顶花园']);
  assert.deepEqual(titles(first, 'evening'), ['彩衣街', '东关街']);

  const afternoon = period(first, 'afternoon').activities;
  assert.match(afternoon[0].detail, /值得来一趟/);
  assert.match(afternoon[0].detail, /免费/);
  assert.match(afternoon[1].detail, /整体介绍/);
  assert.match(afternoon[2].detail, /最推荐/);
  assert.match(afternoon[3].detail, /湿地动物/);
  assert.match(afternoon[4].detail, /360度/);
  assert.match(afternoon[5].detail, /夕阳/);
  assert.equal(period(first, 'afternoon').notes.length, 0);
  assert.match(period(first, 'evening').activities[1].detail, /适合散步/);
  assert.equal(period(first, 'evening').notes[0].kind, 'dining');
  assert.match(period(first, 'evening').notes[0].text, /蒋家桥饺面/);

  const lunch = period(second, 'morning').notes[0];
  assert.equal(lunch.kind, 'dining');
  assert.match(lunch.text, /怡园饭店/);
  assert.match(lunch.text, /不太推荐/);
  const ticket = period(second, 'afternoon').notes[0];
  assert.equal(ticket.kind, 'advice');
  assert.match(ticket.text, /门票60/);
});

test('带标记符号的短行仍可识别为新的可勾选景点', () => {
  const trip = parseItinerary('杭州\n✅上午：西湖\n📍下午：灵隐寺\n🌙晚上：河坊街', { now: 1 });
  assert.deepEqual(trip.days[0].periods.map((item) => item.activities.map((activity) => activity.title)), [
    ['西湖'],
    ['灵隐寺'],
    ['河坊街']
  ]);
});
