// 从原始文字中找出“已经写明”的站点 / 酒店。只做保守识别：
// 泛称（“附近酒店”“坐高铁”）不算已提供，避免无谓地屏蔽推荐。
const { CITIES } = require('../data/catalog');

const KNOWN_STATIONS = [];
const KNOWN_HOTELS = [];
CITIES.forEach((city) => {
  city.stations.forEach((item) => KNOWN_STATIONS.push(item.name));
  city.hotels.forEach((item) => KNOWN_HOTELS.push(item.name));
});

const STATION_LEAD_TOKENS = [
  '前往', '抵达', '到达', '来到', '去往', '坐到', '乘到', '赶到', '返回', '途经', '停靠',
  '先到', '再到', '然后到', '随后到', '参观', '游览', '打卡', '靠近', '位于', '距离',
  '出发', '回', '到', '去', '在', '从', '至', '坐', '乘', '往', '经', '达', '和', '与', '及', '或', '的', '了', '后', '前', '再', '先'
];

const HOTEL_LEAD_TOKENS = [
  '入住', '住在', '住宿在', '住宿', '住进', '夜宿', '宿在', '预订了', '预订', '预定了', '预定',
  '订好了', '订了', '订好', '订', '下榻', '选择了', '选择', '入住到', '住', '宿'
];

const GENERIC_STATION_NAMES = {
  '高铁站': true, '火车站': true, '动车站': true, '汽车站': true, '公交站': true,
  '地铁站': true, '车站': true, '站': true, '轻轨站': true, '客运站': true,
  '游客中心站': true, '服务中心站': true
};

const STATION_EXCLUDE_RE = /地铁|轨道|公交|汽车站|加油站|服务区|收费站|服务站|充电站|索道|缆车站|观光车|\b(?:wifi|网站)\b|站台|站牌|站前广场|驿站/;
const STATION_DIRECTIONAL_RE = /(?:东站|南站|西站|北站|高铁站|火车站|虹桥站|中心站|机场站)$/;
const HOTEL_GENERIC_TOKENS = {
  '酒店': true, '宾馆': true, '饭店': true, '民宿': true, '客栈': true, '旅馆': true,
  '旅舍': true, '招待所': true, '度假村': true, '山庄': true, '公寓': true, '青旅': true,
  '青年旅舍': true, '酒店住宿': true, '住宿酒店': true
};
const HOTEL_GENERIC_BASES = {
  '精品': true, '商务': true, '度假': true, '快捷': true, '连锁': true, '主题': true,
  '星级': true, '高档': true, '中档': true, '低档': true, '经济': true, '经济型': true,
  '豪华': true, '豪华型': true, '舒适': true, '舒适型': true, '五星': true, '五星级': true,
  '四星': true, '四星级': true, '三星': true, '三星级': true, '温泉': true, '海景': true,
  '山景': true, '江景': true, '湖景': true, '机场': true, '车站': true, '市区': true,
  '市中心': true, '景区': true, '附近': true, '周边': true, '当地': true, '特色': true,
  '普通': true, '小型': true, '大型': true, '品牌': true, '平价的': true, '便宜的': true
};
const HOTEL_GENERIC_RE = /附近|周边|周围|当地|特色|舒适|干净|性价比|经济型|豪华型|五星级|四星级|三星级|快捷|平价|一家|某个|这个|那个|什么|随便|任何|的/;

function trimByLastToken(name, tokens) {
  let cut = 0;
  tokens.forEach((token) => {
    let from = 0;
    let index = name.indexOf(token, from);
    while (index !== -1) {
      const end = index + token.length;
      if (end > cut) cut = end;
      from = index + 1;
      index = name.indexOf(token, from);
    }
  });
  return name.slice(cut);
}

function cleanStationCandidate(raw) {
  let name = trimByLastToken(raw, STATION_LEAD_TOKENS);
  name = name.replace(/^(?:的|了|后|前|再|先|和|与|及|或)+/, '');
  // 尾部误带上的连接词
  name = name.replace(/(?:和|与|及|或|的|了|后再去|后去)$/, '');
  return name;
}

function isUsableStationName(name) {
  if (!name || name.length < 2 || name.length > 10) return false;
  if (GENERIC_STATION_NAMES[name]) return false;
  if (STATION_EXCLUDE_RE.test(name)) return false;
  if (!/站$/.test(name)) return false;
  return true;
}

function findStationsInLine(line) {
  const names = [];
  const add = (name) => {
    if (name && names.indexOf(name) === -1) names.push(name);
  };
  KNOWN_STATIONS.forEach((name) => {
    if (line.indexOf(name) !== -1) add(name);
  });

  const candidateRe = /[\u4e00-\u9fa5A-Za-z]{2,10}站/g;
  let match;
  while ((match = candidateRe.exec(line)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (STATION_EXCLUDE_RE.test(match[0])) continue;
    const name = cleanStationCandidate(match[0]);
    if (!isUsableStationName(name)) continue;
    // 已由目录命中的，不再重复。仅凭一个“站”字判断的，需要铁路语境或方向性站名。
    const directional = STATION_DIRECTIONAL_RE.test(name);
    const context = line.slice(Math.max(0, start - 14), Math.min(line.length, end + 14));
    const railContext = /高铁|动车|火车|铁路|高铁站|列车/.test(context);
    if (KNOWN_STATIONS.indexOf(name) === -1) {
      if (!directional && !railContext) continue;
      // 形如 “到人民广场站” 的地铁口吻：没有铁路语境时不当作高铁站。
      if (/地铁|轻轨|轨道|公交/.test(context) && !railContext) continue;
    }
    add(name);
  }
  return names;
}

function isUsableHotelName(name) {
  if (!name || name.length < 2 || name.length > 30) return false;
  if (HOTEL_GENERIC_TOKENS[name]) return false;
  if (HOTEL_GENERIC_RE.test(name)) return false;
  const suffix = Object.keys(HOTEL_GENERIC_TOKENS).find((token) => name.endsWith(token));
  if (suffix) {
    const base = name.slice(0, name.length - suffix.length);
    if (base.length < 2) return false;
    if (HOTEL_GENERIC_BASES[base]) return false;
  }
  return true;
}

function cleanHotelCandidate(raw) {
  let name = trimByLastToken(raw, HOTEL_LEAD_TOKENS);
  name = name.replace(/^[\s：:、，,\-—–·•]+/, '').replace(/^[是在住了的]+/, '');
  return name;
}

function findHotelsInLine(line) {
  const names = [];
  const add = (name) => {
    if (name && names.indexOf(name) === -1) names.push(name);
  };
  KNOWN_HOTELS.forEach((name) => {
    if (line.indexOf(name) !== -1) add(name);
  });

  const candidateRe = /[A-Za-z0-9\u4e00-\u9fa5·•&＆\-]{2,28}(?:青年旅舍|度假酒店|大酒店|酒店|宾馆|饭店|民宿|客栈|旅馆|旅舍|招待所|度假村|山庄|公寓|青旅)/g;
  let match;
  while ((match = candidateRe.exec(line)) !== null) {
    const raw = match[0];
    const cleaned = cleanHotelCandidate(raw);
    if (!isUsableHotelName(cleaned)) continue;
    add(cleaned);
  }
  return names;
}

function detectProvided(text) {
  const stations = [];
  const hotels = [];
  const stationSeen = Object.create(null);
  const hotelSeen = Object.create(null);
  const lines = String(text || '').split(/\r?\n/);
  lines.forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;
    const sourceLine = line.slice(0, 160);
    findStationsInLine(line).forEach((name) => {
      if (stationSeen[name]) return;
      stationSeen[name] = true;
      stations.push({ name, sourceLine });
    });
    findHotelsInLine(line).forEach((name) => {
      if (hotelSeen[name]) return;
      hotelSeen[name] = true;
      hotels.push({ name, sourceLine });
    });
  });
  return { stations, hotels };
}

module.exports = {
  detectProvided,
  findStationsInLine,
  findHotelsInLine,
  trimByLastToken
};

