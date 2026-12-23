/* Rendering for every page. Content comes from data.js and reviews.js, drawing from mark.js and, where a
   page has a machine, rig.js. */

const GAME_AXES = ['h', 'u', 'n', 't'];
const ALL_AXES = ['h', 'u', 'n', 't', 'e', 'r'];
const AXIS = {};
AXES.concat(PERSONAL).forEach(a => { AXIS[a.key] = a; });

/* ?noanim=1 turns motion off. Every screenshot uses it. */
const ANIMATE = !/[?&]noanim=1/.test(location.search);
const PHONE = matchMedia('(max-width: 720px)');

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* Escapes a short line and keeps its last two words together, so none ends on one word alone. */
const tie = s => {
  const w = esc(s).split(' ');
  return w.length < 3 ? w.join(' ') : w.slice(0, -2).join(' ') + ' <span class="tie">' + w.slice(-2).join(' ') + '</span>';
};
const scoreStep = v => Math.min(5, Math.floor((v - 1) / 2) + 1);
const band = (key, v) => BANDS[key].find(b => v >= b[0] && v <= b[1]);
const spoken = (s, keys) => keys.map(k => AXIS[k].name + ' ' + s[k]).join(', ') + ' out of 10.';

function matchedPatterns(s) {
  return PATTERNS.filter(p => s[p.pair[0]] >= THRESHOLD && s[p.pair[1]] <= LOW);
}

function nearest(scores, skip, count) {
  const dist = g => Math.hypot(...GAME_AXES.map(k => g.scores[k] - scores[k]));
  return GAMES.filter(g => g !== skip)
    .sort((a, b) => dist(a) - dist(b) || a.title.localeCompare(b.title))
    .slice(0, count);
}

PHONE.addEventListener('change', () => document.querySelectorAll('.mark').forEach(el => el._mark.fit()));

/* One pointer and one clock for the page. */
const PTR = { x: 0.35, y: -0.45 };
addEventListener('pointermove', e => {
  PTR.x = e.clientX / innerWidth * 2 - 1;
  PTR.y = e.clientY / innerHeight * 2 - 1;
}, { passive: true });

const MOTION = { paused: false, jobs: new Set(), on: false };
function runJob(fn) {
  MOTION.jobs.add(fn);
  if (MOTION.on) return;
  MOTION.on = true;
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    MOTION.jobs.forEach(j => { if (j(dt, now) === false) MOTION.jobs.delete(j); });
    if (MOTION.jobs.size) requestAnimationFrame(loop); else MOTION.on = false;
  };
  requestAnimationFrame(loop);
}
/* Settles once the page has been painted and a second frame is on its way. Heavy work waits for it, so the
   words are never held up, and the card has finished clearing away the page before when it is asked for more. */
const PAINTED = new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))));

const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = v => Math.min(1, Math.max(0, v));
const outExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/* The radar's shape drawn flat, for a row of games. */
const FLAT_DIR = { h: [0, -1], u: [1, 0], n: [0, 1], t: [-1, 0] };
function shapeSvg(scores, letters) {
  const P = GAME_AXES.map(k => FLAT_DIR[k].map(d => +(d * scores[k] * 10).toFixed(1)));
  const ring = r => 'M0 ' + -r + 'L' + r + ' 0L0 ' + r + 'L' + -r + ' 0Z';
  const pad = letters ? 128 : 104;
  return '<svg class="shape" viewBox="' + [-pad, -pad, pad * 2, pad * 2].join(' ') + '" aria-hidden="true" focusable="false">' +
    '<path class="sh-ring" d="' + ring(100) + '"/><path class="sh-seven" d="' + ring(70) + '"/>' +
    '<path class="sh-ring" d="M0 -100V100M-100 0H100"/><g class="sh-body">' +
    P.map((p, i) => '<path class="f' + i + '" d="M0 0L' + p.join(' ') + 'L' + P[(i + 1) % 4].join(' ') + 'Z"/>').join('') + P.map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="6.5"/>').join('') + '</g>' +
    (letters ? GAME_AXES.map(k => '<text data-k="' + k + '" x="' + FLAT_DIR[k][0] * 117 + '" y="' + (FLAT_DIR[k][1] * 115 + 7) + '">' + k.toUpperCase() + '</text>').join('') : '') +
    '</svg>';
}

/* The one button. Its face is a set of shutters; hovering opens them onto a picture. */
const button = (href, label, slug, id) =>
  '<a class="btn"' + (id ? ' id="' + id + '"' : '') + ' href="' + href + '"' + (slug ? ' style="--art:url(' + ART[slug].src.replace('assets/', '') + ')"' : '') +
  '><span class="btn-face"><span class="btn-text">' + label + '</span></span></a>';

/* ------------------------------------------------------------------ shared */

/* For a browser that cannot run the machine: one line, and the steps for that browser. A page may not open a browser's
   settings itself, so the address is there to copy. Nothing shows on a phone or in Safari, which have no such switch. */
function howTo() {
  const ua = navigator.userAgent, edge = /Edg\//.test(ua), fox = /Firefox\//.test(ua);
  if (/Mobi|Android|iPhone|iPad/.test(ua) || !(edge || fox || /Chrome\//.test(ua))) return '';
  const at = (edge ? 'edge' : 'chrome') + '://settings/system';
  const steps = fox
    ? ['Open the menu at the top right and choose <b>Settings</b>.', 'Under General, scroll to <b>Performance</b> and untick the recommended settings.', 'Tick <b>Use hardware acceleration when available</b>, then restart Firefox.']
    : ['Copy this and paste it into a new tab:<span class="how-at"><code>' + at + '</code><button type="button" class="how-copy">Copy</button></span>', 'Turn on <b>Use graphics acceleration when available</b>.', 'Restart the browser when it asks, then come back here.'];
  document.addEventListener('click', e => {
    const box = $('how'), r = box.getBoundingClientRect(), out = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    if (e.target.closest('.how-open')) box.showModal();
    else if ((e.target === box && out) || e.target.closest('.how-close')) box.close();
    else if (e.target.closest('.how-copy')) navigator.clipboard.writeText(at).then(() => { e.target.textContent = 'Copied'; }, () => getSelection().selectAllChildren(box.querySelector('code')));
  });
  return '<p class="needs-3d">3D animations disabled. <button type="button" class="how-open">Enable now?</button></p><dialog id="how" aria-labelledby="how-h"><h2 id="how-h">Turn on 3D animations</h2><ol>' +
    steps.map(s => '<li>' + s + '</li>').join('') + '</ol><button type="button" class="how-close">Got it</button></dialog>';
}

function chrome(file) {
  const nav = [
    ['reviews.html', 'Reviews'],
    ['index.html#axes', 'The axes'],
    ['index.html#score', 'Score a game'],
    ['index.html#philosophy', 'Philosophy'],
  ];
  const isReview = GAMES.some(g => g.slug && g.slug + '.html' === file);
  $('top').innerHTML =
    '<a class="skip" href="#main">Skip to content</a><div class="glass" aria-hidden="true"></div><div class="wrap nav-in">' +
    '<a class="wordmark" href="index.html">HUN<b>T</b><span>by jadem</span></a><nav aria-label="Primary">' +
    nav.map(n => {
      const cur = n[0] === file ? ' aria-current="page"' : isReview && n[0] === 'reviews.html' ? ' aria-current="true"' : '';
      return '<a href="' + n[0] + '"' + cur + '>' + n[1] + '</a>';
    }).join('') + '</nav></div>';
  $('foot').innerHTML =
    '<div class="wrap foot"><p class="sign">If nothing is left to chase, the hunt ends.</p>' +
    '<div><p>A framework for judging games by agency, mastery and discovery.</p>' +
    '<p class="foot-links"><a href="reviews.html">Reviews</a><a href="credits.html">Credits</a><a href="https://www.youtube.com/@JademPlays">Jadem on YouTube</a>' +
    (ANIMATE ? '<button type="button" class="pause">Pause motion</button>' : '') + '</p></div></div>';
  if (ANIMATE && $('hero-pause')) $('hero-pause').innerHTML = '<button type="button" class="pause">Pause motion</button>' + howTo();
  const hex = 'M50 3L91 26.5V73.5L50 97L9 73.5V26.5Z';
  document.body.insertAdjacentHTML('beforeend', '<button type="button" class="to-top" aria-label="Back to top"><svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
    '<path class="tt-plate" d="' + hex + '"/><path class="tt-track" d="' + hex + '"/><path class="tt-run" pathLength="1" d="' + hex + '"/></svg><span>Top</span></button>');
  const up = document.querySelector('.to-top'), run = up.querySelector('.tt-run');
  up.addEventListener('click', () => { $('main').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: ANIMATE && !MOTION.paused ? 'smooth' : 'auto' }); });
  // On the home page the bar also says which section you are in.
  const spots = file === 'index.html' ? ['axes', 'score', 'philosophy'].map(id => [$(id), $('top').querySelector('nav a[href$="#' + id + '"]')]) : [];
  // On a phone the button would sit on the scores, so there it waits for a scroll back up.
  let was = 0, rising = false;
  const follow = () => {
    if (Math.abs(scrollY - was) > 4) { rising = scrollY < was; was = scrollY; }
    const y = scrollY, room = document.documentElement.scrollHeight - innerHeight;
    $('top').classList.toggle('stuck', y > 8);
    up.classList.toggle('on', y > innerHeight * 0.7 && (rising || innerWidth > 720));
    run.style.strokeDashoffset = 1 - Math.min(1, y / Math.max(1, room));
    let here = null;
    spots.forEach(s => { if (s[0].getBoundingClientRect().top < innerHeight * 0.4) here = s; });
    spots.forEach(s => { if (s === here) s[1].setAttribute('aria-current', 'true'); else s[1].removeAttribute('aria-current'); });
  };
  addEventListener('scroll', follow, { passive: true });
  addEventListener('resize', follow);
  requestAnimationFrame(follow);
  visor($('top').querySelector('.glass'));
  let kept = null;
  try { kept = localStorage.getItem('hunt-still'); } catch (e) { /* storage is off: motion just starts on */ }
  MOTION.paused = kept === '1';
  document.addEventListener('click', e => {
    if (!e.target.closest('.pause')) return;
    MOTION.paused = !MOTION.paused;
    try { localStorage.setItem('hunt-still', MOTION.paused ? '1' : '0'); } catch (err) { /* same */ }
    paintPause();
  });
  paintPause();
}
/* The glass bar. Its lower edge steps up through the middle, and a displacement map built from
   the distance to that edge bends what is behind it, the way the rim of a thick pane does. */
function visor(host) {
  host.innerHTML = '<svg focusable="false"><defs><radialGradient id="rim-glow" gradientUnits="userSpaceOnUse" cx="0" cy="40" r="260"><stop offset="0" stop-color="#ffd9ae"/><stop offset="0.35" stop-color="#ff8c42" stop-opacity="0.8"/><stop offset="1" stop-color="#ff8c42" stop-opacity="0"/></radialGradient>' +
    '<filter id="lens" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="3.4" result="b"/><feImage result="m" preserveAspectRatio="none"/><feDisplacementMap in="b" in2="m" scale="70" xChannelSelector="R" yChannelSelector="G" result="d"/><feColorMatrix in="d" type="saturate" values="1.6"/></filter></defs></svg><i></i>' +
    '<svg focusable="false"><path class="rim"/><path class="rim-lit"/></svg>';
  const pane = host.querySelector('i'), img = host.querySelector('feImage'), glow = host.querySelector('radialGradient');
  const lens = !!window.chrome && CSS.supports('backdrop-filter', 'url(#lens)');
  let was = '';
  const cut = () => {
    const w = Math.round(host.clientWidth), h = Math.round(host.clientHeight);
    if (!w || was === w + 'x' + h) return;
    was = w + 'x' + h;
    const lift = w > 720 ? 26 : 0, x1 = w * 0.36, x2 = w * 0.52;
    // The lower edge, left to right.
    const edge = lift ? [[0, h - 1], [x1, h - 1], [x1 + lift, h - 1 - lift], [x2, h - 1 - lift], [x2 + lift, h - 1], [w, h - 1]] : [[0, h - 1], [w, h - 1]];
    const line = 'M' + edge.map(p => p.join(' ')).join('L');
    pane.style.clipPath = 'polygon(0 0,' + edge.map(p => p[0] + 'px ' + (p[1] + 1) + 'px').join() + ',100% 0)';
    host.querySelectorAll('path').forEach(p => p.setAttribute('d', line));
    if (lens) PAINTED.then(() => bend(w, h, edge));
  };
  const bend = (w, h, edge) => {
    if (was !== w + 'x' + h) return;   // resized again while it waited
    // Half size is plenty for a smooth map.
    const W = Math.ceil(w / 2), H = Math.ceil(h / 2), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), rim = 24;
    c.width = W; c.height = H;
    const d = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let near = 1e9, nx = 0, ny = 0;
      for (let i = 1; i < edge.length; i++) {
        const [ax, ay] = edge[i - 1], ux = edge[i][0] - ax, uy = edge[i][1] - ay;
        const t = clamp01(((x * 2 - ax) * ux + (y * 2 - ay) * uy) / (ux * ux + uy * uy));
        const ex = ax + ux * t - x * 2, ey = ay + uy * t - y * 2, l = Math.hypot(ex, ey);
        if (l < near) { near = l; nx = ex / (l || 1); ny = ey / (l || 1); }
      }
      const k = Math.pow(clamp01(1 - near / rim), 2), o = (y * W + x) * 4;
      d.data[o] = 128 - nx * k * 127; d.data[o + 1] = 128 - ny * k * 127; d.data[o + 2] = 128; d.data[o + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    img.setAttribute('href', c.toDataURL());
    [['x', 0], ['y', 0], ['width', w], ['height', h]].forEach(a => img.setAttribute(a[0], a[1]));
    pane.style.backdropFilter = 'url(#lens)';
  };
  new ResizeObserver(cut).observe(host);
  cut();
  addEventListener('pointermove', e => { glow.setAttribute('cx', e.clientX); glow.setAttribute('cy', Math.min(e.clientY, 160)); }, { passive: true });
}
function paintPause() {
  document.querySelectorAll('.pause').forEach(b => {
    b.textContent = MOTION.paused ? 'Play motion' : 'Pause motion';
  });
}

/* One game on the wall, and in every "closest" row. Hovering drives an orange plate in from
   the side the pointer came from, opens the shutters and springs the shape out. */
function gameCell(g) {
  const cell = document.createElement(g.slug ? 'a' : 'div');
  cell.className = 'cell plate' + (g.slug ? ' full' : '');
  if (g.slug) cell.href = g.slug + '.html';
  const m = new Mark({ scores: g.scores, tall: 74, art: ART[g.slug] && g.slug });
  const box = document.createElement('div');
  box.className = 'cell-in';
  box.append(m.el);
  box.insertAdjacentHTML('beforeend',
    '<div class="cell-nums" aria-hidden="true">' + GAME_AXES.map(k =>
      '<b data-k="' + k + '" data-s="' + scoreStep(g.scores[k]) + '">' + g.scores[k] + '</b>').join('') + '</div>' +
    '<div class="cell-foot"><div><h3>' + tie(g.title) + '</h3><p>' + tie(g.line) + '</p>' +
    (g.slug ? '<p class="cell-go">Read the review</p>' : '') + '</div>' + shapeSvg(g.scores) + '</div>' +
    '<span class="sr-only">' + spoken(g.scores, GAME_AXES) + '</span>');
  cell.append(box);
  plate(cell, on => m.look(null, on));
  return cell;
}

function plate(el, then) {
  const side = e => { const r = el.getBoundingClientRect(); return e.clientX < r.left + r.width / 2 ? -1 : 1; };
  const on = (yes, from) => {
    if (yes) {
      el.classList.add('cutting');
      el.style.setProperty('--from', from);
      void el.offsetWidth;
      el.classList.remove('cutting');
    } else el.style.setProperty('--from', from);
    el.classList.toggle('lit', yes);
    if (then) then(yes);
  };
  el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') on(true, side(e)); });
  el.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') on(false, side(e)); });
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) on(true, -1); });
  el.addEventListener('blur', () => on(false, 1));
}

/* Headings are stamped in: a block lands on each word, then slides off it. A sweep rather than
   an observer, so a jump to the bottom cannot leave one covered. */
function armMotion() {
  if (!ANIMATE) return;
  document.querySelectorAll('.sec-head h2, .page-head h1, .big, .rev-head h1, .story h2').forEach(h => {
    let n = 0;
    const wrap = node => [...node.childNodes].forEach(c => {
      if (c.nodeType === 1) return wrap(c);
      if (!c.data.trim()) return;
      const f = document.createDocumentFragment();
      c.data.split(/( +)/).forEach(t => {
        if (!t.trim()) { f.append(t); return; }
        const w = document.createElement('span');
        w.className = 'stamp';
        w.style.setProperty('--i', n++);
        w.textContent = t;
        f.append(w);
      });
      c.replaceWith(f);
    });
    wrap(h);
    h.classList.add('stamps');
  });
  document.querySelectorAll('.cell, .pattern, .creed > div, .read').forEach(el => {
    if (el.getBoundingClientRect().top > innerHeight) el.classList.add('wait');
  });
  let waiting = [...document.querySelectorAll('.stamps, .wait')];
  const sweep = () => {
    let n = 0;
    waiting = waiting.filter(el => {
      if (el.getBoundingClientRect().top > innerHeight * 0.88) return true;
      if (el.classList.contains('stamps')) el.classList.add('go');
      else {
        el.classList.remove('wait');
        el.animate([{ opacity: 0, transform: 'translateY(56px)' }, { opacity: 1, transform: 'none' }],
          { duration: 620, delay: (n++ % 6) * 70, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' });
        const m = el.querySelector('.mark.has-art');
        if (m) setTimeout(() => m._mark.reveal(), 60);
      }
      return false;
    });
    if (!waiting.length) removeEventListener('scroll', sweep);
  };
  addEventListener('scroll', sweep, { passive: true });
  sweep();
}

/* ------------------------------------------------------------------ home */

/* A row that is wider than its space: grab it and pull, swipe it, or tab along it.
 * Returns a function that brings one of its items fully into view. */
function strip(row) {
  let from = null, left = 0, moved = false, v = 0, last = 0, lastT = 0, glide = 0;
  const fade = () => {
    row.style.setProperty('--l', Math.min(40, row.scrollLeft) + 'px');
    row.style.setProperty('--r', Math.min(40, Math.max(0, row.scrollWidth - row.clientWidth - row.scrollLeft)) + 'px');
  };
  row.addEventListener('scroll', fade, { passive: true });
  new ResizeObserver(fade).observe(row);
  document.fonts.ready.then(fade);
  row.addEventListener('pointerdown', e => {
    e.stopPropagation();                      // the machine behind it listens for grabs too
    cancelAnimationFrame(glide);
    moved = false;
    if (e.pointerType !== 'mouse' || e.button) return;   // a finger already scrolls it
    from = last = e.clientX; left = row.scrollLeft; lastT = e.timeStamp; v = 0;
  });
  addEventListener('pointermove', e => {
    if (from === null) return;
    if (!e.buttons) { from = null; row.classList.remove('held'); return; }
    if (!moved && Math.abs(e.clientX - from) < 6) return;
    moved = true;
    row.classList.add('held');
    row.scrollLeft = left - (e.clientX - from);
    const dt = Math.max(1, e.timeStamp - lastT);
    v = v * 0.6 - (e.clientX - last) / dt * 0.4;
    last = e.clientX; lastT = e.timeStamp;
  });
  const drop = e => {
    if (from === null) return;
    from = null;
    row.classList.remove('held');
    if (!ANIMATE || !moved || e.timeStamp - lastT > 80) return;
    v = Math.max(-2, Math.min(2, v));
    let t = performance.now();
    const roll = now => {
      const dt = Math.min(40, now - t); t = now;
      row.scrollLeft += v * dt;
      v *= Math.pow(0.995, dt);
      if (Math.abs(v) > 0.03) glide = requestAnimationFrame(roll);
    };
    glide = requestAnimationFrame(roll);
  };
  addEventListener('pointerup', drop);
  addEventListener('blur', drop);
  // Letting go of a pull is not a choice.
  row.addEventListener('click', e => { if (moved && e.detail) { e.stopImmediatePropagation(); e.preventDefault(); } moved = false; }, true);
  const show = b => {
    const x = b.offsetLeft, pad = 56;
    const to = x - pad < row.scrollLeft ? x - pad : x + b.offsetWidth + pad > row.scrollLeft + row.clientWidth ? x + b.offsetWidth + pad - row.clientWidth : null;
    if (to !== null) row.scrollTo({ left: to, behavior: ANIMATE ? 'smooth' : 'auto' });
  };
  row.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) show(e.target); });
  return show;
}

function buildHero() {
  const games = FEATURED.map(s => GAMES.find(g => g.slug === s)).concat(GAMES.filter(g => !FEATURED.includes(g.slug)));
  const rig = new Rig($('hero-rig'), { scores: games[0].scores, tilt: 0.42, base: [-0.3, 0.24], dim: 0.3 });
  const m = new Mark({ scores: games[0].scores, tall: { desk: 80, phone: 150 }, art: games.map(g => g.slug), the: true });
  $('hero-mark').append(m.el);
  const slab = new Slab($('hero-slab'), 'FRAMEWORK');
  $('hero-go').innerHTML = button('reviews.html', 'Read the reviews', games[0].slug, 'hero-btn');
  $('hero-pick').innerHTML = games.map((g, i) =>
    '<button type="button" data-i="' + i + '">' + esc(g.title) + '</button>').join('');

  let now = games[0];
  const line = () => { $('hero-line').textContent = REVIEWS[now.slug].verdictLine; };
  const pick = (i, first) => {
    now = games[i];
    m.set(now.scores, now.slug);
    rig.to(now.scores, !first);
    $('hero-pick').querySelectorAll('button').forEach((b, n) => b.setAttribute('aria-pressed', n === i));
    line();
    $('hero-say').textContent = first ? '' : now.title + '. ' + spoken(now.scores, GAME_AXES);
    $('hero-btn').style.setProperty('--art', 'url(' + ART[now.slug].src.replace('assets/', '') + ')');
  };
  const slide = strip($('hero-pick'));
  $('hero-pick').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) { pick(+b.dataset.i); slide(b); }
  });
  // Its picture is on the way before the click lands.
  $('hero-pick').addEventListener('pointerover', e => {
    const b = e.target.closest('button');
    if (b) new Image().src = ART[games[+b.dataset.i].slug].src;
  });
  pick(0, true);

  const hero = document.querySelector('.hero');
  // The rig sits behind the words, so the hero listens for it.
  rig.grab(hero, e => {
    const r = $('hero-rig').getBoundingClientRect();
    return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width * 0.42;
  });
  hero.addEventListener('pointermove', e => {
    const r = hero.getBoundingClientRect();
    $('comb').style.setProperty('--mx', (e.clientX - r.left) + 'px');
    $('comb').style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  /* Pointing at a letter opens it, lights its arm on the rig, and says what it scored. */
  let on = null;
  const aim = k => {
    if (k === on) return;
    on = k;
    m.look(k);
    rig.hot = k;
    if (!ANIMATE) { GAME_AXES.forEach(q => { rig.glow[q] = q === k ? 1 : 0; }); rig.draw(); }
    if (!k) { line(); return; }
    $('hero-line').innerHTML = '<b data-s="' + scoreStep(now.scores[k]) + '">' + now.scores[k] + '</b> ' + esc(AXIS[k].name) + '. ' + esc(AXIS[k].what) + '.';
  };
  const over = e => {
    const r = m.el.getBoundingClientRect();
    aim(GAME_AXES[Math.min(3, Math.max(0, Math.floor((e.clientX - r.left) / r.width * 4)))]);
  };
  m.el.addEventListener('pointermove', over);
  m.el.addEventListener('pointerdown', over);
  m.el.addEventListener('pointerleave', () => aim(null));

  if (ANIMATE) {
    m.drift = true;
    m.reveal();
    slab.drop();
    slab.follow();
  }
}

/* One rig for all four axes. It rolls round to whichever one is being read. */
function buildAxes() {
  const best = k => Math.max(...GAMES.map(g => g.scores[k]));
  const at = (k, v) => GAMES.filter(g => g.scores[k] === v);
  const chosen = {};
  AXES.forEach(a => { chosen[a.key] = best(a.key); });
  const rig = new Rig($('axes-rig'), { scores: at('h', chosen.h)[0].scores, tilt: 0.3, base: [0.14, 0.3] });
  rig.grab(rig.host, () => true);

  $('axes-list').innerHTML = AXES.map(a => '<article class="axis" data-k="' + a.key + '" style="--c:var(--' + a.key + ')">' +
    '<h3>' + esc(a.name) + '</h3><p class="axis-what">' + esc(a.what) + '</p><p>' + esc(a.body) + '</p>' +
    '<ul class="axis-marks">' + a.marks.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>' +
    '<div class="scale" role="group" aria-label="' + esc(a.name) + ' scores">' +
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => {
      const n = at(a.key, v).length;
      return '<button type="button" data-v="' + v + '" aria-label="' + v + ', ' + (n === 1 ? '1 game' : n + ' games') + '">' +
        '<span class="stack">' + '<i></i>'.repeat(n) + '</span><b>' + v + '</b></button>';
    }).join('') + '</div><div class="scale-read" aria-live="polite"></div></article>').join('');

  let cur = null;
  const paint = k => {
    const el = document.querySelector('.axis[data-k="' + k + '"]'), v = chosen[k], here = at(k, v);
    el.querySelectorAll('.scale button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === v));
    el.querySelector('.scale-read').innerHTML = '<p class="scale-means">' + esc(band(k, v)[2]) + '</p><p>' +
      (here.length ? here.map(g => esc(g.title)).join(', ') : 'No game here yet.') + '</p>';
  };
  const aim = k => {
    const g = at(k, chosen[k])[0];
    const s = g ? g.scores : Object.assign({ h: 5, u: 5, n: 5, t: 5 }, { [k]: chosen[k] });
    rig.to(s);
    if (k !== cur) rig.face(k);
    cur = k;
    $('axes-name').textContent = g ? g.title : 'No game at ' + chosen[k] + ' yet';
    document.querySelectorAll('.axis').forEach(el => el.classList.toggle('on', el.dataset.k === k));
  };
  const choose = b => {
    const k = b.closest('.axis').dataset.k;
    if (chosen[k] === +b.dataset.v && cur === k) return;
    chosen[k] = +b.dataset.v;
    paint(k);
    aim(k);
  };
  $('axes-list').addEventListener('click', e => { const b = e.target.closest('.scale button'); if (b) choose(b); });
  $('axes-list').addEventListener('pointerover', e => { const b = e.target.closest('.scale button'); if (b && e.pointerType === 'mouse') choose(b); });
  AXES.forEach(a => paint(a.key));
  aim('h');

  const els = [...document.querySelectorAll('.axis')];
  addEventListener('scroll', () => {
    const line = PHONE.matches ? innerHeight * 0.62 : innerHeight * 0.5;
    const k = els.reduce((a, el) => {
      const r = el.getBoundingClientRect(), d = Math.abs((r.top + r.bottom) / 2 - line);
      return d < a.d ? { d, k: el.dataset.k } : a;
    }, { d: 1e9 }).k;
    if (k !== cur) aim(k);
  }, { passive: true });
}

function buildScorer() {
  const mine = { h: 5, u: 5, n: 5, t: 5 };
  const host = $('score-rig');
  const rig = new Rig(host, { scores: mine, tilt: 0.16, base: [0, 0.12], handles: true });

  $('dials').innerHTML = AXES.map(a =>
    '<div class="dial"><div class="dial-letter" data-k="' + a.key + '"></div><div><div class="dial-top"><label for="d-' + a.key + '">' + esc(a.name) + '</label>' +
    '<output id="o-' + a.key + '" for="d-' + a.key + '"></output></div>' +
    '<input type="range" id="d-' + a.key + '" data-axis="' + a.key + '" min="1" max="10" value="5">' +
    '<p class="dial-band" id="b-' + a.key + '"></p></div></div>').join('');
  const letters = {};
  document.querySelectorAll('.dial-letter').forEach(el => {
    letters[el.dataset.k] = new Mark({ scores: mine, keys: [el.dataset.k], tall: 100 });
    el.append(letters[el.dataset.k].el);
  });

  let shown = '';
  const paint = () => {
    rig.to(mine);
    AXES.forEach(a => {
      const v = mine[a.key], input = $('d-' + a.key), text = band(a.key, v)[2], L = letters[a.key], was = L.low(a.key);
      input.value = v;
      input.style.setProperty('--fill', ((v - 1) / 9 * 100) + '%');
      input.setAttribute('aria-valuetext', v + ' of 10. ' + text);
      $('o-' + a.key).textContent = v;
      $('o-' + a.key).dataset.s = scoreStep(v);
      $('b-' + a.key).textContent = text;
      L.set(mine);
      // Crossing 7 is the moment that matters, so the letter hits when it happens.
      if (was && !L.low(a.key) && ANIMATE) {
        L.el.animate([{ transform: 'scale(1.35) rotate(-4deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.2, 1.6, 0.4, 1)' });
      }
    });
    const hits = matchedPatterns(mine);
    const note = hits.length
      ? hits.map(h => '<b>' + esc(h.label) + '</b> ' + esc(h.result) + '.').join('<br>')
      : 'None in this shape.';
    if ($('score-note').innerHTML !== note) $('score-note').innerHTML = note;
    const close = nearest(mine, null, 3);
    const key = close.map(g => g.title).join();
    if (key !== shown) { shown = key; $('score-near').replaceChildren(...close.map(gameCell)); }
  };

  $('dials').addEventListener('input', e => {
    mine[e.target.dataset.axis] = +e.target.value;
    paint();
  });

  /* Two zones. The screen in the middle sets scores: mouse and pen can pull a corner of the shape.
     The rim is for throwing, and never touches a score. Touch scores with the sliders, so a sideways
     swipe anywhere on the machine throws it. */
  const rim = e => e.pointerType === 'touch' || rig.onRim(e.clientX, e.clientY);
  rig.grab(host, rim, false);
  const pull = e => {
    const v = rig.read(e.clientX, e.clientY, rig.held).score;
    if (mine[rig.held] !== v) { mine[rig.held] = v; paint(); }
  };
  host.addEventListener('pointerdown', e => {
    if (e.button || rim(e) || rig.spin || rig.gripped) return;
    rig.held = rig.hot = rig.read(e.clientX, e.clientY).key;
    host.setPointerCapture(e.pointerId);
    e.preventDefault();
    pull(e);
  });
  host.addEventListener('pointermove', e => {
    if (rig.held) pull(e);
    else {
      const out = rim(e);
      host.classList.toggle('on-rim', out && !MOTION.paused);
      rig.hot = out || rig.spin || rig.gripped ? null : rig.read(e.clientX, e.clientY).key;
    }
  });
  const drop = () => { rig.held = null; };
  ['pointerup', 'pointercancel'].forEach(t => host.addEventListener(t, drop));
  host.addEventListener('pointerleave', () => { if (!rig.held) rig.hot = null; });
  paint();
}

function buildPatterns() {
  PATTERNS.forEach(p => {
    const s = { h: 5, u: 5, n: 5, t: 5 };
    s[p.pair[0]] = 9;
    s[p.pair[1]] = 2;
    const el = document.createElement('div');
    el.className = 'pattern plate';
    el.innerHTML = '<div class="cell-in">' + shapeSvg(s, true) + '<div><h3>' + tie(p.result) + '</h3><p>' + esc(p.label) + '</p></div></div>';
    el.querySelectorAll('text').forEach(t => t.classList.toggle('hot', p.pair.includes(t.dataset.k)));
    plate(el);
    $('patterns-list').append(el);
  });
  $('sustain').innerHTML = esc(SUSTAIN[0]) + '<b>' + esc(SUSTAIN[1]) + '</b>' + esc(SUSTAIN[2]) +
    '<b>' + esc(SUSTAIN[3]) + '</b>' + esc(SUSTAIN[4]);
  $('creed').innerHTML = CREED.map(c =>
    '<div class="plate"><div class="cell-in"><h3>' + tie(c.claim) + '</h3><p>' + esc(c.body) + '</p></div></div>').join('');
  document.querySelectorAll('.creed .plate').forEach(el => plate(el));
}

/* ------------------------------------------------------------------ reviews wall */

const SORTS = [
  { key: 'done', label: 'Featured', dir: -1 },
  { key: 'h', label: 'Handling', dir: -1 },
  { key: 'u', label: 'Unlocks', dir: -1 },
  { key: 'n', label: 'Novelty', dir: -1 },
  { key: 't', label: 'Tell', dir: -1 },
  { key: 'title', label: 'Name', dir: 1 },
];

const CARET = d => '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="' +
  (d < 0 ? 'M12 4v14M5 12l7 7 7-7' : 'M12 20V6M5 12l7-7 7 7') + '"/></svg>';

function buildWall() {
  const wall = $('wall');
  const cells = new Map(GAMES.map(g => [g, gameCell(g)]));
  let key = 'done', dir = -1;
  const val = g => (key === 'title' ? g.title.toLowerCase() : key === 'done' ? +FEATURED.includes(g.slug) : g.scores[key]);

  const draw = first => {
    const col = SORTS.find(s => s.key === key);
    $('sorts').innerHTML = SORTS.map(s => '<button type="button" data-key="' + s.key + '" aria-pressed="' + (s === col) + '"' +
      (AXIS[s.key] ? ' style="--c:var(--' + s.key + ')"' : '') + '>' + s.label +
      (s.key === 'done' ? '' : CARET(s === col ? dir : s.dir)) + '</button>').join('');
    const order = GAMES.slice().sort((a, b) =>
      (val(a) < val(b) ? -dir : val(a) > val(b) ? dir : a.title.localeCompare(b.title)));

    const was = new Map([...cells].map(([g, el]) => [g, el.getBoundingClientRect()]));
    wall.dataset.axis = AXIS[key] ? key : '';
    order.forEach(g => wall.append(cells.get(g)));
    if (!first && ANIMATE) {
      cells.forEach((el, g) => {
        const a = was.get(g), b = el.getBoundingClientRect();
        el.animate([{ transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px)' }, { transform: 'none' }],
          { duration: 620, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
      });
    }
    if (!first) {
      $('sort-say').textContent = 'Sorted by ' + col.label + (AXIS[key] ? (dir < 0 ? ', highest first' : ', lowest first') : '');
    }
  };

  $('sorts').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const next = b.dataset.key;
    if (next === key && key !== 'done') dir = -dir;
    else { key = next; dir = SORTS.find(s => s.key === key).dir; }
    draw();
    $('sorts').querySelector('[data-key="' + key + '"]').focus();
  });
  draw(true);
}

/* ------------------------------------------------------------------ a review */

/* The reviews with a longer story. */
const LONG_STORY = ['armoredcore6', 'vintagestory', 'warcraft'];

function buildReview(slug) {
  const g = GAMES.find(x => x.slug === slug), r = REVIEWS[slug], s = g.scores;
  $('r-line').textContent = r.verdictLine;
  $('r-formula').textContent = r.equation;
  new Rig($('r-rig'), { scores: s, keys: ALL_AXES, tilt: 0.36, base: [-0.12, 0.26] }).grab($('r-rig'), () => true);
  const top = new Mark({ scores: s, keys: ALL_AXES, tall: { desk: 104, phone: 210 }, art: ART[slug] && slug });
  $('r-mark').append(top.el);
  $('r-mark').insertAdjacentHTML('beforeend', '<div class="r-nums" aria-hidden="true">' + ALL_AXES.map(k =>
    '<span data-k="' + k + '"><b data-s="' + scoreStep(s[k]) + '">' + s[k] + '</b>' + AXIS[k].name + '</span>').join('') + '</div>' +
    '<p class="sr-only">' + spoken(s, ALL_AXES) + '</p>');
  top.el.addEventListener('pointermove', e => {
    const b = top.el.getBoundingClientRect(), k = ALL_AXES[Math.min(5, Math.max(0, Math.floor((e.clientX - b.left) / b.width * 6)))];
    if (k !== top.hover) { top.look(k); $('r-rig')._rig.hot = k; }
  });
  top.el.addEventListener('pointerleave', () => { top.look(null); $('r-rig')._rig.hot = null; });
  if (ANIMATE) { top.drift = true; top.reveal(); }

  const chapter = a =>
    '<article class="read"><div class="read-mark" data-axis="' + a.key + '"></div><div>' +
    '<h3>' + esc(a.name) + ' <b data-s="' + scoreStep(s[a.key]) + '">' + s[a.key] + '</b></h3>' +
    (a.what ? '<p class="axis-what">' + esc(a.what) + '</p>' : '') +
    '<p>' + esc(r.axes[a.key]) + '</p></div></article>';
  $('r-axes').innerHTML = AXES.map(chapter).join('');
  $('r-personal').innerHTML = PERSONAL.map(chapter).join('');
  $('r-note').textContent = PERSONAL_NOTE;
  document.querySelectorAll('.read-mark').forEach(el =>
    el.append(new Mark({ scores: s, keys: [el.dataset.axis], tall: 100 }).el));

  const paras = list => list.map(p => '<p>' + esc(p) + '</p>').join('');
  $('r-journey').innerHTML = paras(r.journey) + (r.watch ? button(r.watch.href, esc(r.watch.label), slug) : '');
  if (!LONG_STORY.includes(slug)) $('r-journey').previousElementSibling.textContent = r.journey.length ? 'My take' : 'See it played';
  $('r-verdict').innerHTML = paras(r.verdict);
  $('r-callout').innerHTML = '<h3>' + esc(r.callout.label) + '</h3><p>' + esc(r.callout.body) + '</p>';
  $('r-facts').innerHTML = r.facts.map(f => '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>').join('');
  const suits = yes => r.bestFor.filter(b => b[1] === yes).map(b => '<li>' + esc(b[0]) + '</li>').join('');
  $('r-suits').innerHTML = '<h3>Best for</h3><ul>' + suits(true) + '</ul><h3>Not for</h3><ul>' + suits(false) + '</ul>';
  if (r.pattern) {
    $('r-pattern').innerHTML = '<h3>Warning pattern</h3><p class="mono">' + esc(r.pattern.label) + '</p><p>' + esc(r.pattern.body) + '</p>';
  } else $('r-pattern').remove();
  $('r-near').append(...nearest(s, g, 3).map(gameCell));
}

function buildCredits() {
  $('credits').innerHTML = CREDITS.map(c =>
    '<div><div><h2>' + esc(c.what) + '</h2><p>' + esc(c.who) + '</p></div><p>' + esc(c.note) + '</p>' +
    '<a href="' + c.href + '">Source<span class="sr-only"> for ' + esc(c.what) + '</span></a></div>').join('');
}
