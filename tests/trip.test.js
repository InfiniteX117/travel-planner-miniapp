const test = require('node:test');
const assert = require('node:assert/strict');
const { parseItinerary } = require('../miniprogram/core/parser');
const {
  findActivity,
  setActivityDone,
  toggleActivity,
  getDayProgress,
  getProgress,
  setDayCityOverride,
  updateTripTitle
} = require('../miniprogram/core/trip');

function sample() {
  return parseItinerary('杭州\n第一天\n上午：西湖、灵隐寺\n下午：河坊街\n第二天\n上午：西溪湿地', { now: 1000 });
}

function refOf(trip, dayIndex, periodKey, activityIndex) {
  const day = trip.days[dayIndex];
  const period = day.periods.find((item) => item.key === periodKey);
  return { dayId: day.id, periodKey, activityId: period.activities[activityIndex].id };
}

test('勾选只修改目标景点，保留原对象且可取消完成并清空完成时间', () => {
  const trip = sample();
  const ref = refOf(trip, 0, 'morning', 0);
  const snapshot = JSON.stringify(trip);
  const checked = toggleActivity(trip, ref, 2000);
  assert.equal(checked.changed, true);
  assert.equal(JSON.stringify(trip), snapshot);
  assert.equal(findActivity(checked.trip, ref).activity.done, true);
  assert.equal(findActivity(checked.trip, ref).activity.doneAt, 2000);
  const other = refOf(checked.trip, 0, 'morning', 1);
  assert.equal(findActivity(checked.trip, other).activity.done, false);
  assert.equal(findActivity(checked.trip, other).activity.doneAt, null);
  const unchecked = toggleActivity(checked.trip, ref, 3000);
  assert.equal(findActivity(unchecked.trip, ref).activity.done, false);
  assert.equal(findActivity(unchecked.trip, ref).activity.doneAt, null);
  assert.equal(unchecked.trip.updatedAt, 3000);
});

test('重复标题的不同天、不同时段不会串勾选', () => {
  const trip = parseItinerary('杭州\n第一天\n上午：断桥\n下午：断桥\n第二天\n上午：断桥', { now: 1 });
  const first = refOf(trip, 0, 'morning', 0);
  const second = refOf(trip, 0, 'afternoon', 0);
  const third = refOf(trip, 1, 'morning', 0);
  assert.notEqual(first.activityId, second.activityId);
  const next = setActivityDone(trip, second, true, 50).trip;
  assert.equal(findActivity(next, first).activity.done, false);
  assert.equal(findActivity(next, second).activity.done, true);
  assert.equal(findActivity(next, third).activity.done, false);
});

test('无效引用不产生修改', () => {
  const trip = sample();
  for (const ref of [
    null,
    { dayId: 'missing', periodKey: 'morning', activityId: 'x' },
    { dayId: trip.days[0].id, periodKey: 'noon', activityId: 'x' },
    { dayId: trip.days[0].id, periodKey: 'morning', activityId: 'missing' }
  ]) {
    const result = toggleActivity(trip, ref, 5);
    assert.equal(result.changed, false);
    assert.equal(result.trip, trip);
  }
});

test('日进度和总进度随勾选实时计算', () => {
  const trip = sample();
  assert.deepEqual(getDayProgress(trip.days[0]), { done: 0, total: 3, percent: 0 });
  const one = setActivityDone(trip, refOf(trip, 0, 'morning', 0), true, 10).trip;
  const two = setActivityDone(one, refOf(one, 1, 'morning', 0), true, 20).trip;
  const progress = getProgress(two);
  assert.deepEqual(progress.days[two.days[0].id], { done: 1, total: 3, percent: 33 });
  assert.deepEqual(progress.days[two.days[1].id], { done: 1, total: 1, percent: 100 });
  assert.equal(progress.done, 2);
  assert.equal(progress.total, 4);
  assert.equal(progress.percent, 50);
});

test('按天覆盖推荐城市并可恢复自动，更新行程标题', () => {
  const trip = sample();
  const dayId = trip.days[0].id;
  const set = setDayCityOverride(trip, dayId, 'suzhou', 77);
  assert.equal(set.changed, true);
  assert.equal(set.trip.cityOverrides[dayId], 'suzhou');
  assert.equal(trip.cityOverrides[dayId], undefined);
  assert.equal(set.trip.updatedAt, 77);
  assert.equal(setDayCityOverride(set.trip, dayId, 'suzhou', 78).changed, false);
  const cleared = setDayCityOverride(set.trip, dayId, '', 79);
  assert.equal(cleared.trip.cityOverrides[dayId], undefined);
  assert.equal(setDayCityOverride(trip, 'missing', 'suzhou', 1).changed, false);
  const renamed = updateTripTitle(trip, '  杭州  周末  ', 88);
  assert.equal(renamed.trip.title, '杭州 周末');
  assert.equal(updateTripTitle(trip, '   ', 90).changed, false);
  assert.equal(trip.title, '杭州');
});

