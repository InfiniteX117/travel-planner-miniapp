const PERIOD_ORDER = ['morning', 'afternoon', 'evening'];

const PERIOD_RANGES = {
  morning: [300, 720],
  afternoon: [720, 1080],
  evening: [1080, 1440]
};

const PERIOD_LABELS = {
  morning: '上午',
  afternoon: '下午',
  evening: '晚上'
};

const MERIDIEM_PERIOD = {
  '凌晨': 'morning',
  '清晨': 'morning',
  '早晨': 'morning',
  '早上': 'morning',
  '上午': 'morning',
  '中午': 'afternoon',
  '午后': 'afternoon',
  '下午': 'afternoon',
  '傍晚': 'evening',
  '晚上': 'evening',
  '夜间': 'evening',
  '夜晚': 'evening',
  '夜里': 'evening'
};

const MERIDIEM_SOURCE = '凌晨|清晨|早晨|早上|上午|中午|午后|下午|傍晚|晚上|夜间|夜晚|夜里';
const CLOCK_RE = new RegExp(
  '(' + MERIDIEM_SOURCE + ')?\\s*(?:' +
  '(\\d{1,2})(?:\\s*[:：]\\s*(\\d{2})|\\s*[点时](?:\\s*(半|一刻|三刻|\\d{1,2}\\s*分?))?)(?!\\d)' +
  '|' +
  '([零〇一二两三四五六七八九十]{1,3})\\s*[点时](?:\\s*(半|一刻|三刻|[零〇一二两三四五六七八九十]{1,3}分)?)' +
  ')',
  'g'
);
const MERIDIEM_RE = new RegExp(MERIDIEM_SOURCE, 'g');
const RANGE_GAP_RE = /^\s*(?:-|－|—|–|~|～|至|到)\s*$/;
const CHINESE_DIGITS = {
  '零': 0, '〇': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4,
  '五': 5, '六': 6, '七': 7, '八': 8, '九': 9
};

function parseChineseNumber(text) {
  if (!text) return NaN;
  if (/^\d+$/.test(text)) return parseInt(text, 10);
  if (text === '十') return 10;
  const tenIndex = text.indexOf('十');
  if (tenIndex === -1) {
    return text.length === 1 && Object.prototype.hasOwnProperty.call(CHINESE_DIGITS, text)
      ? CHINESE_DIGITS[text]
      : NaN;
  }
  const tensPart = text.slice(0, tenIndex);
  const onesPart = text.slice(tenIndex + 1);
  const tens = tensPart === '' ? 1 : CHINESE_DIGITS[tensPart];
  const ones = onesPart === '' ? 0 : CHINESE_DIGITS[onesPart];
  if (tens === undefined || ones === undefined || tenIndex === 0 && text.length > 2) return NaN;
  return tens * 10 + ones;
}

function periodForMinutes(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return null;
  const normalized = ((minutes % 1440) + 1440) % 1440;
  if (normalized >= 300 && normalized < 720) return 'morning';
  if (normalized >= 720 && normalized < 1080) return 'afternoon';
  return 'evening';
}

function formatMinutes(minutes) {
  if (!Number.isFinite(minutes)) return '';
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

function normalizeMeridiemHour(prefix, hour) {
  let h = hour;
  if (!prefix) {
    if (h === 24) return { hour: 0, ambiguous: false };
    const ambiguous = h >= 1 && h <= 12;
    if (h >= 1 && h <= 4) h += 12; // 未写上午/下午的 1–4 点，行程中按下午理解。
    return { hour: h, ambiguous };
  }
  if (prefix === '下午' || prefix === '午后') {
    if (h < 12) h += 12;
  } else if (prefix === '晚上' || prefix === '傍晚' || prefix === '夜间' || prefix === '夜晚' || prefix === '夜里') {
    if (h === 12) h = 0;
    else if (h < 12) h += 12;
  } else if (prefix === '凌晨' || prefix === '清晨' || prefix === '早晨' || prefix === '早上' || prefix === '上午') {
    if (h === 12) h = 0;
  } else if (prefix === '中午') {
    if (h < 11 && h !== 0) h += 12;
  }
  return { hour: h, ambiguous: false };
}

function parseClockMatch(match) {
  const prefix = match[1] || '';
  let hour;
  let minute = 0;
  if (match[2] !== undefined) {
    hour = parseInt(match[2], 10);
    if (match[3] !== undefined) minute = parseInt(match[3], 10);
    else if (match[4] === '半') minute = 30;
    else if (match[4] === '一刻') minute = 15;
    else if (match[4] === '三刻') minute = 45;
    else if (match[4] !== undefined) minute = parseInt(match[4].replace(/[^\d]/g, ''), 10);
  } else {
    hour = parseChineseNumber(match[5]);
    if (match[6] === '半') minute = 30;
    else if (match[6] === '一刻') minute = 15;
    else if (match[6] === '三刻') minute = 45;
    else if (match[6] !== undefined && match[6] !== '') {
      minute = parseChineseNumber(match[6].replace(/分/g, ''));
    }
  }
  if (!Number.isFinite(hour) || hour < 0 || hour > 24 || !Number.isFinite(minute) || minute < 0 || minute > 59) return null;
  if (hour === 24 && minute > 0) return null;
  const normalized = normalizeMeridiemHour(prefix, hour);
  if (normalized.hour > 23) return null;
  const minutes = (normalized.hour * 60 + minute) % 1440;
  return {
    minutes,
    clockHour: normalized.hour,
    minute,
    ambiguous: normalized.ambiguous
  };
}

function tokenizeTime(text) {
  const tokens = [];
  const covered = [];
  let match;
  CLOCK_RE.lastIndex = 0;
  while ((match = CLOCK_RE.exec(text)) !== null) {
    const raw = match[0];
    if (!raw) {
      CLOCK_RE.lastIndex += 1;
      continue;
    }
    const start = match.index;
    const end = start + raw.length;
    // 避免把 "12:30" 后面的数字或 "2026年" 这样的纯数字串误当作时间。
    const prevChar = start > 0 ? text[start - 1] : '';
    if (prevChar && /[A-Za-z0-9]/.test(prevChar)) continue;
    const parsed = parseClockMatch(match);
    if (!parsed) continue;
    const prefix = match[1] || '';
    let period = prefix
      ? MERIDIEM_PERIOD[prefix]
      : periodForMinutes(parsed.clockHour * 60 + parsed.minute);
    if (!prefix && parsed.ambiguous) {
      const following = text.slice(end, end + 14);
      if (/^\s*(?:吃|享用|品尝)?(?:早餐|早饭)/.test(following)) period = 'morning';
      else if (/^\s*(?:吃|享用|品尝)?(?:午餐|午饭|中饭)/.test(following)) period = 'afternoon';
      else if (/^\s*(?:吃|享用|品尝)?(?:晚餐|晚饭|夜宵)/.test(following)) period = 'evening';
    }
    tokens.push({
      type: 'clock',
      start,
      end,
      raw: raw.trim(),
      minutes: parsed.minutes,
      period,
      explicit: Boolean(prefix),
      ambiguous: parsed.ambiguous,
      hasMeridiem: Boolean(prefix)
    });
    covered.push([start, end]);
  }
  // 未紧跟钟点的独立时段词（如 "上午去西湖"）。
  MERIDIEM_RE.lastIndex = 0;
  while ((match = MERIDIEM_RE.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const inside = covered.some((range) => start >= range[0] && end <= range[1]);
    if (inside) continue;
    // 作为钟点前缀但未被 CLOCK_RE 识别的词（例如无效时间），依然可以作为一个时段标记。
    tokens.push({
      type: 'period-word',
      start,
      end,
      raw: match[0],
      minutes: null,
      period: MERIDIEM_PERIOD[match[0]] || null,
      explicit: true,
      ambiguous: false,
      hasMeridiem: true
    });
  }
  tokens.sort((a, b) => a.start - b.start);
  return tokens;
}

function mergeClockRanges(text, tokens) {
  const merged = [];
  let index = 0;
  while (index < tokens.length) {
    const first = tokens[index];
    const second = tokens[index + 1];
    if (first.type === 'clock' && second && second.type === 'clock' && RANGE_GAP_RE.test(text.slice(first.end, second.start))) {
      const firstLabel = first.raw.replace(/^.*?(?=\d)/, '');
      const raw = (first.raw + '–' + second.raw).replace(/\s+/g, ' ').trim();
      merged.push({
        type: 'clock-range',
        start: first.start,
        end: second.end,
        raw,
        minutes: first.minutes,
        endMinutes: second.minutes,
        period: first.period,
        explicit: first.explicit || second.explicit,
        ambiguous: first.ambiguous,
        hasMeridiem: first.hasMeridiem || second.hasMeridiem,
        firstLabel
      });
      index += 2;
      continue;
    }
    merged.push(first);
    index += 1;
  }
  return merged;
}

// “中午或下午乘高铁”说的是同一段灵活时间，合并成一个时段标记，避免把“或”当成活动。
function mergePeriodChoices(text, tokens) {
  const merged = [];
  let index = 0;
  while (index < tokens.length) {
    const first = tokens[index];
    let endIndex = index;
    while (endIndex + 1 < tokens.length) {
      const next = tokens[endIndex + 1];
      const gap = text.slice(tokens[endIndex].end, next.start);
      const connected = /^(?:或者?|\/|／|、|至|到|—|–|-|~|～)\s*$/.test(gap);
      if (!first.period || first.type === 'clock' || first.type === 'clock-range' || !connected ||
          next.type !== 'period-word' || next.period !== first.period) break;
      endIndex += 1;
    }
    if (endIndex > index) {
      const last = tokens[endIndex];
      merged.push({
        type: 'period-choice',
        start: first.start,
        end: last.end,
        raw: text.slice(first.start, last.end).replace(/\s+/g, ' ').trim(),
        minutes: null,
        period: first.period,
        explicit: true,
        ambiguous: false,
        hasMeridiem: true
      });
      index = endIndex + 1;
      continue;
    }
    merged.push(first);
    index += 1;
  }
  return merged;
}

function trimTimePunctuation(text) {
  return String(text || '')
    .replace(/^[\s,，、;；:：\-—–~～|｜]+/, '')
    .replace(/[\s,，、;；:：\-—–~～|｜]+$/, '')
    .replace(/^[-—–·•●▪▶➤→]+\s*/, '')
    .trim();
}

function extractDuration(text) {
  let minutes = null;
  let rest = text;
  const hourMatch = rest.match(/(?:约|大约|大概)?\s*(\d+(?:\.\d+)?)\s*(?:个)?\s*(?:小时|钟头)(?:\s*(\d{1,2})\s*分钟?)?/);
  const minuteMatch = rest.match(/(?:约|大约|大概)?\s*(\d{1,3})\s*分钟/);
  if (hourMatch) {
    minutes = Math.round(parseFloat(hourMatch[1]) * 60 + (hourMatch[2] ? parseInt(hourMatch[2], 10) : 0));
    rest = rest.slice(0, hourMatch.index) + ' ' + rest.slice(hourMatch.index + hourMatch[0].length);
  } else if (minuteMatch) {
    minutes = parseInt(minuteMatch[1], 10);
    rest = rest.slice(0, minuteMatch.index) + ' ' + rest.slice(minuteMatch.index + minuteMatch[0].length);
  }
  return { minutes, text: rest };
}

function cleanRemainder(text) {
  return String(text || '')
    .replace(/[（(]\s*[）)]/g, ' ')
    .replace(/^\s*(?:先|再|然后|之后|随后|接着|最后|直接|前往|去往|出发去|出发前往)[\s,，、:：]*/, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,，、;；:：\-—–~～|｜]+/, '')
    .replace(/[\s,，、;；:：\-—–~～|｜]+$/, '')
    .trim();
}

/**
 * 把一条文字拆成带时段的时间片段。
 * 没有时间词的片段 period 为 null，由解析器按当天顺序推断。
 */
function extractTimeSegments(text, options) {
  const preservePreamble = Boolean(options && options.preservePreamble);
  const tokens = mergePeriodChoices(text, mergeClockRanges(text, tokenizeTime(text)));
  if (tokens.length === 0) {
    return [buildSegment(text, null, false, false)];
  }
  const segments = [];
  const leadText = text.slice(0, tokens[0].start);
  let preamble = null;
  if (trimTimePunctuation(leadText)) {
    if (preservePreamble) preamble = trimTimePunctuation(leadText);
    else segments.push(buildSegment(leadText, null, false, false));
  }
  tokens.forEach((token, index) => {
    const next = tokens[index + 1];
    const body = text.slice(token.end, next ? next.start : text.length);
    segments.push(buildSegment(body, token));
  });
  const result = segments
    .filter((segment) => segment.body || segment.timeText)
    .map((segment) => Object.assign(segment, { preamble: preamble || undefined }));
  return result;
}

function buildSegment(rawBody, token, fallbackExplicit, fallbackAmbiguous) {
  const duration = extractDuration(rawBody || '');
  let body = cleanRemainder(duration.text);
  // 单独的时间连接词没有实际内容。
  if (/^[\s,，。.;；、!！?？]*$/.test(body)) body = '';
  const timeText = token ? token.raw : '';
  return {
    period: token ? token.period : null,
    explicit: token ? Boolean(token.explicit) : Boolean(fallbackExplicit),
    inferred: !token,
    ambiguous: token ? Boolean(token.ambiguous) : Boolean(fallbackAmbiguous),
    timeText,
    startMinutes: token ? token.minutes : null,
    endMinutes: token && token.endMinutes !== undefined ? token.endMinutes : null,
    durationMinutes: duration.minutes,
    body,
    preamble: undefined
  };
}

function suggestTimeText(period) {
  if (period === 'morning') return '上午';
  if (period === 'afternoon') return '下午';
  if (period === 'evening') return '晚上';
  return '';
}

module.exports = {
  PERIOD_ORDER,
  PERIOD_RANGES,
  PERIOD_LABELS,
  parseChineseNumber,
  periodForMinutes,
  formatMinutes,
  extractTimeSegments,
  extractDuration,
  suggestTimeText,
  trimTimePunctuation
};
