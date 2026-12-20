const app = getApp();
const config = require('../../config');
const { CATALOG_VERSION, CITIES } = require('../../data/catalog');
const { getProgress } = require('../../core/trip');

Page({
  data: {
    settings: { onlineParsing: false },
    cloudConfigured: false,
    cloudReady: false,
    hasTrip: false,
    tripTitle: '',
    tripSummary: '',
    catalogVersion: CATALOG_VERSION,
    cityCount: CITIES.length,
    version: config.version
  },

  onShow() {
    this.loadState();
  },

  loadState() {
    const store = app.globalData.store;
    const settingsResult = store.loadSettings();
    const tripResult = store.loadTrip();
    const trip = tripResult.trip;
    let tripSummary = '';
    if (trip) {
      const progress = getProgress(trip);
      tripSummary = trip.days.length + ' 天行程 · 已勾选 ' + progress.done + ' / ' + progress.total;
    }
    this.setData({
      settings: settingsResult.settings,
      cloudConfigured: Boolean(config.cloudEnv),
      cloudReady: Boolean(app.globalData.cloudReady),
      hasTrip: Boolean(trip),
      tripTitle: trip ? trip.title : '',
      tripSummary
    });
    if (tripResult.error) {
      wx.showToast({ title: tripResult.error, icon: 'none', duration: 2400 });
    }
  },

  onToggleAI(event) {
    const enabled = Boolean(event.detail.value);
    const previous = this.data.settings;
    const next = Object.assign({}, previous, { onlineParsing: enabled });
    const saved = app.globalData.store.saveSettings(next);
    if (!saved.ok) {
      wx.showToast({ title: saved.error || '设置没能保存，请重试', icon: 'none', duration: 2400 });
      this.setData({ settings: previous });
      return;
    }
    this.setData({ settings: next });
    if (enabled && !this.data.cloudConfigured) {
      wx.showModal({
        title: '已打开在线增强',
        content: '项目还没有配置微信云开发环境，导入时仍会自动使用本地规则。配置方法写在项目 README 的「可选：开启 AI 辅助识别」里。',
        showCancel: false,
        confirmText: '知道了'
      });
    } else if (enabled && !this.data.cloudReady) {
      wx.showToast({ title: '云环境尚未就绪，将自动回退本地规则', icon: 'none', duration: 2200 });
    }
  },

  onClearTrip() {
    if (!this.data.hasTrip) return;
    wx.showModal({
      title: '清空当前行程？',
      content: '「' + this.data.tripTitle + '」以及所有勾选进度会从本机移除，无法恢复。你的其他设置不会改变。',
      confirmText: '清空',
      confirmColor: '#B4553C',
      success: (result) => {
        if (!result.confirm) return;
        const cleared = app.globalData.store.clearTrip();
        if (!cleared.ok) {
          wx.showToast({ title: cleared.error || '清空失败，请重试', icon: 'none', duration: 2400 });
          return;
        }
        this.loadState();
        wx.showToast({ title: '行程已清空', icon: 'none' });
      }
    });
  },

  onShowAbout() {
    wx.showModal({
      title: '关于拾程',
      content: '拾程把文字攻略拆成可核对的每日行程，再放进上午、下午和晚上。勾选与行程数据保存在当前设备；推荐来自内置参考目录，不是实时数据。',
      showCancel: false,
      confirmText: '好的'
    });
  }
});
