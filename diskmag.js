/* m64.io DISKMAG: the little bit of behaviour the pages share.
   - main menu: arrow keys move the selection bar, RETURN loads, 1-9 jump
   - ESC goes back to the menu (body[data-esc])
   - YouTube loads only on click, from youtube-nocookie.com
   - music directory: a row loads its track into the player
   - gallery: a thumbnail loads its screen into the viewer               */
(function () {
  'use strict';

  // ---- YouTube, click to load ------------------------------------------------
  function ytLoad(screen) {
    var id = screen.getAttribute('data-yt');
    if (!id) return;
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0';
    f.title = screen.getAttribute('data-title') || 'video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    screen.replaceChildren(f);
  }
  function ytPoster(screen) {
    var img = document.createElement('img');
    img.src = screen.getAttribute('data-poster');
    img.alt = (screen.getAttribute('data-title') || '') + ' video still';
    var b = document.createElement('button');
    b.className = 'go';
    b.setAttribute('aria-label', 'Play ' + (screen.getAttribute('data-title') || 'video'));
    var s = document.createElement('span');
    s.textContent = '[ PLAY ]';
    b.appendChild(s);
    b.addEventListener('click', function () { ytLoad(screen); });
    screen.replaceChildren(img, b);
  }
  document.querySelectorAll('.screen[data-yt]').forEach(ytPoster);
  document.querySelectorAll('[data-play]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var s = document.querySelector(a.getAttribute('data-play'));
      if (s) { e.preventDefault(); ytLoad(s); s.scrollIntoView({ block: 'nearest' }); }
    });
  });

  // ---- main menu keys -------------------------------------------------------
  var menu = document.querySelector('.menu');
  if (menu) {
    var rows = Array.prototype.slice.call(menu.querySelectorAll('a[href]'));
    var cur = 0;
    var sel = function (i, focus) {
      cur = (i + rows.length) % rows.length;
      rows.forEach(function (r, j) { r.classList.toggle('sel', j === cur); });
      if (focus) rows[cur].focus();
    };
    rows.forEach(function (r, j) { r.addEventListener('mouseenter', function () { sel(j, false); }); r.addEventListener('focus', function () { sel(j, false); }); });
    sel(0, false);
    document.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); sel(cur + 1, true); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel(cur - 1, true); }
      else if (e.key === 'Enter' && document.activeElement === document.body) { rows[cur].click(); }
      else if (/^[1-9]$/.test(e.key) && rows[+e.key - 1]) { rows[+e.key - 1].click(); }
    });
  }

  // ---- ESC: back to the menu --------------------------------------------------
  var esc = document.body.getAttribute('data-esc');
  if (esc) document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !document.fullscreenElement) location.href = esc;
  });

  // ---- music directory: side A (videos) and side B (audio) ------------------
  var dir = document.querySelector('.dir[data-player], .dir[data-aplayer]');
  if (dir) {
    var vplayer = dir.getAttribute('data-player') ? document.querySelector(dir.getAttribute('data-player')) : null;
    var aplayer = document.querySelector(dir.getAttribute('data-aplayer'));
    var audio = aplayer ? aplayer.querySelector('audio') : null;
    var all = Array.prototype.slice.call(dir.querySelectorAll('button[data-id]'));
    var sideB = all.filter(function (b) { return b.dataset.src; });
    var current = null;
    var f = function (root, k) { return root.querySelector('[data-f="' + k + '"]'); };
    var set = function (root, k, v) { var e = f(root, k); if (e) e.textContent = v; };
    var mark = function (b) { all.forEach(function (x) { x.setAttribute('aria-current', x === b ? 'true' : 'false'); }); };
    var sideOf = function (b) { var s = b && b.closest('[data-side]'); return s ? s.dataset.side : null; };
    var fmt = function (t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); };

    var showSide = function (side) {
      document.querySelectorAll('.sides button').forEach(function (t) { t.setAttribute('aria-selected', t.dataset.side === side ? 'true' : 'false'); });
      dir.querySelectorAll('[data-side]').forEach(function (d) { d.hidden = d.dataset.side !== side; });
      document.querySelectorAll('[class*="legend-"]').forEach(function (l) {
        var m = l.className.match(/legend-(\w)/); if (m) l.hidden = m[1] !== side;
      });
      var n = dir.querySelectorAll('[data-side="' + side + '"] button[data-id]').length;
      var fl = document.querySelector('[data-f="files"]'); if (fl) fl.textContent = n + ' FILES';
    };

    var playState = function () {
      var p = aplayer.querySelector('[data-a="play"]');
      var on = audio && !audio.paused;
      p.textContent = on ? '[ PAUSE ]' : '[ PLAY ]';
      set(aplayer, 'state', on ? '▶ PLAYING ' : '▶ LOADED ');
    };

    var loadAudio = function (b, autoplay) {
      var d = b.dataset;
      if (vplayer) { vplayer.hidden = true; var s = vplayer.querySelector('.screen'); if (s && s.querySelector('iframe')) ytPoster(s); }
      aplayer.hidden = false;
      current = b; mark(b);
      set(aplayer, 'name', d.name.toUpperCase());
      var t = f(aplayer, 'type'); t.textContent = d.type; t.className = d.tc || '';
      set(aplayer, 'title', d.name.toUpperCase());
      set(aplayer, 'album', d.album.toUpperCase().replace(' — ', ': '));
      set(aplayer, 'album2', d.album2 || d.album.split(' — ')[0].toUpperCase() + ' OST');
      var group = sideB.filter(function (x) { return x.dataset.album === d.album; });
      set(aplayer, 'atracks', d.album + ' · ' + group.length + (group.length === 1 ? ' track' : ' tracks'));
      set(aplayer, 'n', d.n + '/' + group.length);
      set(aplayer, 'note', d.note);
      set(aplayer, 'credit', d.credit);
      set(aplayer, 'len', d.len);
      set(aplayer, 'pos', '0:00');
      var cv = f(aplayer, 'cover'); if (cv) { cv.src = d.cover; cv.alt = d.name + ' cover'; }
      if (d.hex !== undefined) set(aplayer, 'hex', d.hex || '(the bytes of this take were not kept)');
      var ac = f(aplayer, 'acover'); if (ac) { ac.src = d.acover; ac.alt = d.album + ' cover'; }
      var al = f(aplayer, 'alink');
      if (al) { al.href = d.alink; al.textContent = d.alinktext || (d.alink.indexOf('pxlv') >= 0 ? 'the demo ↗' : 'the game ↗'); }
      aplayer.querySelector('.seek i').style.width = '0';
      audio.src = d.src;
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: d.name, artist: d.artist || 'm64', album: d.album,
          artwork: d.cover ? [{ src: new URL(d.cover, location.href).href, sizes: '360x360', type: 'image/jpeg' }] : [] });
      }
      if (autoplay) audio.play().catch(function () {});
      playState();
    };

    var loadVideo = function (b) {
      if (audio) { audio.pause(); }
      if (aplayer) aplayer.hidden = true;
      vplayer.hidden = false;
      current = b; mark(b);
      var d = b.dataset;
      set(vplayer, 'name', d.name);
      var t = f(vplayer, 'type'); t.textContent = d.type; t.className = d.tc || '';
      ['len', 'gear', 'bpm', 'note'].forEach(function (k) { set(vplayer, k, d[k]); });
      f(vplayer, 'yt').href = 'https://www.youtube.com/watch?v=' + d.yt;
      var rl = f(vplayer, 'rom'); if (rl) { rl.hidden = !d.rom; if (d.rom) rl.href = d.rom; }
      var s = vplayer.querySelector('.screen');
      s.setAttribute('data-yt', d.yt); s.setAttribute('data-poster', d.poster); s.setAttribute('data-title', d.name);
      ytPoster(s);
    };

    var load = function (b, autoplay) {
      if (b.dataset.src) loadAudio(b, autoplay); else loadVideo(b);
      history.replaceState(null, '', '#' + b.dataset.id);
    };
    var step = function (k) {
      if (!current || !current.dataset.src) return;
      var pool = sideB.filter(function (x) { return sideOf(x) === sideOf(current); });
      var i = pool.indexOf(current) + k;
      if (i >= 0 && i < pool.length) load(pool[i], true);
    };

    all.forEach(function (b) {
      b.addEventListener('click', function () {
        load(b, !!b.dataset.src);
        var tgt = b.dataset.src ? aplayer : vplayer;
        if (tgt && window.innerWidth <= 900) tgt.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    document.querySelectorAll('.sides button').forEach(function (t) {
      t.addEventListener('click', function () {
        showSide(t.dataset.side);
        var first = dir.querySelector('[data-side="' + t.dataset.side + '"] button[data-id]');
        if (first && sideOf(current) !== t.dataset.side) load(first, false);
      });
    });

    if (audio) {
      aplayer.querySelector('[data-a="play"]').addEventListener('click', function () {
        if (audio.paused) audio.play().catch(function () {}); else audio.pause();
      });
      aplayer.querySelector('[data-a="prev"]').addEventListener('click', function () {
        if (audio.currentTime > 3) audio.currentTime = 0; else step(-1);
      });
      aplayer.querySelector('[data-a="next"]').addEventListener('click', function () { step(1); });
      audio.addEventListener('play', playState);
      audio.addEventListener('pause', playState);
      audio.addEventListener('ended', function () { step(1); });
      audio.addEventListener('timeupdate', function () {
        set(aplayer, 'pos', fmt(audio.currentTime));
        var pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
        aplayer.querySelector('.seek i').style.width = pct + '%';
        aplayer.querySelector('.seek').setAttribute('aria-valuenow', Math.round(pct));
      });
      var seek = aplayer.querySelector('.seek');
      seek.addEventListener('click', function (e) {
        var r = seek.getBoundingClientRect();
        if (audio.duration) audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
      });
      seek.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') audio.currentTime += 5;
        else if (e.key === 'ArrowLeft') audio.currentTime -= 5;
      });
      if ('mediaSession' in navigator) {
        navigator.mediaSession.setActionHandler('previoustrack', function () { step(-1); });
        navigator.mediaSession.setActionHandler('nexttrack', function () { step(1); });
      }
    }

    var h = location.hash.slice(1);
    var start = all.filter(function (b) { return b.dataset.id === h; })[0];
    if (!start && (h === 'side-b' || h === 'phaze-ost')) start = dir.querySelector('[data-side="b"] button[data-id]');
    if (!start && h === 'sids') start = dir.querySelector('button[data-type="SID"][data-src]');
    if (!start) start = all[0];
    showSide(sideOf(start) || 'a');
    load(start, false);
    if (!h) history.replaceState(null, '', location.pathname);
  }

  // ---- gallery ---------------------------------------------------------------
  document.querySelectorAll('.gallery[data-view]').forEach(function (g) {
    var view = document.querySelector(g.getAttribute('data-view'));
    var shots = Array.prototype.slice.call(g.querySelectorAll('button'));
    shots.forEach(function (b, i) {
      b.addEventListener('click', function () {
        shots.forEach(function (x) { x.setAttribute('aria-current', x === b ? 'true' : 'false'); });
        var img = view.querySelector('img');
        img.src = b.dataset.src;
        img.srcset = b.dataset.src2 ? b.dataset.src2 + ' 2x' : '';
        img.alt = b.dataset.name;
        view.querySelector('[data-f="name"]').textContent = b.dataset.name;
        view.querySelector('[data-f="n"]').textContent = (i + 1) + '/' + shots.length;
        view.querySelector('figcaption').textContent = b.dataset.cap;
      });
    });
  });

  // ---- favicon: the cursor next to the M blinks, like READY. in the bottom bar ----
  (function () {
    var link = document.querySelector('link[rel="icon"]');
    if (!link || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var off = new Image(); off.src = '/favicon-off.png';   // preload the second frame
    var lit = true;
    setInterval(function () { lit = !lit; link.href = lit ? '/favicon.png' : '/favicon-off.png'; }, 500);
  })();

  // ---- starfield: three layers of pixel stars drifting left, the C64 classic ----
  // S or the STARS switch in the bottom bar turns it on and off (kept per visitor);
  // it starts off when the system asks for reduced motion.
  (function () {
    var DEFAULT_ON = true;        // true: the site starts with stars, false: without
    var FLASH_EVERY_PAGE = false; // false: the switch flashes once per visit, true: on every page
    var KEY = 'm64-stars', on, saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    on = saved === null
      ? DEFAULT_ON && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)
      : saved === '1';
    var cv = document.createElement('canvas'), g = cv.getContext('2d');
    cv.className = 'stars'; cv.setAttribute('aria-hidden', 'true');
    document.body.prepend(cv);
    var W, H, DPR, stars = [], PX = 3, SPEED = 40, LAYER = [0.25, 0.55, 1], GREY = ['#46464F', '#8C8C98', '#E6E6F2'];
    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      var n = Math.max(40, Math.round(140 * W * H / (1440 * 900)));
      while (stars.length < n) stars.push({ x: Math.random() * W, y: Math.random() * H, l: stars.length % 3 });
      stars.length = n;
      stars.forEach(function (s) { if (s.x > W) s.x = Math.random() * W; if (s.y > H) s.y = Math.random() * H; });
    }
    var raf = 0, last = 0;
    function frame(ms) {
      raf = requestAnimationFrame(frame);
      var dt = last ? Math.min(0.05, (ms - last) / 1000) : 0; last = ms;
      g.clearRect(0, 0, W, H);
      for (var l = 0; l < 3; l++) {
        g.fillStyle = GREY[l];
        for (var i = l; i < stars.length; i += 3) {
          var s = stars[i];
          s.x -= SPEED * LAYER[l] * dt;
          if (s.x < -PX) { s.x += W + PX * 2; s.y = Math.random() * H; }
          g.fillRect(Math.round(s.x / PX) * PX, Math.round(s.y / PX) * PX, PX, PX);
        }
      }
    }
    var sw = document.createElement('a');
    sw.href = '#'; sw.className = 'starsw';
    sw.title = 'starfield on/off (key S)';
    function set(v, keep) {
      on = v;
      if (!keep) try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
      cv.hidden = !on;
      sw.innerHTML = '<span class="key">S</span> STARS ' + (on ? 'ON' : 'OFF');
      cancelAnimationFrame(raf); last = 0;
      if (on) raf = requestAnimationFrame(frame); else g.clearRect(0, 0, W, H);
    }
    sw.addEventListener('click', function (e) { e.preventDefault(); set(!on); sw.blur(); });
    var bar = document.querySelector('.bar.bottom > span:last-child');
    if (bar) bar.prepend(sw);
    document.addEventListener('keydown', function (e) {
      var t = e.target.tagName;
      if (e.code !== 'KeyS' || e.metaKey || e.ctrlKey || e.altKey || t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
      set(!on);
    });
    addEventListener('resize', resize);
    resize();
    // still frame for screenshots: ?stars=still draws once without animating
    if (/[?&]stars=still/.test(location.search)) { on = true; cv.hidden = false; frame(0); cancelAnimationFrame(raf); addEventListener('resize', function () { frame(0); cancelAnimationFrame(raf); }); sw.innerHTML = '<span class="key">S</span> STARS ON'; return; }
    set(on, true);              // the default is not stored, so flipping DEFAULT_ON reaches everyone who never chose
    // flash the switch once, a colour bar black > blue > cyan > white and back, so visitors see it exists
    var seen = false;
    try { seen = !FLASH_EVERY_PAGE && sessionStorage.getItem('m64-stars-flash') === '1'; sessionStorage.setItem('m64-stars-flash', '1'); } catch (e) {}
    if (/[?&]flash/.test(location.search)) { seen = false; saved = null; } // ?flash forces it, for testing
    if (!seen && saved === null) setTimeout(function () { sw.classList.add('flash'); }, 700);
    sw.addEventListener('animationend', function () { sw.classList.remove('flash'); });
  })();
})();
