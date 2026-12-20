const { isValidTrip } = require('./lib/core/model');
const { recommendForDay } = require('./lib/core/recommend');

function handle(event) {
  const input = event || {};
  const trip = input.trip;
  if (!isValidTrip(trip)) return { ok: false, code: 'INVALID_TRIP', error: '行程数据无效，无法生成推荐' };
  const day = trip.days.find((item) => item.id === input.dayId);
  if (!day) return { ok: false, code: 'DAY_NOT_FOUND', error: '没有找到这一天的行程' };
  return { ok: true, recommendation: recommendForDay(trip, day) };
}

exports.main = async (event) => handle(event);
exports.handle = handle;

