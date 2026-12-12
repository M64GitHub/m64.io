/* m64.io: a small Game Boy on the page.
   The emulator core is binjgb by Ben Smith (MIT, see LICENSE-binjgb.txt).
   Nothing loads until POWER is pressed: then binjgb.js + binjgb.wasm and the ROM. */
(function () {
  'use strict';
  var root = document.querySelector('.gb[data-rom]');
  if (!root) return;

  var CPU_TICKS_PER_SECOND = 4194304;
  var AUDIO_FRAMES = 4096;
  var AUDIO_LATENCY_SEC = 0.1;
  var MAX_UPDATE_SEC = 5 / 60;
  var EVENT_NEW_FRAME = 1, EVENT_AUDIO_BUFFER_FULL = 2, EVENT_UNTIL_TICKS = 4;
  // DMG greens: darkest .. lightest
  var SHADES = [[8, 24, 32], [52, 104, 86], [136, 192, 112], [224, 248, 208]];

  var canvas = root.querySelector('canvas');
  var ctx2d = canvas.getContext('2d');
  var img = ctx2d.createImageData(160, 144);
  var powerBtn = root.querySelector('[data-a="power"]');
  var led = root.querySelector('.led');
  var status = root.querySelector('[data-f="status"]');
  var vol = root.querySelector('input[type="range"]');
  var base = root.getAttribute('data-emu');

  var M = null, e = 0, romPtr = 0, joypad = 0, audioCtx = null, gain = null;
  var fb = null, ab = null, raf = 0, lastSec = 0, leftover = 0, startSec = 0, on = false;

  var say = function (t) { if (status) status.textContent = t; };

  var loadScript = function (src) {
    return new Promise(function (res, rej) {
      if (window.Binjgb) return res();
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error('could not load ' + src)); };
      document.head.appendChild(s);
    });
  };

  var upload = function () {
    var d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var v = fb[i];  // binjgb draws DMG in greys: map brightness to a green shade
      var s = SHADES[v > 191 ? 3 : v > 127 ? 2 : v > 63 ? 1 : 0];
      d[i] = s[0]; d[i + 1] = s[1]; d[i + 2] = s[2]; d[i + 3] = 255;
    }
    ctx2d.putImageData(img, 0, 0);
  };

  var pushAudio = function () {
    var now = audioCtx.currentTime;
    startSec = startSec || now + AUDIO_LATENCY_SEC;
    if (startSec < now) { startSec = now + AUDIO_LATENCY_SEC; return; }
    var buf = audioCtx.createBuffer(2, AUDIO_FRAMES, audioCtx.sampleRate);
    var l = buf.getChannelData(0), r = buf.getChannelData(1);
    for (var i = 0; i < AUDIO_FRAMES; i++) { l[i] = ab[2 * i] / 255; r[i] = ab[2 * i + 1] / 255; }
    var src = audioCtx.createBufferSource();
    src.buffer = buf; src.connect(gain); src.start(startSec);
    startSec += AUDIO_FRAMES / audioCtx.sampleRate;
  };

  var runUntil = function (ticks) {
    for (;;) {
      var ev = M._emulator_run_until_f64(e, ticks);
      if (ev & EVENT_NEW_FRAME) upload();
      if (ev & EVENT_AUDIO_BUFFER_FULL) pushAudio();
      if (ev & EVENT_UNTIL_TICKS) break;
    }
  };

  var frame = function (ms) {
    raf = requestAnimationFrame(frame);
    var sec = ms / 1000;
    var delta = Math.max(sec - (lastSec || sec), 0);
    var target = M._emulator_get_ticks_f64(e) + Math.min(delta, MAX_UPDATE_SEC) * CPU_TICKS_PER_SECOND - leftover;
    runUntil(target);
    leftover = (M._emulator_get_ticks_f64(e) - target) | 0;
    lastSec = sec;
  };

  // ---- buttons: on-screen and keyboard (only while powered) ----
  var setters = {
    A: function (v) { M._set_joyp_A(e, v); }, B: function (v) { M._set_joyp_B(e, v); },
    START: function (v) { M._set_joyp_start(e, v); }, SELECT: function (v) { M._set_joyp_select(e, v); },
    UP: function (v) { M._set_joyp_up(e, v); }, DOWN: function (v) { M._set_joyp_down(e, v); },
    LEFT: function (v) { M._set_joyp_left(e, v); }, RIGHT: function (v) { M._set_joyp_right(e, v); }
  };
  var keymap = { KeyX: 'A', KeyA: 'A', KeyZ: 'B', KeyB: 'B', Enter: 'START', ShiftRight: 'SELECT', Backspace: 'SELECT',
                 ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT' };
  var press = function (k, v) {
    if (!on || !setters[k]) return;
    setters[k](v ? 1 : 0);
    var b = root.querySelector('[data-joy="' + k + '"]');
    if (b) b.classList.toggle('down', !!v);
  };
  document.addEventListener('keydown', function (ev) {
    if (on && keymap[ev.code]) { ev.preventDefault(); ev.stopPropagation(); press(keymap[ev.code], true); }
  }, true);
  document.addEventListener('keyup', function (ev) {
    if (on && keymap[ev.code]) { ev.preventDefault(); press(keymap[ev.code], false); }
  }, true);
  root.querySelectorAll('[data-joy]').forEach(function (b) {
    var k = b.getAttribute('data-joy');
    var down = function (ev) { ev.preventDefault(); press(k, true); };
    var up = function (ev) { ev.preventDefault(); press(k, false); };
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointerleave', up);
  });

  if (vol) vol.addEventListener('input', function () { if (gain) gain.gain.value = vol.value / 100; });

  var powerOn = function () {
    say('LOADING…');
    powerBtn.disabled = true;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    gain = audioCtx.createGain();
    gain.gain.value = vol ? vol.value / 100 : 0.5;
    gain.connect(audioCtx.destination);
    var mod = loadScript(base + 'binjgb.js').then(function () {
      return window.Binjgb({ locateFile: function (p) { return base + p; } });
    });
    var rom = fetch(root.getAttribute('data-rom')).then(function (r) {
      if (!r.ok) throw new Error('ROM ' + r.status);
      return r.arrayBuffer();
    });
    Promise.all([mod, rom]).then(function (x) {
      M = x[0];
      var bytes = new Uint8Array(x[1]);
      var size = (bytes.length + 0x7fff) & ~0x7fff;
      romPtr = M._malloc(size);
      var heap = new Uint8Array(M.HEAP8.buffer, romPtr, size);
      heap.fill(0); heap.set(bytes);
      e = M._emulator_new_simple(romPtr, size, audioCtx.sampleRate, AUDIO_FRAMES, 0);
      if (!e) throw new Error('invalid ROM');
      joypad = M._joypad_new();
      M._emulator_set_default_joypad_callback(e, joypad);
      fb = new Uint8Array(M.HEAP8.buffer, M._get_frame_buffer_ptr(e), M._get_frame_buffer_size(e));
      ab = new Uint8Array(M.HEAP8.buffer, M._get_audio_buffer_ptr(e), M._get_audio_buffer_capacity(e));
      lastSec = 0; leftover = 0; startSec = 0;
      on = true;
      root.classList.add('on');
      if (led) led.classList.add('on');
      powerBtn.disabled = false;
      powerBtn.textContent = '[ POWER OFF ]';
      say('PLAYING · KRAMZZZZ · 15:24');
      raf = requestAnimationFrame(frame);
    }).catch(function (err) {
      say('?LOAD  ERROR: ' + err.message);
      powerBtn.disabled = false;
      powerOff();
    });
  };

  var powerOff = function () {
    on = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (M && e) { M._emulator_delete(e); M._joypad_delete(joypad); M._free(romPtr); }
    e = 0; joypad = 0; romPtr = 0;
    if (audioCtx) audioCtx.close();
    audioCtx = null; gain = null;
    root.classList.remove('on');
    if (led) led.classList.remove('on');
    powerBtn.textContent = '[ POWER ON ]';
    ctx2d.fillStyle = 'rgb(8,24,32)';
    ctx2d.fillRect(0, 0, 160, 144);
    if (status && status.textContent.indexOf('ERROR') < 0) say('OFF');
  };

  powerBtn.addEventListener('click', function () { if (on) powerOff(); else powerOn(); });
  document.addEventListener('visibilitychange', function () {
    if (!audioCtx) return;
    if (document.hidden) audioCtx.suspend(); else audioCtx.resume();
  });
})();
