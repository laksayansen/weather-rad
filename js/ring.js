/* =========================================================
   ring.js
   The rotating ring of city photos.

   Each photo sits on an ellipse. Every frame, the ring's angle
   moves a little and each tile is placed with cos/sin.
   Tiles lower on the ellipse are drawn larger and in front,
   which gives the ring its depth.

   - Wind speed sets how fast it turns.
   - Drag to spin it; hover to slow it down.
   - Clicking a photo glides that city to the front.
   ========================================================= */

const Ring = (() => {
  // Tile sizes and shapes repeat in this pattern, so the ring feels like a collage.
  const SHAPES = [
    { w: 1.0, ratio: 0.75 }, { w: 0.9, ratio: 1 }, { w: 1.2, ratio: 1.33 },
    { w: 0.85, ratio: 0.8 }, { w: 1.05, ratio: 1 }, { w: 0.95, ratio: 0.75 },
    { w: 1.15, ratio: 1.25 }
  ];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let stage, tiles = [];
  let angle = -Math.PI / 2;
  let speed = 0.06;            // radians per second, set from wind
  let spin = 0;                // extra speed left over from a drag
  let target = null;           // angle to glide to after a click
  let hovered = -1;
  let selected = -1;
  let drag = null;
  let ignoreClick = false;
  let last = performance.now();
  const geo = { cx: 0, cy: 0, rx: 0, ry: 0 };

  function build(cities, stageEl, ringEl, onSelect) {
    stage = stageEl;

    cities.forEach((city, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tile';
      button.setAttribute('aria-label', `${city.name}, ${city.freq.toFixed(1)} FM`);
      button.innerHTML = `
        <span class="tile-media"><img src="${city.image}" alt="" draggable="false" decoding="async"></span>
        <span class="tile-cap">
          <span class="tile-name">${city.name}</span>
          <span class="tile-temp"></span>
        </span>`;

      // No photo yet? Show the city name on a tinted tile instead.
      const img = button.querySelector('img');
      img.addEventListener('error', () => {
        button.classList.add('no-photo');
        img.remove();
      });

      button.addEventListener('click', () => {
        if (!ignoreClick) onSelect(i);
      });
      button.addEventListener('pointerenter', () => { hovered = i; });
      button.addEventListener('pointerleave', () => { if (hovered === i) hovered = -1; });
      button.addEventListener('focus', () => { hovered = i; });
      button.addEventListener('blur', () => { if (hovered === i) hovered = -1; });

      ringEl.appendChild(button);
      tiles.push({ el: button, shape: SHAPES[i % SHAPES.length], w: 0, h: 0 });
    });

    setupDrag();
    layout();
    window.addEventListener('resize', layout);
    requestAnimationFrame(frame);
  }

  /* Work out tile sizes and the ellipse from the stage size. */
  function layout() {
    const rect = stage.getBoundingClientRect();
    const w = rect.width, h = rect.height;
    const narrow = w < 700;
    const base = Math.max(40, Math.min(narrow ? w * 0.13 : Math.min(w, h) * 0.16, 170));

    let maxW = 0, maxH = 0;
    for (const tile of tiles) {
      tile.w = base * tile.shape.w;
      tile.h = tile.w / tile.shape.ratio;
      tile.el.style.width = `${tile.w}px`;
      tile.el.style.height = `${tile.h}px`;
      maxW = Math.max(maxW, tile.w);
      maxH = Math.max(maxH, tile.h);
    }

    geo.cx = w / 2;
    geo.cy = h / 2;
    geo.rx = narrow ? w / 2 - maxW / 2 - 6 : Math.min(w * 0.31, w / 2 - maxW / 2 - 12);
    geo.ry = Math.min(h * 0.42, h / 2 - maxH / 2 - 8);

    // Tell the CSS how much empty space is left in the middle for the dial.
    const innerW = Math.max(170, 2 * (geo.rx - maxW / 2) - 24);
    const innerH = Math.max(140, 2 * (geo.ry - maxH / 2) - 16);
    document.documentElement.style.setProperty('--dial-w', `${innerW}px`);
    document.documentElement.style.setProperty('--dial-h', `${innerH}px`);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (target !== null) {
      // Glide toward the chosen city.
      const diff = target - angle;
      angle += diff * Math.min(1, dt * 3.2);
      if (Math.abs(diff) < 0.001) { angle = target; target = null; }
    } else if (!drag) {
      const slowDown = hovered >= 0 ? 0.2 : 1;
      angle += (speed * slowDown + spin) * dt;
      spin *= Math.pow(0.05, dt);          // drag momentum fades out
      if (Math.abs(spin) < 0.001) spin = 0;
    }

    place();
    requestAnimationFrame(frame);
  }

  function place() {
    const step = (Math.PI * 2) / tiles.length;
    tiles.forEach((tile, i) => {
      const theta = angle + i * step;
      const depth = (Math.sin(theta) + 1) / 2;   // 0 = back (top), 1 = front (bottom)
      let scale = 0.78 + 0.22 * depth;
      if (i === hovered) scale *= 1.08;

      const x = geo.cx + geo.rx * Math.cos(theta) - tile.w / 2;
      const y = geo.cy + geo.ry * Math.sin(theta) - tile.h / 2;
      tile.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      tile.el.style.zIndex = i === hovered ? 400 : i === selected ? 300 : Math.round(depth * 200);
    });
  }

  /* Drag left/right to spin. Short movements still count as clicks. */
  function setupDrag() {
    stage.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      const rect = stage.getBoundingClientRect();
      drag = {
        startX: event.clientX, startY: event.clientY,
        lastX: event.clientX, lastTime: performance.now(),
        moved: false,
        lowerHalf: event.clientY - rect.top > geo.cy
      };
    });

    window.addEventListener('pointermove', event => {
      if (!drag) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6) {
        drag.moved = true;
        target = null;
        stage.classList.add('is-dragging');
      }
      if (drag.moved) {
        const dx = event.clientX - drag.lastX;
        // On the bottom half, dragging right should move tiles right, which means turning backwards.
        const turn = (dx / geo.rx) * (drag.lowerHalf ? -1 : 1);
        angle += turn;
        const now = performance.now();
        spin = turn / Math.max(0.001, (now - drag.lastTime) / 1000);
        drag.lastTime = now;
      }
      drag.lastX = event.clientX;
    });

    const end = () => {
      if (!drag) return;
      if (drag.moved) {
        ignoreClick = true;
        setTimeout(() => { ignoreClick = false; }, 0);
      }
      spin = reduceMotion ? 0 : Math.max(-3, Math.min(3, spin));
      drag = null;
      stage.classList.remove('is-dragging');
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  /* Wind (km/h) → turning speed. Calm air turns slowly; a gale spins it. */
  function setWind(kmh) {
    const degreesPerSecond = Math.min(12, Math.max(1.5, 1.5 + kmh * 0.2));
    speed = (degreesPerSecond * Math.PI) / 180 * (reduceMotion ? 0.25 : 1);
  }

  /* Highlight a city and glide it to the front of the ring. */
  function select(index) {
    selected = index;
    tiles.forEach((tile, i) => {
      tile.el.classList.toggle('is-selected', i === index);
      tile.el.setAttribute('aria-pressed', i === index ? 'true' : 'false');
    });

    const step = (Math.PI * 2) / tiles.length;
    const wanted = Math.PI / 2 - index * step;     // straight down = front
    let diff = (wanted - angle) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    spin = 0;
    if (reduceMotion) angle += diff;
    else target = angle + diff;
  }

  /* Give each photo its own city's live weather. */
  function showWeather(list, cities) {
    tiles.forEach((tile, i) => {
      const weather = list[i];
      const city = cities[i];
      if (!weather) return;
      tile.el.querySelector('.tile-media').style.filter = photoFilterFor(weather);
      tile.el.querySelector('.tile-temp').textContent = `${Math.round(weather.temp)}°`;
      tile.el.style.setProperty('--temp-color', temperatureColor(weather.temp));
      tile.el.setAttribute('aria-label',
        `${city.name}, ${city.freq.toFixed(1)} FM, ${Math.round(weather.temp)} degrees and ${weather.description}`);
    });
  }

  function hasPhoto(index) {
    return !tiles[index].el.classList.contains('no-photo');
  }

  return { build, layout, setWind, select, showWeather, hasPhoto };
})();
