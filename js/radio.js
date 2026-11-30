/* =========================================================
   radio.js
   API 2: Radio Browser (https://www.radio-browser.info) — free, no key.

   1. The weather picks a style of music (GENRES + genreFor).
   2. findStations() searches for live stations in that city's country.
   3. Player plays them, and skips any station that doesn't answer.
   ========================================================= */

/* Each style of music: search tags + the accent colour it gives the site. */
const GENRES = {
  pop:       { label: 'Pop',       tags: ['pop', 'top 40', 'hits'],              accent: '#FF6FB5' },
  jazz:      { label: 'Jazz',      tags: ['jazz', 'smooth jazz', 'blues'],       accent: '#F2A93B' },
  indie:     { label: 'Indie',     tags: ['indie', 'alternative', 'indie rock'], accent: '#6FD6B4' },
  ambient:   { label: 'Ambient',   tags: ['ambient', 'chillout', 'downtempo'],   accent: '#8FB2FF' },
  classical: { label: 'Classical', tags: ['classical', 'orchestra', 'piano'],    accent: '#EDE3C6' },
  rock:      { label: 'Rock',      tags: ['rock', 'classic rock', 'hard rock'],  accent: '#FF4433' },
  lounge:    { label: 'Lounge',    tags: ['lounge', 'lofi', 'chill'],            accent: '#C38CFF' }
};

/* ---------- The rule: weather picks the music ----------
   clear day = pop, clear night = lounge, cloudy = indie,
   fog = ambient, rain = jazz, snow = classical, storm = rock */
const WEATHER_TO_MUSIC = {
  cloudy: 'indie',
  fog: 'ambient',
  rain: 'jazz',
  snow: 'classical',
  storm: 'rock'
};

function genreFor(weather) {
  if (!weather) return 'indie';
  if (weather.category === 'clear') return weather.isDay ? 'pop' : 'lounge';
  return WEATHER_TO_MUSIC[weather.category] || 'indie';
}

/* Words for the dial, using the live description.
   For example "Light rain, so it's tuned to jazz." */
function weatherReason(weather) {
  if (!weather) return 'Weather is still loading,';
  const words = weather.description.charAt(0).toUpperCase() + weather.description.slice(1);
  if (weather.category === 'clear' && !weather.isDay) return `${words} tonight,`;
  return `${words},`;
}

/* ---------- Talking to Radio Browser ----------
   Radio Browser runs on several mirror servers. Their guide asks
   apps to pick one at random, and to try another if it's down. */
const RadioBrowser = (() => {
  const SERVERS = [
    'https://de1.api.radio-browser.info',
    'https://de2.api.radio-browser.info',
    'https://nl1.api.radio-browser.info',
    'https://at1.api.radio-browser.info'
  ];
  let first = Math.floor(Math.random() * SERVERS.length);

  async function search(params) {
    const query = new URLSearchParams({
      hidebroken: 'true',       // skip stations that failed Radio Browser's own check
      order: 'clickcount',      // most listened first
      reverse: 'true',
      limit: '50',
      ...params
    });

    for (let tries = 0; tries < SERVERS.length; tries++) {
      const server = SERVERS[(first + tries) % SERVERS.length];
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const response = await fetch(`${server}/json/stations/search?${query}`, { signal: controller.signal });
        if (response.ok) {
          first = (first + tries) % SERVERS.length;   // remember the server that worked
          return await response.json();
        }
      } catch (error) {
        // this server is down or slow, so try the next one
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error('No Radio Browser server answered');
  }

  return { search };
})();

/* A station can only play here if its stream is secure (https),
   is a normal audio stream, and uses a format every browser plays. */
const PLAYABLE_FORMATS = ['MP3', 'AAC', 'AAC+'];

function canPlay(station) {
  const url = (station.url_resolved || '').toLowerCase();
  const format = (station.codec || '').toUpperCase();
  return url.startsWith('https://') &&
         !station.hls &&
         !/\.(m3u8?|pls)(\?|$)/.test(url) &&
         PLAYABLE_FORMATS.includes(format);
}

/* ---------- Finding stations: the backup plan ----------
     Step 1  stations in the city's country playing that style
     Step 2  any popular station in that country
     Step 3  that style from anywhere in the world
   Each step only runs if we still don't have enough stations.
   Every station remembers which step found it, so the player
   can explain where it came from. */
const ENOUGH_STATIONS = 8;

async function findStations(city, genreKey) {
  const tags = GENRES[genreKey].tags;
  const plan = [
    { match: 'local-genre',  searches: tags.map(tag => ({ countrycode: city.code, tag })) },
    { match: 'local',        searches: [{ countrycode: city.code }] },
    { match: 'global-genre', searches: tags.map(tag => ({ tag })) }
  ];

  const picked = [];
  const seenIds = new Set();
  const seenStreams = new Set();
  let anyServerAnswered = false;

  for (const step of plan) {
    if (picked.length >= ENOUGH_STATIONS) break;

    // Run all the searches for this step at the same time.
    const answers = await Promise.allSettled(step.searches.map(RadioBrowser.search));
    const group = [];
    for (const answer of answers) {
      if (answer.status !== 'fulfilled') continue;
      anyServerAnswered = true;
      for (const station of answer.value) {
        // Skip stations we can't play, and the same station listed twice.
        if (!canPlay(station)) continue;
        if (seenIds.has(station.stationuuid) || seenStreams.has(station.url_resolved)) continue;
        seenIds.add(station.stationuuid);
        seenStreams.add(station.url_resolved);
        group.push({ ...station, match: step.match });
      }
    }

    // Keep the 12 most popular from this step, in a random order,
    // so "Next station" feels fresh every time.
    group.sort((a, b) => (b.clickcount || 0) - (a.clickcount || 0));
    picked.push(...shuffle(group.slice(0, 12)));
  }

  if (!anyServerAnswered) throw new Error('No Radio Browser server answered');
  return picked;
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/* ---------- The player ----------
   main.js listens for these moments:
     searching, connecting, playing, buffering,
     paused, blocked, empty, offline */
const Player = (() => {
  const audio = document.getElementById('audio');
  const CONNECT_LIMIT = 10000;    // a station gets 10 seconds to start playing

  const handlers = {};
  let stations = [];
  let index = -1;
  let lastSearch = null;          // the city and style we searched for last
  let searchNumber = 0;           // goes up with every search, so old results can be ignored
  let mode = 'idle';              // idle, searching, connecting, playing or paused
  let watchdog = null;
  let ranOut = false;

  function on(name, handler) {
    (handlers[name] = handlers[name] || []).push(handler);
  }

  function emit(name, data) {
    (handlers[name] || []).forEach(handler => handler(data));
  }

  function current() {
    return stations[index];
  }

  /* Search for stations for a city and a style, then start playing. */
  async function tune(city, genreKey) {
    const mySearch = ++searchNumber;
    lastSearch = { city, genreKey };
    silence();
    mode = 'searching';
    emit('searching', { city, genreKey });

    let found;
    try {
      found = await findStations(city, genreKey);
    } catch (error) {
      if (mySearch === searchNumber) {
        mode = 'idle';
        emit('offline', error);
      }
      return;
    }

    // Someone clicked another city while we were searching, so these results are old.
    if (mySearch !== searchNumber) return;

    stations = found;
    index = -1;
    ranOut = false;
    next();
  }

  /* Play the next station on the list. */
  function next() {
    clearTimeout(watchdog);

    // Out of stations last time? "Next station" searches again.
    if (ranOut && lastSearch) {
      tune(lastSearch.city, lastSearch.genreKey);
      return;
    }

    index++;
    const station = stations[index];
    if (!station) {
      ranOut = true;
      mode = 'idle';
      silence();
      emit('empty');
      return;
    }

    mode = 'connecting';
    emit('connecting', station);
    startStream(station);
  }

  function startStream(station) {
    audio.src = station.url_resolved;
    startWatchdog();
    audio.play().catch(error => {
      // The browser wants a click before it plays sound.
      if (error.name === 'NotAllowedError') {
        clearTimeout(watchdog);
        mode = 'paused';
        emit('blocked', station);
      }
      // Any other problem shows up as an "error" event below.
    });
  }

  /* If a station hasn't started (or has frozen) after 10 seconds, move on. */
  function startWatchdog() {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      if (mode === 'connecting' || mode === 'playing') next();
    }, CONNECT_LIMIT);
  }

  function silence() {
    clearTimeout(watchdog);
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  /* ---------- What the audio element tells us ---------- */
  audio.addEventListener('playing', () => {
    if (mode !== 'connecting' && mode !== 'playing') return;
    clearTimeout(watchdog);
    mode = 'playing';
    emit('playing', current());
  });

  audio.addEventListener('waiting', () => {
    if (mode !== 'playing') return;
    emit('buffering', current());
    startWatchdog();
  });

  audio.addEventListener('error', () => {
    if (mode === 'connecting' || mode === 'playing') next();
  });

  /* ---------- Buttons ---------- */
  function togglePlay() {
    const station = current();
    if (!station) return false;

    if (mode === 'connecting' || mode === 'playing') {
      clearTimeout(watchdog);
      audio.pause();
      mode = 'paused';
      emit('paused', station);
      return false;
    }

    // Live radio: reconnect so you hear what's on now, not what was saved before the pause.
    mode = 'connecting';
    startStream(station);
    return true;
  }

  function setVolume(value) {
    audio.volume = value;
  }

  return { on, tune, next, togglePlay, setVolume, current };
})();
