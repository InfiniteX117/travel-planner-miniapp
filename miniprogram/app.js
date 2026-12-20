const config = require('./config');
const { createWxStorage, createTripStore } = require('./core/store');

App({
  onLaunch() {
    this.globalData.config = config;
    this.globalData.cloudReady = false;
    if (config.cloudEnv && typeof wx !== 'undefined' && wx.cloud) {
      try {
        wx.cloud.init({ env: config.cloudEnv, traceUser: false });
        this.globalData.cloudReady = true;
      } catch (error) {
        this.globalData.cloudReady = false;
      }
    }
    this.globalData.store = createTripStore(createWxStorage());
  },
  globalData: {
    store: null,
    config: null,
    cloudReady: false
  }
});
