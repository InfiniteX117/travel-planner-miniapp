const NOTE_KINDS = {
  dining: { label: '餐饮', icon: '餐' },
  lodging: { label: '住宿', icon: '宿' },
  transport: { label: '交通', icon: '行' },
  advice: { label: '贴士', icon: '贴' }
};

function formatDuration(minutes) {
  const value = Number(minutes);
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value < 60) return '约 ' + value + ' 分钟';
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return '约 ' + hours + ' 小时' + (rest ? ' ' + rest + ' 分钟' : '');
}

function noteView(note) {
  const style = NOTE_KINDS[note.kind] || { label: '备注', icon: '记' };
  return Object.assign({}, note, {
    kindLabel: style.label,
    kindIcon: style.icon
  });
}

// 为 WXML 准备只读展示字段，不修改持久化数据。
function buildDayView(day) {
  if (!day) return null;
  return Object.assign({}, day, {
    periods: (day.periods || []).map((period) => Object.assign({}, period, {
      activities: (period.activities || []).map((activity) => Object.assign({}, activity, {
        durationText: formatDuration(activity.durationMinutes)
      })),
      notes: (period.notes || []).map(noteView)
    }))
  });
}

function buildDaysView(trip) {
  return ((trip && trip.days) || []).map((day, index) => Object.assign(buildDayView(day), {
    displayIndex: index + 1,
    displayNo: index + 1 < 10 ? '0' + (index + 1) : String(index + 1),
    tabLabel: '第 ' + (index + 1) + ' 天'
  }));
}

function countActivities(trip) {
  let count = 0;
  ((trip && trip.days) || []).forEach((day) => {
    (day.periods || []).forEach((period) => {
      count += (period.activities || []).length;
    });
  });
  return count;
}

function engineLabel(engine) {
  return engine === 'online' ? 'AI 辅助识别' : '本地规则识别';
}

module.exports = {
  NOTE_KINDS,
  formatDuration,
  noteView,
  buildDayView,
  buildDaysView,
  countActivities,
  engineLabel
};
