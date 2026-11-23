/*
 * Soothing background music, generated live in the browser (Web Audio API) - no audio files,
 * nothing to license. Three moods, chosen from the ♪ button:
 *   Pianoforte - slow soft chords with scattered piano-like notes
 *   Natura     - a stream, a little wind and distant birdsong
 *   Zen        - singing bowls, a low drone and sparse plucked strings
 * Off by default; the choice is remembered. It quietens while a voice recording plays.
 */
(function () {
  "use strict";
  const tools = document.querySelector(".tools");
  if (!tools || !(window.AudioContext || window.webkitAudioContext)) return;

  const MODES = [
    { id: "piano", label: "Pianoforte", desc: "Accordi lenti e note di pianoforte" },
    { id: "nature", label: "Natura", desc: "Ruscello, vento e uccellini" },
    { id: "zen", label: "Zen", desc: "Campane tibetane e corde pizzicate" },
  ];

  const btn = document.createElement("button");
  btn.className = "pill-btn"; btn.id = "music-toggle"; btn.innerHTML = "<span>♪</span><span class=\"lb\">Musica</span>";
  btn.title = "Musica di sottofondo"; btn.setAttribute("aria-label", "Musica di sottofondo");
  btn.setAttribute("aria-pressed", "false"); btn.setAttribute("aria-haspopup", "true");
  tools.insertBefore(btn, document.getElementById("zoom-group"));

  const menu = document.createElement("div");
  menu.id = "music-menu"; menu.hidden = true; menu.setAttribute("role", "menu");
  document.body.appendChild(menu);

  const VOLUME = 0.22;
  let ctx = null, master = null, bus = null, bright = null, mode = null, timers = [], nodes = [], step = 0;
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    // simple reverb: decaying noise impulse
    const len = ctx.sampleRate * 3.5, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.55;
    const dry = ctx.createGain(); dry.gain.value = 0.6;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800;
    bus = ctx.createGain(); // warm, soft: piano mode
    bus.connect(lp); lp.connect(dry); lp.connect(verb); verb.connect(wet);
    dry.connect(master); wet.connect(master);
    bright = ctx.createGain(); // open, unfiltered: nature and zen, with a gentle send to the reverb
    const send = ctx.createGain(); send.gain.value = 0.45;
    bright.connect(master); bright.connect(send); send.connect(verb);
  }

  const track = (n) => { nodes.push(n); return n; };
  const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); return id; };
  function loopEvery(fn, minS, maxS) { // self-rescheduling random timer
    const go = () => { fn(); later(go, rnd(minS, maxS) * 1000); };
    later(go, rnd(minS, maxS) * 300);
  }
  function noise(kind) {
    const secs = 4, len = ctx.sampleRate * secs, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.start();
    return track(src);
  }
  function lfo(freq, depth, target) {
    const o = track(ctx.createOscillator()), g = ctx.createGain();
    o.frequency.value = freq; g.gain.value = depth; o.connect(g); g.connect(target); o.start();
  }

  // ---------------------------------------------------------------- Pianoforte
  const CHORDS = [ // Cmaj7 - Am7 - Fmaj7 - G6sus
    [48, 55, 59, 64, 67], [45, 52, 55, 60, 64],
    [41, 48, 52, 57, 60], [43, 50, 55, 57, 62],
  ];
  const MELODY = [72, 74, 76, 79, 81, 84, 79, 76];
  const BAR = 8; // seconds per chord
  function pad(midi, t, dur) {
    [0, 4].forEach((detune) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = detune ? "triangle" : "sine"; o.frequency.value = hz(midi); o.detune.value = detune;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.035, t + dur * 0.35);
      g.gain.linearRampToValueAtTime(0, t + dur * 1.1);
      o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur * 1.15);
    });
  }
  function pianoNote(midi, t) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.value = hz(midi);
    o2.type = "sine"; o2.frequency.value = hz(midi) * 2; // soft overtone
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 3.5);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(bus);
    o.start(t); o2.start(t); o.stop(t + 3.6); o2.stop(t + 3.6);
  }
  function pianoBar() {
    const t = ctx.currentTime + 0.1, chord = CHORDS[step % CHORDS.length];
    chord.forEach((m) => pad(m, t, BAR));
    const n = 2 + Math.floor(Math.random() * 3); // two to four gentle notes per bar
    for (let i = 0; i < n; i++) {
      const pool = Math.random() < 0.5 ? chord.map((m) => m + 24) : MELODY;
      pianoNote(pick(pool), t + 0.6 + i * (BAR / n) + Math.random() * 0.8);
    }
    step++;
  }
  function startPiano() { pianoBar(); const id = setInterval(pianoBar, BAR * 1000); timers.push(id); }

  // ---------------------------------------------------------------- Natura
  function chirp(t, f0, level) {
    const o = ctx.createOscillator(), g = ctx.createGain(), dur = rnd(0.07, 0.14);
    o.type = "sine";
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * rnd(1.15, 1.5), t + dur * 0.7);
    o.frequency.exponentialRampToValueAtTime(f0 * rnd(0.9, 1.1), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0003, t + dur);
    o.connect(g); g.connect(bright); o.start(t); o.stop(t + dur + 0.05);
  }
  function birdPhrase() {
    const t = ctx.currentTime + 0.05, base = rnd(2300, 4300), level = rnd(0.012, 0.03), n = 2 + Math.floor(Math.random() * 4);
    const gap = rnd(0.12, 0.22);
    for (let i = 0; i < n; i++) chirp(t + i * gap, base * (1 + (i % 2) * rnd(0.05, 0.2)), level);
  }
  function startNature() {
    // wind: slow, deep brown noise that breathes
    const wind = noise("brown"), wf = track(ctx.createBiquadFilter()), wg = track(ctx.createGain());
    wf.type = "lowpass"; wf.frequency.value = 650; wg.gain.value = 0.16;
    wind.connect(wf); wf.connect(wg); wg.connect(bright);
    lfo(0.06, 0.07, wg.gain);
    // stream: bright noise, band-passed, bubbling at two uneven speeds
    const water = noise("white"), bp = track(ctx.createBiquadFilter()), hp = track(ctx.createBiquadFilter()), sg = track(ctx.createGain());
    bp.type = "bandpass"; bp.frequency.value = 1700; bp.Q.value = 0.7;
    hp.type = "highpass"; hp.frequency.value = 600; sg.gain.value = 0.05;
    water.connect(bp); bp.connect(hp); hp.connect(sg); sg.connect(bright);
    lfo(0.9, 0.018, sg.gain); lfo(1.7, 0.012, sg.gain); lfo(0.11, 0.02, bp.frequency);
    // birdsong, every few seconds
    loopEvery(birdPhrase, 4, 11);
    loopEvery(() => { if (Math.random() < 0.5) birdPhrase(); }, 9, 20);
  }

  // ---------------------------------------------------------------- Zen
  const SCALE = [62, 64, 65, 69, 70]; // D hirajoshi: D E F A Bb
  function bowl(t, f0, level) {
    [[1, 1], [2.76, 0.45], [5.4, 0.2], [8.9, 0.08]].forEach(([ratio, amp], i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), dur = 11 / (1 + i * 0.7);
      o.type = "sine"; o.frequency.value = f0 * ratio; o.detune.value = rnd(-4, 4);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level * amp, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0003, t + dur);
      o.connect(g); g.connect(bright); o.start(t); o.stop(t + dur + 0.1);
    });
  }
  function pluck(t, midi, level) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = "triangle"; o.frequency.value = hz(midi); o2.type = "sine"; o2.frequency.value = hz(midi) * 3;
    f.type = "lowpass"; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(500, t + 1.2);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0003, t + 2.4);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(bright);
    o.start(t); o2.start(t); o.stop(t + 2.5); o2.stop(t + 2.5);
  }
  function startZen() {
    // low drone on D and A, slowly swelling
    [[73.4, 0.05], [110, 0.03], [146.8, 0.012]].forEach(([f, a], i) => {
      const o = track(ctx.createOscillator()), g = track(ctx.createGain());
      o.type = "sine"; o.frequency.value = f; o.detune.value = rnd(-5, 5); g.gain.value = a;
      o.connect(g); g.connect(bright); o.start();
      lfo(0.05 + i * 0.017, a * 0.5, g.gain);
    });
    const strike = () => bowl(ctx.currentTime + 0.05, pick([146.8, 220, 293.7, 440]), rnd(0.05, 0.09));
    strike();
    loopEvery(strike, 8, 15);
    loopEvery(() => { // a short, slow phrase of two or three notes
      const t = ctx.currentTime + 0.05, n = 1 + Math.floor(Math.random() * 3);
      let m = pick(SCALE) + 12 * (Math.random() < 0.5 ? 0 : 1);
      for (let i = 0; i < n; i++) { pluck(t + i * rnd(0.9, 1.6), m, rnd(0.05, 0.09)); m = pick(SCALE) + 12 * (Math.random() < 0.4 ? 1 : 0); }
    }, 5, 12);
  }

  // ---------------------------------------------------------------- playback
  function fade(to, secs) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(to, t + secs);
  }
  function silence() { // stop the schedulers and the continuous sources of the current mode
    timers.forEach((id) => { clearTimeout(id); clearInterval(id); }); timers = [];
    const old = nodes; nodes = [];
    setTimeout(() => old.forEach((n) => { try { n.stop && n.stop(); n.disconnect(); } catch (e) {} }), 1700);
  }
  function begin(id) {
    step = 0;
    ({ piano: startPiano, nature: startNature, zen: startZen })[id]();
  }
  function setMode(id) {
    if (id === mode) return;
    const had = mode;
    mode = id;
    if (!ctx) build();
    try { const r = ctx.resume(); r && r.catch && r.catch(() => {}); } catch (e) {}
    btn.classList.add("on"); btn.setAttribute("aria-pressed", "true");
    const label = MODES.find((m) => m.id === id).label;
    btn.title = "Musica: " + label;
    try { localStorage.setItem("ft-music", id); } catch (e) {}
    if (had) { // crossfade from the previous mood
      fade(0, 1); silence();
      setTimeout(() => { if (mode === id) { begin(id); fade(VOLUME, 3); } }, 1100);
    } else { begin(id); fade(VOLUME, 3); }
  }
  function stop() {
    mode = null; btn.classList.remove("on"); btn.setAttribute("aria-pressed", "false"); btn.title = "Musica di sottofondo";
    silence();
    if (ctx) { fade(0, 1.5); setTimeout(() => { if (!mode) ctx.suspend(); }, 1700); }
    try { localStorage.setItem("ft-music", "off"); } catch (e) {}
  }

  // ---------------------------------------------------------------- menu
  function renderMenu() {
    menu.innerHTML = "";
    MODES.forEach((m) => {
      const b = document.createElement("button");
      b.setAttribute("role", "menuitemradio"); b.setAttribute("aria-checked", mode === m.id);
      b.className = "music-opt" + (mode === m.id ? " on" : "");
      b.innerHTML = `<b>${m.label}</b><span>${m.desc}</span>`;
      b.onclick = () => { setMode(m.id); closeMenu(); };
      menu.appendChild(b);
    });
    if (mode) {
      const off = document.createElement("button");
      off.className = "music-opt off"; off.setAttribute("role", "menuitem"); off.innerHTML = "<b>Spegni</b>";
      off.onclick = () => { stop(); closeMenu(); };
      menu.appendChild(off);
    }
  }
  function openMenu() {
    renderMenu(); menu.hidden = false;
    const r = btn.getBoundingClientRect(), w = menu.offsetWidth;
    menu.style.top = r.bottom + 8 + "px";
    menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + "px";
  }
  function closeMenu() { menu.hidden = true; }
  btn.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden ? openMenu() : closeMenu(); });
  document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !menu.contains(e.target) && e.target !== btn && !btn.contains(e.target)) closeMenu(); }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { closeMenu(); e.stopPropagation(); } }, true);
  addEventListener("resize", closeMenu);

  // If the visitor had a mood on last time, start it at their first interaction (browsers block autoplay).
  let wanted = null;
  try { wanted = localStorage.getItem("ft-music"); } catch (e) {}
  if (wanted === "on") wanted = "piano"; // older versions stored just "on"
  if (MODES.some((m) => m.id === wanted)) {
    btn.title = "Musica: " + MODES.find((m) => m.id === wanted).label;
    const kick = (e) => {
      if (e.target === btn || btn.contains(e.target) || menu.contains(e.target)) return;
      if (!mode) setMode(wanted);
      removeEventListener("pointerdown", kick, true); removeEventListener("keydown", kick, true);
    };
    addEventListener("pointerdown", kick, true); addEventListener("keydown", kick, true);
  }

  // Quieter while a voice recording plays
  document.addEventListener("play", (e) => { if (mode && e.target.tagName === "AUDIO") fade(0.03, 1); }, true);
  ["pause", "ended"].forEach((ev) =>
    document.addEventListener(ev, (e) => { if (mode && e.target.tagName === "AUDIO") fade(VOLUME, 2); }, true));
})();
