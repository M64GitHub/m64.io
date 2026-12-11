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

  // ---- music directory -------------------------------------------------------
  var dir = document.querySelector('.dir[data-player]');
  if (dir) {
    var player = document.querySelector(dir.getAttribute('data-player'));
    var btns = Array.prototype.slice.call(dir.querySelectorAll('button[data-id]'));
    var load = function (b, push) {
      btns.forEach(function (x) { x.setAttribute('aria-current', x === b ? 'true' : 'false'); });
      var d = b.dataset;
      player.querySelector('[data-f="name"]').textContent = d.name;
      var t = player.querySelector('[data-f="type"]');
      t.textContent = d.type; t.className = d.tc || '';
      ['len', 'gear', 'bpm', 'note'].forEach(function (k) { player.querySelector('[data-f="' + k + '"]').textContent = d[k]; });
      var yt = player.querySelector('[data-f="yt"]');
      yt.href = 'https://www.youtube.com/watch?v=' + d.yt;
      var s = player.querySelector('.screen');
      s.setAttribute('data-yt', d.yt);
      s.setAttribute('data-poster', d.poster);
      s.setAttribute('data-title', d.name);
      ytPoster(s);
      if (push) history.replaceState(null, '', '#' + d.id);
    };
    btns.forEach(function (b) { b.addEventListener('click', function () { load(b, true); }); });
    var start = btns.filter(function (b) { return '#' + b.dataset.id === location.hash; })[0] || btns[0];
    load(start, false);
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
