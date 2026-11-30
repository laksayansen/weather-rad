/* =========================================================
   sound.js
   Every sound here is made in the browser with the Web Audio API,
   so there are no audio files to load.

     tuneStatic()  a burst of radio static when tuning to a city
     setWeather()  quiet rain and wind mixed under the music,
                   as strong as they are in that city right now

   Browsers only allow sound after someone clicks, so nothing
   is created until ensure() is called from a click.
   ========================================================= */

const Sound = (() => {
  let ctx = null;
  let master, ambience;
  let rainGain, windGain, windFilter, gustDepth;
  let whiteNoise, brownNoise;

  let volume = 0.8;
  let enabled = true;
  let latestWeather = null;

  // The loudest the rain and wind can get. Kept low so the radio stays on top.
  const RAIN_MAX = 0.16;
  const WIND_MAX = 0.2;

  /* Start the sound engine on the first click. */
  function ensure() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      build();
      setWeather(latestWeather);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  /* ---------- Noise ----------
     White noise is bright and hissy, good for rain and static.
     Brown noise is deep and rumbly, good for wind. */
  function makeNoise(kind) {
    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (kind === 'brown') {
        brown = (brown + 0.02 * white) / 1.02;
        data[i] = brown * 3.5;
      } else {
        data[i] = white;
      }
    }
    return buffer;
  }

  function loopNoise(buffer) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.start();
    return source;
  }

  /* ---------- Build the sound chain once ---------- */
  function build() {
    whiteNoise = makeNoise('white');
    brownNoise = makeNoise('brown');

    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);

    // Rain and wind both go through here, so the checkbox can mute them together.
    ambience = ctx.createGain();
    ambience.gain.value = enabled ? 1 : 0;
    ambience.connect(master);

    // Rain: white noise with the deep and the very sharp parts cut out.
    const rainLowCut = ctx.createBiquadFilter();
    rainLowCut.type = 'highpass';
    rainLowCut.frequency.value = 800;
    const rainHighCut = ctx.createBiquadFilter();
    rainHighCut.type = 'lowpass';
    rainHighCut.frequency.value = 7000;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    loopNoise(whiteNoise).connect(rainLowCut);
    rainLowCut.connect(rainHighCut).connect(rainGain).connect(ambience);

    // Wind: brown noise through a filter that slowly moves, which makes the "whoosh".
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.8;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    loopNoise(brownNoise).connect(windFilter).connect(windGain).connect(ambience);

    // A very slow wave moves the filter up and down.
    const sweep = ctx.createOscillator();
    sweep.frequency.value = 0.11;
    const sweepDepth = ctx.createGain();
    sweepDepth.gain.value = 220;
    sweep.connect(sweepDepth).connect(windFilter.frequency);
    sweep.start();

    // Another slow wave makes the wind louder and softer, like gusts.
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.07;
    gustDepth = ctx.createGain();
    gustDepth.gain.value = 0;
    gust.connect(gustDepth).connect(windGain.gain);
    gust.start();
  }

  /* ---------- Weather sounds ---------- */
  function setWeather(weather) {
    latestWeather = weather;
    if (!ctx) return;

    let rain = 0;
    if (weather) {
      const strength = weather.intensity ?? 0.5;
      if (weather.category === 'rain') rain = 0.25 + 0.75 * strength;
      if (weather.category === 'storm') rain = 0.8 + 0.2 * strength;
    }
    const windAmount = weather ? clamp(weather.wind / 60, 0, 1) : 0;
    const windLevel = windAmount * WIND_MAX;

    fade(rainGain.gain, rain * RAIN_MAX);
    fade(windGain.gain, windLevel);
    fade(gustDepth.gain, windLevel * 0.5);
  }

  /* ---------- Static when tuning ----------
     A burst of hiss that sweeps up in pitch,
     with a faint falling whistle like an old dial. */
  function tuneStatic() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const length = 0.55;

    const hiss = ctx.createBufferSource();
    hiss.buffer = whiteNoise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 1.4;
    band.frequency.setValueAtTime(500, now);
    band.frequency.exponentialRampToValueAtTime(3500, now + length);
    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(0.0001, now);
    hissGain.gain.exponentialRampToValueAtTime(0.32, now + 0.03);
    hissGain.gain.setValueAtTime(0.32, now + length * 0.6);
    hissGain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    hiss.connect(band).connect(hissGain).connect(master);
    hiss.start(now, Math.random() * 2, length);

    const whistle = ctx.createOscillator();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(1400, now);
    whistle.frequency.exponentialRampToValueAtTime(380, now + length);
    const whistleGain = ctx.createGain();
    whistleGain.gain.setValueAtTime(0.0001, now);
    whistleGain.gain.exponentialRampToValueAtTime(0.025, now + 0.05);
    whistleGain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    whistle.connect(whistleGain).connect(master);
    whistle.start(now);
    whistle.stop(now + length + 0.05);
  }

  /* ---------- Controls ---------- */
  function setVolume(value) {
    volume = value;
    if (ctx) fade(master.gain, value, 0.1);
  }

  function setEnabled(on) {
    enabled = on;
    if (ctx) fade(ambience.gain, on ? 1 : 0, 0.6);
  }

  /* Glide a sound level to a new value instead of jumping. */
  function fade(param, value, seconds = 1.5) {
    param.cancelScheduledValues(ctx.currentTime);
    param.setTargetAtTime(value, ctx.currentTime, seconds / 3);
  }

  return { ensure, tuneStatic, setWeather, setVolume, setEnabled };
})();
