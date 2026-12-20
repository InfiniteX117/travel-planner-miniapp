const { isValidTrip, normalizeSettings } = require('./model');

const KEYS = {
  trip: 'shi_cheng_trip_v1',
  settings: 'shi_cheng_settings_v1'
};

function describeError(error, fallback) {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  return error.message || error.errMsg || fallback;
}

function createTripStore(storage) {
  if (!storage || typeof storage.get !== 'function' || typeof storage.set !== 'function') {
    throw new Error('createTripStore 需要一个存储适配器');
  }

  function loadTrip() {
    try {
      const value = storage.get(KEYS.trip);
      if (value === undefined || value === null || value === '') return { trip: null, error: null };
      if (!isValidTrip(value)) {
        return { trip: null, error: '已保存的行程数据无法读取，可能已损坏。请重新导入文字规划。' };
      }
      return { trip: value, error: null };
    } catch (error) {
      return { trip: null, error: '读取本地行程失败：' + describeError(error, '存储不可用') };
    }
  }

  function saveTrip(trip) {
    if (!isValidTrip(trip)) return { ok: false, error: '行程数据不完整，未保存。' };
    try {
      storage.set(KEYS.trip, trip);
      return { ok: true, error: null };
    } catch (error) {
      return { ok: false, error: '保存到本机失败：' + describeError(error, '存储空间可能已满') };
    }
  }

  function clearTrip() {
    try {
      if (typeof storage.remove === 'function') storage.remove(KEYS.trip);
      else storage.set(KEYS.trip, '');
      return { ok: true, error: null };
    } catch (error) {
      return { ok: false, error: '清除本地行程失败：' + describeError(error, '存储不可用') };
    }
  }

  function loadSettings() {
    try {
      const value = storage.get(KEYS.settings);
      return { settings: normalizeSettings(value), error: null };
    } catch (error) {
      return { settings: normalizeSettings(null), error: '读取设置失败：' + describeError(error, '存储不可用') };
    }
  }

  function saveSettings(settings) {
    try {
      storage.set(KEYS.settings, normalizeSettings(settings));
      return { ok: true, error: null };
    } catch (error) {
      return { ok: false, error: '保存设置失败：' + describeError(error, '存储不可用') };
    }
  }

  return { loadTrip, saveTrip, clearTrip, loadSettings, saveSettings };
}

function createWxStorage() {
  return {
    get(key) {
      return wx.getStorageSync(key);
    },
    set(key, value) {
      wx.setStorageSync(key, value);
    },
    remove(key) {
      wx.removeStorageSync(key);
    }
  };
}

module.exports = {
  KEYS,
  createTripStore,
  createWxStorage
};

