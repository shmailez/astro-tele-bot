import {
  ZODIAC_SIGNS,
  PLANET_METADATA,
  ASPECT_DEFS,
  MOON_PHASES,
  TRANSIT_TONES,
  NATAL_NUANCES,
} from './dictionary.js';

const D2R = Math.PI / 180;
const norm360 = (x) => ((x % 360) + 360) % 360;
const sinD = (x) => Math.sin(x * D2R);

const ORBITAL_ELEMENTS = {
  mercury: { a: 0.38709927, da: 0.00000037,  e: 0.20563593, de: 0.00001906,  I: 7.00497902,   dI: -0.00594749, L: 252.25032350, dL: 149472.67411175, P: 77.45779628,   dP: 0.16047689,  N: 48.33076593,  dN: -0.12534081 },
  venus:   { a: 0.72333566, da: 0.00000390,  e: 0.00677672, de: -0.00004107, I: 3.39467605,   dI: -0.00078890, L: 181.97909950, dL: 58517.81538729,  P: 131.60246718,  dP: 0.00268329,  N: 76.67984255,  dN: -0.27769418 },
  earth:   { a: 1.00000261, da: 0.00000562,  e: 0.01671123, de: -0.00004392, I: -0.00001531,  dI: -0.01294668, L: 100.46457166, dL: 35999.37244981,  P: 102.93768193,  dP: 0.32327364,  N: 0.0,          dN: 0.0 },
  mars:    { a: 1.52371034, da: 0.00001847,  e: 0.09339410, de: 0.00007882,  I: 1.84969142,   dI: -0.00813131, L: -4.55343205,  dL: 19140.30268499,  P: -23.94362959,  dP: 0.44441088,  N: 49.55953891,  dN: -0.29257343 },
  jupiter: { a: 5.20288700, da: -0.00011607, e: 0.04838624, de: -0.00013253, I: 1.30439695,   dI: -0.00183714, L: 34.39644051,  dL: 3034.74612775,   P: 14.72847983,   dP: 0.21252668,  N: 100.47390909, dN: 0.20469106 },
  saturn:  { a: 9.53667594, da: -0.00125060, e: 0.05386179, de: -0.00050991, I: 2.48599187,   dI: 0.00193609,  L: 49.95424423,  dL: 1222.49362201,   P: 92.59887831,   dP: -0.41897216, N: 113.66242448, dN: -0.28867794 },
  uranus:  { a: 19.18916464, da: -0.00196176, e: 0.04725744, de: -0.00004397, I: 0.77263783,  dI: -0.00242939, L: 313.23810451, dL: 428.48202785,    P: 170.95427630,  dP: 0.40805281,  N: 74.01692503,  dN: 0.04240589 },
  neptune: { a: 30.06992276, da: 0.00026291, e: 0.00859048, de: 0.00005105,  I: 1.77004347,   dI: 0.00035372,  L: -55.12002969, dL: 218.45945325,    P: 44.96476227,   dP: -0.32241464, N: 131.78422574, dN: -0.00508664 },
  pluto:   { a: 39.48211675, da: -0.00031596, e: 0.24882730, de: 0.00005170, I: 17.14001206,  dI: 0.00004818,  L: 238.92903833, dL: 145.20780515,    P: 224.06891629,  dP: -0.04062942, N: 110.30393684, dN: -0.01183482 },
};

const TRANSIT_WEIGHT = {
  pluto: 0, neptune: 1, uranus: 2, saturn: 3, jupiter: 4,
  mars: 5, sun: 6, venus: 7, mercury: 8, moon: 9,
};

export function getJulianDay(y, m, d, h = 0) {
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + h / 24 + B - 1524.5;
}

function solveKepler(Mdeg, e) {
  let E = Mdeg * D2R;
  const M = E;
  for (let k = 0; k < 10; k++) {
    E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  return E;
}

function heliocentric(el, T) {
  const e = el.e + el.de * T;
  const I = (el.I + el.dI * T) * D2R;
  const L = el.L + el.dL * T;
  const P = el.P + el.dP * T;
  const N = (el.N + el.dN * T) * D2R;
  const M = norm360(L - P);
  const E = solveKepler(M, e);
  const xp = el.a * (Math.cos(E) - e);
  const yp = el.a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = (P - (el.N + el.dN * T)) * D2R;
  const cw = Math.cos(w), sw = Math.sin(w);
  const cN = Math.cos(N), sN = Math.sin(N);
  const cI = Math.cos(I), sI = Math.sin(I);
  return {
    x: (cN * cw - sN * sw * cI) * xp + (-cN * sw - sN * cw * cI) * yp,
    y: (sN * cw + cN * sw * cI) * xp + (-sN * sw + cN * cw * cI) * yp,
    z: (sw * sI) * xp + (cw * sI) * yp,
  };
}

function moonLongitude(d) {
  const N = norm360(125.1228 - 0.0529538083 * d);
  const i = 5.1454;
  const w = norm360(318.0634 + 0.1643573223 * d);
  const e = 0.054900;
  const M = norm360(115.3654 + 13.0649929509 * d);

  const E = solveKepler(M, e);
  const xv = Math.cos(E) - e;
  const yv = Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv);
  const r = Math.sqrt(xv * xv + yv * yv);

  const u = v + w * D2R;
  const nr = N * D2R, ir = i * D2R;
  const xh = r * (Math.cos(nr) * Math.cos(u) - Math.sin(nr) * Math.sin(u) * Math.cos(ir));
  const yh = r * (Math.sin(nr) * Math.cos(u) + Math.cos(nr) * Math.sin(u) * Math.cos(ir));
  let lon = Math.atan2(yh, xh) / D2R;

  const Ms = norm360(356.0470 + 0.9856002585 * d);
  const ws = norm360(282.9404 + 0.0000470935 * d);
  const Lm = norm360(N + w + M);
  const D = norm360(Lm - norm360(ws + Ms));
  const F = norm360(Lm - N);

  lon += -1.274 * sinD(M - 2 * D)
         + 0.658 * sinD(2 * D)
         - 0.186 * sinD(Ms)
         - 0.059 * sinD(2 * M - 2 * D)
         - 0.057 * sinD(M - 2 * D + Ms)
         + 0.053 * sinD(M + 2 * D)
         + 0.046 * sinD(2 * D - Ms)
         + 0.041 * sinD(M - Ms)
         - 0.035 * sinD(D)
         - 0.031 * sinD(M + Ms)
         - 0.015 * sinD(2 * F - 2 * D)
         + 0.011 * sinD(M - 4 * D);

  return norm360(lon);
}

export function getPlanetaryLongitudes(d) {
  const T = d / 36525.0;
  const precession = 5029.0966 * T / 3600.0;
  const earth = heliocentric(ORBITAL_ELEMENTS.earth, T);

  const geoLon = (key) => {
    const h = heliocentric(ORBITAL_ELEMENTS[key], T);
    return norm360(Math.atan2(h.y - earth.y, h.x - earth.x) / D2R + precession);
  };

  return {
    sun:     norm360(Math.atan2(-earth.y, -earth.x) / D2R + precession),
    moon:    moonLongitude(d + 1.5),
    mercury: geoLon('mercury'),
    venus:   geoLon('venus'),
    mars:    geoLon('mars'),
    jupiter: geoLon('jupiter'),
    saturn:  geoLon('saturn'),
    uranus:  geoLon('uranus'),
    neptune: geoLon('neptune'),
    pluto:   geoLon('pluto'),
  };
}

export function formatZodiac(longitude) {
  const norm = norm360(longitude);
  const signIndex = Math.floor(norm / 30);
  const degInSign = norm % 30;
  const degrees = Math.floor(degInSign);
  const minutes = Math.floor((degInSign - degrees) * 60);

  return {
    sign: ZODIAC_SIGNS[signIndex],
    degrees,
    minutes,
    raw: norm,
  };
}

/**
 * Рассчитывает натальную карту для объекта { year, month, day, hour, minute } (UTC).
 */
export function calculateNatalChart({ year, month, day, hour = 12, minute = 0 }) {
  const jd = getJulianDay(year, month, day, hour + minute / 60);
  const d = jd - 2451545.0;
  const lons = getPlanetaryLongitudes(d);
  const lonsPrev = getPlanetaryLongitudes(d - 1);

  return PLANET_METADATA.map((meta) => {
    const raw = lons[meta.id];
    const retro = meta.id !== 'sun' && meta.id !== 'moon' && norm360(raw - lonsPrev[meta.id]) > 180;
    return {
      meta,
      retro,
      ...formatZodiac(raw),
    };
  });
}

function getSkyAtUtcDate(date) {
  const jd = getJulianDay(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    date.getUTCHours() + date.getUTCMinutes() / 60
  );
  const d = jd - 2451545.0;
  const lons = getPlanetaryLongitudes(d);
  const lonsPrev = getPlanetaryLongitudes(d - 1);

  return PLANET_METADATA.map((meta) => ({
    meta,
    lon: lons[meta.id],
    retro: meta.id !== 'sun' && meta.id !== 'moon' && norm360(lons[meta.id] - lonsPrev[meta.id]) > 180,
  }));
}

function getMoonPhaseName(elong) {
  for (const [limit, label] of MOON_PHASES) {
    if (elong < limit) return label;
  }
  return MOON_PHASES[0][1];
}

/**
 * Собирает транзиты к натальной карте на заданный период: 'day' | 'week' | 'month' | 'year'.
 */
export function calculateTransitsForPeriod(natalChart, period = 'day', baseDate = new Date()) {
  const periodConfig = {
    day:   { days: 0,   step: 1,  orb: 3.0, excludeMoon: false },
    week:  { days: 7,   step: 1,  orb: 2.5, excludeMoon: true },
    month: { days: 30,  step: 3,  orb: 2.0, excludeMoon: true },
    year:  { days: 365, step: 10, orb: 1.5, excludeMoon: true },
  };

  const cfg = periodConfig[period] || periodConfig.day;
  const currentSky = getSkyAtUtcDate(baseDate);

  // Фаза Луны и ретроградность на момент запроса
  const sunLon = currentSky.find((p) => p.meta.id === 'sun').lon;
  const moonLon = currentSky.find((p) => p.meta.id === 'moon').lon;
  const elong = norm360(moonLon - sunLon);
  const illumination = Math.round(((1 - Math.cos(elong * D2R)) / 2) * 100);
  const retrogradePlanets = currentSky.filter((p) => p.retro).map((p) => p.meta.name);

  // Агрегация транзитов по контрольным точкам периода (берём минимальный орб для каждой пары)
  const bestHits = new Map();

  for (let offset = 0; offset <= cfg.days; offset += cfg.step) {
    const sampleDate = new Date(baseDate.getTime() + offset * 86400_000);
    const sky = offset === 0 ? currentSky : getSkyAtUtcDate(sampleDate);

    for (const tPlanet of sky) {
      if (cfg.excludeMoon && tPlanet.meta.id === 'moon') continue;

      for (const nPlanet of natalChart) {
        const dist = norm360(tPlanet.lon - nPlanet.raw);
        const diff = Math.min(dist, 360 - dist);

        for (const aspect of ASPECT_DEFS) {
          const orb = Math.abs(diff - aspect.angle);
          if (orb <= cfg.orb) {
            const pairKey = `${tPlanet.meta.id}_${aspect.key}_${nPlanet.meta.id}`;
            const existing = bestHits.get(pairKey);

            if (!existing || orb < existing.orb) {
              bestHits.set(pairKey, {
                transitPlanet: tPlanet.meta.name,
                transitId: tPlanet.meta.id,
                isRetro: tPlanet.retro,
                aspect: aspect.name,
                aspectSymbol: aspect.symbol,
                natalPlanet: nPlanet.meta.name,
                natalSign: nPlanet.sign.name,
                orb: Number(orb.toFixed(1)),
                meaning: `${TRANSIT_TONES[tPlanet.meta.id][aspect.key]} (${NATAL_NUANCES[nPlanet.meta.id]})`,
              });
            }
          }
        }
      }
    }
  }

  const hits = Array.from(bestHits.values()).sort(
    (a, b) => TRANSIT_WEIGHT[a.transitId] - TRANSIT_WEIGHT[b.transitId] || a.orb - b.orb
  );

  return {
    period,
    moonPhase: `${getMoonPhaseName(elong)} (${illumination}%)`,
    retrogradePlanets,
    transits: hits.slice(0, 8), // Топ-8 самых значимых транзитов для ИИ и фоллбэка
  };
}
