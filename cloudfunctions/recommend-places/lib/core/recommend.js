const { CITIES, getCity } = require('../data/catalog');
const { inferCityFromText } = require('./parser');

const MAX_ITEMS = 3;

function collectDayText(day) {
  const parts = [];
  if (day.label) parts.push(day.label);
  if (day.subtitle) parts.push(day.subtitle);
  if (Array.isArray(day.periods)) {
    day.periods.forEach((period) => {
      period.activities.forEach((activity) => {
        parts.push(activity.title);
        if (activity.detail) parts.push(activity.detail);
      });
      period.notes.forEach((note) => parts.push(note.text));
    });
  }
  return parts.join('\n');
}

function resolveCity(trip, day) {
  if (!day) return { city: null, source: null };
  const overrideId = trip && trip.cityOverrides ? trip.cityOverrides[day.id] : '';
  if (overrideId) {
    const override = getCity(overrideId);
    if (override) return { city: override, source: 'override' };
  }
  if (day.cityHint) {
    const hinted = getCity(day.cityHint);
    if (hinted) return { city: hinted, source: 'day-hint' };
  }
  const fromContent = inferCityFromText(collectDayText(day));
  if (fromContent) return { city: getCity(fromContent), source: 'day-content' };
  if (trip && Array.isArray(trip.cityHints)) {
    for (let i = 0; i < trip.cityHints.length; i += 1) {
      const city = getCity(trip.cityHints[i]);
      if (city) return { city, source: 'trip-hint' };
    }
  }
  return { city: null, source: null };
}

function getAllText(day) {
  return collectDayText(day);
}

function matchedAreas(city, text) {
  if (!city) return [];
  return city.areas.filter((area) => area.aliases.some((alias) => text.indexOf(alias) !== -1));
}

function rankPlaces(places, areas, isHighSpeedStation) {
  const matchedIds = areas.map((area) => area.id);
  const matchedNames = areas.map((area) => area.name);
  return (places || [])
    .filter((place) => !isHighSpeedStation || isHighSpeedStation(place))
    .map((place, index) => {
      const overlap = (place.areaIds || []).filter((id) => matchedIds.indexOf(id) !== -1);
      return {
        place,
        index,
        score: overlap.length,
        overlapNames: overlap.map((id) => matchedNames[matchedIds.indexOf(id)])
      };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, MAX_ITEMS)
    .map(({ place, score, overlapNames }) => ({
      id: place.id,
      name: place.name,
      area: place.area,
      note: place.note,
      reason: score > 0
        ? '靠近' + overlapNames.join('、')
        : '市内备选，具体以地图与官方信息为准'
    }));
}

function isHighSpeedStation(station) {
  return station.highSpeed !== false;
}

function recommendForDay(trip, day, options) {
  const opts = options || {};
  const resolved = resolveCity(trip, day);
  const city = resolved.city;
  const text = day ? getAllText(day) : '';
  const areas = matchedAreas(city, text);
  const provided = (trip && trip.provided) || { stations: [], hotels: [] };
  const stationProvided = Array.isArray(provided.stations) && provided.stations.length > 0;
  const hotelProvided = Array.isArray(provided.hotels) && provided.hotels.length > 0;

  const stationResult = {
    suppressed: stationProvided,
    reason: stationProvided ? 'provided' : (city ? null : 'no-city'),
    providedNames: (provided.stations || []).map((item) => item.name),
    items: []
  };
  const hotelResult = {
    suppressed: hotelProvided,
    reason: hotelProvided ? 'provided' : (city ? null : 'no-city'),
    providedNames: (provided.hotels || []).map((item) => item.name),
    items: []
  };
  if (city && !stationProvided) {
    stationResult.items = rankPlaces(city.stations, areas, isHighSpeedStation);
  }
  if (city && !hotelProvided) {
    hotelResult.items = rankPlaces(city.hotels, areas, null);
  }

  return {
    cityId: city ? city.id : null,
    cityName: city ? city.name : '',
    citySource: resolved.source,
    matchedAreas: areas.map((area) => ({ id: area.id, name: area.name })),
    stations: stationResult,
    hotels: hotelResult,
    catalogVersion: require('../data/catalog').CATALOG_VERSION,
    disclaimer: opts.disclaimer || '内置参考目录，非实时数据；车次、价格、评分与余房请以铁路12306及酒店官方渠道为准。'
  };
}

function listCities() {
  return CITIES.map((city) => ({ id: city.id, name: city.name }));
}

module.exports = {
  MAX_ITEMS,
  resolveCity,
  recommendForDay,
  listCities,
  collectDayText
};
