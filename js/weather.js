/* =========================================================
   weather.js
   API 1: Open-Meteo (https://open-meteo.com). Free, no key.

   1. fetchWeather() gets the current weather for all 19 cities
      in one single request.
   2. Each city's weather is sorted into one of six types:
      clear, cloudy, fog, rain, snow or storm.
   3. photoFilterFor() turns that weather into a CSS filter, so
      every photo looks like the sky above its city right now.
   4. temperatureColor() turns a temperature into a colour,
      from icy blue to hot orange.
   ========================================================= */

const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';

/* Open-Meteo describes the sky with WMO weather codes.
   Each code gets three things:
     the type it belongs to,
     words for the dial,
     how strong it is, from 0 (barely) to 1 (as strong as it gets). */
const WEATHER_CODES = {
  0:  ['clear',  'clear sky',                   0],
  1:  ['clear',  'mainly clear',                0.15],
  2:  ['cloudy', 'partly cloudy',               0.4],
  3:  ['cloudy', 'overcast',                    0.8],
  45: ['fog',    'fog',                         0.6],
  48: ['fog',    'freezing fog',                0.8],
  51: ['rain',   'light drizzle',               0.15],
  53: ['rain',   'drizzle',                     0.25],
  55: ['rain',   'heavy drizzle',               0.35],
  56: ['rain',   'freezing drizzle',            0.25],
  57: ['rain',   'heavy freezing drizzle',      0.4],
  61: ['rain',   'light rain',                  0.35],
  63: ['rain',   'rain',                        0.6],
  65: ['rain',   'heavy rain',                  0.9],
  66: ['rain',   'freezing rain',               0.5],
  67: ['rain',   'heavy freezing rain',         0.85],
  71: ['snow',   'light snow',                  0.3],
  73: ['snow',   'snow',                        0.55],
  75: ['snow',   'heavy snow',                  0.85],
  77: ['snow',   'snow grains',                 0.3],
  80: ['rain',   'light showers',               0.4],
  81: ['rain',   'showers',                     0.65],
  82: ['rain',   'heavy showers',               0.95],
  85: ['snow',   'snow showers',                0.5],
  86: ['snow',   'heavy snow showers',          0.85],
  95: ['storm',  'thunderstorm',                0.75],
  96: ['storm',  'thunderstorm with hail',      0.9],
  99: ['storm',  'thunderstorm with heavy hail', 1]
};

/* Everything we ask Open-Meteo for, for every city. */
const WEATHER_FIELDS = [
  'temperature_2m',
  'apparent_temperature',
  'weather_code',
  'is_day',
  'cloud_cover',
  'precipitation',
  'rain',
  'showers',
  'snowfall',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m'
];

/* ---------- Getting the weather ---------- */

async function fetchWeather(cities) {
  // Open-Meteo takes a list of locations, so all 19 cities fit in one request.
  const params = new URLSearchParams({
    latitude: cities.map(city => city.lat).join(','),
    longitude: cities.map(city => city.lon).join(','),
    current: WEATHER_FIELDS.join(','),
    temperature_unit: 'celsius',
    wind_speed_unit: 'kmh'
  });

  // Give up after 12 seconds so the page can try again later.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  let data;
  try {
    const response = await fetch(`${WEATHER_URL}?${params}`, { signal: controller.signal });
    if (!response.ok) throw new Error(`Open-Meteo answered with ${response.status}`);
    data = await response.json();
  } finally {
    clearTimeout(timer);
  }

  // One city comes back as an object, several come back as a list.
  const results = Array.isArray(data) ? data : [data];
  if (results.length !== cities.length) {
    throw new Error('Open-Meteo sent back a different number of cities');
  }
  return results.map(result => readWeather(result.current));
}

/* Turn Open-Meteo's raw numbers into the weather object the rest of the site uses. */
function readWeather(now) {
  const code = now.weather_code;
  const [category, description, strength] = WEATHER_CODES[code] || guessFromClouds(now.cloud_cover);

  const precip = now.precipitation ?? 0;       // mm
  const snow = now.snowfall ?? 0;              // cm
  const rain = (now.rain ?? 0) + (now.showers ?? 0);

  // The code says how strong it is in words. The measured amount
  // can push it higher, so a downpour always looks like a downpour.
  const measured = category === 'snow' ? snow / 2 : precip / 6;

  return {
    temp: now.temperature_2m ?? 0,
    feelsLike: now.apparent_temperature ?? now.temperature_2m ?? 0,
    code,
    category,
    description,
    isDay: now.is_day === 1,
    cloud: now.cloud_cover ?? 0,
    precip,
    rain,
    snow,
    wind: now.wind_speed_10m ?? 0,             // km/h
    windDir: now.wind_direction_10m ?? 270,    // degrees, where the wind comes from
    gusts: now.wind_gusts_10m ?? 0,
    intensity: clamp(Math.max(strength, measured), 0, 1)
  };
}

/* If a code is ever missing from the list, use the cloud cover instead. */
function guessFromClouds(cloudCover = 0) {
  if (cloudCover > 70) return ['cloudy', 'overcast', 0.8];
  if (cloudCover > 30) return ['cloudy', 'partly cloudy', 0.4];
  return ['clear', 'clear sky', 0];
}

/* ---------- How the weather changes a photo ----------
   The look is moody and cinematic, like a film still:
     clear   warm, rich and a little brighter
     cloudy  flat, grey and quiet
     fog     pale, washed out and soft
     rain    cool blue grey, darker and slightly blurred
     snow    cold, bright and faded
     storm   dark with hard contrast
   Night is added on top and turns any photo deep blue. */

const PHOTO_LOOKS = {
  clear:  'saturate(1.2) contrast(1.06) brightness(1.03) sepia(0.12)',
  cloudy: 'saturate(0.55) contrast(0.92) brightness(0.86)',
  fog:    'saturate(0.3) contrast(0.68) brightness(1.06) blur(0.6px)',
  rain:   'saturate(0.4) contrast(0.9) brightness(0.76) sepia(0.18) hue-rotate(170deg) blur(0.4px)',
  snow:   'saturate(0.35) contrast(0.82) brightness(1.14) sepia(0.12) hue-rotate(175deg)',
  storm:  'saturate(0.55) contrast(1.3) brightness(0.58)'
};

// Sepia gives every colour the same tone, then hue-rotate turns that tone blue.
const NIGHT_LOOK = 'brightness(0.62) sepia(0.45) hue-rotate(185deg) saturate(1.4)';

// Used while the weather is still loading.
const LOADING_LOOK = 'saturate(0.5) brightness(0.75)';

function photoFilterFor(weather) {
  if (!weather) return LOADING_LOOK;
  const look = PHOTO_LOOKS[weather.category] || PHOTO_LOOKS.cloudy;
  return weather.isDay ? look : `${look} ${NIGHT_LOOK}`;
}

/* ---------- Temperature to colour ----------
   Cold is icy blue, mild is a soft neutral, hot is orange.
   Anything below -10°C is full blue, anything above 35°C is full orange. */

const TEMPERATURE_STOPS = [
  [-10, [77, 163, 255]],    // icy blue
  [5,   [150, 200, 232]],   // cool blue
  [15,  [222, 218, 206]],   // neutral
  [25,  [255, 184, 108]],   // warm
  [35,  [255, 110, 48]]     // hot orange
];

function temperatureColor(temp) {
  const stops = TEMPERATURE_STOPS;
  const t = clamp(temp, stops[0][0], stops[stops.length - 1][0]);

  // Find the two stops the temperature sits between, then blend them.
  for (let i = 0; i < stops.length - 1; i++) {
    const [lowTemp, lowColor] = stops[i];
    const [highTemp, highColor] = stops[i + 1];
    if (t <= highTemp) {
      const mix = (t - lowTemp) / (highTemp - lowTemp);
      const rgb = lowColor.map((value, c) => Math.round(value + (highColor[c] - value) * mix));
      return `rgb(${rgb.join(', ')})`;
    }
  }
  return `rgb(${stops[stops.length - 1][1].join(', ')})`;
}

/* ---------- Helpers ---------- */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
