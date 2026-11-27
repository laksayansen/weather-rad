/* =========================================================
   main.js
   Connects everything:
     click a city → static + glide → weather visuals → pick music → play
   and keeps the weather live by fetching it every 10 minutes.
   ========================================================= */

const REFRESH_MS = 10 * 60 * 1000;

const state = {
  weather: [],         // one weather object per city, same order as CITIES
  selected: -1,        // index of the city playing
  mood: 'auto',        // 'auto' = weather decides, or a GENRES key
  genre: null,         // the style playing now
  freqShown: null      // frequency on the dial, for the tuning animation
};

/* ---------- Page elements ---------- */
const el = {
  stage: document.getElementById('stage'),
  ring: document.getElementById('ring'),
  sky: document.getElementById('sky'),
  backdrop: document.getElementById('backdrop'),
  status: document.getElementById('status'),
  freq: document.getElementById('freq'),
  city: document.getElementById('cityName'),
  conditions: document.getElementById('conditions'),
  rule: document.getElementById('rule'),
  stationName: document.getElementById('stationName'),
  stationMeta: document.getElementById('stationMeta'),
  fontCredits: document.getElementById('fontCredits'),
  playBtn: document.getElementById('playBtn'),
  skipBtn: document.getElementById('skipBtn'),
  volume: document.getElementById('volume'),
  ambience: document.getElementById('ambience'),
  moods: document.getElementById('moods'),
  photoCredits: document.getElementById('photoCredits')
};

/* ---------- Start ---------- */
function init() {
  Ring.build(CITIES, el.stage, el.ring, selectCity);
  Sky.init(el.sky);
  buildMoodChips();
  buildCredits();
  setupPlayer();
  setupDialogs();

  loadWeather();
  setInterval(loadWeather, REFRESH_MS);
  setInterval(updateClock, 20 * 1000);

  window.addEventListener('resize', fitCityName);
  document.fonts.ready.then(fitCityName);
}

/* ---------- Weather ---------- */
async function loadWeather() {
  try {
    state.weather = await fetchWeather(CITIES);
    Ring.showWeather(state.weather, CITIES);

    const avgWind = state.weather.reduce((sum, w) => sum + w.wind, 0) / state.weather.length;
    if (state.selected < 0) Ring.setWind(avgWind);
    else applyWeather(state.selected);

    el.status.textContent = `Live weather for ${CITIES.length} cities, updated ${timeNow()}`;
  } catch (error) {
    console.warn('Weather failed:', error);
    el.status.textContent = 'Live weather didn’t load. Trying again in a minute.';
    setTimeout(loadWeather, 60 * 1000);
  }
}

/* Weather → photo, sky layer, ring speed, rain/wind sound, dial text. */
function applyWeather(index) {
  const city = CITIES[index];
  const weather = state.weather[index];
  setBackdrop(index, weather);
  Sky.set(weather);
  Sound.setWeather(weather);
  if (weather) Ring.setWind(weather.wind);
  writeConditions(city, weather);
}

/* ---------- Choosing a city ---------- */
function selectCity(index) {
  Sound.ensure();
  Sound.tuneStatic();

  state.selected = index;
  document.body.classList.add('has-selection');
  Ring.select(index);

  const city = CITIES[index];
  rollFrequency(city.freq);
  el.city.textContent = city.name;
  Theme.applyCity(city);
  fitCityName();
  // Fit again once this city's typeface has downloaded.
  document.fonts.load(`${city.font.weight} 48px "${city.font.family}"`, city.name)
    .then(fitCityName)
    .catch(() => {});

  applyWeather(index);
  tune();
}

/* Pick the music (weather or the person's choice), restyle, and search for stations. */
function tune() {
  const city = CITIES[state.selected];
  const weather = state.weather[state.selected];
  state.genre = state.mood === 'auto' ? genreFor(weather) : state.mood;

  Theme.applyGenre(state.genre);
  updateMoodChips();
  writeRule(weather);
  Player.tune(city, state.genre);
}

/* ---------- Dial text ---------- */
function writeConditions(city, weather) {
  const time = localTime(city);
  if (!weather) {
    el.conditions.textContent = `${time} in ${city.name}. Weather is still loading.`;
    return;
  }
  el.conditions.textContent =
    `${time} in ${city.name}. ${Math.round(weather.temp)}°C, ${weather.description}, ` +
    `wind ${Math.round(weather.wind)} km/h.`;
}

function writeRule(weather) {
  const label = GENRES[state.genre].label.toLowerCase();
  el.rule.textContent = state.mood === 'auto'
    ? `${weatherReason(weather)} so it’s tuned to ${label}.`
    : `You picked ${label}.`;
}

function updateClock() {
  if (state.selected >= 0) writeConditions(CITIES[state.selected], state.weather[state.selected]);
}

/* Roll the frequency number from the old station to the new one. */
function rollFrequency(to) {
  const from = state.freqShown ?? to - 3;
  state.freqShown = to;
  const start = performance.now();
  const duration = 650;

  function step(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.freq.textContent = `${(from + (to - from) * eased).toFixed(1)} FM`;
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

/* Shrink the city name until it fits the empty middle of the ring. */
function fitCityName() {
  el.city.style.fontSize = '';
  const maxWidth = el.city.parentElement.clientWidth;
  let size = parseFloat(getComputedStyle(el.city).fontSize);
  while (el.city.scrollWidth > maxWidth && size > 22) {
    size -= 2;
    el.city.style.fontSize = `${size}px`;
  }
}

/* The chosen city's photo, large and faded, behind the dial. */
function setBackdrop(index, weather) {
  const city = CITIES[index];
  const image = Ring.hasPhoto(index)
    ? `url("${city.image}")`
    : `radial-gradient(closest-side, ${weather ? temperatureColor(weather.temp) : '#444'}, transparent)`;

  if (el.backdrop.dataset.city !== city.slug) {
    el.backdrop.classList.remove('is-visible');
    setTimeout(() => {
      el.backdrop.style.backgroundImage = image;
      el.backdrop.dataset.city = city.slug;
      el.backdrop.classList.add('is-visible');
    }, 250);
  }
  el.backdrop.style.filter = photoFilterFor(weather);
}

/* ---------- Player ---------- */
function setupPlayer() {
  let savedVolume = 0.8;
  try { savedVolume = parseFloat(localStorage.getItem('wr-volume')) || 0.8; } catch (e) { /* storage blocked */ }
  el.volume.value = savedVolume;
  Player.setVolume(savedVolume);
  Sound.setVolume(savedVolume);

  el.volume.addEventListener('input', () => {
    const value = parseFloat(el.volume.value);
    Player.setVolume(value);
    Sound.setVolume(value);
    try { localStorage.setItem('wr-volume', value); } catch (e) { /* storage blocked */ }
  });

  el.ambience.addEventListener('change', () => {
    Sound.ensure();
    Sound.setEnabled(el.ambience.checked);
  });

  el.playBtn.addEventListener('click', () => {
    const playing = Player.togglePlay();
    el.playBtn.textContent = playing ? 'Pause' : 'Play';
    el.playBtn.classList.remove('needs-press');
    if (playing) setPlayState('tuning');
  });

  el.skipBtn.addEventListener('click', () => {
    Sound.tuneStatic();
    Player.next();
  });

  Player.on('searching', ({ city, genreKey }) => {
    setPlayState('tuning');
    el.stationName.textContent = 'Tuning…';
    el.stationMeta.textContent = `Looking for ${GENRES[genreKey].label.toLowerCase()} stations in ${city.country}`;
    el.playBtn.disabled = true;
    el.skipBtn.disabled = true;
  });

  Player.on('connecting', station => {
    setPlayState('tuning');
    el.stationName.textContent = cleanName(station.name);
    el.stationMeta.textContent = 'Connecting…';
    el.playBtn.disabled = false;
    el.playBtn.textContent = 'Pause';
    el.skipBtn.disabled = false;
  });

  Player.on('playing', station => {
    setPlayState('playing');
    el.stationName.textContent = cleanName(station.name);
    el.stationMeta.textContent = describeStation(station);
    Theme.setGrain(station.bitrate);
  });

  Player.on('buffering', () => setPlayState('tuning'));
  Player.on('paused', () => setPlayState('paused'));

  Player.on('blocked', () => {
    setPlayState('paused');
    el.playBtn.textContent = 'Play';
    el.playBtn.classList.add('needs-press');
    el.stationMeta.textContent = 'Your browser needs one more click. Press Play to start listening.';
  });

  Player.on('empty', () => {
    setPlayState('paused');
    el.stationName.textContent = 'No station answered';
    el.stationMeta.textContent = 'Press Next station to search again, or pick another style of music.';
    el.playBtn.disabled = true;
  });

  Player.on('offline', () => {
    setPlayState('paused');
    el.stationName.textContent = 'The station directory is offline';
    el.stationMeta.textContent = 'Check your connection, then click the city again.';
  });
}

function setPlayState(mode) {
  document.body.classList.toggle('is-playing', mode === 'playing');
  document.body.classList.toggle('is-tuning', mode === 'tuning');
}

/* Explain where the station came from, especially when the fallback was used. */
function describeStation(station) {
  const city = CITIES[state.selected];
  const genre = GENRES[state.genre].label.toLowerCase();
  const quality = station.bitrate ? `, ${station.bitrate} kbps` : '';
  if (station.match === 'local-genre') return `${GENRES[state.genre].label} from ${city.country}${quality}`;
  if (station.match === 'local') return `No ${genre} stations in ${city.country} answered, so this is a popular local station${quality}`;
  const from = station.country ? ` from ${station.country}` : '';
  return `No stations in ${city.country} answered, so this is ${genre}${from}${quality}`;
}

function cleanName(name) {
  const trimmed = (name || 'Unnamed station').replace(/\s+/g, ' ').trim();
  return trimmed.length > 60 ? `${trimmed.slice(0, 57)}…` : trimmed;
}

/* ---------- Music chips ---------- */
function buildMoodChips() {
  const options = [['auto', 'Weather picks'], ...Object.entries(GENRES).map(([key, g]) => [key, g.label])];
  for (const [key, label] of options) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.dataset.mood = key;
    chip.textContent = label;
    chip.setAttribute('aria-pressed', key === state.mood ? 'true' : 'false');
    chip.addEventListener('click', () => {
      state.mood = key;
      updateMoodChips();
      if (state.selected >= 0) {
        Sound.tuneStatic();
        tune();
      }
    });
    el.moods.appendChild(chip);
  }
}

function updateMoodChips() {
  el.moods.querySelectorAll('.chip').forEach(chip => {
    chip.setAttribute('aria-pressed', chip.dataset.mood === state.mood ? 'true' : 'false');
  });
}

/* ---------- About + Credits ---------- */
function setupDialogs() {
  document.querySelectorAll('[data-open]').forEach(button => {
    button.addEventListener('click', () => document.getElementById(button.dataset.open).showModal());
  });
  // Click outside the panel to close it.
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  });
}

function buildCredits() {
  for (const city of CITIES) {
    const photo = document.createElement('li');
    photo.textContent = `${city.name}: ${city.credit || 'credit to be added'}`;
    el.photoCredits.appendChild(photo);

    const font = document.createElement('li');
    font.textContent = `${city.name}: ${city.font.family}, ${city.font.why}`;
    el.fontCredits.appendChild(font);
  }
}

/* ---------- Time helpers ---------- */
function localTime(city) {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: city.tz }).format(new Date());
}

function timeNow() {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date());
}

init();
