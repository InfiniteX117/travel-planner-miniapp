const { CITIES } = require('../data/catalog');
const { LIMITS, cleanText, materializeTrip } = require('./model');
const { PERIOD_ORDER, extractTimeSegments, extractDuration } = require('./time');
const { detectProvided } = require('./provided');

const DAY_PATTERNS = [
  { re: /^(第\s*[零〇一二两三四五六七八九十百\d]{1,4}\s*天)(?=$|[\s:：、，,\-—–|｜])(.*)$/ },
  { re: /^((?:Day|D)\s*\d{1,2})(?=$|[\s:：、，,\-—–|｜])(.*)$/i },
  { re: /^((?:\d{4}\s*年\s*)?\d{1,2}\s*月\s*\d{1,2}\s*[日号])(.*)$/ },
  { re: /^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})(?=$|[\s:：、，,\-—–|｜])(.*)$/ }
];

const PERIOD_HEADER_BODY_RE = /^(?:行程|安排|行程安排|计划|游玩|活动|项目|景点|游玩安排|行程计划|游览安排|行程内容)[:：]?$/;
const META_LINE_RE = /^(?:标题|出行|人数|同行|预算|日期|时间|天数|交通|住宿|备注|注意|目的地|出发地?|返程|行程天数|旅行天数)\s*[:：]/;
const TITLE_HINT_RE = /(?:旅行|旅游|行程|攻略|计划|自由行|之旅|日游|周末游|假期|出游|漫步)/;
const TITLE_BAD_RE = /[。！？!?；;]/;

const ATTACH_RE = /^(?:含|包含|不含|另含|如需|其中含|另外含)/;
const PURE_DURATION_RE = /^(?:游览|游玩|参观|预计|需要|耗时|约|大约|大概)?\s*(?:约|大约|大概)?\s*\d+(?:\.\d+)?\s*(?:个)?\s*(?:小时|分钟|钟头)/;

const MEAL_NOTE_RE = /^(?:(?:早餐|午餐|晚餐|夜宵|早饭|午饭|晚饭|用餐|吃饭|就餐)(?:$|[:：\s，,、]|吃|享用|品尝)|(?:在.{0,12})?(?:吃|享用|品尝)(?:早餐|午餐|晚餐|夜宵|早饭|午饭|晚饭|小吃|火锅|烤鸭|美食))/;
// “楼外楼午餐”“西湖边晚餐”把店名或地点放在前面，同样是餐饮安排，不应成为景点。
const NAMED_MEAL_RE = /(?:早餐|午餐|晚餐|夜宵|早饭|午饭|晚饭|下午茶)(?=[）)】\]]?(?:$|[\s:：，,。；;、]))/;
const LODGING_NOTE_RE = /^(?:入住|办理入住|退房|办理退房|寄存行李|取行李|返回酒店|回酒店|酒店休息|夜宿|(?:住宿|住)(?:$|[:：\s]))/;
const TRANSPORT_NOTE_RE = /^(?:高铁|动车|火车|列车|航班|飞机|交通|往返|接机|送机|接站|送站|包车|租车)(?:$|[:：\s（(])/;
const ADVICE_NOTE_RE = /^(?:建议|提示|注意|记得|需提前|需要提前|可提前|可乘坐|可搭乘|温馨提示|备注|说明|小贴士|门票(?:价格|费用)?[:：]?|开放时间[:：]?|步行约)/;
const RIDE_START_RE = /^(?:乘坐|搭乘|乘|坐|赶|换乘|打车|乘车|自驾|驾车|开车|乘机)/;
const ARRIVAL_START_RE = /^(?:抵达|到达|离开|返程|回程|出发)/;
const MOVE_TO_START_RE = /^(?:前往|去往|走到|走到酒店|步行前往)/;
const TRANSPORT_KEY_RE = /高铁|动车|火车|铁路|航班|飞机|机场|车站|地铁|大巴|公交|轮渡|渡轮|码头|出租车|打车|返程|回程|酒店|民宿|宾馆|客栈|车站|东站|南站|西站|北站/;
const ACTIVITY_ESCAPE_RE = /游览|参观|游玩|漫步|逛街|徒步|登山|骑行|环湖|环岛|游船|乘船|坐船|泛舟|摇橹|索道|缆车|游湖|游江|赏花|赏景|看展|演出|观光|打卡/;
const LEADING_VERB_RE = /^(?:步行前往|乘车前往|出发前往|出发去|前往游览|前往参观|然后前往|随后前往|接着前往|先去|先到|再来到|再去|然后去|接着去|随后去|最后去|游览|参观|游玩|逛逛|逛一逛|逛|打卡|漫步|徒步|夜游|欣赏|观看演出|观看|去看|体验|探访|走访|走进|乘坐|搭乘|前往|去|到)/;

const ALL_AREA_ALIASES = [];
CITIES.forEach((city) => {
  city.areas.forEach((area) => {
    area.aliases.forEach((alias) => ALL_AREA_ALIASES.push(alias));
  });
});

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

function scoreCity(city, text) {
  if (!text) return 0;
  let score = 0;
  [city.name].concat(city.aliases).forEach((name) => {
    score += countOccurrences(text, name) * 4;
  });
  city.areas.forEach((area) => {
    area.aliases.forEach((alias) => {
      if (text.indexOf(alias) !== -1) score += 1;
    });
  });
  return score;
}

function inferCityFromText(text) {
  let best = null;
  let bestScore = 0;
  CITIES.forEach((city) => {
    const score = scoreCity(city, text || '');
    if (score > bestScore) {
      best = city;
      bestScore = score;
    }
  });
  return best ? best.id : null;
}

function inferDestinationCityId(title, text, labels) {
  let best = null;
  let bestScore = 0;
  CITIES.forEach((city) => {
    const score = scoreCity(city, text) + scoreCity(city, title) + scoreCity(city, (labels || []).join(' '));
    if (score > bestScore) {
      best = city;
      bestScore = score;
    }
  });
  return best ? best.id : null;
}

function normalizeInput(raw) {
  return String(raw === null || raw === undefined ? '' : raw)
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\u3000/g, ' ');
}

function stripLineDecorations(line) {
  return String(line || '')
    .replace(/^\s{0,3}#{1,6}\s*/, '')
    .replace(/^\s*(?:[-*+•·▪▶]\s+)/, '')
    .replace(/^\s*\d{1,2}[.)、]\s+/, '')
    .replace(/^\s*>\s*/, '')
    .replace(/\*\*|__/g, '')
    .trim();
}

function detectDayHeader(line) {
  for (let i = 0; i < DAY_PATTERNS.length; i += 1) {
    const pattern = DAY_PATTERNS[i];
    const match = line.match(pattern.re);
    if (match) {
      const isPatternI = i === 1;
      const label = (isPatternI ? match[1].replace(/^d/, 'D').replace(/^day/i, 'Day') : match[1]).replace(/\s+/g, '');
      const rest = (match[2] || '').replace(/^[\s:：、，,\-—–|｜]+/, '').trim();
      return { label, rest };
    }
  }
  return null;
}

function findPureCity(text) {
  const value = String(text || '').trim();
  if (!value) return null;
  return CITIES.find((city) => city.name === value || city.aliases.indexOf(value) !== -1) || null;
}

function splitSections(text) {
  const lines = text.split('\n').map(stripLineDecorations).filter((line) => line.length > 0);
  const sections = [];
  const preamble = [];
  let current = null;
  lines.forEach((line) => {
    const header = detectDayHeader(line);
    if (header) {
      current = { label: header.label, lines: [], cityName: '', subtitle: '' };
      const pureCity = findPureCity(header.rest);
      const locationOnly = pureCity || /^[\u4e00-\u9fa5]{2,8}(?:行程|之旅|一日游)$/.test(header.rest);
      const startsWithPeriod = /^(?:上午|下午|晚上|清晨|早上|早晨|中午|傍晚|夜间|夜晚|早餐|午餐|晚餐|住宿|入住|高铁|动车|交通)(?:$|[\s:：,，])/.test(header.rest);
      if (locationOnly && header.rest) {
        current.label = header.label + ' · ' + header.rest;
        current.cityName = header.rest;
      } else if (header.rest && startsWithPeriod) {
        current.lines.push(header.rest);
      } else if (header.rest) {
        // “第一天：西湖与老城”是对这一天的概括，不是可勾选景点。
        current.subtitle = header.rest;
      }
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      preamble.push(line);
    }
  });
  return { sections, preamble };
}

function looksLikeTitle(line) {
  const value = String(line || '').trim();
  if (value.length < 2 || value.length > 40) return false;
  if (TITLE_BAD_RE.test(value)) return false;
  if (META_LINE_RE.test(value)) return false;
  if (findPureCity(value)) return true;
  if (extractTimeSegments(value).some((segment) => segment.timeText)) return false;
  return TITLE_HINT_RE.test(value) || value.length <= 14;
}

function splitClauses(text) {
  // 交通备注中的 “杭州东站 → 上海虹桥站” 是同一段路线，箭头两侧不能拆成两个景点。
  if (classifyNote(text) === 'transport') {
    const whole = text.replace(/\s+/g, ' ').trim();
    return whole ? [whole] : [];
  }
  const result = [];
  let buffer = '';
  let depth = 0;
  const flush = () => {
    let part = buffer.replace(/\s+/g, ' ').replace(/^[\s,，、;；:：\-—–|｜]+|[\s,，、;；:：\-—–|｜]+$/g, '').trim();
    buffer = '';
    if (!part) return;
    if (result.length && (ATTACH_RE.test(part) || PURE_DURATION_RE.test(part))) {
      result[result.length - 1] += '，' + part;
    } else {
      result.push(part);
    }
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '（' || ch === '(' || ch === '【' || ch === '[') depth += 1;
    if (ch === '）' || ch === ')' || ch === '】' || ch === ']') depth = Math.max(0, depth - 1);
    const isSeparator = '、，,；;→➜➤'.indexOf(ch) !== -1 || ch === '|' || ch === '｜' || ch === '—' || ch === '–';
    const arrow = ch === '-' && text[i + 1] === '>';
    const spacedDash = ch === '-' && /\s/.test(text[i - 1] || '') && /\s/.test(text[i + 1] || '');
    if (depth === 0 && (isSeparator || arrow || spacedDash)) {
      flush();
      if (arrow) i += 1;
      continue;
    }
    buffer += ch;
  }
  flush();
  return result;
}

function mentionsAttraction(text) {
  for (let i = 0; i < ALL_AREA_ALIASES.length; i += 1) {
    if (text.indexOf(ALL_AREA_ALIASES[i]) !== -1) return true;
  }
  return false;
}

function classifyNote(text) {
  if (MEAL_NOTE_RE.test(text) || NAMED_MEAL_RE.test(text)) return 'dining';
  if (LODGING_NOTE_RE.test(text)) return 'lodging';
  if (TRANSPORT_NOTE_RE.test(text)) return 'transport';
  if (ADVICE_NOTE_RE.test(text)) {
    // “建议游览故宫”是在描述游玩活动，而不是纯提示；保留为可勾选模块。
    const activitySuggestion = /^(?:建议|推荐|可)(?:去|到)?(?:游览|参观|游玩|逛逛|打卡|前往|夜游)/.test(text)
      && (mentionsAttraction(text) || ACTIVITY_ESCAPE_RE.test(text));
    if (!activitySuggestion) return 'advice';
  }
  const activityEscape = ACTIVITY_ESCAPE_RE.test(text) || mentionsAttraction(text);
  if (RIDE_START_RE.test(text)) {
    if (activityEscape) return null;
    return 'transport';
  }
  if (ARRIVAL_START_RE.test(text)) {
    if (activityEscape && !/站|机场|酒店|民宿|宾馆|高铁|动车|火车|航班/.test(text)) return null;
    return 'transport';
  }
  if (MOVE_TO_START_RE.test(text) && TRANSPORT_KEY_RE.test(text)) return 'transport';
  if (/^步行.{0,4}\d+\s*分钟/.test(text)) return 'transport';
  return null;
}

function normalizeActivityTitle(rawTitle) {
  let original = rawTitle.replace(/^[\s\-—–·•●▪▶]+/, '').replace(/[：:]$/, '').trim();
  if (!original) return '';
  original = original.replace(/^(?:建议|推荐|可以|可)(?=(?:游览|参观|游玩|逛逛|打卡|前往|夜游))/,'').trim();
  const match = original.match(LEADING_VERB_RE);
  if (!match) return original;
  const rest = original.slice(match[0].length).trim();
  if (rest.length < 2) return original;
  if (/^(?:完|后|结束|完毕|之后)/.test(rest)) return original;
  return rest;
}

function buildActivity(clause, metadata) {
  const durationInfo = extractDuration(clause);
  let text = durationInfo.text.replace(/\s+/g, ' ').replace(/^[\s,，、;；:：\-—–~～|｜]+|[\s,，、;；:：\-—–~～|｜]+$/g, '').trim();
  if (text) text = text.replace(/^[（(]\s*[）)]$/, '').trim();
  if (!text) return null;

  let detailParts = [];
  if (metadata.preamble) detailParts.push(metadata.preamble);
  let title = text;
  const colonMatch = text.match(/^([^:：]{1,60})[:：]\s*(.+)$/);
  if (colonMatch) {
    title = colonMatch[1].trim();
    detailParts.push(colonMatch[2].trim());
  }
  // 景点名后的括号通常是游玩备注（如“西湖游船（三潭印月）约2小时”），归入详情而不参与标题匹配。
  const titleWithoutBrackets = title.replace(/[（(【\[]([^（）()【】\[\]]+)[）)】\]]/g, (whole, inner) => {
    if (inner.trim()) detailParts.push(inner.trim());
    return '';
  }).trim();
  if (titleWithoutBrackets) title = titleWithoutBrackets;
  title = normalizeActivityTitle(title);
  if (!title) return null;
  const detail = detailParts.filter(Boolean).join(' · ').slice(0, LIMITS.maxDetail);
  const durationMinutes = durationInfo.minutes || metadata.durationMinutes || 0;
  return {
    type: 'activity',
    title,
    detail,
    durationMinutes,
    timeText: metadata.timeText || '',
    inferred: Boolean(metadata.inferred)
  };
}

function processLines(section, dayIndex, warningFlags) {
  const buckets = {};
  PERIOD_ORDER.forEach((key) => {
    buckets[key] = { activities: [], notes: [] };
  });
  const pending = [];
  let currentPeriod = null;

  section.lines.forEach((line) => {
    const segments = extractTimeSegments(line, { preservePreamble: true });
    if (!segments.length) return;

    // 独占一行的 “上午” / “下午安排：” 作为后续无时间词的行的时段上下文。
    if (segments.length === 1) {
      const only = segments[0];
      if (only.period && (!only.body || PERIOD_HEADER_BODY_RE.test(only.body)) && (!only.preamble || only.body)) {
        currentPeriod = only.period;
        return;
      }
    }

    segments.forEach((segment, segmentIndex) => {
      if (!segment.body) {
        if (segment.period) currentPeriod = segment.period;
        return;
      }
      let period = segment.period || currentPeriod;
      const hasTimedToken = Boolean(segment.timeText);
      if (segment.period) currentPeriod = segment.period;
      else if (hasTimedToken && segment.period === null) period = null;
      const unresolved = !period;
      const inferredFromClock = Boolean((segment.inferred || segment.ambiguous) && hasTimedToken);
      if (segment.ambiguous && hasTimedToken) warningFlags.ambiguous = true;

      const clauses = splitClauses(segment.body);
      clauses.forEach((clause, clauseIndex) => {
        const noteKind = classifyNote(clause);
        if (noteKind) {
          const noteText = clause.replace(/^[（(]\s*[）)]$/, '').trim();
          if (!noteText) return;
          const note = { type: 'note', kind: noteKind, text: noteText, inferred: false };
          if (unresolved) pending.push({ note, period: null });
          else buckets[period].notes.push(note);
          return;
        }
        const metadata = {
          timeText: segment.timeText || '',
          inferred: inferredFromClock,
          durationMinutes: clauseIndex === 0 ? (segment.durationMinutes || 0) : 0,
          preamble: segmentIndex === 0 && clauseIndex === 0 ? (segment.preamble || '') : ''
        };
        const activity = buildActivity(clause, metadata);
        if (!activity) return;
        activity.inferred = Boolean(inferredFromClock || unresolved);
        if (unresolved) pending.push({ note: activity, period: null });
        else buckets[period].activities.push(activity);
      });
    });
  });

  // 未标注时段的内容：记录原顺序，逐个放入当前活动数最少的时段，保持数量尽量均匀。
  const pendingActivities = pending.filter((entry) => entry.note.type === 'activity');
  if (pendingActivities.length) warningFlags.autoAssigned = true;
  const counts = {};
  PERIOD_ORDER.forEach((key) => { counts[key] = buckets[key].activities.length; });
  const assignedPeriods = [];
  pendingActivities.forEach((entry) => {
    let chosen = PERIOD_ORDER[0];
    PERIOD_ORDER.forEach((key) => {
      if (counts[key] < counts[chosen]) chosen = key;
    });
    entry.period = chosen;
    counts[chosen] += 1;
    assignedPeriods.push({ entry, period: chosen });
    buckets[chosen].activities.push(entry.note);
  });
  let activityCursor = 0;
  let lastPeriod = PERIOD_ORDER[0];
  pending.forEach((entry) => {
    if (entry.note.type === 'activity') {
      lastPeriod = entry.period || lastPeriod;
      activityCursor += 1;
      return;
    }
    const nextActivity = pendingActivities[activityCursor];
    const target = nextActivity ? nextActivity.period : lastPeriod;
    entry.period = target;
    buckets[target].notes.push(entry.note);
  });

  return buckets;
}

function parseDraft(raw) {
  const text = normalizeInput(raw);
  const trimmed = text.trim();
  if (!trimmed) {
    const error = new Error('请先粘贴或载入文字规划');
    error.code = 'EMPTY_TEXT';
    throw error;
  }
  if (text.length > LIMITS.textLength) {
    const error = new Error(`文字规划不能超过 ${LIMITS.textLength} 个字符，请精简后再试`);
    error.code = 'TEXT_TOO_LONG';
    throw error;
  }

  const { sections, preamble } = splitSections(trimmed);
  let title = '';
  if (sections.length === 0) {
    const lines = trimmed.split('\n').map(stripLineDecorations).filter(Boolean);
    if (lines.length > 1 && looksLikeTitle(lines[0]) && (TITLE_HINT_RE.test(lines[0]) || findPureCity(lines[0]))) {
      title = lines[0];
      lines.shift();
    }
    sections.push({ label: '第 1 天', lines, cityName: '' });
  } else if (preamble.length && looksLikeTitle(preamble[0])) {
    title = preamble[0];
  }

  if (sections.length > LIMITS.maxDays) {
    const error = new Error(`行程最多支持 ${LIMITS.maxDays} 天，请拆分后重新导入`);
    error.code = 'TOO_MANY_DAYS';
    throw error;
  }

  const warnings = [];
  const flags = { autoAssigned: false, ambiguous: false };
  const days = sections.map((section, dayIndex) => {
    const periods = processLines(section, dayIndex, flags);
    const dayText = [section.label, section.cityName, section.subtitle].concat(section.lines).join('\n');
    const cityHint = inferCityFromText(dayText) || '';
    const rawPeriods = {};
    PERIOD_ORDER.forEach((key) => {
      rawPeriods[key] = {
        activities: periods[key].activities.map((item) => ({
          title: item.title,
          detail: item.detail,
          timeText: item.timeText,
          durationMinutes: item.durationMinutes,
          inferred: item.inferred
        })),
        notes: periods[key].notes.map((item) => ({
          text: item.text,
          kind: item.kind,
          inferred: item.inferred
        }))
      };
    });
    return {
      label: section.label,
      subtitle: section.subtitle,
      cityHint,
      periods: rawPeriods
    };
  });

  if (flags.autoAssigned) warnings.push('部分内容未标注时段，已按原顺序尽量均匀分配到上午、下午和晚上，请核对。');
  if (flags.ambiguous) warnings.push('部分钟点未注明上午或下午，已按时钟推断时段，请在导入前确认。');
  const hasActivity = days.some((day) => PERIOD_ORDER.some((key) => day.periods[key].activities.length > 0));
  if (!hasActivity) {
    const error = new Error('没有识别到可游玩的景点或活动，请检查文字格式后重试');
    error.code = 'NO_ACTIVITY';
    throw error;
  }
  days.forEach((day, index) => {
    const total = PERIOD_ORDER.reduce((sum, key) => sum + day.periods[key].activities.length, 0);
    if (total === 0) warnings.push(`第 ${index + 1} 天没有识别到可勾选的活动，请补充或检查格式。`);
  });

  const provided = detectProvided(trimmed);
  const labels = sections.map((section) => section.label + ' ' + section.cityName);
  const destinationId = inferDestinationCityId(title, trimmed, labels);
  const cityHints = [];
  if (destinationId) cityHints.push(destinationId);
  days.forEach((day) => {
    if (day.cityHint && cityHints.indexOf(day.cityHint) === -1) cityHints.push(day.cityHint);
  });
  if (!title) {
    const destination = destinationId ? CITIES.find((city) => city.id === destinationId) : null;
    title = destination ? destination.name + '旅行计划' : '我的旅行计划';
  }

  return {
    title,
    days,
    provided,
    cityHints,
    warnings
  };
}

function parseItinerary(raw, options) {
  const opts = options || {};
  const text = normalizeInput(raw);
  const draft = parseDraft(text);
  return materializeTrip(draft, {
    sourceText: text.trim(),
    engine: opts.engine === 'online' ? 'online' : 'local',
    now: opts.now,
    idFactory: opts.idFactory,
    warnings: opts.warnings || []
  });
}

module.exports = {
  parseDraft,
  parseItinerary,
  splitClauses,
  classifyNote,
  inferCityFromText,
  inferDestinationCityId,
  normalizeInput
};
