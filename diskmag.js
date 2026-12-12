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
    var fmt = function (t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); };

    var showSide = function (side) {
      document.querySelectorAll('.sides button').forEach(function (t) { t.setAttribute('aria-selected', t.dataset.side === side ? 'true' : 'false'); });
      dir.querySelectorAll('[data-side]').forEach(function (d) { d.hidden = d.dataset.side !== side; });
      var la = document.querySelector('.legend-a'), lb = document.querySelector('.legend-b');
      if (la) la.hidden = side !== 'a';
      if (lb) lb.hidden = side !== 'b';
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
      set(aplayer, 'album2', d.album.split(' — ')[0].toUpperCase() + ' OST');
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
      if (al) { al.href = d.alink; al.textContent = d.alink.indexOf('pxlv') >= 0 ? 'the demo ↗' : 'the game ↗'; }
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
      var i = sideB.indexOf(current) + k;
      if (i >= 0 && i < sideB.length) load(sideB[i], true);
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
        if (first && (!current || (!!current.dataset.src) !== (t.dataset.side === 'b'))) load(first, false);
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
    if (!start && (h === 'side-b' || h === 'phaze-ost')) start = sideB[0];
    if (!start) start = all[0];
    showSide(start.dataset.src ? 'b' : 'a');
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
})();
