/* SID SECRETS: the A/B players and everything that moves with them.
   - both versions of a sound run together from one clock; a switch only turns two volumes, so the place in the music stays
   - one frame of the SID (1/50 s) is one column in the lanes, one cell in the strips and one step in the tables
   - 1/8 speed holds every frame eight times as long and leaves its pitch alone
   - nothing plays by itself, sounds load when PLAY is pressed for the first time
   Keys: SPACE play/stop · A B version · 8 slow · left/right secret · ? the bytes */
(function () {
  'use strict';

  const FPS = 50, SLOW = 8;
  const CLOCK = 985248 / 16777216;               // PAL: hertz per unit of the SID's frequency register
  const MP3_DELAY = 1105 / 48000;                // what a decoder leaves in front if it ignores the encoder's note about it
  const LEVELS = 16, LINE = LEVELS + 5;          // a lane in fat pixels: 2 of air, 1 for the marks, 2 of air, 16 of level
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const all = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const hex = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');

  const COLOUR = { 8: [236, 246, 255], 4: [255, 196, 96], 2: [86, 168, 255], 1: [120, 230, 170], 6: [176, 140, 255], 0: [46, 74, 118] };
  const NAME = { 8: 'NOISE', 4: 'PULSE', 2: 'SAW', 1: 'TRIANGLE', 6: 'MIXED', 0: 'SILENT' };
  const kind = ctl => { const w = ctl >> 4; return ctl & 8 || !w ? 0 : w === 8 || w === 4 || w === 2 || w === 1 ? w : 6; };

  let ctx = null;                                // one audio context for the page, made by the first PLAY
  const players = [];

  // ---- the data: strings of hex digits, one group per frame ------------------
  function unpack(s, w) {
    const out = new Uint16Array(s.length / w);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * w, w), 16);
    return out;
  }
  function version(d, k) {                      // k frames; the two versions may have different tempos (swing) and notes
    const v = { ctl: unpack(d.ctl, 2), frq: unpack(d.frq, 4), ins: unpack(d.ins, 1), wf: unpack(d.wf, 1), pt: unpack(d.pt, 1), ft: unpack(d.ft, 1), h: unpack(d.h, 2),
      brk: new Uint8Array(k), starts: [], row: new Uint16Array(k), note: new Int16Array(k) };
    (d.brk || []).forEach(f => { v.brk[f] = 1; });
    for (let f = 0, r = 0; f < k; r++) { v.starts.push(f); const e = f + d.tempo[r % d.tempo.length]; for (; f < e && f < k; f++) v.row[f] = r; }
    v.note.fill(d.notes[d.notes.length - 1] - k);
    d.notes.forEach(a => v.note.fill(a, a));
    return v;
  }

  // ---- 1/8 speed: short overlapping grains, taken only from inside a frame's own sound ----
  function stretch(x, d, spf, rate) {
    const n = d.ctl.length, out = new Float32Array(x.length * SLOW), W = spf >> 1, H = W >> 1, win = new Float32Array(W);
    for (let i = 0; i < W; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / W);
    // runs of frames with the same waveform at the same pitch: a grain never reaches out of its run
    const from = new Int32Array(n), to = new Int32Array(n);
    for (let a = 0; a < n;) {
      let b = a + 1;
      while (b < n && !d.brk[b] && d.ctl[b] === d.ctl[a] && Math.abs(d.frq[b] - d.frq[a]) <= d.frq[a] * 0.01) b++;
      for (let f = a; f < b; f++) { from[f] = a; to[f] = b; }
      a = b;
    }
    let seed = 1;
    for (let k = 0, m = out.length / H; k < m; k++) {
      const o = k * H, c = o / SLOW, f = Math.min(n - 1, Math.floor(c / spf)), a = from[f] * spf, b = to[f] * spf;
      let s = c - W / 2;
      if (d.ctl[f] & 0x80) {                     // noise: anywhere near, so that no grain repeats
        seed = seed * 16807 % 2147483647;
        s += (seed / 2147483647 - 0.5) * W;
      } else {                                   // a tone: whole periods away, so that the grains meet in phase
        const p = rate / Math.max(20, d.frq[f] * CLOCK), away = o - a * SLOW;
        s = a + away + Math.round((s - a - away) / p) * p;
        while (s < a) s += p;
        while (s + W > b) s -= p;
        if (s < a) s = c - W / 2;
      }
      s = Math.round(Math.max(a, Math.min(b - W, s)));
      for (let i = 0; i < W; i++) out[(o - H + i + out.length) % out.length] += x[s + i] * win[i];
    }
    return out;
  }

  // ---- one secret --------------------------------------------------------------
  function Player(el) {
    const me = this, ab = el.querySelector('.ab'), n = el.dataset.n;
    const btnPlay = ab.querySelector('[data-a="play"]'), btnSlow = ab.querySelector('[data-a="slow"]'), btnLoop = ab.querySelector('[data-a="loop"]');
    const lanes = all('.lane', ab), now = ab.querySelector('.now'), msg = ab.querySelector('.msg'), state = ab.querySelector('[data-f="state"]');
    const canvases = lanes.map(l => l.querySelector('canvas')), buttons = lanes.map(l => l.querySelector('button'));
    const screen = el.querySelector('.sw'), strips = all('.strip ol', el), ptns = all('.ptn .rows', screen), tables = { a: {}, b: {} };
    let d = null, view = null, bases = null;
    let loops = null, slowLoops = null, loading = null;
    let src = null, gains = null, master = null, t0 = 0, at = 0;       // at: the place in the loop in seconds, while nothing plays
    let shown = -1, lit = [], live = null;

    // the tables' rows, by version and instrument; what differs between A and B is there twice, marked va and vb
    ['a', 'b'].forEach(v => {
      const not = v === 'a' ? 'vb' : 'va';
      all('.ins[data-i]', screen).forEach(p => {
        if (p.classList.contains(not)) return;
        const t = tables[v][p.dataset.i] = { el: p };
        ['wf', 'pt', 'ft'].forEach(k => { const box = all('.' + k, p).filter(x => !x.classList.contains(not))[0]; t[k] = box ? all('span', box).filter(x => x.parentNode === box && !x.classList.contains('hd')) : []; });
      });
    });

    me.el = el; me.v = 'b'; me.playing = false; me.slow = false; me.loop = true; me.busy = false;

    // --- the frames
    me.need = function () {
      if (d) return Promise.resolve(d);
      return loading || (loading = fetch('data/' + n + '.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => {
        const k = j.frames;
        d = { frames: k, bar: j.bar, margin: j.margin, marks: j.marks, show: j.show, a: version(j.a, k), b: version(j.b, k) };
        layout(); show(true);
        return d;
      }).catch(e => { loading = null; throw e; }));
    };

    // --- the lanes: one frame is one fat pixel wide; on a small screen the bars go under each other
    // (the size comes with the page, so nothing moves when the frames arrive)
    function layout() {
      const box = ab.querySelector('.lanes'), w = box.clientWidth - 2 * parseFloat(getComputedStyle(box).paddingLeft), dpr = window.devicePixelRatio || 1;
      const frames = +el.dataset.f, bars = Math.max(1, Math.round(frames / el.dataset.bar));
      let lines = 1;
      while (w * lines / frames < 2.3 && lines < bars) lines++;
      while (bars % lines) lines++;
      const cols = Math.ceil(frames / lines);
      let s = Math.floor(w * dpr / cols) / dpr;    // whole screen pixels, unless that would leave a tenth of the width empty
      if (cols * s < w * 0.9) s = w / cols;
      const same = view && view.cols === cols && view.s === s;
      if (!same) {
        const t = Math.min(s, lines > 1 ? 4 : 5);   // not taller than that, however wide a frame is
        view = { cols: cols, lines: lines, s: s, t: t }; bases = null;
        canvases.forEach(c => { c.width = cols; c.height = LINE * lines; c.style.width = cols * s + 'px'; c.style.height = LINE * lines * t + 'px'; });
      }
      if (d && !bases) { bases = canvases.map((c, i) => [paint(c, i ? 'b' : 'a', 1), paint(c, i ? 'b' : 'a', 0.36)]); shown = -1; }
    }
    function paint(c, v, light) {
      const img = c.getContext('2d').createImageData(c.width, c.height), q = d[v];
      const dot = (x, y, col) => { const p = 4 * (y * c.width + x); img.data[p] = col[0] * light; img.data[p + 1] = col[1] * light; img.data[p + 2] = col[2] * light; img.data[p + 3] = 255; };
      for (let f = 0; f < d.frames; f++) {
        const x = f % view.cols, y0 = Math.floor(f / view.cols) * LINE, k = kind(q.ctl[f]);
        let from = 0, to = k ? Math.max(1, Math.round(q.h[f] / 255 * LEVELS)) : 0;
        if (d.show === 'pitch') {                // the middle is the written note: from there to where the pitch is
          const mid = LEVELS / 2, at = Math.round((q.h[f] - 128) / 127 * mid);
          from = mid + Math.min(0, at); to = k ? Math.max(from + 1, mid + Math.max(0, at)) : 0;
        }
        for (let y = from; y < to; y++) if (q.ctl[f] & 1 || (x + y) & 1) dot(x, y0 + LINE - 1 - y, COLOUR[k]);
      }
      d.marks.forEach(m => { for (let f = m[0]; f < m[0] + m[1]; f++) dot(f % view.cols, Math.floor(f / view.cols) * LINE + 2, COLOUR[4]); });
      return img;
    }

    // --- everything that shows where the music is
    function clear() { lit.forEach(e => e.classList.remove('lit')); lit = []; }
    function light(e) { if (e) { e.classList.add('lit'); lit.push(e); } }
    function show(force) {
      if (!d || !bases) return;
      const f = Math.min(d.frames - 1, Math.floor(me.pos() * FPS + 1e-6)), q = d[me.v];
      if (f === shown && !force) return;
      shown = f;
      canvases.forEach((c, i) => {
        const g = c.getContext('2d'), on = (i ? 'b' : 'a') === me.v;
        g.putImageData(bases[i][on ? 0 : 1], 0, 0);
        if (me.playing || at > 0) { g.fillStyle = on ? '#E080FF' : '#5A3366'; g.fillRect(f % view.cols, Math.floor(f / view.cols) * LINE + 4, 1, LINE - 4); }
      });
      clear();
      const r = q.row[f], k = kind(q.ctl[f]);
      now.innerHTML = 'ROW <b>' + hex(r, 2) + '</b> FRAME <b>' + (f - q.starts[r] + 1) + '</b> $D404=<b>' + hex(q.ctl[f], 2) + '</b> <b>' + NAME[k].padEnd(8) + '</b>';
      if (!me.playing) return;
      ptns.forEach(box => {
        const row = box.children[r];
        if (!row) return;
        light(row);
        const page = Math.floor(r / 16) * 16 * row.offsetHeight;
        if (box.scrollTop !== page) box.scrollTop = page;
      });
      if (calm && !me.slow) return;              // the tables run at 50 rows a second: not for eyes that asked for calm
      const t = tables[me.v][q.ins[f]];
      if (t !== live) { if (live) live.el.classList.remove('on'); if (t) t.el.classList.add('on'); live = t; }
      if (t) { light(t.wf[q.wf[f]]); light(t.pt[q.pt[f]]); light(t.ft[q.ft[f]]); }
      strips.forEach(s => { if (s.dataset.v === me.v && +s.dataset.i === q.ins[f]) light(s.children[f - q.note[f] - s.dataset.o]); });
    }

    // --- the sound
    function fetchSound() {
      if (loops) return Promise.resolve();
      return Promise.all([me.need()].concat(['a', 'b'].map(v => fetch('snd/' + n + '-' + v + '.mp3')
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b))))).then(got => {
        const spf = Math.round(ctx.sampleRate / FPS), len = d.frames * spf;
        loops = {};
        ['a', 'b'].forEach((v, i) => {
          const buf = got[i + 1], extra = buf.duration - (d.frames / FPS + 2 * d.margin), a = Math.round((d.margin + (extra > 0.01 ? MP3_DELAY : 0)) * ctx.sampleRate);
          loops[v] = buf.getChannelData(0).slice(a, a + len);
        });
      });
    }
    function buffer(x) { const b = ctx.createBuffer(1, x.length, ctx.sampleRate); b.copyToChannel(x, 0); return b; }
    function begin() {
      const set = me.slow ? slowLoops : loops, t = ctx.currentTime + 0.05, k = me.slow ? SLOW : 1;
      master = ctx.createGain(); master.connect(ctx.destination);
      master.gain.setValueAtTime(0, t); master.gain.linearRampToValueAtTime(1, t + 0.004);
      gains = {}; src = {};
      ['a', 'b'].forEach(v => {
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = set[v]; s.loop = me.loop; g.gain.value = v === me.v ? 1 : 0;
        s.connect(g); g.connect(master); s.start(t, at * k);
        src[v] = s; gains[v] = g;
      });
      t0 = t - at * k;
      const mine = src.a;
      mine.onended = () => { if (src && src.a === mine && me.playing) { halt(); at = 0; ui(); } };   // LOOP is off and the end is reached
      me.playing = true;
    }
    function halt() {
      if (!me.playing) return;
      at = me.pos(); me.playing = false;
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0, t, 0.004);
      src.a.stop(t + 0.05); src.b.stop(t + 0.05); src = null;
    }
    me.pos = function () {                       // seconds in the loop, at full speed
      if (!me.playing) return at;
      const k = me.slow ? SLOW : 1, len = d.frames / FPS, late = ctx.outputLatency || ctx.baseLatency || 0;
      const p = Math.max(0, ctx.currentTime - late - t0) / k;
      return me.loop ? p % len : Math.min(p, len - 1e-4);
    };
    function slowReady() {
      if (slowLoops) return;
      const spf = Math.round(ctx.sampleRate / FPS);
      slowLoops = {};
      ['a', 'b'].forEach(v => { slowLoops[v] = buffer(stretch(loops[v].getChannelData(0), d[v], spf, ctx.sampleRate)); });
    }

    me.play = function () {
      if (me.playing || me.busy) return;
      players.forEach(p => { if (p !== me) p.stop(); });
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume();
      me.busy = true; msg.hidden = true; ui();
      const first = !loops;
      fetchSound().then(() => {
        if (first) ['a', 'b'].forEach(v => { loops[v] = buffer(loops[v]); });
        if (!me.busy) return;                    // stopped again while it was loading
        if (me.slow) slowReady();
        me.busy = false; begin(); ui(); requestAnimationFrame(tick);
      }).catch(() => { me.busy = false; loops = null; msg.hidden = false; msg.textContent = 'The sound didn’t load. Press PLAY to try again.'; ui(); });
    };
    me.stop = function () { me.busy = false; halt(); ui(); };
    me.toggle = function () { if (me.playing || me.busy) me.stop(); else me.play(); };
    me.select = function (v) {
      if (v === me.v) return;
      me.v = v;
      if (me.playing) { const t = ctx.currentTime; gains.a.gain.setTargetAtTime(v === 'a' ? 1 : 0, t, 0.002); gains.b.gain.setTargetAtTime(v === 'b' ? 1 : 0, t, 0.002); }
      ui();
    };
    me.seek = function (sec) { const p = me.playing; if (p) halt(); at = sec; if (p) { begin(); } show(true); };
    me.setSlow = function () { const p = me.playing; if (p) halt(); me.slow = !me.slow; if (p) { if (me.slow) slowReady(); begin(); } ui(); };
    me.setLoop = function () { const p = me.playing; if (p) halt(); me.loop = !me.loop; if (p) begin(); ui(); };

    function tick() { if (!me.playing) return; show(false); requestAnimationFrame(tick); }
    function ui() {
      ab.classList.toggle('playing', me.playing);
      btnPlay.textContent = me.busy ? '[ LOADING ]' : me.playing ? '[ STOP ]' : '[ PLAY ]';
      state.textContent = me.playing ? '▶ PLAYING' : '▶ LOADED';
      btnSlow.setAttribute('aria-pressed', me.slow); btnLoop.setAttribute('aria-pressed', me.loop);
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', (i ? 'b' : 'a') === me.v));
      {
        screen.dataset.v = me.v;
        screen.querySelector('[data-f="ver"]').textContent = me.v.toUpperCase();
        if (!me.playing && live) { live.el.classList.remove('on'); live = null; }
      }
      show(true); bar();
    }

    btnPlay.addEventListener('click', me.toggle);
    btnSlow.addEventListener('click', me.setSlow);
    btnLoop.addEventListener('click', me.setLoop);
    buttons.forEach((b, i) => b.addEventListener('click', () => me.select(i ? 'b' : 'a')));
    canvases.forEach((c, i) => c.addEventListener('click', e => {
      if (!view) return;
      const r = c.getBoundingClientRect(), f = Math.floor((e.clientX - r.left) / view.s) + Math.floor((e.clientY - r.top) / (LINE * view.t)) * view.cols;
      me.select(i ? 'b' : 'a'); me.seek(Math.max(0, Math.min(d.frames - 1, f)) / FPS); me.play();
    }));
    addEventListener('resize', () => { layout(); show(true); });
    layout();
    players.push(me);
  }

  all('.secret[data-n]').forEach(el => new Player(el));
  if (!players.length) return;

  // frames load when their secret comes near
  if ('IntersectionObserver' in window) {
    const near = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      near.unobserve(e.target);
      players.filter(p => p.el === e.target)[0].need().catch(() => {});
    }), { rootMargin: '800px 0px' });
    players.forEach(p => near.observe(p.el));
  } else players.forEach(p => p.need().catch(() => {}));

  // ---- which secret the keys mean: the one that plays, else the one in the middle of the window ----
  function current() {
    const p = players.filter(q => q.playing || q.busy)[0];
    if (p) return p;
    const mid = innerHeight / 2, far = q => { const r = q.el.getBoundingClientRect(); return r.top > mid ? r.top - mid : r.bottom < mid ? mid - r.bottom : 0; };
    return players.slice().sort((a, b) => far(a) - far(b))[0];
  }
  function go(k) {
    const p = current(), i = players.indexOf(p) + k;
    if (i < 0 || i >= players.length) return;
    const was = p.playing; p.stop();
    players[i].el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    if (was) players[i].play();
  }

  // ---- the bar at the bottom -----------------------------------------------------
  const dock = document.querySelector('.bar.bottom');
  function bar() {
    const p = players.filter(q => q.playing || q.busy)[0], b = dock.querySelector('[data-k="play"]');
    b.lastElementChild.textContent = p ? 'STOP ' + p.el.dataset.n : 'PLAY';
    b.lastElementChild.classList.toggle('live', !!p);
    ['a', 'b'].forEach(v => dock.querySelector('[data-k="' + v + '"]').classList.toggle('live', !!p && p.v === v));
  }
  const act = {
    play: () => current().toggle(), a: () => current().select('a'), b: () => current().select('b'), slow: () => current().setSlow(), bytes: openGuide
  };
  all('button[data-k]', dock).forEach(b => b.addEventListener('click', () => { act[b.dataset.k](); }));

  // ---- the byte guide, on top of any secret ----------------------------------------
  const guide = document.getElementById('bytes');
  let box = null;
  function openGuide() {
    if (!box) {
      if (!window.HTMLDialogElement) { guide.scrollIntoView(); return; }
      box = document.createElement('dialog');
      box.className = 'guide'; box.setAttribute('aria-label', 'How to read the bytes');
      box.innerHTML = '<div class="top"><h2 class="c">HOW TO READ THE BYTES</h2><button type="button" class="btn">[ CLOSE ]</button></div>' + guide.querySelector('.cols').outerHTML;
      box.querySelector('button').addEventListener('click', () => box.close());
      box.addEventListener('click', e => { if (e.target === box) box.close(); });
      document.body.appendChild(box);
    }
    box.showModal();
  }
  all('a[href="#bytes"][data-over]').forEach(a => a.addEventListener('click', e => { if (window.HTMLDialogElement) { e.preventDefault(); openGuide(); } }));

  // ---- keys (in the capture phase: ESC closes the guide before the site's own ESC leaves the page) ----
  window.addEventListener('keydown', e => {
    if (box && box.open) { if (e.key === 'Escape') { e.preventDefault(); box.close(); } e.stopPropagation(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const own = e.target.closest && e.target.closest('button, a'), k = e.key.toLowerCase();
    if (k === ' ') { if (own && !own.closest('.ab, .bar')) return; if (!e.repeat) act.play(); }
    else if (k === 'a' || k === 'b') act[k]();
    else if (k === '8') act.slow();
    else if (k === 'arrowright') go(1);
    else if (k === 'arrowleft') go(-1);
    else if (k === '?') openGuide();
    else return;
    e.preventDefault();
  }, true);
  // a focused button would also "click" when SPACE is let go
  window.addEventListener('keyup', e => { if (e.key === ' ' && e.target.closest && e.target.closest('.ab button, .bar button')) e.preventDefault(); }, true);

  bar();
})();
