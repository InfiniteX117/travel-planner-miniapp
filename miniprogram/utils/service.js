const config = require('../config');
const { parseItinerary } = require('../core/parser');
const { isValidTrip } = require('../core/model');
const { recommendForDay } = require('../core/recommend');

function cloudReady() {
  const app = typeof getApp === 'function' ? getApp() : null;
  return Boolean(config.cloudEnv && typeof wx !== 'undefined' && wx.cloud && app && app.globalData && app.globalData.cloudReady);
}

function localParse(text) {
  return { trip: parseItinerary(text), engine: 'local', fallbackReason: '' };
}

function fallback(text, reason) {
  const result = localParse(text);
  result.fallbackReason = reason;
  return result;
}

/**
 * 导入文本。在线增强默认关闭；没有云环境、网络失败或模型不可用时
 * 都回退到本地规则，不阻塞导入。
 */
async function parseText(text, options) {
  const opts = options || {};
  const settings = opts.settings || {};
  if (typeof text !== 'string' || !text.trim()) {
    const error = new Error('请先粘贴或输入你的文字行程');
    error.code = 'EMPTY_TEXT';
    throw error;
  }
  if (text.length > 20000) {
    const error = new Error('行程文字超过 20000 字，请精简后再导入');
    error.code = 'TEXT_TOO_LONG';
    throw error;
  }
  if (!settings.onlineParsing) return localParse(text);
  if (!cloudReady()) {
    return fallback(text, '尚未配置微信云开发环境，已使用本地规则完成识别。');
  }
  try {
    const response = await wx.cloud.callFunction({
      name: 'parse-itinerary',
      data: { text, preferAI: true }
    });
    const result = response && response.result;
    if (result && result.ok && result.trip && isValidTrip(result.trip)) {
      return {
        trip: result.trip,
        engine: result.engine === 'online' ? 'online' : 'local',
        fallbackReason: result.fallbackReason || ''
      };
    }
    // 云函数明确拒绝的输入（如没有识别到活动）直接反馈，不静默改写。
    if (result && result.ok === false && result.code) {
      const error = new Error(result.message || result.error || '没有识别到可用的行程');
      error.code = result.code;
      error.isTripInputError = true;
      throw error;
    }
    return fallback(text, '在线识别返回异常，已使用本地规则完成。');
  } catch (error) {
    // 只有云函数明确返回的行程内容错误才提示用户；网络、权限、云函数未部署等异常一律本地回退。
    if (error && error.isTripInputError) throw error;
    return fallback(text, '在线识别暂时不可用，已使用本地规则完成。');
  }
}

function recommend(trip, dayId) {
  const day = ((trip && trip.days) || []).find((item) => item.id === dayId);
  if (!day) return null;
  return recommendForDay(trip, day);
}

module.exports = {
  cloudReady,
  parseText,
  recommend
};
