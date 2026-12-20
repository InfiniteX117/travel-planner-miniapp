const app = getApp();
const { toggleActivity, getProgress, setDayCityOverride } = require('../../core/trip');
const { listCities, recommendForDay } = require('../../core/recommend');
const { buildDaysView } = require('../../utils/format');

const EMPTY_PROGRESS = { done: 0, total: 0, percent: 0 };
const SOURCE_LABELS = {
  override: '手动选择',
  'day-hint': '按当天行程识别',
  'day-content': '按当天行程识别',
  'trip-hint': '按整段行程识别'
};

Page({
  data: {
    loaded: false,
    hasTrip: false,
    trip: null,
    dayTabs: [],
    activeDayIndex: 0,
    activeDay: null,
    progress: EMPTY_PROGRESS,
    progressLabel: '',
    dayProgress: EMPTY_PROGRESS,
    dayComplete: false,
    overallComplete: false,
    recommendation: null,
    cityOptions: [],
    cityPickerIndex: 0,
    selectedCityName: '选择城市',
    citySourceLabel: '',
    catalogVersion: ''
  },

  onShow() {
    const store = app.globalData.store;
    const loaded = store.loadTrip();
    if (loaded.error) {
      this.setData({ loaded: true, hasTrip: false });
      wx.showToast({ title: loaded.error, icon: 'none', duration: 2600 });
      return;
    }
    if (!loaded.trip) {
      this.fullDays = [];
      this.setData({
        loaded: true,
        hasTrip: false,
        trip: null,
        dayTabs: [],
        activeDay: null,
        recommendation: null
      });
      return;
    }
    let index = 0;
    if (this.data.trip) {
      const previousId = this.data.trip.id;
      const previousDay = this.data.activeDay && this.data.activeDay.id;
      if (previousId === loaded.trip.id && previousDay) {
        const found = loaded.trip.days.findIndex((day) => day.id === previousDay);
        if (found >= 0) index = found;
      }
    }
    this.applyTrip(loaded.trip, index);
  },

  applyTrip(trip, requestedIndex) {
    const fullDays = buildDaysView(trip);
    this.fullDays = fullDays;
    const maxIndex = Math.max(0, fullDays.length - 1);
    const activeDayIndex = Math.min(Math.max(0, Number(requestedIndex) || 0), maxIndex);
    const activeDay = fullDays[activeDayIndex];
    if (!activeDay) return;
    const progress = getProgress(trip);
    const dayProgress = progress.days[activeDay.id] || EMPTY_PROGRESS;
    const fullDay = trip.days[activeDayIndex];
    const recommendation = recommendForDay(trip, fullDay);
    const stationItems = (recommendation.stations.items || []).map((item, index) => Object.assign({}, item, { order: index + 1 }));
    const hotelItems = (recommendation.hotels.items || []).map((item, index) => Object.assign({}, item, { order: index + 1 }));
    const decoratedRecommendation = Object.assign({}, recommendation, {
      stations: Object.assign({}, recommendation.stations, { items: stationItems }),
      hotels: Object.assign({}, recommendation.hotels, { items: hotelItems })
    });
    const cities = listCities();
    const cityOptions = [{ id: '', name: '自动判断（按行程）' }].concat(cities);
    const overrideId = trip.cityOverrides && trip.cityOverrides[activeDay.id];
    const overrideIndex = overrideId ? cities.findIndex((city) => city.id === overrideId) : -1;
    const dayTabs = fullDays.map((day) => {
      const itemProgress = progress.days[day.id] || EMPTY_PROGRESS;
      return {
        id: day.id,
        displayNo: day.displayNo,
        tabLabel: day.tabLabel,
        subtitle: day.subtitle || day.label,
        done: itemProgress.done,
        total: itemProgress.total,
        percent: itemProgress.percent,
        complete: itemProgress.total > 0 && itemProgress.done === itemProgress.total
      };
    });
    this.setData({
      loaded: true,
      hasTrip: true,
      trip,
      dayTabs,
      activeDayIndex,
      activeDay,
      progress,
      progressLabel: progress.total ? '已完成 ' + progress.done + ' / ' + progress.total : '还没有可勾选的活动',
      dayProgress,
      dayComplete: dayProgress.total > 0 && dayProgress.done === dayProgress.total,
      overallComplete: progress.total > 0 && progress.done === progress.total,
      recommendation: decoratedRecommendation,
      cityOptions,
      cityPickerIndex: overrideIndex >= 0 ? overrideIndex + 1 : 0,
      selectedCityName: recommendation.cityName || '选择城市',
      citySourceLabel: SOURCE_LABELS[recommendation.citySource] || '等待你选择城市',
      catalogVersion: recommendation.catalogVersion || ''
    });
  },

  onSelectDay(event) {
    const index = Number(event.currentTarget.dataset.index);
    if (!Number.isFinite(index) || index === this.data.activeDayIndex || !this.fullDays[index]) return;
    this.applyTrip(this.data.trip, index);
  },

  onToggleActivity(event) {
    const dataset = event.currentTarget.dataset;
    const current = this.data.trip;
    if (!current) return;
    const dayId = dataset.dayId;
    const periodKey = dataset.periodKey;
    const activityId = dataset.activityId;
    const fullDay = current.days.find((day) => day.id === dayId);
    let target = null;
    if (fullDay) {
      fullDay.periods.forEach((period) => {
        if (period.key === periodKey) {
          target = period.activities.find((activity) => activity.id === activityId) || null;
        }
      });
    }
    if (!target) return;
    const nextDone = !target.done;
    const result = toggleActivity(current, { dayId, periodKey, activityId }, Date.now());
    if (!result.changed) return;
    const saved = app.globalData.store.saveTrip(result.trip);
    if (!saved.ok) {
      wx.showToast({ title: saved.error || '这次勾选没能保存，请重试', icon: 'none', duration: 2400 });
      return;
    }
    try {
      wx.vibrateShort({ type: 'light' });
    } catch (error) {
      // 不支持震动的设备直接忽略。
    }
    const previousProgress = this.data.dayProgress;
    this.applyTrip(result.trip, this.data.activeDayIndex);
    if (nextDone) {
      const nextProgress = getProgress(result.trip);
      const nextDay = nextProgress.days[dayId] || EMPTY_PROGRESS;
      if (nextDay.total > 0 && nextDay.done === nextDay.total && previousProgress.done !== previousProgress.total) {
        wx.showToast({ title: '这一天的安排全部完成', icon: 'none', duration: 1700 });
      } else if (nextProgress.total > 0 && nextProgress.done === nextProgress.total) {
        wx.showToast({ title: '整段行程全部完成，辛苦了', icon: 'none', duration: 1800 });
      }
    }
  },

  onCityChange(event) {
    const index = Number(event.detail.value);
    const chosen = this.data.cityOptions[index];
    if (!chosen || !this.data.activeDay || !this.data.trip) return;
    const result = setDayCityOverride(this.data.trip, this.data.activeDay.id, chosen.id, Date.now());
    if (!result.changed) return;
    const saved = app.globalData.store.saveTrip(result.trip);
    if (!saved.ok) {
      wx.showToast({ title: saved.error || '城市选择没能保存，请重试', icon: 'none', duration: 2400 });
      return;
    }
    this.applyTrip(result.trip, this.data.activeDayIndex);
    wx.showToast({ title: chosen.id ? '已切换为' + chosen.name : '已恢复按行程自动识别', icon: 'none', duration: 1500 });
  },

  onGoImport() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onNewTrip() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onShareAppMessage() {
    return {
      title: '拾程｜把一段文字，走成一段旅程',
      path: '/pages/index/index'
    };
  }
});
