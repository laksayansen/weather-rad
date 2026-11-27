/* =========================================================
   radio.js
   API 2: Radio Browser (https://www.radio-browser.info) — free, no key.

   1. The weather picks a style of music (GENRES + genreFor).
   2. findStations() searches for live stations in that city's country.
   3. Player plays them, and skips any station that doesn't answer.
   ========================================================= */

/* Each style of music: search tags + the accent colour it gives the site. */
const GENRES = {
  pop:       { label: 'Pop',       tags: ['pop', 'top 40', 'dance'],          accent: '#FF5BA7' },
  jazz:      { label: 'Jazz',      tags: ['jazz', 'blues', 'soul'],           accent: '#E8A33D' },
  indie:     { label: 'Indie',     tags: ['indie', 'alternative'],            accent: '#7FD1B9' },
  ambient:   { label: 'Ambient',   tags: ['ambient', 'chillout', 'downtempo'], accent: '#9DB7FF' },
  classical: { label: 'Classical', tags: ['classical', 'piano', 'orchestra'], accent: '#F1E6C8' },
  rock:      { label: 'Rock',      tags: ['rock', 'metal', 'punk'],           accent: '#FF3B2F' },
  lounge:    { label: 'Lounge',    tags: ['lounge', 'chillout', 'lofi'],      accent: '#C98BFF' }
};

/* The rule: which weather plays which music. */
function genreFor(weather) {
  if (!weather) return 'indie';
  if (weather.category === 'clear') return weather.isDay ? 'pop' : 'lounge';
  const rules = { cloudy: 'indie', fog: 'ambient', rain: 'jazz', snow: 'classical', storm: 'rock' };
  return rules[weather.category] || 'indie';
}

/* Words for the dial, e.g. "Rain, so it's tuned to jazz." */
function weatherReason(weather) {
  if (!weather) return 'Weather is still loading,';
  if (weather.category === 'clear') return weather.isDay ? 'Clear skies,' : 'A clear night,';
  const reasons = { cloudy: 'Clouds overhead,', fog: 'Fog,', rain: 'Rain,', snow: 'Snow,', storm: 'A storm,' };
  return reasons[weather.category];
}

/* ---------- Station search ---------- */

// Radio Browser runs on several mirror servers. If one is down, try the next.
const RADIO_SERVERS = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info'
];
let serverIndex = 0;

async function fetchWithTimeout(url, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function radioRequest(params) {
  const query = new URLSearchParams({
    hidebroken: 'true',     // skip stations that failed Radio Browser's own check
    order: 'clickcount',    // most-listened first
    reverse: 'true',
    limit: '40',
    ...params
  });

  for (let i = 0; i < RADIO_SERVERS.length; i++) {
    const server = RADIO_SERVERS[(serverIndex + i) % RADIO_SERVERS.length];
    try {
      const response = await fetchWithTimeout(`${server}/json/stations/search?${query}`, 7000);
      if (response.ok) {
        serverIndex = (serverIndex + i) % RADIO_SERVERS.length;
        return await response.json();
      }
    } catch (error) {
      // try the next server
    }
  }
  throw new Error('No Radio Browser server answered');
}

/* A station is usable if the browser can play it from a secure (https) page. */
function isPlayable(station) {
  const url = station.url_resolved || '';
  const codec = (station.codec || '').toUpperCase();
  return url.startsWith('https://') &&
         !station.hls &&
         ['MP3', 'AAC', 'AAC+'].includes(codec);
}

/*
  Fallback chain:
    1. stations in the city's country with a matching tag
    2. any popular station in that country
    3. the matching style from anywhere
  Each station remembers which step found it, so the player can explain it.
*/
async function findStations(city, genreKey) {
  const genre = GENRES[genreKey];
  const found = [];
  const seen = new Set();
  let anyAnswer = false;

  // Run one step of the chain: several searches at once, keep the playable stations.
  async function search(paramList, match) {
    const results = await Promise.allSettled(paramList.map(radioRequest));
    for (const result of results) {
      if (result.status !== 'fulfilled') continue;
      anyAnswer = true;
      for (const station of result.value) {
        if (!seen.has(station.stationuuid) && isPlayable(station)) {
          seen.add(station.stationuuid);
          found.push({ ...station, match });
        }
      }
    }
  }

  await search(genre.tags.map(tag => ({ countrycode: city.code, tag })), 'local-genre');
  if (found.length < 6) await search([{ countrycode: city.code }], 'local');
  if (found.length < 6) await search(genre.tags.map(tag => ({ tag })), 'global-genre');

  if (!anyAnswer) throw new Error('No Radio Browser server answered');

  // Light shuffle inside each group, so "Next station" doesn't always give the same order.
  const order = ['local-genre', 'local', 'global-genre'];
  return order.flatMap(match => shuffle(found.filter(s => s.match === match).slice(0, 12)));
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/* ---------- Player ---------- */

const Player = (() => {
  const audio = document.getElementById('audio');
  const listeners = {};
  let queue = [];
  let position = -1;
  let tuneId = 0;        // stops an old search from overriding a newer one
  let attemptId = 0;     // stops an old station's error from skipping the new one
  let giveUpTimer = null;

  function on(event, handler) { listeners[event] = handler; }
  function emit(event, data) { if (listeners[event]) listeners[event](data); }

  async function tune(city, genreKey) {
    const myId = ++tuneId;
    stopTimer();
    audio.pause();
    emit('searching', { city, genreKey });

    let stations = [];
    try {
      stations = await findStations(city, genreKey);
    } catch (error) {
      if (myId === tuneId) emit('offline', error);
      return;
    }
    if (myId !== tuneId) return;   // the person already picked another city

    queue = stations;
    position = -1;
    next();
  }

  function next() {
    stopTimer();
    position++;
    if (position >= queue.length) {
      emit('empty');
      return;
    }

    const station = queue[position];
    const myAttempt = ++attemptId;
    emit('connecting', station);

    audio.src = station.url_resolved;
    audio.play().catch(error => {
      if (myAttempt !== attemptId) return;
      if (error.name === 'NotAllowedError') emit('blocked', station);   // browser wants a click first
    });

    // If the stream hasn't started in 9 seconds, move on.
    giveUpTimer = setTimeout(() => {
      if (myAttempt === attemptId) next();
    }, 9000);

    audio.onplaying = () => {
      if (myAttempt !== attemptId) return;
      stopTimer();
      emit('playing', station);
    };
    audio.onerror = () => {
      if (myAttempt === attemptId) next();
    };
    audio.onwaiting = () => {
      if (myAttempt === attemptId) emit('buffering', station);
    };
  }

  function stopTimer() {
    clearTimeout(giveUpTimer);
    giveUpTimer = null;
  }

  function togglePlay() {
    if (audio.paused) {
      // Live streams: reload so you hear what's on now, not what was buffered.
      audio.load();
      audio.play().catch(() => {});
      return true;
    }
    stopTimer();
    audio.pause();
    emit('paused', queue[position]);
    return false;
  }

  function setVolume(value) { audio.volume = value; }
  function current() { return queue[position]; }

  return { on, tune, next, togglePlay, setVolume, current };
})();
