// players for "The ghost in the bass": simple players (.ap) and the A/B player (.ab)
(function () {
  const all = [];
  function stopOthers(a) { all.forEach(x => { if (x !== a && !x.paused) x.pause(); }); }
  function fmt(t) { const m = Math.floor(t / 60), s = (t % 60).toFixed(1).padStart(4, '0'); return m + ':' + s; }

  // simple player: <div class="ap" data-src=".."><button>[ PLAY ]</button><div class="prog"><i></i></div></div>
  document.querySelectorAll('.ap').forEach(el => {
    const a = new Audio(el.dataset.src); a.preload = 'auto'; all.push(a);
    const btn = el.querySelector('button'), bar = el.querySelector('.prog'), fill = bar.querySelector('i');
    btn.onclick = () => { if (a.paused) { stopOthers(a); a.play(); } else a.pause(); };
    a.onplay = () => btn.textContent = '[ STOP ]';
    a.onpause = a.onended = () => btn.textContent = '[ PLAY ]';
    a.ontimeupdate = () => fill.style.width = (100 * a.currentTime / (a.duration || 1)) + '%';
    bar.onclick = e => { const r = bar.getBoundingClientRect(); a.currentTime = (e.clientX - r.left) / r.width * (a.duration || 0); };
  });

  // A/B player: one audio per version; switching keeps the position
  document.querySelectorAll('.ab').forEach(el => {
    const btns = [...el.querySelectorAll('.vers button')];
    const auds = btns.map(b => { const a = new Audio(b.dataset.src); a.preload = 'auto'; all.push(a); return a; });
    const play = el.querySelector('.play'), bar = el.querySelector('.prog'), fill = bar.querySelector('i'), tt = el.querySelector('.t');
    let cur = 0;
    function sel(i) {
      const was = auds[cur], now = auds[i], t = was.currentTime, playing = !was.paused;
      btns.forEach((b, k) => b.classList.toggle('on', k === i));
      if (i !== cur) { was.pause(); now.currentTime = t; cur = i; if (playing) { stopOthers(now); now.play(); } }
    }
    btns.forEach((b, i) => b.onclick = () => sel(i));
    play.onclick = () => { const a = auds[cur]; if (a.paused) { stopOthers(a); a.play(); } else a.pause(); };
    auds.forEach((a, i) => {
      a.onplay = () => { if (i === cur) play.textContent = '[ STOP ]'; };
      a.onpause = a.onended = () => { if (i === cur) play.textContent = '[ PLAY ]'; };
      a.ontimeupdate = () => { if (i !== cur) return; fill.style.width = (100 * a.currentTime / (a.duration || 1)) + '%';
        tt.textContent = fmt(a.currentTime) + ' / ' + fmt(a.duration || 0); };
    });
    bar.onclick = e => { const r = bar.getBoundingClientRect(), a = auds[cur]; a.currentTime = (e.clientX - r.left) / r.width * (a.duration || 0); };
    el.tabIndex = 0;
    el.addEventListener('keydown', e => {
      if (e.key >= '1' && e.key <= String(btns.length)) { sel(+e.key - 1); e.preventDefault(); }
      if (e.key === ' ') { play.click(); e.preventDefault(); }
    });
    sel(0);
  });
})();
