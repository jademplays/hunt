/* Rendering for every page. Content comes from data.js and reviews.js. */

const GAME_AXES = ['h', 'u', 'n', 't'];
const PERSONAL_AXES = ['e', 'r'];
const AXIS = {};
AXES.concat(PERSONAL).forEach(a => { AXIS[a.key] = a; });

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* Which of the five value steps a score sits in. */
function scoreStep(v) {
  return Math.min(5, Math.floor((v - 1) / 2) + 1);
}

function band(key, value) {
  return (BANDS[key] || []).find(b => value >= b[0] && value <= b[1]) || null;
}

function matchedPatterns(scores) {
  return PATTERNS.filter(p => scores[p.pair[0]] >= THRESHOLD && scores[p.pair[1]] <= LOW);
}

/* One sentence per line. Each span still wraps inside itself. */
function sentenceLines(text) {
  return (text.match(/[^.!?]+[.!?]*\s*/g) || [text])
    .map(s => s.trim())
    .filter(Boolean)
    .map(s => '<span>' + esc(s) + '</span>')
    .join('');
}

/* ------------------------------------------------------------------ signature */

function signature(scores, opts) {
  opts = opts || {};
  const keys = opts.keys || GAME_AXES;
  const bars = keys.map(k =>
    '<div class="sig-bar"><div class="sig-fill' + (scores[k] < THRESHOLD ? ' under' : '') +
    '" data-axis="' + k + '" style="height:' + (scores[k] * 10) + '%"></div></div>').join('');
  return '<div class="sig' + (opts.size ? ' ' + opts.size : '') + (opts.mine ? ' mine' : '') +
    (opts.live ? ' live' : '') +
    '" aria-hidden="true"><div class="sig-bars"><div class="sig-line"></div>' + bars + '</div>' +
    '<div class="sig-keys">' + keys.map(k => '<span>' + AXIS[k].letter + '</span>').join('') +
    '</div></div>';
}

/* Moves existing bars. */
function paintSignature(root, scores) {
  root.querySelectorAll('.sig-fill').forEach(el => {
    const v = scores[el.dataset.axis];
    el.style.height = (v * 10) + '%';
    el.classList.toggle('under', v < THRESHOLD);
  });
}

/* ------------------------------------------------------------------ motion */

/* ?noanim=1 turns the motion layer off. Every screenshot uses it. */
const ANIMATE = !/[?&]noanim=1/.test(location.search);

function armMotion() {
  if (!ANIMATE) return;
  document.documentElement.classList.add('js');

  /* A sweep, not an IntersectionObserver: IO only fires on a threshold CROSSING. */

  let pending = [...document.querySelectorAll('.reveal')];
  let bars = [...document.querySelectorAll('.sig')];
  bars.forEach(s => s.querySelectorAll('.sig-fill').forEach(f => f.classList.add('arm')));

  let queued = false;
  let shown = 0;

  const release = sig => [...sig.querySelectorAll('.sig-fill')]
    .forEach((f, i) => setTimeout(() => f.classList.remove('arm'), i * 70));

  const sweep = () => {
    queued = false;
    const line = window.innerHeight * 0.94;
    pending = pending.filter(el => {
      if (el.getBoundingClientRect().top > line) return true;
      setTimeout(() => el.classList.add('is-in'), Math.min(shown++, 4) * 90);
      return false;
    });
    bars = bars.filter(sig => {
      if (sig.getBoundingClientRect().top > line) return true;
      release(sig);
      return false;
    });
    if (!pending.length && !bars.length) {
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onScroll);
    }
  };

  const onScroll = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(sweep);
  };

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  sweep();

  /* Backstop: nothing stays hidden. */
  setTimeout(() => {
    document.querySelectorAll('.reveal').forEach(el => el.classList.add('is-in'));
    document.querySelectorAll('.sig-fill.arm').forEach(f => f.classList.remove('arm'));
  }, 4000);
}

/* FLIP: measure, re-render, play the difference back. */
function flipRows(mount, redraw) {
  if (!ANIMATE) { redraw(); return; }
  const before = new Map();
  mount.querySelectorAll('.row').forEach(r => {
    const t = r.querySelector('.row-title');
    if (t) before.set(t.textContent, r.getBoundingClientRect().top);
  });

  redraw();

  mount.querySelectorAll('.row').forEach(r => {
    const t = r.querySelector('.row-title');
    if (!t || !before.has(t.textContent)) return;
    const delta = before.get(t.textContent) - r.getBoundingClientRect().top;
    if (!delta) return;
    r.style.transform = 'translateY(' + delta + 'px)';
    r.classList.add('flip');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      r.style.transform = '';
    }));
    setTimeout(() => { r.classList.remove('flip'); }, 700);
  });
}

/* ------------------------------------------------------------------ chrome */

function chrome(file) {
  const nav = [
    ['index.html#dimensions', 'The axes'],
    ['index.html#philosophy', 'Philosophy'],
    ['index.html#score', 'Score a game'],
    ['reviews.html', 'Reviews'],
  ];
  const isReview = GAMES.some(g => g.slug && g.slug + '.html' === file);
  const mark = href => {
    const target = href.split('#')[0];
    if (target === file && href.indexOf('#') === -1) return ' aria-current="page"';
    if (isReview && target === 'reviews.html') return ' aria-current="true"';
    return '';
  };

  document.querySelectorAll('[data-chrome="top"]').forEach(el => {
    el.outerHTML =
      '<a class="skip" href="#main">Skip to content</a>' +
      '<header class="nav"><div class="nav-in">' +
      '<a class="wordmark" href="index.html"' + (file === 'index.html' ? ' aria-current="page"' : '') +
      '>HUN<b>T</b></a><nav aria-label="Primary">' +
      nav.map(n => '<a class="link" href="' + n[0] + '"' + mark(n[0]) + '>' + n[1] + '</a>').join('') +
      '</nav></div></header>';
  });

  document.querySelectorAll('[data-chrome="foot"]').forEach(el => {
    el.outerHTML =
      '<footer class="site"><div class="wrap"><div class="foot">' +
      '<div><p class="tag">HUNT</p>' +
      '<p style="margin-top:12px">A personal framework for evaluating games through the lens of agency, mastery, and discovery.</p></div>' +
      '<p class="sign">If nothing is left to chase, the hunt ends.</p>' +
      '</div><div class="foot-base">' +
      '<a href="reviews.html">Reviews</a><a href="credits.html">Credits</a>' +
      '</div></div></footer>';
  });
}

function pageArt(file) {
  const src = PAGE_ART[file];
  const el = document.querySelector('.hero, .rev-head');
  if (!src || !el) return;
  el.dataset.art = '';
  // assets/hunt.css, where it is consumed, not against the page.
  el.style.setProperty('--art', 'url("' + src + '")');
}

/* ------------------------------------------------------------------ homepage */

function buildHeroAxes(mount) {
  mount.innerHTML = AXES.map(a =>
    '<div class="hero-axis"><b style="color:var(--' + a.key + ')">' + a.letter + '</b>' +
    '<span>' + esc(a.name) + '</span></div>').join('');
}

function buildCredits(mount) {
  mount.innerHTML = CREDITS.map(c =>
    '<div class="credit">' +
    '<div><p class="credit-what">' + esc(c.what) + '</p>' +
    '<p class="credit-who">' + esc(c.who) + '</p></div>' +
    '<p class="credit-note">' + esc(c.note) + '</p>' +
    '<a class="credit-src" href="' + c.href + '">Source' + CARET.fwd + '</a>' +
    '</div>').join('');
}

function buildFeatured(mount) {
  const done = GAMES.filter(g => g.done);
  mount.innerHTML = '<a class="panel-link" href="reviews.html">All reviews' + CARET.fwd + '</a>' +
    done.map(g =>
    '<a class="feat" href="' + g.slug + '.html">' +
    signature(g.scores, { size: 'sm' }) +
    '<span><span class="feat-name">' + esc(g.title) + '</span>' +
    '<span class="feat-line">' + esc(g.line) + '</span></span>' +
    '<span class="feat-nums">' + GAME_AXES.map(k =>
      '<span class="num" data-s="' + scoreStep(g.scores[k]) + '">' + g.scores[k] + '</span>').join('') +
    '</span></a>').join('');
}

function buildAxes(mount) {
  mount.innerHTML = AXES.map(a =>
    '<article class="axis ' + a.key + '">' +
    '<p class="axis-mark">' + a.letter + '</p>' +
    '<div>' +
    '<h3 class="axis-name">' + esc(a.name) + '</h3>' +
    '<p class="axis-what">' + esc(a.what) + '</p>' +
    '<p class="axis-body">' + esc(a.body) + '</p>' +
    '</div>' +
    '<ul class="axis-marks" role="list">' +
    a.marks.map(m => '<li>' + esc(m) + '</li>').join('') +
    '</ul></article>').join('');
}

function buildCreed(mount) {
  mount.innerHTML = CREED.map(c =>
    '<div class="creed-row"><h3>' + esc(c.claim) + '</h3><p>' + esc(c.body) + '</p></div>').join('');
}

function buildPatterns(mount) {
  mount.innerHTML = PATTERNS.map((p, i) =>
    '<div class="pattern" data-pattern="' + i + '">' +
    '<span class="pattern-f">' + esc(p.label) + '</span>' +
    '<span class="pattern-r">' + esc(p.result) + '</span></div>').join('');
}

function buildScorer(mount) {
  const mine = { h: 5, u: 5, n: 5, t: 5 };

  mount.innerHTML =
    '<div>' + AXES.map(a =>
      '<div class="dial ' + a.key + '">' +
      '<div class="dial-top"><label for="dial-' + a.key + '">' + esc(a.name) + '</label>' +
      '<span class="axis-what">' + esc(a.what) + '</span>' +
      '<output class="dial-val" id="out-' + a.key + '" for="dial-' + a.key + '">5</output></div>' +
      '<input type="range" id="dial-' + a.key + '" min="1" max="10" step="1" value="5" data-axis="' + a.key + '">' +
      '<p class="dial-band" id="band-' + a.key + '"></p></div>').join('') + '</div>' +
    '<aside class="readout">' +
    '<h3>What that shape looks like</h3>' +
    '<div class="readout-sig" id="mysig">' + signature(mine, { mine: true, live: true }) +
    '<p class="sig-caption">Dashed line is the threshold of <b>' + THRESHOLD + '</b></p></div>' +
    '<p class="readout-hit" id="readout-hit" aria-live="polite"></p>' +
    '<p class="tag" style="margin-top:26px">Closest games already scored</p>' +
    '<div class="readout-rows" id="readout-rows"></div>' +
    '</aside>';

  const mysig = mount.querySelector('#mysig');
  const fills = {};
  mysig.querySelectorAll('.sig-fill').forEach(el => { fills[el.dataset.axis] = el; });

  /* Dragged, not revealed. Lerped per frame; a CSS ease restarts and never lands. */
  const at = { h: 50, u: 50, n: 50, t: 50 };
  let raf = null;
  const chase = () => {
    let moving = false;
    AXES.forEach(a => {
      const want = mine[a.key] * 10;
      const now = at[a.key];
      const next = Math.abs(want - now) < 0.12 ? want : now + (want - now) * 0.2;
      if (next !== now) { at[a.key] = next; moving = true; }
      fills[a.key].style.height = next.toFixed(2) + '%';
      fills[a.key].classList.toggle('under', mine[a.key] < THRESHOLD);
    });
    raf = moving ? requestAnimationFrame(chase) : null;
  };
  const drive = () => {
    if (!ANIMATE) {
      AXES.forEach(a => { at[a.key] = mine[a.key] * 10; });
      chase();
      return;
    }
    if (!raf) raf = requestAnimationFrame(chase);
  };

  const paint = () => {
    drive();
    AXES.forEach(a => {
      const v = mine[a.key];
      const b = band(a.key, v);
      const out = document.getElementById('out-' + a.key);
      out.textContent = v;
      out.dataset.s = scoreStep(v);
      document.getElementById('band-' + a.key).innerHTML =
        b ? '<b>' + b[0] + ' to ' + b[1] + '</b> ' + esc(b[2]) : '';
      const input = document.getElementById('dial-' + a.key);
      input.setAttribute('aria-valuetext', v + ' of 10. ' + (b ? b[2] : ''));
      input.style.setProperty('--fill', (((v - 1) / 9) * 100).toFixed(1) + '%');
      input.dataset.s = scoreStep(v);
    });

    document.getElementById('readout-rows').innerHTML = GAMES
      .map(g => ({ g: g, d: Math.sqrt(GAME_AXES.reduce((s, k) => s + Math.pow(g.scores[k] - mine[k], 2), 0)) }))
      .sort((a, b) => a.d - b.d || a.g.title.localeCompare(b.g.title))
      .slice(0, 3)
      .map(n => {
        const g = n.g;
        const inner = '<span class="near-sig">' + signature(g.scores, { size: 'sm' }) + '</span>' +
          '<span><strong>' + esc(g.title) + '</strong>' +
          '<p>' + (g.done ? 'Full review' : 'Scored only') + '</p></span>';
        return g.slug
          ? '<a class="readout-row" href="' + g.slug + '.html">' + inner + '</a>'
          : '<div class="readout-row">' + inner + '</div>';
      }).join('');

    const hits = matchedPatterns(mine);
    const note = hits.length
      ? hits.map(h => '<b>' + esc(h.label) + '</b> ' + esc(h.result) + '.').join('<br>')
      : 'No warning pattern matched. No two axes are far enough apart.';
    const el = document.getElementById('readout-hit');
    if (el.innerHTML !== note) el.innerHTML = note;

    document.querySelectorAll('[data-pattern]').forEach(p => {
      const on = hits.indexOf(PATTERNS[+p.dataset.pattern]) > -1;
      p.style.borderLeft = on ? '2px solid var(--orange)' : '';
      p.style.paddingLeft = on ? '12px' : '';
      p.style.marginLeft = on ? '-14px' : '';
    });
  };

  mount.addEventListener('input', e => {
    if (!e.target.dataset.axis) return;
    mine[e.target.dataset.axis] = +e.target.value;
    paint();
  });
  paint();
}

/* ------------------------------------------------------------------ reviews list */

/* Sort on the column headers. State sorts too. */

const CARET = {
  down: '<svg class="caret" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 4v13"/><path d="M5 12l7 7 7-7"/></svg>',
  up: '<svg class="caret" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 20V7"/><path d="M5 12l7-7 7 7"/></svg>',
  fwd: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12h13"/><path d="M12 5l7 7-7 7"/></svg>',
  back: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 12H7"/><path d="M12 5l-7 7 7 7"/></svg>',
};

const COLS = [
  { key: 'title', label: 'Game', sr: 'Game', dir: 1 },
  { key: 'h', label: 'H', sr: 'Handling', dir: -1 },
  { key: 'u', label: 'U', sr: 'Unlocks', dir: -1 },
  { key: 'n', label: 'N', sr: 'Novelty', dir: -1 },
  { key: 't', label: 'T', sr: 'Tell', dir: -1 },
  { key: 'state', label: 'State', sr: 'Review state', dir: -1 },
];

function sortValue(game, key) {
  if (key === 'title') return game.title.toLowerCase();
  if (key === 'state') return game.done ? 1 : 0;
  return game.scores[key];
}

function buildField(mount, key, dir) {
  const col = COLS.find(c => c.key === key);
  const rows = GAMES.slice().sort((a, b) => {
    const va = sortValue(a, key);
    const vb = sortValue(b, key);
    if (va < vb) return -dir;
    if (va > vb) return dir;
    return a.title.localeCompare(b.title);
  });

  const head = COLS.map(c => {
    const on = c.key === key;
    return '<button type="button" class="col" data-col="' + c.key + '"' +
      (on ? ' aria-sort="' + (dir === 1 ? 'ascending' : 'descending') + '"' : '') + '>' +
      '<span class="col-short" aria-hidden="true">' + c.label + '</span>' +
      '<span class="col-full" aria-hidden="true">' + c.sr + '</span>' +
      '<span class="sr-only">Sort by ' + c.sr + '</span>' +
      (on ? (dir === 1 ? CARET.up : CARET.down) : '') + '</button>';
  }).join('');

  mount.innerHTML = '<div class="field-head">' + head + '</div>' +
    rows.map(g => {
      const inner =
        '<span><span class="row-title">' + esc(g.title) + '</span>' +
        '<span class="row-line">' + esc(g.line) + '</span></span>' +
        '<span class="sr-only">Handling ' + g.scores.h + ', Unlocks ' + g.scores.u +
        ', Novelty ' + g.scores.n + ', Tell ' + g.scores.t + ' out of 10.</span>' +
        GAME_AXES.map(k => '<span class="num" aria-hidden="true" data-k="' + AXIS[k].letter +
          '" data-s="' + scoreStep(g.scores[k]) + '">' + g.scores[k] + '</span>').join('') +
        '<span class="state">' + (g.done ? 'Full review' : 'Scored only') + '</span>';
      return g.slug
        ? '<a class="row" role="listitem" href="' + g.slug + '.html">' + inner + '</a>'
        : '<div class="row todo" role="listitem">' + inner + '</div>';
    }).join('');

  return col;
}

function wireField(mount, statusEl) {
  let key = 'h';
  let dir = -1;

  const draw = () => {
    const col = COLS.find(c => c.key === key);
    flipRows(mount, () => buildField(mount, key, dir));
    if (statusEl) {
      statusEl.textContent = 'Sorted by ' + col.sr + ', ' +
        (key === 'title' ? (dir === 1 ? 'A to Z' : 'Z to A')
          : (dir === 1 ? 'lowest first' : 'highest first')) +
        '. ' + GAMES.length + ' games.';
    }
  };

  mount.addEventListener('click', e => {
    const b = e.target.closest('[data-col]');
    if (!b) return;
    const next = b.dataset.col;
    // it: names A to Z, numbers and review state highest first.
    dir = next === key ? -dir : COLS.find(c => c.key === next).dir;
    key = next;
    draw();
  });

  draw();
}

/* ------------------------------------------------------------------ review page */

function buildReview(slug) {
  const game = GAMES.find(g => g.slug === slug);
  const r = REVIEWS[slug];
  const s = game.scores;

  const back = document.querySelector('.back');
  if (back) back.innerHTML = CARET.back + 'All reviews';

  document.getElementById('r-title').textContent = game.full;
  document.getElementById('r-line').textContent = r.verdictLine;
  document.getElementById('r-formula').textContent = r.equation;
  document.title = game.full + ' scored against HUNT';

  document.getElementById('r-scores').innerHTML =
    AXES.concat(PERSONAL).map(a =>
      '<div class="rev-score"><p class="num" data-s="' + scoreStep(s[a.key]) + '">' +
      s[a.key] + '</p><span>' + esc(a.name) + '</span></div>').join('');

  const block = a =>
    '<article class="read">' +
    '<p class="read-num" data-s="' + scoreStep(s[a.key]) + '">' + s[a.key] + '</p>' +
    '<div><h3>' + esc(a.name) + '</h3>' +
    (a.what ? '<p class="axis-what">' + esc(a.what) + '</p>' : '') +
    '<p class="body">' + esc(r.axes[a.key]) + '</p></div></article>';

  document.getElementById('r-axes').innerHTML =
    '<div class="read-grid">' + AXES.map(block).join('') + '</div>';
  document.getElementById('r-personal').innerHTML =
    '<p class="personal-note">' + esc(PERSONAL_NOTE) + '</p>' +
    '<div class="read-grid">' + PERSONAL.map(block).join('') + '</div>';

  document.getElementById('r-journey').innerHTML =
    r.journey.map(p => '<p>' + esc(p) + '</p>').join('') +
    '<a class="watch" href="' + r.watch.href + '">' + esc(r.watch.label) + '</a>';

  document.getElementById('r-verdict').innerHTML =
    r.verdict.map(p => '<p>' + esc(p) + '</p>').join('') +
    '<div class="callout"><p class="tag">' + esc(r.callout.label) + '</p>' +
    '<p>' + esc(r.callout.body) + '</p></div>';

  document.getElementById('r-facts').innerHTML =
    r.facts.map(f => '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>').join('');
  document.getElementById('r-suits').innerHTML =
    r.bestFor.map(b => '<li' + (b[1] ? '' : ' class="not"') + '>' +
      '<span class="sr-only">' + (b[1] ? 'Suits: ' : 'Not for: ') + '</span>' +
      (b[1] ? '' : 'Not for ') + esc(b[0]) + '</li>').join('');

  const pat = document.getElementById('r-pattern');
  if (r.pattern) {
    pat.innerHTML = '<p class="tag">Warning pattern</p>' +
      '<p class="pattern-f" style="width:auto;margin-top:8px">' + esc(r.pattern.label) + '</p>' +
      '<p style="margin-top:8px;color:var(--text-2);font-size:15px">' + esc(r.pattern.body) + '</p>';
  } else {
    pat.remove();
  }
}