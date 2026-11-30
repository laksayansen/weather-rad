/* =========================================================
   sky.js
   The weather layer: a canvas drawn over the photo ring
   showing the chosen city's weather.

     rain    falls harder when it rains more, slants with the wind
     storm   heavy rain plus lightning flashes
     snow    drifts and sways down slowly
     fog     soft clouds drift across the screen
     cloudy  the same clouds, lighter
     clear   floating dust by day, twinkling stars by night

   Each layer has a level from 0 to 1. When the weather changes,
   the levels ease toward their new values, so one kind of weather
   melts into the next instead of switching suddenly.
   Everything is kept light so the photos and text stay readable.
   ========================================================= */

const Sky = (() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pace = reduceMotion ? 0.3 : 1;     // everything moves slower if motion is reduced

  let canvas, ctx;
  let w = 0, h = 0;
  let crowd = 1;                            // fewer particles on small screens
  let last = performance.now();

  // Where each layer is now, and where it is heading.
  const level = { rain: 0, snow: 0, fog: 0, dust: 0, stars: 0, storm: 0 };
  const goal = { ...level };
  let wind = 0, goalWind = 0;               // sideways push, -1 (left) to 1 (right)

  // Lightning
  let flash = 0, nextStrike = 0, echo = 0, bolt = null;

  // Particles use positions from 0 to 1, so they survive a window resize.
  const drops = makeList(340, () => ({
    x: Math.random(), y: Math.random(),
    len: 10 + Math.random() * 14,
    speed: 0.75 + Math.random() * 0.5
  }));
  const flakes = makeList(170, () => ({
    x: Math.random(), y: Math.random(),
    r: 0.8 + Math.random() * 1.8,
    speed: 0.6 + Math.random() * 0.6,
    phase: Math.random() * Math.PI * 2
  }));
  const motes = makeList(60, () => ({
    x: Math.random(), y: Math.random(),
    r: 0.6 + Math.random() * 1.4,
    drift: (Math.random() - 0.5) * 0.01,
    rise: 0.004 + Math.random() * 0.008,
    phase: Math.random() * Math.PI * 2
  }));
  const stars = makeList(130, () => ({
    x: Math.random(), y: Math.random() * 0.9,
    r: 0.4 + Math.random() * 1.1,
    rate: 0.6 + Math.random() * 1.8,
    phase: Math.random() * Math.PI * 2
  }));
  const clouds = makeList(7, () => ({
    x: Math.random() * 1.4 - 0.2, y: 0.1 + Math.random() * 0.8,
    size: 0.25 + Math.random() * 0.3,
    speed: 0.004 + Math.random() * 0.008
  }));

  function makeList(count, make) {
    return Array.from({ length: count }, make);
  }

  /* ---------- Setup ---------- */
  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    requestAnimationFrame(frame);
  }

  /* Match the canvas to its size on screen, sharp on retina screens too. */
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = rect.width;
    h = rect.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    crowd = clamp((w * h) / (1440 * 760), 0.35, 1.2);
  }

  /* ---------- Weather in, layer levels out ---------- */
  function set(weather) {
    for (const key in goal) goal[key] = 0;
    goalWind = 0;
    if (!weather) return;

    const strength = weather.intensity ?? 0.5;
    switch (weather.category) {
      case 'clear':
        if (weather.isDay) goal.dust = 1;
        else goal.stars = 1;
        break;
      case 'cloudy':
        goal.fog = 0.3 + 0.4 * strength;
        if (!weather.isDay) goal.stars = 0.15;     // a few stars through the gaps
        break;
      case 'fog':
        goal.fog = 1;
        break;
      case 'rain':
        goal.rain = 0.3 + 0.7 * strength;
        goal.fog = 0.25;
        break;
      case 'snow':
        goal.snow = 0.35 + 0.65 * strength;
        goal.fog = 0.2;
        break;
      case 'storm':
        goal.rain = 0.75 + 0.25 * strength;
        goal.fog = 0.35;
        goal.storm = 1;
        break;
    }

    // Wind direction is where the wind comes FROM.
    // A west wind (270°) blows things to the right, an east wind (90°) to the left.
    const fromAngle = (weather.windDir ?? 270) * Math.PI / 180;
    const strengthOfWind = clamp(weather.wind / 50, 0, 1);
    goalWind = strengthOfWind * -Math.sin(fromAngle);
  }

  /* ---------- Every frame ---------- */
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;

    // Ease every layer toward its goal over about two seconds.
    const ease = Math.min(1, dt * 0.8);
    for (const key in level) level[key] += (goal[key] - level[key]) * ease;
    wind += (goalWind - wind) * ease;

    ctx.clearRect(0, 0, w, h);
    if (level.stars > 0.01) drawStars(t);
    if (level.fog > 0.01) drawFog(dt);
    if (level.dust > 0.01) drawDust(dt, t);
    if (level.snow > 0.01) drawSnow(dt, t);
    if (level.rain > 0.01) drawRain(dt);
    if (level.storm > 0.01 || flash > 0) drawLightning(dt, t);

    requestAnimationFrame(frame);
  }

  /* ---------- Rain ----------
     More rain means more drops, falling faster and longer. */
  function drawRain(dt) {
    const count = Math.round(drops.length * level.rain * crowd);
    const fall = (0.9 + level.rain * 1.1) * pace;    // screen heights per second
    const slant = wind * 0.55;

    ctx.strokeStyle = `rgba(205, 220, 240, ${0.16 + level.rain * 0.2})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const drop = drops[i];
      drop.y += fall * drop.speed * dt;
      drop.x += slant * fall * drop.speed * dt * (h / w);
      if (drop.y > 1.05) { drop.y = -0.05; drop.x = Math.random() * 1.2 - 0.1; }
      if (drop.x > 1.1) drop.x -= 1.2;
      if (drop.x < -0.1) drop.x += 1.2;

      const x = drop.x * w, y = drop.y * h;
      const len = drop.len * (0.7 + level.rain * 0.6);
      ctx.moveTo(x, y);
      ctx.lineTo(x - slant * len, y - len);
    }
    ctx.stroke();
  }

  /* ---------- Lightning ----------
     A flash lights the whole screen, a thin bolt cracks down,
     and a smaller second flash follows, like real lightning.
     Turned off for people who prefer reduced motion. */
  function drawLightning(dt, t) {
    if (!reduceMotion && level.storm > 0.5) {
      if (nextStrike === 0) nextStrike = t + 2 + Math.random() * 4;
      if (t > nextStrike) {
        strike();
        echo = t + 0.12;
        nextStrike = t + 4 + Math.random() * 8;
      }
      if (echo && t > echo) {
        flash = Math.max(flash, 0.6);
        echo = 0;
      }
    } else {
      nextStrike = 0;
    }
    if (flash <= 0) return;

    ctx.fillStyle = `rgba(215, 225, 255, ${0.16 * flash})`;
    ctx.fillRect(0, 0, w, h);

    if (bolt) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.75 * flash})`;
      ctx.lineWidth = 1.6;
      ctx.shadowColor = 'rgba(190, 210, 255, 0.9)';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      bolt.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      ctx.restore();
    }
    flash = Math.max(0, flash - dt * 3);
  }

  /* A zigzag line from the top of the screen partway down. */
  function strike() {
    flash = 1;
    bolt = [];
    let x = (0.15 + Math.random() * 0.7) * w;
    let y = 0;
    const end = h * (0.35 + Math.random() * 0.3);
    bolt.push([x, y]);
    while (y < end) {
      y += 12 + Math.random() * 22;
      x += (Math.random() - 0.5) * 34;
      bolt.push([x, y]);
    }
  }

  /* ---------- Snow ----------
     Flakes fall slowly and sway side to side, pushed by the wind. */
  function drawSnow(dt, t) {
    const count = Math.round(flakes.length * clamp(level.snow, 0, 1) * crowd);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.55 * level.snow})`;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const flake = flakes[i];
      flake.y += (0.035 + 0.03 * flake.speed) * pace * dt;
      flake.x += (Math.sin(t * 0.8 + flake.phase) * 0.006 + wind * 0.03) * pace * dt;
      if (flake.y > 1.03) { flake.y = -0.03; flake.x = Math.random(); }
      if (flake.x > 1.03) flake.x -= 1.06;
      if (flake.x < -0.03) flake.x += 1.06;

      const x = flake.x * w, y = flake.y * h;
      ctx.moveTo(x + flake.r, y);
      ctx.arc(x, y, flake.r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  /* ---------- Fog and cloud ----------
     Big soft blobs drift sideways. Wind makes them drift faster. */
  function drawFog(dt) {
    const direction = wind < 0 ? -1 : 1;
    const alpha = 0.08 * level.fog;
    for (const cloud of clouds) {
      cloud.x += cloud.speed * (1 + Math.abs(wind) * 3) * direction * pace * dt;
      if (cloud.x > 1.4) cloud.x = -0.4;
      if (cloud.x < -0.4) cloud.x = 1.4;

      const cx = cloud.x * w, cy = cloud.y * h;
      const r = cloud.size * Math.max(w, h);
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      gradient.addColorStop(0, `rgba(190, 195, 205, ${alpha})`);
      gradient.addColorStop(1, 'rgba(190, 195, 205, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }

  /* ---------- Dust on clear days ----------
     Warm specks float slowly upward, catching the light. */
  function drawDust(dt, t) {
    for (const mote of motes) {
      mote.y -= mote.rise * pace * dt;
      mote.x += (mote.drift + wind * 0.01) * pace * dt + Math.sin(t * 0.5 + mote.phase) * 0.0003;
      if (mote.y < -0.02) { mote.y = 1.02; mote.x = Math.random(); }
      if (mote.x > 1.02) mote.x -= 1.04;
      if (mote.x < -0.02) mote.x += 1.04;

      const glint = (Math.sin(t * 1.3 + mote.phase) + 1) / 2;
      ctx.fillStyle = `rgba(255, 222, 170, ${level.dust * (0.2 + 0.35 * glint)})`;
      ctx.beginPath();
      ctx.arc(mote.x * w, mote.y * h, mote.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ---------- Stars on clear nights ----------
     Each star twinkles at its own speed. */
  function drawStars(t) {
    for (const star of stars) {
      const twinkle = (Math.sin(t * pace * star.rate + star.phase) + 1) / 2;
      ctx.fillStyle = `rgba(235, 240, 255, ${level.stars * (0.2 + 0.6 * twinkle)})`;
      ctx.beginPath();
      ctx.arc(star.x * w, star.y * h, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return { init, set };
})();
