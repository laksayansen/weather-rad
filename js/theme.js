/* =========================================================
   theme.js
   The three "look switches". Each one changes a CSS variable
   in style.css, so the whole page restyles at once.

   1. applyCity()  The city's name appears in its own typeface.
   2. applyGenre() The style of music sets the highlight colour.
   3. setGrain()   Low quality streams get more film grain,
                   high quality streams get less.
   ========================================================= */

const Theme = (() => {
  const root = document.documentElement;
  const cityName = document.getElementById('cityName');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. City typeface ---------- */
  function applyCity(city) {
    const font = city.font;
    root.style.setProperty('--display-font', `"${font.family}", var(--ui-font)`);
    root.style.setProperty('--display-weight', font.weight || 400);
    root.style.setProperty('--display-spacing', font.spacing || '-0.02em');
    root.style.setProperty('--display-transform', font.transform || 'none');
    root.style.setProperty('--display-leading', font.leading || 1);

    // The name comes into focus, like a station coming through.
    if (!reduceMotion && cityName.animate) {
      cityName.animate(
        [
          { opacity: 0, filter: 'blur(10px)', transform: 'translateY(6px)' },
          { opacity: 1, filter: 'blur(0)', transform: 'none' }
        ],
        { duration: 600, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }
      );
    }
  }

  /* ---------- 2. Music colour ----------
     --accent is registered in style.css, so it fades
     smoothly from one colour to the next. */
  function applyGenre(genreKey) {
    const genre = GENRES[genreKey];
    if (!genre) return;
    root.style.setProperty('--accent', genre.accent);
    document.body.dataset.genre = genreKey;
  }

  /* ---------- 3. Film grain from sound quality ----------
     64 kbps or lower gets the most grain, 256 kbps or higher gets the least.
     If a station doesn't say its quality, it gets a middle amount. */
  const GRAIN = {
    lowKbps: 64,
    highKbps: 256,
    most: 0.16,
    least: 0.035,
    unknown: 0.09
  };

  function setGrain(kbps) {
    let amount = GRAIN.unknown;
    if (kbps > 0) {
      const quality = clamp((kbps - GRAIN.lowKbps) / (GRAIN.highKbps - GRAIN.lowKbps), 0, 1);
      amount = GRAIN.most + (GRAIN.least - GRAIN.most) * quality;
    }
    root.style.setProperty('--grain', amount.toFixed(3));
  }

  return { applyCity, applyGenre, setGrain };
})();
