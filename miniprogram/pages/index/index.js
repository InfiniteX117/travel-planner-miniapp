const examples = require('../../data/examples');
const { parseText } = require('../../utils/service');
const { buildDaysView, countActivities, engineLabel } = require('../../utils/format');
const { getProgress } = require('../../core/trip');

const app = getApp();

Page({
  data: {
    text: '',
    placeholder: '把攻略、聊天记录或行程草稿直接粘贴进来。\n例如：第一天 上午 9:00 西湖；下午 灵隐寺……',
    maxLength: 20000,
    examples: examples.map((item) => ({ id: item.id, label: item.label, hint: item.hint })),
    existing: null,
    existingSummary: '',
    existingPercent: 0,
    phase: 'input',
    isParsing: false,
    isSaving: false,
    onlineEnabled: false,
    previewTrip: null,
    previewDays: [],
    previewSummary: '',
    previewEngine: '',
    previewWarnings: []
  },

  onShow() {
    const store = app.globalData.store;
    const settings = store.loadSettings().settings;
    const loaded = store.loadTrip();
    const existing = loaded.trip || null;
    let existingSummary = '';
    let existingPercent = 0;
    if (existing) {
      const progress = getProgress(existing);
      existingSummary = existing.days.length + ' 天 · 已完成 ' + progress.done + ' / ' + progress.total;
      existingPercent = progress.percent;
    }
    this.setData({
      existing,
      existingSummary,
      existingPercent,
      onlineEnabled: Boolean(settings.onlineParsing)
    });
  },

  onTextInput(event) {
    this.setData({ text: event.detail.value });
  },

  onUseExample(event) {
    const example = examples.find((item) => item.id === event.currentTarget.dataset.id);
    if (example) this.setData({ text: example.text });
  },

  async onPaste() {
    try {
      const result = await new Promise((resolve, reject) => {
        wx.getClipboardData({ success: resolve, fail: reject });
      });
      const value = result && result.data ? String(result.data) : '';
      if (!value.trim()) {
        wx.showToast({ title: '剪贴板里还没有文字', icon: 'none' });
        return;
      }
      this.setData({ text: value.slice(0, this.data.maxLength) });
      wx.showToast({ title: '已粘贴到输入框', icon: 'none' });
    } catch (error) {
      wx.showToast({ title: '无法读取剪贴板，请长按输入框粘贴', icon: 'none' });
    }
  },

  onClearText() {
    this.setData({ text: '' });
  },

  async onRecognize() {
    if (this.data.isParsing) return;
    const text = this.data.text;
    if (!text.trim()) {
      wx.showToast({ title: '先写下或粘贴一段行程吧', icon: 'none' });
      return;
    }
    const settings = app.globalData.store.loadSettings().settings;
    this.setData({ isParsing: true, onlineEnabled: Boolean(settings.onlineParsing) });
    try {
      const result = await parseText(text, { settings });
      const days = buildDaysView(result.trip);
      const total = countActivities(result.trip);
      this.setData({
        phase: 'preview',
        previewTrip: result.trip,
        previewDays: days,
        previewSummary: result.trip.days.length + ' 天 · ' + total + ' 个可勾选活动',
        previewEngine: engineLabel(result.engine),
        previewWarnings: result.trip.warnings || []
      });
      wx.pageScrollTo({ scrollTop: 0, duration: 0 });
      if (result.fallbackReason) {
        wx.showToast({ title: result.fallbackReason, icon: 'none', duration: 2800 });
      }
    } catch (error) {
      wx.showToast({
        title: error && error.message ? error.message : '没有读懂这段文字，换个写法试试',
        icon: 'none',
        duration: 2600
      });
    } finally {
      this.setData({ isParsing: false });
    }
  },

  onBackToEdit() {
    this.setData({ phase: 'input' });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },

  onConfirmTrip() {
    if (this.data.isSaving || !this.data.previewTrip) return;
    const existing = this.data.existing;
    if (!existing) {
      this.savePreview();
      return;
    }
    wx.showModal({
      title: '替换当前行程？',
      content: '将用新行程覆盖「' + existing.title + '」及已有的勾选进度，且无法恢复。',
      confirmText: '替换',
      confirmColor: '#B4553C',
      success: (result) => {
        if (result.confirm) this.savePreview();
      }
    });
  },

  savePreview() {
    if (this.data.isSaving) return;
    this.setData({ isSaving: true });
    const result = app.globalData.store.saveTrip(this.data.previewTrip);
    this.setData({ isSaving: false });
    if (!result.ok) {
      wx.showToast({ title: result.error || '保存失败，请稍后再试', icon: 'none', duration: 2600 });
      return;
    }
    this.setData({
      phase: 'input',
      text: '',
      existing: this.data.previewTrip,
      previewTrip: null,
      previewDays: []
    });
    wx.showToast({ title: '行程已生成', icon: 'success', duration: 700 });
    setTimeout(() => {
      wx.switchTab({ url: '/pages/itinerary/itinerary' });
    }, 350);
  },

  onOpenTrip() {
    wx.switchTab({ url: '/pages/itinerary/itinerary' });
  },

  onShareAppMessage() {
    return {
      title: '拾程｜把一段文字，走成一段旅程',
      path: '/pages/index/index'
    };
  },

  onShareTimeline() {
    return { title: '拾程｜把一段文字，走成一段旅程' };
  }
});
