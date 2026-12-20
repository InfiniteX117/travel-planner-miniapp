const { LIMITS, cloneTrip } = require('./model');

function findDay(trip, dayId) {
  if (!trip || !Array.isArray(trip.days)) return null;
  return trip.days.find((day) => day.id === dayId) || null;
}

function findPeriod(day, periodKey) {
  if (!day || !Array.isArray(day.periods)) return null;
  return day.periods.find((period) => period.key === periodKey) || null;
}

function findActivity(trip, ref) {
  if (!ref) return null;
  const day = findDay(trip, ref.dayId);
  const period = findPeriod(day, ref.periodKey);
  if (!day || !period) return null;
  const activity = period.activities.find((item) => item.id === ref.activityId);
  if (!activity) return null;
  return { day, period, activity };
}

/**
 * 勾选 / 取消勾选一个活动，返回新的 Trip，不修改传入对象。
 * 完成时间用于保留“何时点下完成”，取消时清空。
 */
function setActivityDone(trip, ref, done, now) {
  const found = findActivity(trip, ref);
  if (!found) return { trip, changed: false };
  const next = cloneTrip(trip);
  const target = findActivity(next, ref).activity;
  const timestamp = typeof now === 'number' ? now : Date.now();
  const nextDone = Boolean(done);
  target.done = nextDone;
  target.doneAt = nextDone ? timestamp : null;
  next.updatedAt = timestamp;
  return { trip: next, changed: true };
}

function toggleActivity(trip, ref, now) {
  const found = findActivity(trip, ref);
  if (!found) return { trip, changed: false };
  return setActivityDone(trip, ref, !found.activity.done, now);
}

function getDayProgress(day) {
  let done = 0;
  let total = 0;
  if (day && Array.isArray(day.periods)) {
    day.periods.forEach((period) => {
      period.activities.forEach((activity) => {
        total += 1;
        if (activity.done) done += 1;
      });
    });
  }
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

function getProgress(trip) {
  let done = 0;
  let total = 0;
  const days = {};
  if (trip && Array.isArray(trip.days)) {
    trip.days.forEach((day) => {
      const dayProgress = getDayProgress(day);
      days[day.id] = dayProgress;
      done += dayProgress.done;
      total += dayProgress.total;
    });
  }
  return {
    done,
    total,
    percent: total ? Math.round((done / total) * 100) : 0,
    days
  };
}

function setDayCityOverride(trip, dayId, cityId, now) {
  if (!trip || !Array.isArray(trip.days)) return { trip, changed: false };
  const day = findDay(trip, dayId);
  if (!day) return { trip, changed: false };
  const next = cloneTrip(trip);
  if (!next.cityOverrides || typeof next.cityOverrides !== 'object') next.cityOverrides = {};
  const value = typeof cityId === 'string' ? cityId : '';
  if ((next.cityOverrides[dayId] || '') === value) return { trip, changed: false };
  if (value) next.cityOverrides[dayId] = value;
  else delete next.cityOverrides[dayId];
  next.updatedAt = typeof now === 'number' ? now : Date.now();
  return { trip: next, changed: true };
}

function updateTripTitle(trip, title, now) {
  const cleaned = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!cleaned) return { trip, changed: false };
  if (cleaned === trip.title) return { trip, changed: false };
  const next = cloneTrip(trip);
  next.title = cleaned;
  next.updatedAt = typeof now === 'number' ? now : Date.now();
  return { trip: next, changed: true };
}

module.exports = {
  LIMITS,
  findDay,
  findPeriod,
  findActivity,
  setActivityDone,
  toggleActivity,
  getDayProgress,
  getProgress,
  setDayCityOverride,
  updateTripTitle
};

