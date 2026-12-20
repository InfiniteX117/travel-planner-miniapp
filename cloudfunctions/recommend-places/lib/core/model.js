const { PERIOD_DEFS } = require('./periods');

const TRIP_VERSION = 1;
const LIMITS = Object.freeze({
  textLength: 20000,
  fileBytes: 256 * 1024,
  maxDays: 30,
  maxTitle: 120,
  maxDetail: 500,
  maxPeriodItems: 120
});

let idSequence = 0;

function makeId(prefix) {
  idSequence = (idSequence + 1) % 1679616;
  const random = Math.random().toString(36).slice(2, 7);
  return [
    prefix || 'id',
    Date.now().toString(36),
    idSequence.toString(36),
    random
  ].join('_');
}

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').trim();
  return typeof maxLength === 'number' ? cleaned.slice(0, maxLength) : cleaned;
}

function uniqueStrings(values, maxLength) {
  const seen = Object.create(null);
  const result = [];
  (Array.isArray(values) ? values : []).forEach((value) => {
    const cleaned = cleanText(value, maxLength);
    if (!cleaned || seen[cleaned]) return;
    seen[cleaned] = true;
    result.push(cleaned);
  });
  return result;
}

function normalizeDuration(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.min(10080, Math.round(number));
}

function emptyPeriods(prefix) {
  return PERIOD_DEFS.map((definition) => ({
    key: definition.key,
    label: definition.label,
    activities: [],
    notes: []
  }));
}

function normalizeProvided(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  function normalizeList(list) {
    const seen = Object.create(null);
    const result = [];
    (Array.isArray(list) ? list : []).forEach((entry) => {
      const item = typeof entry === 'string' ? { name: entry } : (entry || {});
      const name = cleanText(item.name, 80);
      if (!name || seen[name]) return;
      seen[name] = true;
      result.push({
        name,
        sourceLine: cleanText(item.sourceLine || item.source || '', 160)
      });
    });
    return result.slice(0, 20);
  }
  return {
    stations: normalizeList(source.stations),
    hotels: normalizeList(source.hotels)
  };
}

/**
 * Convert a parser or online-model draft into the single persisted Trip shape.
 * The function never keeps completion flags from untrusted input.
 */
function materializeTrip(raw, options) {
  const opts = options || {};
  const idFactory = typeof opts.idFactory === 'function' ? opts.idFactory : makeId;
  const now = typeof opts.now === 'number' ? opts.now : Date.now();
  const draft = raw && typeof raw === 'object' ? raw : {};
  const rawDays = Array.isArray(draft.days) ? draft.days : [];

  if (!rawDays.length) {
    const error = new Error('没有可用的行程内容');
    error.code = 'EMPTY_DRAFT';
    throw error;
  }
  if (rawDays.length > LIMITS.maxDays) {
    const error = new Error(`行程最多支持 ${LIMITS.maxDays} 天`);
    error.code = 'TOO_MANY_DAYS';
    throw error;
  }

  let activityCount = 0;
  const warnings = uniqueStrings(
    (Array.isArray(draft.warnings) ? draft.warnings : []).concat(opts.warnings || []),
    180
  );

  const days = rawDays.map((rawDay, dayIndex) => {
    const day = rawDay && typeof rawDay === 'object' ? rawDay : {};
    const rawPeriods = day.periods || {};
    const periodLookup = Object.create(null);

    if (Array.isArray(rawPeriods)) {
      rawPeriods.forEach((period) => {
        if (period && period.key) periodLookup[period.key] = period;
      });
    } else if (typeof rawPeriods === 'object') {
      Object.keys(rawPeriods).forEach((key) => {
        periodLookup[key] = rawPeriods[key] || {};
      });
    }

    const periods = PERIOD_DEFS.map((definition) => {
      const rawPeriod = periodLookup[definition.key] || {};
      const rawActivities = Array.isArray(rawPeriod.activities)
        ? rawPeriod.activities
        : (Array.isArray(rawPeriod.items) ? rawPeriod.items : []);
      const rawNotes = Array.isArray(rawPeriod.notes) ? rawPeriod.notes : [];

      const activities = [];
      rawActivities.slice(0, LIMITS.maxPeriodItems).forEach((rawActivity) => {
        const activity = typeof rawActivity === 'string'
          ? { title: rawActivity }
          : (rawActivity || {});
        const title = cleanText(activity.title || activity.name, LIMITS.maxTitle);
        if (!title) return;
        activities.push({
          id: idFactory('act'),
          title,
          detail: cleanText(activity.detail, LIMITS.maxDetail),
          timeText: cleanText(activity.timeText, 40),
          durationMinutes: normalizeDuration(activity.durationMinutes),
          done: false,
          doneAt: null,
          inferred: Boolean(activity.inferred)
        });
        activityCount += 1;
      });

      const notes = [];
      rawNotes.slice(0, LIMITS.maxPeriodItems).forEach((rawNote) => {
        const note = typeof rawNote === 'string' ? { text: rawNote } : (rawNote || {});
        const text = cleanText(note.text || note.title, 220);
        if (!text) return;
        notes.push({
          id: idFactory('note'),
          text,
          kind: cleanText(note.kind, 16) || 'advice',
          inferred: Boolean(note.inferred)
        });
      });

      if (rawActivities.length > LIMITS.maxPeriodItems) {
        warnings.push(`第 ${dayIndex + 1} 天${definition.label}的项目较多，已保留前 ${LIMITS.maxPeriodItems} 项，请拆分后重新导入。`);
      }

      return {
        key: definition.key,
        label: definition.label,
        activities,
        notes
      };
    });

    return {
      id: idFactory('day'),
      index: dayIndex,
      label: cleanText(day.label, 40) || `第 ${dayIndex + 1} 天`,
      dateText: cleanText(day.dateText, 40),
      subtitle: cleanText(day.subtitle, 60),
      cityHint: cleanText(day.cityHint, 40),
      periods
    };
  });

  if (activityCount === 0) {
    const error = new Error('没有识别到可游玩的景点或活动');
    error.code = 'NO_ACTIVITY';
    throw error;
  }

  return {
    version: TRIP_VERSION,
    id: idFactory('trip'),
    title: cleanText(draft.title, 60) || '我的旅行',
    sourceText: typeof opts.sourceText === 'string'
      ? opts.sourceText.replace(/\r\n?/g, '\n')
      : '',
    days,
    provided: normalizeProvided(draft.provided),
    cityHints: uniqueStrings(draft.cityHints, 30).slice(0, 8),
    cityOverrides: {},
    warnings: uniqueStrings(warnings, 180),
    engine: opts.engine === 'online' ? 'online' : 'local',
    createdAt: now,
    updatedAt: now
  };
}

function cloneTrip(trip) {
  return JSON.parse(JSON.stringify(trip));
}

function isValidTrip(trip) {
  if (!trip || typeof trip !== 'object' || trip.version !== TRIP_VERSION) return false;
  if (typeof trip.id !== 'string' || !trip.id) return false;
  if (!Array.isArray(trip.days) || trip.days.length === 0) return false;
  if (!trip.provided || !Array.isArray(trip.provided.stations) || !Array.isArray(trip.provided.hotels)) return false;
  return trip.days.every((day) => {
    if (!day || typeof day.id !== 'string' || !Array.isArray(day.periods)) return false;
    if (day.periods.length !== PERIOD_DEFS.length) return false;
    return PERIOD_DEFS.every((definition, index) => {
      const period = day.periods[index];
      return period
        && period.key === definition.key
        && Array.isArray(period.activities)
        && Array.isArray(period.notes)
        && period.activities.every((item) => item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.done === 'boolean');
    });
  });
}

function normalizeSettings(value) {
  const source = value && typeof value === 'object' ? value : {};
  return {
    onlineParsing: Boolean(source.onlineParsing),
    onlineRecommendations: Boolean(source.onlineRecommendations)
  };
}

module.exports = {
  TRIP_VERSION,
  LIMITS,
  makeId,
  cleanText,
  uniqueStrings,
  normalizeProvided,
  materializeTrip,
  cloneTrip,
  isValidTrip,
  emptyPeriods,
  normalizeSettings
};
