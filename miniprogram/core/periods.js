const PERIOD_DEFS = Object.freeze([
  { key: 'morning', label: '上午', shortLabel: '早', hint: '从清晨到午间' },
  { key: 'afternoon', label: '下午', shortLabel: '午', hint: '从午后到傍晚' },
  { key: 'evening', label: '晚上', shortLabel: '晚', hint: '从入夜到休息' }
]);

const PERIOD_KEYS = PERIOD_DEFS.map((period) => period.key);

const PERIOD_LABELS = PERIOD_DEFS.reduce((result, period) => {
  result[period.key] = period.label;
  return result;
}, {});

function isPeriodKey(key) {
  return PERIOD_KEYS.indexOf(key) !== -1;
}

function periodLabel(key) {
  return PERIOD_LABELS[key] || key;
}

module.exports = {
  PERIOD_DEFS,
  PERIOD_KEYS,
  PERIOD_LABELS,
  isPeriodKey,
  periodLabel
};

