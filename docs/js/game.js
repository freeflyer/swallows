/* HIRUNDO — game core */
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  var G = {
    canvas: null, ctx: null, W: 0, H: 0, dpr: 1,
    state: 'menu',              // menu | play | over
    t: 0, last: 0, acc: 0,
    score: 0, best: 0, level: 1, eaten: 0, quota: 26,
    energy: 100, energyMax: 100,
    combo: 0, comboT: 0, flockCaught: 0,
    cam: { x: 0, y: 0, z: 1 },
    view: { x0: 0, y0: 0, x1: 800, y1: 600 },
    cine: null, gather: 0, joinQueue: 0,
    pointer: { x: 0, y: 0, active: false, has: false },
    lead: null, flock: null,
    swarms: [], recruits: [], falcons: [], pops: [], parts: [], ripples: [], farBirds: [],
    thermals: [], pigeons: [], gulls: [], pickups: [],
    rain: [], motes: [], gusts: [],
    plan: null, palA: null, palB: null, palT: 1, pal: null,
    wthA: null, wthB: null, wth: null,
    wind: { x: 0, y: 0 }, windPhase: 0,
    flash: 0, thunderT: 6, bolts: [],
    banner: null, hint: null,
    shake: 0, invuln: 0, chirpT: 0,
    spawnX: 0, deathT: 0, timeScale: 1, sizeScale: 1,
    // NB: every one of these must start as a number. `undefined <= 0` is
    // false, so an uninitialised timer silently disables its whole feature.
    _bumpT: 0, _falconT: 10, _gullT: 10, _pickupT: 30, _lastComboPop: 0,
    _thermalCD: 0, _joinT: 0, _warnT: 0,
    _hailHit: 0, _shearT: 0, skyTop: -2000,
    call: 0, callRings: [], scrollX: 0, scrollSpd: 300, falling: [],
    surge: 0, surgeHeld: false, surgeLocked: false, surgeDenied: false, heldT: 0,
    _tapUpT: -1e9, _tapX: 0, _tapY: 0,
    shapeT: 0, manualT: 0,
    alt: 0, hail: [], deckY: 0, hailT: 0,
    wthT: 0, wthName: 'clear', wthFrom: null, wthTo: null, wthMix: 1,
    _pressT: 0, _pressX: 0, _pressY: 0,
    ceiling: -260, ceilTarget: -260, formationT: 0, cloudPuffs: [], camAnchor: 0.34
  };

  var CFG = {
    cruise: 300, min: 135, max: 640, dive: 430, drag: 0.52, thrust: 310, turnRate: 6.4
  };

  /* ================= setup ================= */

  G.init = function (canvas) {
    G.canvas = canvas;
    G.ctx = canvas.getContext('2d', { alpha: false });
    G.resize();
    global.addEventListener('resize', function () { G.resize(); });

    var c = canvas;
    function pos(e) {
      var r = c.getBoundingClientRect();
      G.pointer.x = e.clientX - r.left;
      G.pointer.y = e.clientY - r.top;
      G.pointer.has = true;
    }
    c.addEventListener('pointermove', function (e) { pos(e); }, { passive: true });
    c.addEventListener('pointerdown', function (e) {
      pos(e); G.pointer.active = true;
      var now = performance.now();
      /* The surge. With a mouse, holding the button is enough. On a touch
         screen a finger is already down just to steer, so plain holding
         cannot mean anything — it takes a double tap, and the surge starts
         on the SECOND press so the only delay is the gesture itself. */
      var touch = e.pointerType === 'touch';
      if (!touch) {
        G.surgeHeld = true;
      } else {
        var dxT = G.pointer.x - G._tapX, dyT = G.pointer.y - G._tapY;
        if (now - G._tapUpT < 320 && dxT * dxT + dyT * dyT < 3600) G.surgeHeld = true;
      }
      if (G.surgeHeld) { G.surgeLocked = false; G.callPulse(); }
      G._pressT = now;
      G._pressX = G.pointer.x; G._pressY = G.pointer.y;
      if (c.setPointerCapture) { try { c.setPointerCapture(e.pointerId); } catch (err) {} }
      global.SND.resume();
      if (G.state === 'over' && G.deathT > 1.0) global.UI.showMenu();
    });
    function releasePointer() {
      G.pointer.active = false;
      G.surgeHeld = false;
      G.surgeLocked = false;          // letting go is what re-arms the surge
      G._tapUpT = performance.now();
      G._tapX = G.pointer.x; G._tapY = G.pointer.y;
    }
    c.addEventListener('pointerup', releasePointer);
    c.addEventListener('pointercancel', releasePointer);
    c.addEventListener('touchstart', function (e) { e.preventDefault(); }, { passive: false });
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    global.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (G.state === 'play') global.UI.pause();
      }
      if (e.key === ' ' && G.state === 'play') { e.preventDefault(); G.callFlock(); }
    });

    G.buildAtmos();
    G.setLevelPalette(1, true);
    G.demo();
    G.last = performance.now();
    requestAnimationFrame(G.frame);
  };

  G.resize = function () {
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var w = G.canvas.clientWidth || global.innerWidth;
    var h = G.canvas.clientHeight || global.innerHeight;
    G.dpr = dpr; G.W = w; G.H = h;
    // everything is tuned for a ~1000px stage; scale motion to the real one
    G.sizeScale = clamp(Math.min(w, h * 1.5) / 1000, 0.52, 1.30);
    G.canvas.width = Math.round(w * dpr);
    G.canvas.height = Math.round(h * dpr);
    G.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    global.CITY.setSize(w, h);
    G.buildAtmos();
    if (G.lead) global.CITY.update(G.cam.x);
  };

  G.buildAtmos = function () {
    G.rain.length = 0; G.motes.length = 0;
    for (var i = 0; i < 260; i++) {
      G.rain.push({ x: Math.random() * G.W, y: Math.random() * G.H, l: rnd(9, 26), s: rnd(1, 1.9) });
    }
    for (var m = 0; m < 46; m++) {
      G.motes.push({ x: Math.random() * G.W, y: Math.random() * G.H, r: rnd(0.7, 2.4), ph: rnd(0, TAU), sp: rnd(4, 16), d: rnd(0.15, 1) });
    }
    G.farBirds.length = 0;
    for (var f = 0; f < 9; f++) {
      G.farBirds.push({ x: rnd(0, 3000), y: rnd(0.12, 0.5) * G.H, ph: rnd(0, TAU), sp: rnd(35, 70), amp: rnd(10, 34), s: rnd(3.5, 6.5), f: rnd(0.30, 0.5) });
    }
  };

  /* ================= palettes / levels ================= */

  G.setLevelPalette = function (n, instant) {
    var plan = global.PAL.levelPlan(n);
    G.plan = plan;
    var st = global.PAL.STAGES[plan.stage];
    var wt = G.wthTo || global.PAL.WEATHER[plan.weather];
    /* A level with scripted non-clear weather genuinely OPENS in it: the
       script seeds the dynamic clock instead of being silently ignored. */
    if (!instant && plan.weather && plan.weather !== 'clear') {
      G.wthName = plan.weather;
      G.wthFrom = G.wth;
      G.wthTo = global.PAL.WEATHER[plan.weather];
      G.wthMix = 0;
      G.wthT = rnd(22, 40);
      wt = G.wthTo;
    }
    if (instant || !G.pal) {
      G.palA = st; G.palB = st; G.palT = 1; G.pal = st;
      G.wthA = wt; G.wthB = wt; G.wth = wt;
    } else {
      G.palA = G.pal; G.palB = st; G.palT = 0;
      G.wthA = G.wth; G.wthB = wt;
    }
    global.CITY.setFeat(plan.feat);
    G.quota = plan.quota;
    // no cloud lid: the sky stays open
    G.ceilTarget = -260;
    global.CITY.setCeiling(0);
    if (instant) G.ceiling = G.ceilTarget;
  };

  /* ================= entities ================= */

  /* The flock's point of intent: an invisible, invulnerable marker carrying
     the cursor's wish with a swallow's momentum. Everything that can be lost
     is a real swallow. */
  function makeIntent() {
    var b = new global.Bird(0, G.H * 0.42, { size: 0 });
    b.speed = 300 * G.sizeScale; b.heading = 0;
    return b;
  }

  /* The flock flies the same envelope as the intent mark; only its steering
     is boid-driven. */
  function tuneFlock(fl) {
    var S = G.sizeScale;
    fl.scale = S;
    fl.cfg = {
      cruise: 300 * S, min: 120 * S, max: 640 * S,
      dive: 400 * S, drag: 0.52, thrust: 320 * S, turnRate: 5.2
    };
  }

  /* Screen pixels -> world, accounting for the camera's zoom. */
  G.screenToWorld = function (px, py) {
    var z = G.cam.z || 1;
    return {
      x: G.W * 0.5 + (px - G.W * 0.5) / z + G.cam.x,
      y: G.H * 0.5 + (py - G.H * 0.5) / z + G.cam.y
    };
  };

  /* A full-scene moment: the camera pulls back, time stretches, the grade
     shifts, and the flock does something worth looking at. */
  function cinema(labelKey, dur, zoom, slow) {
    if (G.cine && G.cine.t < G.cine.dur * 0.6) return;   // don't stack
    G.cine = { t: 0, dur: dur, zoom: zoom, slow: slow, key: labelKey };
  }
  G.cinema = cinema;

  /* The call: the flock packs in around the cursor; holding sustains it. */
  G.callPulse = function () {
    if (G.state !== 'play' || G.deathT > 0) return;
    // the press starts the ramp; the ring is feedback
    G.callRings.push({ t: 0 });
    global.SND.chirp(0.95, 0.9);
  };

  /* Cycles the flock to its next unlocked formation. */
  G.callFlock = function () {
    if (!G.flock || G.deathT > 0 || G.state !== 'play') return;
    var before = G.flock.mode;
    var now = G.flock.cycle();
    if (now === before) return;
    global.SND.chirp(0.9, 1);
    G.formationT = 2.0;
    G.manualT = 12;          // your choice stands for a while
    G.syncFormationUI();
  };

  /* Situational shape: the flock reads what is happening and picks a form —
     tight over a swarm, strung out in empty air, wheeling when high and
     idle. A manual press wins for a while. */
  function autoShape(dt) {
    var fl = G.flock;
    if (!fl || G.state !== 'play' || G.deathT > 0) return;
    if (G.manualT > 0) { G.manualT -= dt; return; }
    if (fl.overrideT > 0) return;               // an escape reflex is running
    G.shapeT -= dt;
    if (G.shapeT > 0) return;

    var P = G.lead, n = fl.count();
    var has = function (m) { return fl.unlocked.indexOf(m) >= 0; };
    var want = 'forage';
    var why = null;

    // a swarm worth committing to, close and ahead
    var best = null, bd = 1e9;
    for (var i = 0; i < G.swarms.length; i++) {
      var s = G.swarms[i];
      if (s.x < P.x - 120) continue;
      var d = (s.x - P.x) * (s.x - P.x) + (s.y - P.y) * (s.y - P.y);
      if (d < bd) { bd = d; best = s; }
    }
    var swarmNear = best && bd < 520 * 520 * G.sizeScale * G.sizeScale;

    // a falcon anywhere in the neighbourhood
    var threat = false;
    for (var f = 0; f < G.falcons.length; f++) {
      if (G.falcons[f].fleeing) continue;
      var fd = Math.abs(G.falcons[f].x - P.x) + Math.abs(G.falcons[f].y - P.y);
      if (fd < 640 * G.sizeScale) threat = true;
    }

    if (threat && has('ball') && n >= 8) {
      want = 'ball'; why = 'fmBall';            // bunch up: safety in numbers
    } else if (swarmNear && best.r > 110 && has('wheel') && n >= 14) {
      want = 'wheel'; why = 'fmWheel';          // a big cloud: work it in a ring
    } else if (swarmNear && has('ball')) {
      want = 'ball'; why = 'fmBall';            // a small one: sweep it clean
    } else if (!swarmNear && G.alt > 0.45 && has('wheel') && n >= 12) {
      want = 'wheel'; why = 'fmWheel';          // high and idle: murmurate
    } else if (!swarmNear && has('line')) {
      want = 'line'; why = 'fmLine';            // empty air: string out and travel
    }

    if (want !== fl.mode) {
      fl.mode = want;
      G.shapeT = 3.2;
      G.formationT = 1.6;
      if (why) G.flock.lastEvent = null;
      G.syncFormationUI();
      global.SND.chirp(0.7, 0.55);
    } else {
      G.shapeT = 1.0;
    }
  }
  G.autoShape = autoShape;

  G.syncFormationUI = function () {
    if (!G.flock || !global.UI || !global.UI.setFormation) return;
    var list = G.flock.unlocked.filter(function (m) { return global.FORMATIONS.indexOf(m) >= 0; });
    global.UI.setFormation(
      G.flock.mode,
      global.I18N.t(FORM_KEY[G.flock.mode] || 'fmForage'),
      list.length > 1 && G.state === 'play'
    );
  };

  var FORM_KEY = { forage: 'fmForage', line: 'fmLine', ball: 'fmBall', wheel: 'fmWheel' };
  var EVENT_KEY = {
    wave: 'evWave', flash: 'evFlash', vacuole: 'evVacuole',
    split: 'evSplit', vortex: 'evVortex', funnel: 'evFunnel'
  };
  var UNLOCK_HINT = { line: 'newLine', ball: 'newBall', wheel: 'newMurmuration' };

  function clearWorld() {
    G.swarms.length = 0; G.recruits.length = 0; G.falcons.length = 0;
    G.thermals.length = 0; G.pigeons.length = 0; G.gulls.length = 0; G.pickups.length = 0;
    G.pops.length = 0; G.parts.length = 0; G.ripples.length = 0; G.bolts.length = 0;
  }

  G.demo = function () {
    // idle attract-mode flight behind the menu
    G.lead = makeIntent();
    G.flock = new global.Flock();
    tuneFlock(G.flock);
    G.lead.x = 0; G.lead.y = G.H * 0.38;
    G.cam.x = -G.W * 0.34; G.cam.y = 0; G.scrollX = 0; G.scrollSpd = 300;
    // a fresh bird, not the one that just died — otherwise the menu keeps
    // finishing the death spiral and bounces straight back to Game Over
    G.deathT = 0; G.invuln = 0; G.shake = 0; G.combo = 0; G.comboT = 0;
    G.energy = G.energyMax;
    G.level = 1; G.eaten = 0; G.banner = null; G.hint = null;
    G.setLevelPalette(1, true);
    global.CITY.restart(G.plan.feat);
    global.CITY.update(G.cam.x);
    for (var i = 0; i < 16; i++) G.flock.add(G.lead.x + rnd(-220, 180), G.lead.y + rnd(-120, 120), 0);
    clearWorld();
    G.spawnX = G.W;
    for (var s = 0; s < 4; s++) spawnSwarm(G.cam.x + rnd(0, G.W * 2));
  };

  G.start = function () {
    G.state = 'play';
    G.score = 0; G.level = 1; G.eaten = 0;
    G.energy = G.energyMax; G.combo = 0; G.comboT = 0; G.flockCaught = 0;
    G.invuln = 0; G.deathT = 0; G.timeScale = 1; G.shake = 0;
    G.setLevelPalette(1, true);
    G.lead = makeIntent();
    G.lead.x = 0; G.lead.y = G.H * 0.40;
    G.cam.x = G.lead.x - G.W * 0.5; G.cam.y = 0; G.cam.z = 1;
    G.scrollX = G.lead.x; G.scrollSpd = 300 * G.sizeScale;
    G.cine = null; G.gather = 0; G.joinQueue = 0;
    G.flock = new global.Flock();
    tuneFlock(G.flock);
    global.CITY.restart(G.plan.feat);
    global.CITY.update(G.cam.x);
    for (var i = 0; i < 14; i++) G.flock.add(G.lead.x + rnd(-200, 160), G.lead.y + rnd(-110, 110), 0);
    clearWorld();
    G.spawnX = G.cam.x + G.W;
    G._falconT = rnd(8, 14); G._gullT = rnd(6, 12); G._pickupT = rnd(22, 40);
    G._bumpT = 0; G._toldFlock = false; G._lastComboPop = 0;
    G.hurtFlash = 0; G.deathCause = null; G.lastHurt = null; G._warnT = 0;
    G.call = 0; G.callRings.length = 0;
    G.surge = 0; G.surgeHeld = false; G.surgeLocked = false; G.surgeDenied = false; G.heldT = 0;
    G._thermalCD = 0; G._joinT = 0; G._hailHit = 0; G._shearT = 0;
    G.shapeT = 0; G.manualT = 0;
    G.alt = 0; G.hail.length = 0; G.falling.length = 0;
    G.wthName = 'clear'; G.wthTo = global.PAL.WEATHER.clear;
    G.wthFrom = G.wthTo; G.wthMix = 1; G.wthT = rnd(30, 50); G.wth = G.wthTo;
    G.syncFormationUI();
    G.pointer.has = false;
    G.banner = { main: global.I18N.t(G.pal.nameKey), sub: '', life: 3.2, max: 3.2 };
    G.hint = { text: global.I18N.t('tipEat'), life: 6.5 };
    global.SND.resume();
  };

  /* Where the insects are is the whole reason to choose an altitude.
     Fair daylight lofts them: thermals carry midges thousands of feet up and
     that is where the swallows follow. Falling pressure before rain presses
     them to the rooftops. And towards evening the air cools, the columns die
     and the swarms sink — so the end of a level pulls you back down. */
  function swarmAltitude(x) {
    var gy = global.CITY.groundY;
    var low = G.wth ? G.wth.insectLow : 0;
    var st = G.plan ? G.plan.stage : 'morning';
    var evening = st === 'sunset' || st === 'dusk' || st === 'night' ? 1 : st === 'golden' ? 0.5 : 0;
    // 0 = hugging the roofs, 1 = high above the cloud deck
    var lift = clamp((1 - low) * (1 - evening * 0.85) * (G.plan && G.plan.feat.thermals ? 1 : 0.35), 0, 1);
    var high = Math.random() < lift * 0.72;
    var surf = global.CITY.surfaceY(x);
    if (high) return gy - G.H * (1.30 + Math.random() * 1.35);
    var band = lerp(0.20, 0.78, low + evening * 0.3);
    return lerp(G.H * 0.16, surf - G.H * 0.05, clamp(band + rnd(-0.16, 0.16), 0.05, 0.95));
  }

  function spawnSwarm(x) {
    var y = swarmAltitude(x);
    var surf = global.CITY.surfaceY(x);
    if (y > surf - 40) y = surf - rnd(45, 120);
    if (y < G.skyTop + 80) y = G.skyTop + 80;
    // a swarm lofted on the day's thermals is far bigger — worth the climb
    var high = y < global.CITY.groundY - G.H;
    var lofted = high && G.wth.rain < 0.4;
    var n = Math.round(lofted ? rnd(34, 58) : rnd(10, 20));
    var parts = [];
    for (var i = 0; i < n; i++) {
      parts.push({ ox: rnd(-1, 1), oy: rnd(-1, 1), ph: rnd(0, TAU), sp: rnd(0.8, 2.4), a: 1 });
    }
    G.swarms.push({
      x: x, y: y, r: lofted ? rnd(120, 185) : rnd(42, 78), parts: parts, alive: n, t: rnd(0, 10),
      vx: rnd(-14, 14), vy: rnd(-8, 8), moth: false, lofted: lofted
    });
  }

  function spawnMothSwarm(lamp) {
    G.swarms.push({
      x: lamp.x + 18, y: lamp.y - lamp.h - 10, r: 34, t: 0, vx: 0, vy: 0, moth: true, anchor: lamp,
      parts: (function () { var a = []; for (var i = 0; i < 12; i++) a.push({ ox: rnd(-1, 1), oy: rnd(-1, 1), ph: rnd(0, TAU), sp: rnd(1.6, 3.4), a: 1 }); return a; })(),
      alive: 12
    });
  }

  /* A mayfly hatch: a dense, pale, slow column of insects rising off the
     canal. Worth far more than midges, but it hangs low over the water. */
  function spawnMayfly(w) {
    var n = 30;
    var parts = [];
    for (var i = 0; i < n; i++) parts.push({ ox: rnd(-1, 1), oy: rnd(-1, 1), ph: rnd(0, TAU), sp: rnd(0.4, 1.2), a: 1 });
    G.swarms.push({
      x: w.x + w.w * rnd(0.2, 0.8), y: w.top - rnd(26, 78),
      r: rnd(74, 116), parts: parts, alive: n, t: 0,
      vx: rnd(-5, 5), vy: 0, mayfly: true
    });
  }

  function spawnRecruit(x) {
    var wires = global.CITY.allWires();
    for (var i = 0; i < wires.length; i++) {
      var w = wires[i];
      if (w.pending || w.dead || w.x1 < x - 200 || w.x1 > x + G.W) continue;
      if (Math.random() < 0.35) continue;
      // swallows gather on wires in rows, not one at a time
      var group = 1 + Math.floor(Math.random() * 4);
      var t0 = rnd(0.18, 0.62);
      for (var q = 0; q < group; q++) {
        var t = clamp(t0 + q * 0.09, 0.05, 0.95);
        var p = global.CITY.wirePoint(w, t);
        G.recruits.push({ x: p.x, y: p.y - 8, heading: -0.05, flap: rnd(0, TAU), taken: false, wire: true });
      }
      return;
    }
    var per = global.CITY.perchSpots();
    for (var j = 0; j < per.length; j++) {
      var s = per[j];
      if (s.x > x && s.x < x + G.W && !s.used) {
        s.used = true;
        G.recruits.push({ x: s.x, y: s.y - 6, heading: -0.05, flap: rnd(0, TAU), taken: false, wire: false });
        return;
      }
    }
  }

  /* A thermal is a tall, calm lift off a warm roof. Its worth is that the
     food is up top in fair weather; it fades as the ground cools towards
     evening, which pulls the flock back down. */
  function thermalStrength() {
    var st = G.plan ? G.plan.stage : 'morning';
    var byHour = { dawn: 0.35, morning: 0.85, noon: 1.0, afternoon: 0.95,
      golden: 0.6, sunset: 0.3, dusk: 0.12, night: 0.05, storm: 0.5 }[st];
    if (byHour === undefined) byHour = 0.7;
    return byHour * (1 - (G.wth ? G.wth.rain : 0) * 0.6);
  }

  function spawnThermal(x) {
    var surf = global.CITY.surfaceY(x);
    if (surf >= global.CITY.groundY - 4) return;         // only over rooftops
    // columns must not stack: overlapping lifts would add
    for (var tp = 0; tp < G.thermals.length; tp++) {
      if (Math.abs(G.thermals[tp].x - x) < 560 * G.sizeScale) return;
    }
    var motes = [];
    // Enough of them that the column is described by the debris alone.
    for (var i = 0; i < 170; i++) {
      var roll = Math.random();
      motes.push({
        p: Math.random(), a: rnd(0, TAU), sp: rnd(0.30, 1.05),
        r2: Math.random() * 0.9,
        k: roll < 0.20 ? 'leaf' : roll < 0.30 ? 'glint' : 'dust',
        s: rnd(0.6, 1.7), spin: rnd(-5, 5)
      });
    }
    var strength = thermalStrength();
    if (strength < 0.1) return;
    // a fair-weather column ends in the cloud of insects it lifted
    if (strength > 0.5 && G.wth.rain < 0.4 && Math.random() < 0.8) {
      var capY = global.CITY.groundY - G.H * (1.35 + strength * 1.1);
      var cn = Math.round(rnd(40, 66));
      var cp = [];
      for (var ci = 0; ci < cn; ci++) {
        cp.push({ ox: rnd(-1, 1), oy: rnd(-1, 1), ph: rnd(0, TAU), sp: rnd(0.7, 2.2), a: 1 });
      }
      G.swarms.push({
        x: x + rnd(-40, 40), y: capY, r: rnd(150, 215), parts: cp, alive: cn,
        t: rnd(0, 10), vx: rnd(-8, 8), vy: rnd(-4, 4), moth: false, lofted: true
      });
    }
    G.thermals.push({
      x: x, bot: surf - 6,
      top: global.CITY.groundY - G.H * (1.5 + strength * 1.4),   // tall, into the high air
      w: rnd(360, 570) * G.sizeScale, t: rnd(0, 10), motes: motes,
      used: 0, fired: false, riding: false, rideT: 0, str: strength,
      // one spin direction for all columns; mirrored spin reads as downdraft
      spin: 1
    });
  }

  /* A cluster of pigeons that explodes off a roof when you come too close. */
  function spawnPigeons(x) {
    var surf = global.CITY.surfaceY(x);
    if (surf >= global.CITY.groundY - 4) return;
    var n = Math.round(rnd(3, 7));
    var g = { x: x, y: surf - 7, birds: [], flushed: 0 };
    for (var i = 0; i < n; i++) {
      g.birds.push({
        ox: rnd(-38, 38), oy: rnd(-3, 3), x: 0, y: 0,
        vx: 0, vy: 0, flap: rnd(0, TAU), s: rnd(0.85, 1.2), bob: rnd(0, TAU)
      });
    }
    for (var b = 0; b < g.birds.length; b++) {
      g.birds[b].x = g.x + g.birds[b].ox;
      g.birds[b].y = g.y + g.birds[b].oy;
    }
    G.pigeons.push(g);
  }

  /* Gulls raid the midge swarms — kleptoparasitism, real gull behaviour.
     Get there first or lose the swarm. */
  function spawnGull() {
    G.gulls.push({
      x: G.cam.x + G.W * rnd(1.05, 1.6), y: rnd(G.H * 0.12, G.H * 0.5),
      heading: Math.PI, speed: 200 * G.sizeScale, flap: rnd(0, TAU),
      glide: 0.7, life: rnd(16, 26), target: null, bob: rnd(0, TAU)
    });
  }

  /* A drifting feather; picking it up calls in a few swallows. */
  function spawnPickup(x) {
    var surf = global.CITY.surfaceY(x);
    G.pickups.push({
      x: x, y: clamp(surf - rnd(90, 260), G.H * 0.12, G.H * 0.7),
      t: rnd(0, TAU), taken: false
    });
  }

  /* One falcon kill, with all its bookkeeping in a single place. */
  function falconTakes(fc, idx, playing) {
    var tgt = G.flock.birds[idx];
    G.flock.birds.splice(idx, 1);
    G.flock.reRank();
    feather(tgt.x, tgt.y, 7, G.pal.bird);
    G.flock.scatter(fc.x, fc.y, 2.2);
    if (playing) {
      global.SND.hit();
      pop(tgt.x, tgt.y, '−1');
      G.hurtFlash = Math.max(G.hurtFlash, 0.7);
      G.lastHurt = 'causeFalcon';
    }
    fc.kills = (fc.kills || 0) + 1;
    /* One pass can feed it more than once: after a short beat its attention
       snaps to the next nearest bird — flight physics untouched. It leaves,
       with the usual climb-out, once its appetite (rolled at spawn, 2–5
       swallows) is met. */
    fc.snatchCD = Math.max(fc.snatchCD || 0, 0.42);
    if (fc.kills >= (fc.appetite || 3)) {
      fc.fleeing = true;
      fc.climbAway = true;
    }
    if (!G.flock.birds.length) die('causeFalcon');
  }

  /* A hobby makes a pass; if it fails it climbs away and sets up again from
     a different quarter — most dangerously a stoop out of the height ahead. */
  function spawnFalcon() {
    var P = G.lead;
    // the mix shifts with level: early hunts come mostly from behind, later
    // ones increasingly stoop from above or meet the flock head-on
    var lvlT = clamp((G.level - 2) / 7, 0, 1);
    var pTail = lerp(0.42, 0.14, lvlT);
    var pStoop = pTail + lerp(0.38, 0.44, lvlT);
    var roll = Math.random();
    var kind = roll < pTail ? 'tail' : roll < pStoop ? 'stoop' : 'head';
    var x, y, hd;
    if (kind === 'tail') {
      x = G.cam.x - 120; y = P.y + rnd(-140, 140); hd = 0;
    } else if (kind === 'stoop') {
      // out of the height ahead, positioned against the frame so the spawn
      // lands inside the cull margin
      x = G.cam.x + G.view.x0 + (G.view.x1 - G.view.x0) * rnd(0.60, 0.94);
      y = G.cam.y + G.view.y0 - rnd(40, 150);
      hd = Math.PI * 0.72;
    } else {
      x = G.cam.x + G.view.x1 - G.view.x0 + 140; y = P.y + rnd(-90, 90); hd = Math.PI;
    }
    G.falcons.push({
      x: x, y: y, heading: hd, kind: kind,
      speed: (kind === 'stoop' ? 470 : 330) * G.sizeScale,
      flap: 0, life: rnd(26, 40), chaseT: 0, shakeT: 0, target: null,
      harass: 0, fleeing: false, glide: 0.5,
      appetite: 2 + Math.floor(Math.random() * 4)   // 2–5 swallows to be full
    });
  }

  /* ================= scoring / effects ================= */

  var MAX_FLOCK = 110;

  /* Feeding grows the flock: every catch fills the gathering meter, and when
     it tops out a swallow comes in off the wind and joins. */
  function feed(amount) {
    if (G.flock.count() >= MAX_FLOCK) return;
    G.gather += amount;
    var need = 7 + G.flock.count() * 0.5;
    while (G.gather >= need) {
      G.gather -= need;
      G.joinQueue++;
      need = 7 + (G.flock.count() + G.joinQueue) * 0.5;
    }
  }

  function joinSwallow() {
    var P = G.lead;
    var wx = G.cam.x + G.view.x1 + rnd(40, 160);
    var surf = global.CITY.surfaceY(wx);
    var wy = clamp(P.y + rnd(-220, 180), 50, surf - 110);
    var b = G.flock.add(wx, wy, Math.PI * 0.92 + rnd(-0.2, 0.2));
    b.fed = G.t;
    b.speed = 340 * G.sizeScale;
    pop(wx - 40, wy, '+1', null, false);
    global.SND.join();
    for (var i = 0; i < 3; i++) {
      G.parts.push({
        x: wx, y: wy, vx: rnd(-30, 10), vy: rnd(-20, 20), r: rnd(1.5, 3),
        life: 0.7, max: 0.7, spin: 0, a: 0, kind: 'd'
      });
    }
  }

  function pop(x, y, text, col, big) {
    G.pops.push({ x: x, y: y, text: text, life: big ? 1.5 : 1.0, max: big ? 1.5 : 1.0, col: col || null, big: !!big });
  }

  function feather(x, y, n, col) {
    for (var i = 0; i < n; i++) {
      G.parts.push({
        x: x, y: y, vx: rnd(-90, 90), vy: rnd(-70, 30), r: rnd(2.5, 6),
        life: rnd(1.2, 2.6), max: 2.6, spin: rnd(-4, 4), a: rnd(0, TAU), kind: 'f', col: col || null
      });
    }
  }
  /* A wire strike: a burst of electric sparks with a brief flash. Same vector
     language as everything else — short bright strokes, no sprites. */
  function sparks(x, y) {
    for (var i = 0; i < 9; i++) {
      var a = rnd(0, TAU), sp = rnd(90, 320);
      G.parts.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        r: rnd(3, 7), life: rnd(0.16, 0.42), max: 0.42,
        spin: rnd(-9, 9), a: a, kind: 'z'
      });
    }
    // the flash at the point of contact
    G.parts.push({ x: x, y: y, vx: 0, vy: 0, r: 26, life: 0.14, max: 0.14, spin: 0, a: 0, kind: 'zf' });
  }

  function dust(x, y, n) {
    for (var i = 0; i < n; i++) {
      G.parts.push({ x: x, y: y, vx: rnd(-40, 20), vy: rnd(-30, 5), r: rnd(1, 3), life: rnd(0.3, 0.8), max: 0.8, kind: 'd', a: 0, spin: 0 });
    }
  }
  function ripple(x, y) { G.ripples.push({ x: x, y: y, r: 4, life: 1.0 }); }

  function addScore(v, x, y, label) {
    G.score += Math.round(v);
    if (x !== undefined) pop(x, y, label || ('+' + Math.round(v)));
  }

  /* ================= update ================= */

  G.frame = function (now) {
    var dt = Math.min(0.045, (now - G.last) / 1000 || 0);
    G.last = now;
    G.t += dt;
    // cinematic time dilation
    var ts = G.timeScale;
    if (G.cine) {
      G.cine.t += dt;
      var ph = G.cine.t / G.cine.dur;
      var env = ph < 0.16 ? ph / 0.16 : ph > 0.78 ? Math.max(0, (1 - ph) / 0.22) : 1;
      ts *= lerp(1, G.cine.slow, env);
      G.cine.env = env;
      if (G.cine.t >= G.cine.dur) G.cine = null;
    }
    if (G.state !== 'paused') G.update(dt * (G.state === 'over' ? 0.35 : ts));
    G.render();
    requestAnimationFrame(G.frame);
  };

  G.update = function (dt) {
    var playing = G.state === 'play';
    var P = G.lead;

    /* --- palette crossfade --- */
    if (G.palT < 1) {
      G.palT = Math.min(1, G.palT + dt / 3.0);
      G.pal = global.PAL.blend(G.palA, G.palB, G.palT);
      G.wth = global.PAL.blendWeather(G.wthA, G.wthB, G.palT);
      if (G.palT >= 1) { G.pal = G.palB; G.wth = G.wthB; }
    }

    /* --- weather, on its own clock ---
       The hour of day advances with the level; the sky changes on its own
       schedule and never sits on one thing for long. Sun is the common case. */
    if (G.state === 'menu') {
      // the attract screen is always fair: no rain, hail or lightning there
      G.wthName = 'clear';
      G.wthTo = global.PAL.WEATHER.clear;
      G.wthFrom = G.wthTo;
      G.wthMix = 1;
      G.wth = G.wthTo;
      G.hail.length = 0;
      G.bolts.length = 0;
      G.flash = 0;
    }
    if (playing) {
      G.wthT -= dt;
      if (G.wthT <= 0) {
        var BAG = ['clear', 'clear', 'clear', 'clear', 'breeze', 'breeze', 'wind', 'rain', 'rain', 'storm'];
        var pick = BAG[Math.floor(Math.random() * BAG.length)];
        if (pick === G.wthName && Math.random() < 0.8) pick = 'clear';
        G.wthName = pick;
        G.wthFrom = G.wth;
        G.wthTo = global.PAL.WEATHER[pick];
        G.wthMix = 0;
        G.wthT = pick === 'clear' ? rnd(38, 70) : rnd(22, 40);
        // announce only names that read as news — 'breeze' is titled «clear»,
        // and announcing clear over clear looked like a stuck message
        if (G.wthTo.nameKey !== 'wClear') G.hint = { text: global.I18N.t(G.wthTo.nameKey), life: 2.4 };
      }
      if (G.wthMix < 1) {
        G.wthMix = Math.min(1, G.wthMix + dt / 6);
        G.wth = global.PAL.blendWeather(G.wthFrom, G.wthTo, G.wthMix);
      }
    }

    /* The sky answers the weather. Rain and lightning pull the whole palette
       toward the storm look, whatever the hour — the storm SKY used to come
       only from the removed 'storm' stage, which is what let the HUD print
       a storm hour over clear weather. */
    var wk = clamp((G.wth.rain || 0) * 0.55 + (G.wth.lightning || 0) * 0.3, 0, 0.8);
    G.palFx = wk > 0.01 ? global.PAL.blend(G.pal, global.PAL.STAGES.storm, wk) : G.pal;

    /* --- wind --- */
    G.windPhase += dt * 0.45;
    var wbase = G.wth.wind, gust = G.wth.gust;
    var gv = (Math.sin(G.windPhase) * 0.6 + Math.sin(G.windPhase * 2.37 + 1.1) * 0.4);
    G.wind.x = -(wbase * 26 + gust * 34 * gv);
    G.wind.y = Math.sin(G.windPhase * 1.7) * gust * 14;
    if (G.plan && G.plan.feat.shear) G.wind.y += Math.sin(P.x * 0.0016 + G.t * 0.6) * 34;
    // the air is rougher the higher you go, and it tears at the flock
    var altWind = G.alt * G.alt;
    G.wind.x *= 1 + altWind * 1.6;
    G.wind.y += Math.sin(G.t * 1.7 + P.x * 0.004) * altWind * 90 * (0.5 + G.wth.gust);
    if (playing && altWind > 0.25) {
      G._shearT = (G._shearT || 0) - dt;
      if (G._shearT <= 0) {
        G._shearT = rnd(1.6, 3.4) / (0.4 + altWind);
        G.flock.scatter(P.x + rnd(-200, 200), P.y + rnd(-120, 120), altWind * 1.5 * (0.6 + G.wth.gust));
      }
    }

    /* --- lightning --- */
    G.flash = Math.max(0, G.flash - dt * 3.2);
    if (G.wth.lightning > 0.3) {
      G.thunderT -= dt;
      if (G.thunderT <= 0) {
        G.thunderT = rnd(4.5, 11);
        G.flash = rnd(0.55, 1);
        var bx = rnd(0, G.W);
        var pts = [{ x: bx, y: -10 }];
        var yy = -10;
        while (yy < G.H * 0.55) { yy += rnd(28, 70); bx += rnd(-38, 38); pts.push({ x: bx, y: yy }); }
        G.bolts.push({ pts: pts, life: 0.42 });
        global.SND.thunder(Math.random() < 0.5);
        // up in the cloud the lightning is not scenery — it kills
        if (playing && G.alt > 0.42 && G.deathT <= 0) {
          var nStruck = 1 + Math.floor(G.alt * 2.5);
          hurtFlock(nStruck, 'causeStorm', P.x + rnd(-120, 120), P.y + rnd(-90, 90));
          G.hurtFlash = 1;
          G.hint = { text: global.I18N.t('warnHigh'), life: 2.4 };
        }
        // a close strike splits the flock into two lobes before it merges again
        if (G.flock && G.flock.unlocked.indexOf('split') >= 0 && G.flock.count() >= 8) {
          G.flock.split();
        }
      }
    }
    for (var bi = G.bolts.length - 1; bi >= 0; bi--) {
      G.bolts[bi].life -= dt * 2.6;
      if (G.bolts[bi].life <= 0) G.bolts.splice(bi, 1);
    }

    /* --- player control --- */
    var tx, ty;
    if (G.pointer.has) {
      var wp = G.screenToWorld(G.pointer.x, G.pointer.y);
      tx = wp.x; ty = wp.y;
    } else {
      tx = P.x + 400; ty = G.H * 0.38 + Math.sin(G.t * 0.6) * G.H * 0.16;
    }
    if (!playing && G.state === 'menu') {
      // attract mode: a lazy foraging arc
      tx = P.x + 380 + Math.cos(G.t * 0.5) * 120;
      ty = G.H * 0.36 + Math.sin(G.t * 0.42) * G.H * 0.20;
      var near = nearestSwarm(P.x, P.y, 520);
      if (near) { tx = near.x; ty = near.y; }
    }

    var lvlBoost = 1 + (G.level - 1) * 0.022;
    var S = G.sizeScale;
    var pcfg = {
      cruise: CFG.cruise * S * lvlBoost, min: CFG.min * S, max: CFG.max * S * lvlBoost,
      dive: CFG.dive * S, drag: CFG.drag, thrust: CFG.thrust * S, turnRate: CFG.turnRate
    };

    /* The mark sits under the pointer in both axes; the world scrolls past
       on its own, and the pointer places the flock anywhere in the frame. */
    if (G.deathT <= 0) {
      var prevX = P.x, prevY = P.y;
      var follow = Math.min(1, dt * 20);
      // feed the scroll forward, or the mark sits a constant lag behind the
      // pointer purely because the target is moving with the camera
      P.x += (tx + G.scrollSpd * dt - P.x) * follow;

      /* An edge band at the top/bottom of the frame adds a sustained climb
         or dive on top of the normal follow — an accelerator, not a gate. */
      var fracY = (G.pointer.has ? G.pointer.y : G.H * 0.5) / G.H;
      var climb = fracY < 0.22 ? (0.22 - fracY) / 0.22 : fracY > 0.80 ? -(fracY - 0.80) / 0.20 : 0;
      P.y += (ty - P.y) * follow;
      if (climb !== 0) P.y -= climb * 470 * G.sizeScale * dt;

      // keep the mark inside the frame, and out of the masonry visually
      var vL = G.cam.x + G.view.x0 + 60, vR = G.cam.x + G.view.x1 - 60;
      if (P.x < vL) P.x = vL;
      if (P.x > vR) P.x = vR;
      if (P.y < G.skyTop) P.y = G.skyTop;
      var floorY = global.CITY.surfaceY(P.x) - 12;
      if (P.y > floorY) P.y = floorY;

      // heading/speed describe the mark's travel; the formations read them
      var mvx = (P.x - prevX) / Math.max(dt, 0.0001);
      var mvy = (P.y - prevY) / Math.max(dt, 0.0001);
      var mSpeed = Math.sqrt(mvx * mvx + mvy * mvy);
      if (mSpeed > 12) {
        P.heading += global.angDiff(P.heading, Math.atan2(mvy, mvx)) * Math.min(1, dt * 6);
      }
      P.speed = lerp(P.speed, Math.max(pcfg.cruise * 0.6, Math.min(pcfg.max, mSpeed)), Math.min(1, dt * 3));
      // remembered for the thermals: a sideways dart is a command to leave
      G.markVX = mvx; G.markVY = mvy;
    } else {
      G.deathT += dt;
    }

    /* The world scrolls by itself; holding the flock toward the front of the
       frame speeds it up, holding it back eases off. */
    var frameFrac = clamp((P.x - (G.cam.x + G.view.x0)) / Math.max(1, G.view.x1 - G.view.x0), 0, 1);
    /* If the flock has fallen behind — mostly while climbing a thermal as
       the world slides on — the scroll eases and waits for it. */
    var lagPx = 0;
    if (G.flock.birds.length) {
      var cxb = 0;
      for (var lb = 0; lb < G.flock.birds.length; lb++) cxb += G.flock.birds[lb].x;
      cxb /= G.flock.birds.length;
      lagPx = (G.cam.x + G.view.x0 + (G.view.x1 - G.view.x0) * 0.30) - cxb;
    }
    var waitFor = clamp(1 - lagPx / (G.W * 0.35), 0.12, 1);
    var wantScroll = G.deathT > 0 ? 0 : pcfg.cruise * (0.72 + frameFrac * 0.75) * waitFor * (1 + G.surge * 0.34);
    G.scrollSpd = lerp(G.scrollSpd, wantScroll, Math.min(1, dt * 1.8));
    G.scrollX += G.scrollSpd * dt;

    /* --- ground effect: skimming close to a surface --- */
    var surf = global.CITY.surfaceY(P.x);
    var clearance = surf - P.y;
    var ge = 0;
    if (G.deathT <= 0 && clearance > 0 && clearance < 34 && P.speed > 200) {
      ge = 1 - clearance / 34;
      P.speed = Math.min(pcfg.max, P.speed + ge * 130 * dt);
      if (playing) {
        G.score += ge * 22 * dt;
        if (Math.random() < ge * dt * 26) dust(P.x + rnd(-8, 8), surf - 2, 1);
      }
      var water = global.CITY.isWaterAt(P.x);
      if (water && clearance < 16) {
        if (Math.random() < dt * 12) ripple(P.x, surf + 2);
        if (playing) {
          G.energy = Math.min(G.energyMax, G.energy + dt * 9);
          if (Math.random() < dt * 1.4) { pop(P.x, P.y - 26, '✦', null, false); global.SND.boost(); }
        }
      }
    }

    /* --- altitude ---
       Height is the axis the whole game turns on. 0 is rooftop level,
       1 is the thin air above the cloud deck. What altitude is worth flips
       with the weather and the hour: in fair daylight the insects are carried
       up there, in foul weather it is hail and lightning, and by evening the
       swarms sink and the thermals die, so the sky sends you back down. */
    var gy0 = global.CITY.groundY;
    G.skyTop = gy0 - G.H * 3.2;
    G.deckY = gy0 - G.H * 1.55;
    var altRefY = G.flock.birds.length ? 0 : P.y;
    if (G.flock.birds.length) {
      for (var ai = 0; ai < G.flock.birds.length; ai++) altRefY += G.flock.birds[ai].y;
      altRefY /= G.flock.birds.length;
    }
    G.alt = clamp((gy0 - G.H * 0.30 - altRefY) / (G.H * 2.1), 0, 1);

    /* --- cloud ceiling: the sky closes in level by level --- */
    G.ceiling += (G.ceilTarget - G.ceiling) * Math.min(1, dt * 0.6);
    if (G.ceilTarget > 0) {
      // never seal the corridor: keep clear air above the tallest roof ahead
      var roofAhead = global.CITY.roofTop(P.x + G.W * 0.25, G.W * 0.4);
      var maxCeil = roofAhead - 150 * G.sizeScale;
      if (G.ceiling > maxCeil) G.ceiling = maxCeil;
      if (G.ceiling < G.H * 0.04) G.ceiling = G.H * 0.04;
    }

    /* --- camera ---
       The frame is composed around the flock; when it opens up the camera
       pulls back so the whole shape stays on screen. */
    var bs = G.flock.birds;
    var cx = P.x, cy = P.y, cn = 1;
    for (var ci = 0; ci < bs.length; ci++) { cx += bs[ci].x; cy += bs[ci].y; cn++; }
    cx /= cn; cy /= cn;
    // Spread from the standard deviation, not the extremes — one straggler
    // must not shrink the whole picture to a miniature.
    var vX = (P.x - cx) * (P.x - cx), vY = (P.y - cy) * (P.y - cy);
    for (var cj = 0; cj < bs.length; cj++) {
      var dxc = bs[cj].x - cx, dyc = bs[cj].y - cy;
      vX += dxc * dxc; vY += dyc * dyc;
    }
    var spanX = 2.5 * Math.sqrt(vX / cn), spanY = 2.5 * Math.sqrt(vY / cn);

    var zFit = Math.min(
      (G.W * 0.82) / Math.max(1, spanX + 420),
      (G.H * 0.70) / Math.max(1, spanY + 300)
    );
    var zTarget = clamp(zFit, 0.62, 1.0) *
      (G.cine ? lerp(1, G.cine.zoom, G.cine.env || 0) : 1);
    G.cam.z = lerp(G.cam.z, clamp(zTarget, 0.50, 1.0), Math.min(1, dt * (zTarget < G.cam.z ? 2.2 : 0.9)));

    // during a set-piece the flock is the subject: lean hard on its centre
    var wC = G.cine ? lerp(0.5, 0.88, G.cine.env || 0) : 0.5;
    var look = 150 * G.sizeScale * G.cam.z * (1 - (G.cine ? (G.cine.env || 0) : 0) * 0.7);
    var tx = G.scrollX;
    var ty = cy * (wC + 0.12) + P.y * (0.88 - wC);
    var camTX = tx - G.W * 0.5;
    /* Low down the camera follows only part of the way so height is visible
       on screen; high up it follows almost fully, or the flock leaves frame. */
    var kFollow = lerp(0.42, 0.94, clamp(G.alt * 1.4, 0, 1));
    var camTY = clamp((ty - G.H * 0.5) * kFollow, -G.H * 40, G.H * 0.26);
    G.cam.x = lerp(G.cam.x, camTX, Math.min(1, dt * 5.5));
    G.cam.y = lerp(G.cam.y, camTY, Math.min(1, dt * 4.5));
    G.shake = Math.max(0, G.shake - dt * 2.6);

    // the visible rectangle grows as we zoom out
    var vw = G.W / G.cam.z, vh = G.H / G.cam.z;
    G.view.x0 = G.W * 0.5 - vw * 0.5; G.view.y0 = G.H * 0.5 - vh * 0.5;
    G.view.x1 = G.view.x0 + vw; G.view.y1 = G.view.y0 + vh;
    global.CITY.setViewport(G.view.x0, G.view.y0, G.view.x1, G.view.y1);
    global.CITY.update(G.cam.x, vw);

    /* --- flock --- */
    var threats = [];
    for (var f0 = 0; f0 < G.falcons.length; f0++) if (!G.falcons[f0].fleeing) threats.push(G.falcons[f0]);
    // holding sustains the call, releasing lets it fade
    /* The surge cuts out at the marked line on the strength gauge, never at
       zero — you cannot spend the flock to death with it. Once it has bottomed
       out it stays locked even if the birds feed, until you let go and press
       again; but feed fast enough to stay above the line and it keeps running. */
    var floorE = G.energyMax * 0.30;
    if (G.surgeHeld && G.energy <= floorE) G.surgeLocked = true;
    // releasing is what re-arms it, however the release happened
    if (!G.surgeHeld) G.surgeLocked = false;
    var surging = G.surgeHeld && !G.surgeLocked && G.state === 'play' && G.deathT <= 0;
    /* The refusal must be seen, not deduced — but only when the player is
       genuinely TRYING to surge. A bare click must not flash red, so the
       signal waits for a real hold; a surge that cuts out mid-flight has
       been held for ages already, so there it fires the same instant. */
    G.heldT = G.surgeHeld ? G.heldT + dt : 0;
    G.surgeDenied = G.surgeHeld && G.surgeLocked && G.heldT > 0.22 &&
                    G.state === 'play' && G.deathT <= 0;
    G.surge = clamp(G.surge + (surging ? dt * 3.0 : -dt * 2.6), 0, 1);
    if (surging && G.state === 'play') G.call = Math.min(1, G.call + dt * 3.0);
    else G.call = Math.max(0, G.call - dt * 1.5);
    for (var cr = G.callRings.length - 1; cr >= 0; cr--) {
      G.callRings[cr].t += dt * 1.7;
      if (G.callRings[cr].t > 1) G.callRings.splice(cr, 1);
    }

    G.flock.update(dt, P, {
      swarms: G.swarms, threats: threats, wind: G.wind,
      ceiling: G.ceiling > 0 ? G.ceiling : null,
      viewW: G.view.x1 - G.view.x0, viewH: G.view.y1 - G.view.y0,
      surge: G.surge, now: G.t,
      skyTop: G.skyTop,
      call: G.call,
      thermals: G.thermals
    });

    autoShape(dt);

    // The city is lethal to the flock too — flying a tight cluster through a
    // wire field costs birds, while a skein threads between them.
    var lost = 0;
    for (var bi2 = G.flock.birds.length - 1; bi2 >= 0; bi2--) {
      var b = G.flock.birds[bi2];
      var gone = b.x < G.cam.x - G.W * 0.85 || b.y > global.CITY.groundY + 140;
      if (b.hurtT > 0) b.hurtT -= dt;
      if (!gone && playing && b.hurtT <= 0) {
        var wireStruck = global.CITY.wireHit(b.x, b.y, 4);
        if (wireStruck || global.CITY.hit(b.x, b.y, b.size * 0.2)) {
          // a clip is usually survivable: it costs height and cohesion, and
          // only sometimes the bird
          b.hurtT = 1.4;
          b.y -= 26;
          b.heading = -0.55;
          b.speed *= 0.7;
          G.flock.scatter(b.x, b.y, 0.7);
          if (wireStruck) {
            sparks(b.x, b.y + 12);
            if (onView(b.x - G.cam.x, 80)) global.SND.zap();
          }
          if (Math.random() < 0.28) gone = true;
        }
      }
      if (gone) {
        G.flock.birds.splice(bi2, 1);
        if (playing) {
          feather(b.x, b.y, 3, G.pal.bird);
          lost++;
          G.lastHurt = 'causeCrash';
        }
      }
    }
    if (lost) {
      G.flock.reRank();
      if (playing) {
        global.SND.chirp(0.2, 0.7);
        G.hurtFlash = Math.max(G.hurtFlash, 0.55);
        if (!G.flock.birds.length) die('causeCrash');
      }
    }

    /* --- spawning ahead --- */
    var FEAT = (G.plan && G.plan.feat) || {};
    // a hatch belongs to the canal, not to a random spawn point
    if (FEAT.mayfly) {
      var cityItems = global.CITY.items;
      for (var wi2 = 0; wi2 < cityItems.length; wi2++) {
        var it2 = cityItems[wi2];
        if (it2.kind === 'water' && !it2.hatched && it2.x > G.cam.x && it2.x < G.cam.x + G.W * 2.2) {
          it2.hatched = 1;
          if (Math.random() < 0.85) spawnMayfly(it2);
          break;
        }
      }
    }
    while (G.spawnX < G.cam.x + G.W * 2.0) {
      var sx0 = G.spawnX + rnd(40, 180);
      spawnSwarm(sx0);
      if (Math.random() < 0.5) spawnRecruit(G.spawnX);
      if (FEAT.thermals && Math.random() < 0.36) spawnThermal(G.spawnX + rnd(-60, 240));
      if (FEAT.pigeons && Math.random() < 0.32 * FEAT.pigeons) spawnPigeons(G.spawnX + rnd(-40, 280));
      G.spawnX += rnd(210, 400) * G.sizeScale * (1 - Math.min(0.3, G.level * 0.025));
    }
    if (G.plan && G.plan.feat.lamps) {
      var lamps = global.CITY.lamps;
      for (var li = 0; li < lamps.length; li++) {
        var lp = lamps[li];
        if (!lp.mothed && lp.x > G.cam.x && lp.x < G.cam.x + G.W * 1.6) {
          lp.mothed = true;
          if (Math.random() < 0.65) spawnMothSwarm(lp);
        }
      }
    }

    /* --- swarms --- */
    var beak = 26;
    for (var si = G.swarms.length - 1; si >= 0; si--) {
      var sw = G.swarms[si];
      sw.t += dt;
      if (sw.moth && sw.anchor) {
        sw.x = sw.anchor.x + 18 + Math.sin(sw.t * 0.7) * 8;
        sw.y = sw.anchor.y - sw.anchor.h - 10 + Math.cos(sw.t * 0.9) * 6;
      } else {
        sw.x += (sw.vx + G.wind.x * 0.25) * dt;
        sw.y += (sw.vy + Math.sin(sw.t * 0.8) * 10) * dt;
        var ssurf = global.CITY.surfaceY(sw.x);
        if (sw.y > ssurf - 30) sw.y = ssurf - 30;
        if (sw.y < G.skyTop + 60) sw.y = G.skyTop + 60;
      }
      if (sw.x < G.cam.x - G.W * 0.6 || sw.alive <= 0) { G.swarms.splice(si, 1); continue; }

      // only real swallows eat
      for (var fb = 0; G.deathT <= 0 && fb < G.flock.birds.length; fb++) {
        var fbb = G.flock.birds[fb];
        var fdx = fbb.x - sw.x, fdy = fbb.y - sw.y;
        if (fdx * fdx + fdy * fdy < sw.r * sw.r * 0.8) {
          for (var q = 0; q < sw.parts.length; q++) {
            var p2 = sw.parts[q];
            if (p2.a <= 0) continue;
            var qx = sw.x + p2.ox * sw.r, qy = sw.y + p2.oy * sw.r;
            if ((qx - fbb.x) * (qx - fbb.x) + (qy - fbb.y) * (qy - fbb.y) < 22 * 22) {
              p2.a = 0; sw.alive--;
              if (playing) {
                G.comboT = 1.6; G.combo = Math.min(12, G.combo + 1);
                var mult = 1 + G.flock.count() * 0.09;
                G.score += (sw.mayfly ? 30 : sw.moth ? 22 : 12) * mult * (1 + G.combo * 0.10);
                G.eaten++;
                G.flockCaught++;
                feed(sw.mayfly ? 2.0 : sw.moth ? 1.5 : 1);
                G.energy = Math.min(G.energyMax, G.energy + (sw.mayfly ? 1.7 : 1.15));
                fbb.fed = G.t;
                if (Math.random() < 0.18) global.SND.eat(G.combo);
                if (G.combo % 4 === 0 && G.combo !== G._lastComboPop) {
                  G._lastComboPop = G.combo;
                  pop(qx, qy, '×' + (1 + G.combo * 0.1).toFixed(1), null, false);
                }
              }
            }
          }
        }
      }
    }

    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) { G.combo = 0; G._lastComboPop = 0; } }

    /* --- recruits --- */
    for (var ri = G.recruits.length - 1; ri >= 0; ri--) {
      var rc = G.recruits[ri];
      rc.flap += dt * 1.4;
      if (rc.x < G.cam.x - G.W * 0.5) { G.recruits.splice(ri, 1); continue; }
      if (G.deathT > 0) continue;
      var rdx = P.x - rc.x, rdy = P.y - rc.y;
      if (rdx * rdx + rdy * rdy < 95 * 95) {
        G.recruits.splice(ri, 1);
        var nb = G.flock.add(rc.x, rc.y, -0.4);
        nb.speed = 180;
        if (playing) {
          addScore(60, rc.x, rc.y - 20, '+1');
          G.energy = Math.min(G.energyMax, G.energy + 4);
          global.SND.join();
          if (!G._toldFlock) {
            G._toldFlock = true;
            G.hint = { text: global.I18N.t('tipFlockPower'), life: 6.5 };
          }
        }
        feather(rc.x, rc.y, 2, G.pal.bird);
      }
    }

    /* --- falcons --- */
    if (playing && G.plan.feat.falcon) {
      /* Height is where the hunting is. That is the whole daytime bargain:
         more food up there, but this many more raptors working it. */
      var altFal = G.plan.feat.falcon + Math.round(G.alt * 3.2);
      G._falconT -= dt;
      if (G._falconT <= 0 && G.falcons.length < altFal) {
        spawnFalcon();
        // tight enough at altitude that hunts overlap
        G._falconT = rnd(9, 16) / (1 + G.alt * 5.0) / Math.max(1, G.plan.feat.falcon * 0.6);
      }
    }
    for (var fi = G.falcons.length - 1; fi >= 0; fi--) {
      var fc = G.falcons[fi];
      fc.life -= dt;
      /* Give up, and give up sooner down among the roofs. Height is where a
         raptor has the advantage; near the ground the flock has cover and the
         hunt is not worth its while. This is what makes descending a genuine
         way to buy safety. */
      if (!fc.fleeing) {
        fc.chaseT += dt;
        /* The surge is the escape tool: a hobby singles out stragglers and
           cannot work a flock in a sustained collective burst. Holding the
           surge for ~1.3 s breaks this hunt outright, and the shake grants a
           short spawn grace so the escape is not instantly re-contested. */
        fc.shakeT = G.surge > 0.55 ? fc.shakeT + dt : Math.max(0, fc.shakeT - dt * 2);
        if (fc.shakeT > 1.3) {
          fc.fleeing = true;
          fc.climbAway = true;
          G._falconT = Math.max(G._falconT, 3.5);
          if (playing) addScore(90, fc.x, fc.y, '✕');
        }
        /* A tail-hunt is slow arithmetic: closing at +30% from a spawn far
           behind takes 7–10 s, so the hunter must be willing to sit on the
           tail that long — otherwise it always gives up before arriving. */
        var patience = lerp(4.5, 16, clamp(G.alt * 1.3, 0, 1));
        if (fc.kind === 'tail') patience = Math.max(patience, 11);
        if (fc.chaseT > patience) {
          fc.fleeing = true;
          fc.climbAway = true;
        }
      }
      /* A flushed pigeon is the easier meal. If one is nearer to the hunter
         than the flock's centre is, the hunt switches: take the pigeon and
         climb away — swallows are hard work by comparison. */
      if (!fc.fleeing) {
        if (fc.pigeonTgt &&
            (G.pigeons.indexOf(fc.pigeonTgt.g) < 0 ||
             fc.pigeonTgt.g.birds.indexOf(fc.pigeonTgt.b) < 0)) {
          fc.pigeonTgt = null;               // that pigeon is gone; hunt on
        }
        if (!fc.pigeonTgt) {
          // cx/cy: the flock centre already measured for the camera
          var dFlock = Math.sqrt((cx - fc.x) * (cx - fc.x) + (cy - fc.y) * (cy - fc.y));
          var bestPg = null, bestPgD = Infinity;
          for (var pgi2 = 0; pgi2 < G.pigeons.length; pgi2++) {
            var pgr = G.pigeons[pgi2];
            if (!pgr.flushed) continue;
            for (var pbi2 = 0; pbi2 < pgr.birds.length; pbi2++) {
              var pgb2 = pgr.birds[pbi2];
              var pgd2 = (pgb2.x - fc.x) * (pgb2.x - fc.x) + (pgb2.y - fc.y) * (pgb2.y - fc.y);
              if (pgd2 < bestPgD) { bestPgD = pgd2; bestPg = { g: pgr, b: pgb2 }; }
            }
          }
          // an easy meal tempts from twice as far away as the flock is
          if (bestPg && Math.sqrt(bestPgD) < dFlock * 2) fc.pigeonTgt = bestPg;
        }
      } else {
        fc.pigeonTgt = null;
      }

      // pick the distracting pigeon, else the most exposed straggler
      var tgt = null, bestD = 1e9;
      if (!fc.fleeing) {
        if (fc.pigeonTgt) {
          tgt = fc.pigeonTgt.b;
        } else {
          for (var k2 = 0; k2 < G.flock.birds.length; k2++) {
            var cand = G.flock.birds[k2];
            var cd = (cand.x - fc.x) * (cand.x - fc.x) + (cand.y - fc.y) * (cand.y - fc.y);
            var lonely = (cand.x - P.x) * (cand.x - P.x) + (cand.y - P.y) * (cand.y - P.y);
            cd -= lonely * 0.25;
            if (cd < bestD) { bestD = cd; tgt = cand; }
          }
          if (!tgt) tgt = P;
        }
      }
      var ftx = fc.fleeing ? fc.x + 900 : tgt.x + tgt.vx * 0.35;
      var fty = fc.fleeing ? fc.y - (fc.climbAway ? 1500 : 520) : tgt.y + (tgt.vy || 0) * 0.35;
      var fdx2 = ftx - fc.x, fdy2 = fty - fc.y;
      var fang = Math.atan2(fdy2, fdx2);
      var fd = global.angDiff(fc.heading, fang);
      fc.heading += clamp(fd, -3.0 * dt, 3.0 * dt);     // wider turning circle than a swallow
      var fdist = Math.sqrt(fdx2 * fdx2 + fdy2 * fdy2);
      // a stoop is faster than any swallow; level flight is not
      var fs = fc.fleeing ? 420 : (fdist < 230 ? 575 : fdist > 320 ? 430 : 360);
      var fsAbs = fs * G.sizeScale;
      if (!fc.fleeing) {
        /* A hunter on the tail always runs ~30% over the flock's actual
           travel speed, however fast the player pushes the scroll — hanging
           back there is a countdown, not a stalemate. */
        fsAbs = Math.max(fsAbs, G.scrollSpd * 1.3);
        // it cannot pace a collective burst: the gap opens during a surge
        fsAbs *= 1 - G.surge * 0.30;
      }
      fc.speed = lerp(fc.speed, fsAbs, Math.min(1, dt * 2.4));
      fc.x += Math.cos(fc.heading) * fc.speed * dt;
      fc.y += Math.sin(fc.heading) * fc.speed * dt;
      fc.flap += dt * 7;
      fc.glide = lerp(fc.glide, fdist > 260 ? 0.85 : 0.2, Math.min(1, dt * 3));

      if (!fc.fleeing) {
        /* Which escape shape appears depends on how the raptor comes in:
           the field data has flash expansion dominating at high approach
           speed and agitation waves at medium speed. A hole — the vacuole —
           opens when it is already inside a big flock. */
        /* Distracted: the pigeon is caught on contact, and the hunt ends with
           it — the same slow climb out of frame as an abandoned chase. */
        if (fc.pigeonTgt) {
          var pgb3 = fc.pigeonTgt.b;
          var pgdx = pgb3.x - fc.x, pgdy = pgb3.y - fc.y;
          var pgR = 26 * G.sizeScale;
          if (pgdx * pgdx + pgdy * pgdy < pgR * pgR) {
            var pgg3 = fc.pigeonTgt.g;
            var pgbi3 = pgg3.birds.indexOf(pgb3);
            if (pgbi3 >= 0) {
              pgg3.birds.splice(pgbi3, 1);
              feather(pgb3.x, pgb3.y, 6, '#b9b3ae');
              // no sound: this death is scenery, not a message to the player
            }
            fc.pigeonTgt = null;
            fc.fleeing = true;
            fc.climbAway = true;
          }
        }

        fc.patternT = (fc.patternT || 0) - dt;
        var flockN = G.flock.count();
        if (!fc.pigeonTgt && fdist < 300 * G.sizeScale && flockN >= 4 && fc.patternT <= 0 &&
            G.plan.feat.falcon) {
          fc.patternT = rnd(1.8, 3.0);
          if (fdist < 150 * G.sizeScale && flockN >= 10) {
            G.flock.vacuole(fc.x, fc.y);
            if (flockN >= 16) cinema('evVacuole', 2.0, 0.78, 0.7);
          } else if (fc.speed > 520 * G.sizeScale) {
            G.flock.flash(fc.x, fc.y, 1.8);
            if (flockN >= 14) cinema('evFlash', 2.2, 0.7, 0.5);
          } else {
            G.flock.agitate(fc.x, fc.y);
            if (flockN >= 14) cinema('evWave', 2.6, 0.72, 0.55);
          }
        }
        G.flock.scatter(fc.x, fc.y, clamp(1 - fdist / 300, 0, 1) * 1.1);
        // mobbing: a big flock harasses the falcon until it gives up
        var mob = 0;
        for (var mb = 0; mb < G.flock.birds.length; mb++) {
          var mbb = G.flock.birds[mb];
          if ((mbb.x - fc.x) * (mbb.x - fc.x) + (mbb.y - fc.y) * (mbb.y - fc.y) < 150 * 150) mob++;
        }
        // swallows mob a predator: enough of them and it gives up
        fc.harass += (mob >= 10 ? dt * mob * 0.10 : -dt * 0.8);
        if (fc.harass > 26) {
          fc.fleeing = true;
          if (playing) {
            addScore(150, fc.x, fc.y, '✕');
            G.hint = { text: global.I18N.t('mobbed'), life: 3.0 };
            global.SND.join();
          }
        }
        /* Killing is CONTACT ONLY. The lead point (fdist) is for steering; a
           kill scored against it read as a bird dropping dead a wingspan away
           from the falcon. Any bird under the beak is at risk — at most one
           per swoop — and the invisible cursor mark cannot be "struck" at
           all: only real swallows can. A running surge shrinks the reach:
           the collective burst is still the answer to a hunt. */
        fc.snatchCD = (fc.snatchCD || 0) - dt;
        // a hunter that has switched to a pigeon leaves the swallows alone
        if (playing && G.deathT <= 0 && fc.snatchCD <= 0 && !fc.fleeing && !fc.pigeonTgt) {
          var snR = 19 * G.sizeScale * (1 - G.surge * 0.4);
          for (var sb = G.flock.birds.length - 1; sb >= 0; sb--) {
            var sbb = G.flock.birds[sb];
            var sdx3 = sbb.x - fc.x, sdy3 = sbb.y - fc.y;
            if (sdx3 * sdx3 + sdy3 * sdy3 < snR * snR) {
              // at true beak contact the grab is nearly sure; a surging
              // flock is still far harder to pin
              if (Math.random() < 0.9 * (1 - G.surge * 0.55)) {
                falconTakes(fc, sb, playing);
              } else {
                // missed — the bird twisted clear; eyes snap to the next one
                fc.snatchCD = 0.45;
              }
              break;
            }
          }
        }
      }
      // A hunt that ends should be seen to end: when its time is up it turns
      // away and climbs out of the frame rather than vanishing mid-air.
      if (fc.life < 0 && !fc.fleeing) { fc.fleeing = true; fc.climbAway = true; }
      // a stoop that has bottomed out has spent itself and pulls up
      if (!fc.fleeing && fc.kind === 'stoop' && fc.y > P.y + 240 * G.sizeScale) {
        fc.fleeing = true; fc.climbAway = true;
      }
      var gone = fc.x < G.cam.x + G.view.x0 - 260 || fc.x > G.cam.x + G.view.x1 + 320 ||
                 fc.y < G.cam.y + G.view.y0 - 260 || fc.y > global.CITY.groundY + 260;
      if (gone) G.falcons.splice(fi, 1);
    }

    /* --- thermals --- */
    var thStr = thermalStrength();
    for (var ti = G.thermals.length - 1; ti >= 0; ti--) {
      var th = G.thermals[ti];
      th.t += dt;
      th.str = thStr;
      if (th.x < G.cam.x - G.W * 0.8 || thStr < 0.1) { G.thermals.splice(ti, 1); continue; }
      var half = th.w * 0.5;
      var S2 = G.sizeScale;

      /* LIFT is unconditional: any bird inside the column is heaved upward,
         even in a straight fly-through. GRIP — the spiral shape around the
         axis — is earned by staying and released the instant the mark
         leaves. The column always matters and can never hold you. */
      var markIn = G.deathT <= 0 && P.x > th.x - half && P.x < th.x + half &&
                   P.y < th.bot && P.y > th.top;
      // commitment grows while the mark stays in, collapses fast on leaving;
      // a sideways dart (relative to the world scroll) empties it at once
      var jerk = Math.abs((G.markVX || 0) - G.scrollSpd) > 380 * S2;
      if (markIn && !jerk) th.inT = (th.inT || 0) + dt;
      else th.inT = Math.max(0, (th.inT || 0) - dt * 3.5);
      var commit = clamp(th.inT / 0.9, 0, 1);

      // the count uses a wider net than the lift: spiralling birds orbit
      // out to ~1.5x the column half-width
      var inCol = 0;
      // an escalator, not a launch: a bird gains height at a walking pace
      var liftB = thStr * S2 * (120 + 95 * commit);
      for (var tb = 0; tb < G.flock.birds.length; tb++) {
        var tbb = G.flock.birds[tb];
        if (tbb.y < th.bot && tbb.y > th.top) {
          var adx = Math.abs(tbb.x - th.x);
          if (adx < half) tbb.y -= liftB * (1 - adx / half * 0.45) * dt;
          if (adx < half * 1.6) inCol++;
        }
      }
      if (markIn) {
        /* The pointer spring eats most of a push on the mark (equilibrium
           shift is lift/20), so this mainly matters through the camera and
           the energy trickle — the visible heave lives on the birds above. */
        P.y -= thStr * S2 * (75 + 85 * commit) * dt * (1 - Math.abs(P.x - th.x) / half * 0.4);
        th.used = Math.min(1, th.used + dt * (0.9 + commit * 0.8));
        if (playing) G.energy = Math.min(G.energyMax, G.energy + dt * (1.2 + commit * 1.8));
      } else {
        th.used = Math.max(0, th.used - dt * 0.7);
      }
      // the spiral is a committed climb only — and never survives the mark
      // being outside the column
      if (markIn && commit > 0.5 && inCol >= 2 && G.plan.feat.thermals) {
        G.flock.startVortex(th.x, th.top, th.bot);
      } else if (!markIn && G.flock.active === 'vortex' &&
                 G.flock.vortex && Math.abs(G.flock.vortex.x - th.x) < 2) {
        G.flock.overrideT = 0;
        G.flock.vortex = null;
        G.flock.active = G.flock.mode;
      }
    }
    /* --- pigeons: burst off the roofs when you get too close --- */
    for (var gi = G.pigeons.length - 1; gi >= 0; gi--) {
      var pg = G.pigeons[gi];
      if (pg.x < G.cam.x - G.W * 0.7) { G.pigeons.splice(gi, 1); continue; }
      if (!pg.flushed) {
        var pdx2 = P.x - pg.x, pdy2 = P.y - pg.y;
        if (G.deathT <= 0 && pdx2 * pdx2 + pdy2 * pdy2 < 215 * 215) {
          pg.flushed = 1;
          for (var pb = 0; pb < pg.birds.length; pb++) {
            var pbb = pg.birds[pb];
            pbb.vx = rnd(-40, 130) + (pdx2 < 0 ? 60 : -20);
            pbb.vy = -rnd(190, 340);
          }
          global.SND.flush();
          feather(pg.x, pg.y, 4, '#b9b3ae');
        }
      } else {
        var gone = true;
        for (var pb2 = 0; pb2 < pg.birds.length; pb2++) {
          var b2 = pg.birds[pb2];
          b2.vy += 210 * dt;                       // climb, level off, then settle
          if (b2.vy > 60) b2.vy = 60;
          b2.vx += (70 - b2.vx) * dt * 0.6 + Math.sin(G.t * 3 + b2.bob) * 22 * dt;
          b2.x += b2.vx * dt; b2.y += b2.vy * dt;
          b2.flap += dt * (b2.vy < 0 ? 17 : 9);
          if (b2.y > -80 && b2.x < G.cam.x + G.W * 1.4) gone = false;
          if (G.deathT <= 0 && G.invuln <= 0 && G._bumpT <= 0 &&
              (b2.x - P.x) * (b2.x - P.x) + (b2.y - P.y) * (b2.y - P.y) < 20 * 20) {
            bump(b2.x, b2.y);
          }
        }
        if (gone) G.pigeons.splice(gi, 1);
      }
    }

    /* --- gulls: they raid the swarms you were aiming for --- */
    if (playing && FEAT.gulls) {
      G._gullT -= dt;
      if (G._gullT <= 0 && G.gulls.length < FEAT.gulls) {
        spawnGull();
        G._gullT = rnd(11, 20);
      }
    }
    for (var ui = G.gulls.length - 1; ui >= 0; ui--) {
      var gu = G.gulls[ui];
      gu.life -= dt;
      var gt = null, gbd = 1e9;
      for (var gs = 0; gs < G.swarms.length; gs++) {
        var sw2 = G.swarms[gs];
        var gd = (sw2.x - gu.x) * (sw2.x - gu.x) + (sw2.y - gu.y) * (sw2.y - gu.y);
        if (gd < gbd) { gbd = gd; gt = sw2; }
      }
      var gtx = gt ? gt.x : gu.x - 500, gty = gt ? gt.y : gu.y;
      var gang = Math.atan2(gty - gu.y, gtx - gu.x);
      gu.heading += clamp(global.angDiff(gu.heading, gang), -1.7 * dt, 1.7 * dt);
      gu.speed = lerp(gu.speed, 230 * G.sizeScale, Math.min(1, dt * 1.5));
      gu.x += Math.cos(gu.heading) * gu.speed * dt;
      gu.y += Math.sin(gu.heading) * gu.speed * dt + Math.sin(G.t * 0.7 + gu.bob) * 8 * dt;
      gu.flap += dt * 4.2;
      gu.glide = lerp(gu.glide, gbd > 90000 ? 0.85 : 0.25, Math.min(1, dt * 2));
      // raiding
      if (gt && gbd < (gt.r + 26) * (gt.r + 26)) {
        for (var gq = 0; gq < gt.parts.length; gq++) {
          if (gt.parts[gq].a > 0 && Math.random() < dt * 7) {
            gt.parts[gq].a = 0; gt.alive--;
          }
        }
      }
      if (G.deathT <= 0 && G.invuln <= 0 && G._bumpT <= 0 &&
          (gu.x - P.x) * (gu.x - P.x) + (gu.y - P.y) * (gu.y - P.y) < 26 * 26) {
        bump(gu.x, gu.y);
        gu.heading -= 0.8;
      }
      if (gu.life < 0 || gu.x < G.cam.x - G.W * 0.8) G.gulls.splice(ui, 1);
    }

    /* --- drifting feather --- */
    if (playing) {
      G._pickupT -= dt;
      if (G._pickupT <= 0) {
        G._pickupT = rnd(26, 46);
        if (G.flock.count() < MAX_FLOCK) spawnPickup(G.cam.x + G.W * rnd(1.1, 1.7));
      }
    }
    for (var ki = G.pickups.length - 1; ki >= 0; ki--) {
      var pk = G.pickups[ki];
      pk.t += dt;
      pk.y += Math.sin(pk.t * 1.3) * 10 * dt;
      if (pk.x < G.cam.x - G.W * 0.5) { G.pickups.splice(ki, 1); continue; }
      // picking up a feather calls in a few swallows
      var caught = (pk.x - P.x) * (pk.x - P.x) + (pk.y - P.y) * (pk.y - P.y) < 52 * 52;
      if (!caught) {
        for (var pb3 = 0; pb3 < G.flock.birds.length && !caught; pb3++) {
          var pbb3 = G.flock.birds[pb3];
          caught = (pk.x - pbb3.x) * (pk.x - pbb3.x) + (pk.y - pbb3.y) * (pk.y - pbb3.y) < 40 * 40;
        }
      }
      if (G.deathT <= 0 && caught) {
        G.pickups.splice(ki, 1);
        if (playing) {
          G.joinQueue += 3;
          G.hint = { text: global.I18N.t('lifeUp'), life: 2.6 };
          global.SND.join();
          pop(pk.x, pk.y, '✦', null, true);
        }
      }
    }
    if (G._bumpT > 0) G._bumpT -= dt;

    /* --- birds that have dropped out, going down --- */
    for (var fl = G.falling.length - 1; fl >= 0; fl--) {
      var fb2 = G.falling[fl];
      fb2.t += dt;
      fb2.vy = Math.min(430, fb2.vy + 520 * dt);
      // momentum bleeds off slowly — a forward glide fading into the drop
      fb2.vx += (G.wind.x * 0.4 - fb2.vx) * dt * 0.22;
      fb2.x += fb2.vx * dt;
      fb2.y += fb2.vy * dt;
      fb2.heading += fb2.spin * dt * 0.7;
      fb2.flap += dt * 2.2;
      var sxf = fb2.x - G.cam.x;
      var offFrame = sxf < G.view.x0 - 120 || fb2.y - G.cam.y > G.view.y1 + 140;
      if (global.CITY.hit(fb2.x, fb2.y, 5) || global.CITY.wireHit(fb2.x, fb2.y, 4)) {
        // silent: a starved bird's end makes no sound at all
        feather(fb2.x, fb2.y, 5, G.pal.bird);
        G.falling.splice(fl, 1);
      } else if (offFrame || fb2.y > global.CITY.groundY + 200) {
        G.falling.splice(fl, 1);      // gone from sight, and silent
      }
    }

    /* --- hail ---
       In foul weather the high air is full of it. It melts on the way down,
       so at rooftop level the same storm is only rain: the sky itself is
       telling you to get low. */
    var hailZone = G.wth.rain > 0.45 ? clamp((G.alt - 0.30) / 0.5, 0, 1) : 0;
    if (hailZone > 0.02) {
      G.hailT -= dt;
      if (G.hailT <= 0) {
        G.hailT = 0.045 / hailZone;
        G.hail.push({
          x: P.x + rnd(-G.W * 0.9, G.W * 0.9), y: P.y - G.H * 0.75 + rnd(-120, 120),
          vy: rnd(520, 780), r: rnd(2.2, 4.6), spin: rnd(-6, 6), a: rnd(0, TAU)
        });
      }
    }
    for (var hi = G.hail.length - 1; hi >= 0; hi--) {
      var hs = G.hail[hi];
      hs.y += hs.vy * dt;
      hs.x += G.wind.x * dt * 0.6;
      hs.a += hs.spin * dt;
      // it does not survive down to the rooftops — it arrives as rain
      var meltY = gy0 - G.H * 0.55;
      if (hs.y > meltY || hs.x < G.cam.x - G.W || hs.x > G.cam.x + G.W * 2) {
        G.hail.splice(hi, 1);
        continue;
      }
      if (playing && G.deathT <= 0 && G._hailHit <= 0) {
        for (var hb = 0; hb < G.flock.birds.length; hb++) {
          var hbb = G.flock.birds[hb];
          if ((hbb.x - hs.x) * (hbb.x - hs.x) + (hbb.y - hs.y) * (hbb.y - hs.y) < 15 * 15) {
            G._hailHit = 0.55;
            hurtFlock(1, 'causeHail', hbb.x, hbb.y);
            G.hail.splice(hi, 1);
            break;
          }
        }
      }
    }
    if (G._hailHit > 0) G._hailHit -= dt;

    /* --- new swallows arriving to join --- */
    if (playing && G.joinQueue > 0) {
      G._joinT = (G._joinT || 0) - dt;
      if (G._joinT <= 0) {
        G.joinQueue--;
        G._joinT = 0.28;
        joinSwallow();
        // milestones are worth a look
        var fc = G.flock.count();
        if (fc === 20 || fc === 40 || fc === 70 || fc === 100) {
          G.shake = Math.max(G.shake, 0.3);
          pop(P.x, P.y - 60, String(fc), null, true);
        }
      }
    }

    // only real swallows collide; that is handled in the flock step above
    if (G.invuln > 0) G.invuln -= dt;

    /* --- energy --- */
    if (playing && G.deathT <= 0) {
      // a surge burns strength twice as fast
      var drain = (4.8 + G.level * 0.48) * (1 + G.surge);
      G.energy -= drain * dt;
      // warn well before it kills you, so running dry is never a surprise
      var frac = G.energy / G.energyMax;
      if (frac < 0.28) {
        G._warnT = (G._warnT || 0) - dt;
        if (G._warnT <= 0) {
          G._warnT = 2.4;
          G.hint = { text: global.I18N.t('warnEnergy'), life: 2.2 };
          global.SND.ui(false);
        }
      } else G._warnT = 0;
      /* Starvation is a gradient, not a cliff. From the red mark downward any
         bird may fail at any moment: the odds climb from zero at the mark to
         full at an empty gauge (~one bird per 0.87 s there). Probabilistic,
         never on a beat. */
      if (G.energy <= 0) G.energy = 0;
      var starveK = clamp((0.30 - frac) / 0.30, 0, 1);
      if (starveK > 0 && Math.random() < starveK * (dt / 0.87)) {
        if (!dropStarving()) die('causeEnergy');
      }
    }

    /* --- level progression --- */
    if (playing && G.eaten >= G.quota) {
      G.level++;
      G.eaten = 0;
      var bonus = 400 + G.level * 120 + G.flock.count() * 45;
      G.score += bonus;
      G.energy = Math.min(G.energyMax, G.energy + 34);
      G.setLevelPalette(G.level, false);
      var name = global.I18N.t(global.PAL.STAGES[G.plan.stage].nameKey);
      // announce the weather the level is ROLLING INTO, not the one leaving
      var wname = global.I18N.t((G.wthTo && G.wthTo.nameKey) || (G.wth && G.wth.nameKey) || 'wClear');
      G.banner = {
        main: global.I18N.t('levelUp') + ' ' + G.level,
        sub: name + ' · ' + wname, life: 3.6, max: 3.6, bonus: bonus
      };
      if (G.plan.adds) G.hint = { text: global.I18N.t(G.plan.adds), life: 5.5 };

      // a new way for the flock to move, level by level
      var unl = G.plan.unlock;
      if (unl) {
        G.flock.unlock(unl);
        if (UNLOCK_HINT[unl]) {
          G.flock.mode = unl;
          G.formationT = 3.0;
          G.syncFormationUI();
        }
      }
      // the roost funnel is a spectacle: run it as the level turns over
      if (G.flock.unlocked.indexOf('funnel') >= 0 && G.flock.count() >= 8) {
        G.flock.startFunnel(P.x + 220 * G.sizeScale, global.CITY.surfaceY(P.x + 220) - 60, 4.0);
        cinema('evFunnel', 4.0, 0.60, 0.6);
      } else if (unl === 'wheel') {
        cinema('fmWheel', 3.0, 0.62, 0.6);
      } else if (unl === 'line' || unl === 'ball') {
        cinema(UNLOCK_HINT[unl] ? FORM_KEY[unl] : null, 2.4, 0.74, 0.7);
      }
      global.SND.levelUp();
      // reward: swallows join for the new leg
      for (var jn = 0; jn < 3; jn++) G.flock.add(P.x - rnd(60, 200), P.y + rnd(-80, 80), P.heading);
    }

    /* --- chirping --- */
    G.chirpT -= dt;
    if (G.chirpT <= 0) {
      G.chirpT = rnd(0.5, 2.4) / (1 + G.flock.count() * 0.06);
      if (G.state !== 'over') global.SND.chirp(clamp(P.speed / 500, 0, 1), 0.55 + Math.random() * 0.45);
    }

    /* --- ambience mix --- */
    var warmth = clamp(G.pal.sun.power, 0, 1) * (1 - G.wth.rain);
    /* Crickets keep the hours, not the temperature: nothing at midday, rising
       through the golden hour, loudest at dusk, and fading out again before
       dawn. Rain or a storm silences them. */
    var CRICKETS = {
      dawn: 0.10, morning: 0.03, noon: 0, afternoon: 0.06,
      golden: 0.42, sunset: 0.85, dusk: 1.0, night: 0.7, storm: 0
    };
    var evening = CRICKETS[G.plan ? G.plan.stage : 'morning'];
    if (evening === undefined) evening = 0;
    if (G.wth.rain > 0.25) evening = 0;
    G.evening = lerp(G.evening === undefined ? evening : G.evening, evening, Math.min(1, dt * 0.6));
    /* The swallows' long calls keep different hours from the cicadas: they
       peak in MID-EVENING and are already silent by night. On top of the
       hour, the calls belong to a big, well-fed flock — a small or starving
       one goes quiet entirely. */
    /* Flatter curve, same total: the calls START earlier in the day, and the
       sunset peak no longer towers over everything (the table sums to what
       the old one did). They still die out by night. */
    var SWCALLS = {
      dawn: 0.10, morning: 0.06, noon: 0.03, afternoon: 0.22,
      golden: 0.60, sunset: 0.68, dusk: 0.38, night: 0, storm: 0
    };
    var swEve = SWCALLS[G.plan ? G.plan.stage : 'morning'];
    if (swEve === undefined) swEve = 0;
    // gate on the INCOMING weather too — the first drops must silence them,
    // not the middle of a six-second crossfade
    if (G.wth.rain > 0.25 || (G.wthTo && G.wthTo.rain > 0.25)) swEve = 0;
    // rain cuts fast; the evening rises at its own slow pace
    var swRate = swEve < (G.swEve || 0) ? 3.0 : 0.6;
    G.swEve = lerp(G.swEve === undefined ? swEve : G.swEve, swEve, Math.min(1, dt * swRate));
    var swCall = G.swEve *
      clamp(G.flock.count() / 40, 0, 1) *
      clamp(G.energy / G.energyMax, 0, 1);
    global.SND.setAmbience(
      clamp(G.wth.wind + Math.abs(P.speed) / 1400, 0, 1),
      G.wth.rain, warmth, G.pal.stars, G.alt, G.evening, swCall
    );

    /* --- particles --- */
    for (var pp = G.pops.length - 1; pp >= 0; pp--) {
      var po = G.pops[pp];
      po.life -= dt; po.y -= dt * 34;
      if (po.life <= 0) G.pops.splice(pp, 1);
    }
    for (var pa = G.parts.length - 1; pa >= 0; pa--) {
      var pr = G.parts[pa];
      pr.life -= dt;
      pr.vy += (pr.kind === 'f' ? 42 : 8) * dt;
      pr.vx += G.wind.x * dt * 0.5;
      if (pr.kind === 'f') pr.vx += Math.sin(G.t * 6 + pr.a) * 30 * dt;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.a += pr.spin * dt;
      if (pr.life <= 0) G.parts.splice(pa, 1);
    }
    for (var rp = G.ripples.length - 1; rp >= 0; rp--) {
      var rpp = G.ripples[rp];
      rpp.life -= dt * 1.5; rpp.r += dt * 90;
      if (rpp.life <= 0) G.ripples.splice(rp, 1);
    }
    if (G.banner) { G.banner.life -= dt; if (G.banner.life <= 0) G.banner = null; }
    if (G.hint) { G.hint.life -= dt; if (G.hint.life <= 0) G.hint = null; }

    // a hard time cap on the death spiral, so the run always ends promptly
    if (G.deathT > 0 && G.state !== 'over' && G.deathT > 1.5) {
      G.state = 'over';
      G.best = Math.max(G.best, Math.round(G.score));
      global.SND.gameOver();
      global.UI.gameOver(Math.round(G.score), G.best, G.deathCause);
    }
  };

  function nearestSwarm(x, y, maxD) {
    var best = null, bd = maxD * maxD;
    for (var i = 0; i < G.swarms.length; i++) {
      var s = G.swarms[i];
      var d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  /* Colliding with another bird costs tempo, not a life. */
  function bump(x, y) {
    G._bumpT = 0.7;
    G.combo = 0; G.comboT = 0;
    G.energy = Math.max(0, G.energy - 6);
    G.lead.speed = Math.max(140 * G.sizeScale, G.lead.speed * 0.55);
    G.shake = Math.max(G.shake, 0.55);
    G.flock.scatter(x, y, 1.3);
    feather(x, y, 5, '#c8c2bb');
    global.SND.bump();
  }

  /* Starving is not an impact. The hungriest bird simply cannot hold station
     any more: it slips out of the flock and goes down quietly, wings half
     folded. It only bursts if it actually meets something — and if it falls
     out of the frame it is just gone, with no sound at all. */
  function dropStarving() {
    var birds = G.flock.birds;
    if (!birds.length) return false;
    var worst = 0, worstFed = Infinity;
    for (var i = 0; i < birds.length; i++) {
      // whoever has gone longest without a catch is the one that fails
      var fed = birds[i].fed === undefined ? -1e9 : birds[i].fed;
      if (fed < worstFed) { worstFed = fed; worst = i; }
    }
    var b = birds[worst];
    birds.splice(worst, 1);
    G.flock.reRank();
    G.falling.push({
      // it keeps most of its forward speed: a spent bird glides on for a
      // moment even as it starts to sink
      x: b.x, y: b.y, vx: b.vx * 0.85, vy: Math.max(0, b.vy * 0.2),
      heading: b.heading, flap: b.flap, size: b.size,
      spin: rnd(-1.1, 1.1), t: 0
    });
    global.SND.chirp(0.12, 0.5);          // a thin, failing call, not a thud
    if (!birds.length) die('causeEnergy');
    return true;
  }

  function hurtFlock(n, cause, x, y) {
    if (!G.flock.birds.length) return;
    G.lastHurt = cause;
    G.combo = 0; G.comboT = 0;
    G.hurtFlash = 1;
    G.shake = Math.max(G.shake, 0.8);
    var killed = 0;
    for (var i = 0; i < n && G.flock.birds.length; i++) {
      // whoever is nearest the impact is the one that pays
      var bi = 0, bd = Infinity;
      for (var j = 0; j < G.flock.birds.length; j++) {
        var b = G.flock.birds[j];
        var d = (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y);
        if (d < bd) { bd = d; bi = j; }
      }
      var victim = G.flock.birds[bi];
      feather(victim.x, victim.y, 5, G.pal.bird);
      G.flock.birds.splice(bi, 1);
      killed++;
    }
    G.flock.reRank();
    G.flock.scatter(x, y, 1.8);
    global.SND.hit();
    if (killed) pop(x, y - 30, '−' + killed, '#ff8c7a', true);
    if (!G.flock.birds.length) die(cause);
  }

  function hurt(byFalcon) {
    hurtFlock(byFalcon ? 1 : 2, byFalcon ? 'causeFalcon' : 'causeCrash', G.lead.x, G.lead.y);
    G.invuln = 1.4;
    global.SND.hit();
    feather(G.lead.x, G.lead.y, 9, G.pal.bird);
    // the flock bursts apart and needs time to re-form
    G.flock.flash(G.lead.x, G.lead.y, 2.2);
    G.flock.overrideT = Math.max(G.flock.overrideT, 2.4);
    // one bird peels off in the confusion
    if (G.flock.birds.length) {
      var idx = Math.floor(Math.random() * G.flock.birds.length);
      var b = G.flock.birds[idx];
      feather(b.x, b.y, 3, G.pal.bird);
      G.flock.birds.splice(idx, 1);
    }
    if (!byFalcon) {
      // lift clear of everything nearby, not just the surface directly below
      var safe = global.CITY.safeY(G.lead.x, 260);
      G.lead.y = Math.min(G.lead.y - 24, safe - 72);
      if (G.lead.y < 46) G.lead.y = 46;
      G.lead.heading = -0.5;
      G.lead.speed = Math.max(180 * G.sizeScale, G.lead.speed * 0.6);
    }
  }

  function die(cause) {
    if (G.deathT > 0) return;
    G.deathT = 0.001;
    G.deathCause = cause || G.lastHurt || 'causeCrash';
  }

  /* ================= rendering ================= */

  G.worldToScreen = function (wx, wy) {
    var z = G.cam.z || 1;
    return {
      x: G.W * 0.5 + z * ((wx - G.cam.x) - G.W * 0.5),
      y: G.H * 0.5 + z * ((wy - G.cam.y) - G.H * 0.5)
    };
  };

  G.render = function () {
    var ctx = G.ctx, pal = G.palFx || G.pal, cam = G.cam;
    var sh = G.shake;
    ctx.save();
    if (sh > 0.01) ctx.translate(rnd(-1, 1) * sh * 7, rnd(-1, 1) * sh * 7);

    // ---- world, under the camera zoom ----
    ctx.save();
    ctx.translate(G.W * 0.5, G.H * 0.5);
    ctx.scale(cam.z, cam.z);
    ctx.translate(-G.W * 0.5, -G.H * 0.5);

    global.CITY.drawSky(ctx, cam, pal, G.t, G.flash);
    drawGodRays(ctx, pal);
    drawFarBirds(ctx, pal);
    drawHighAir(ctx, pal);
    global.CITY.drawBack(ctx, cam, pal, G.t, G.alt);
    global.CITY.drawMain(ctx, cam, pal, G.t, G.alt);
    drawThermals(ctx, pal);
    drawRipples(ctx);
    drawSwarms(ctx, pal);
    drawRecruits(ctx, pal);
    drawPigeons(ctx, pal);
    drawGulls(ctx, pal);
    drawPickups(ctx, pal);
    drawFalcons(ctx, pal);
    G.flock.draw(ctx, cam, pal);
    drawFalling(ctx, pal);
    drawIntent(ctx, pal);
    drawHail(ctx, pal);
    drawParticles(ctx, pal);
    global.CITY.drawFore(ctx, cam, pal, G.t);
    drawCeiling(ctx, pal);
    ctx.restore();

    // ---- screen-space atmosphere ----
    drawWeather(ctx, pal);
    drawBolts(ctx);
    drawGrade(ctx, pal);
    ctx.restore();

    drawPops(ctx, pal);
    if (G.state !== 'menu') drawHUD(ctx, pal);
    drawBanner(ctx, pal);
    drawClimbZones(ctx, pal);
    drawCine(ctx, pal);
  };

  /* Is a screen-x inside the (possibly zoomed-out) view, with margin? */
  function onView(sx, m) { return sx > G.view.x0 - m && sx < G.view.x1 + m; }

  function drawGodRays(ctx, pal) {
    if (pal.sun.power < 0.4 || pal.sun.r < 0.01) return;
    var sx = pal.sun.x * G.W, sy = pal.sun.y * G.H - G.cam.y * 0.06;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    var strength = clamp((pal.sun.power - 0.4) / 0.9, 0, 1) * 0.20;
    for (var i = 0; i < 9; i++) {
      var a = (i / 9) * TAU + G.t * 0.02 + Math.sin(G.t * 0.11 + i) * 0.05;
      var w = 0.045 + 0.03 * Math.sin(G.t * 0.3 + i * 2.1);
      var L = Math.max(G.W, G.H) * 2.6;
      ctx.globalAlpha = strength * (0.4 + 0.6 * Math.abs(Math.sin(G.t * 0.22 + i)));
      ctx.fillStyle = pal.sun.glow;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a - w) * L, sy + Math.sin(a - w) * L);
      ctx.lineTo(sx + Math.cos(a + w) * L, sy + Math.sin(a + w) * L);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawFarBirds(ctx, pal) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    var col = global.PAL.mixHex(pal.bird, pal.haze, 0.5);
    for (var i = 0; i < G.farBirds.length; i++) {
      var fb = G.farBirds[i];
      var span = G.W * 3;
      var x = ((fb.x - G.cam.x * fb.f + G.t * fb.sp) % span + span) % span - G.W;
      var y = fb.y + Math.sin(G.t * 0.9 + fb.ph) * fb.amp - G.cam.y * 0.3;
      var fl = Math.sin(G.t * 7 + fb.ph);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - fb.s, y - fl * fb.s * 0.6);
      ctx.quadraticCurveTo(x, y + fb.s * 0.25, x + fb.s, y - fl * fb.s * 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSwarms(ctx, pal) {
    var cam = G.cam;
    for (var i = 0; i < G.swarms.length; i++) {
      var sw = G.swarms[i];
      var sx = sw.x - cam.x, sy = sw.y - cam.y;
      if (!onView(sx, 200)) continue;
      // soft haze so a swarm reads as a cloud from a distance
      var a = clamp(sw.alive / sw.parts.length, 0, 1);
      var g = ctx.createRadialGradient(sx, sy, 2, sx, sy, sw.r * 1.5);
      var hazeCol = sw.moth ? 'rgba(255,214,150,' : sw.mayfly ? 'rgba(255,236,206,' : 'rgba(60,50,40,';
      g.addColorStop(0, hazeCol + ((sw.mayfly ? 0.26 : 0.20) * a) + ')');
      g.addColorStop(1, hazeCol + '0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, sw.r * 1.5, 0, TAU); ctx.fill();

      ctx.fillStyle = sw.moth ? '#ffe0a0' : sw.mayfly ? '#fff4dc' : pal.bird;
      for (var p = 0; p < sw.parts.length; p++) {
        var pt = sw.parts[p];
        if (pt.a <= 0) continue;
        var jx = Math.cos(sw.t * pt.sp + pt.ph) * sw.r * 0.30;
        var jy = Math.sin(sw.t * pt.sp * 1.31 + pt.ph * 1.7) * sw.r * 0.30;
        var x = sx + pt.ox * sw.r + jx, y = sy + pt.oy * sw.r + jy;
        if (sw.mayfly) {
          // mayflies hang nose-up and drift, rather than jitter like midges
          ctx.globalAlpha = 0.9;
          ctx.save();
          ctx.translate(x, y - Math.sin(sw.t * pt.sp * 0.6 + pt.ph) * 7);
          ctx.rotate(-1.15 + Math.sin(sw.t + pt.ph) * 0.14);
          ctx.fillRect(-0.9, -4.4, 1.8, 8.8);
          ctx.globalAlpha = 0.45;
          ctx.fillRect(-0.7, 4.2, 1.4, 5.5);
          ctx.restore();
        } else {
          ctx.globalAlpha = sw.moth ? 0.95 : 0.8;
          ctx.beginPath(); ctx.arc(x, y, sw.moth ? 2.4 : 1.9, 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  /* Hot air shows itself by bending what is behind it: the painted frame is
     re-sampled in horizontal bands and slid sideways, so roofs and windows
     seen through the column shear and swim. Over that, a cloud of debris in
     circular orbit — depth carried by size, tone and opacity. */
  function drawThermals(ctx, pal) {
    if (!G.thermals.length) return;
    var dpr = G.dpr;
    var z = G.cam.z || 1;

    /* Sampling the live canvas into itself forces a GPU readback per strip;
       one snapshot per frame into a separate surface avoids that. */
    if (!G.fx || G.fx.width !== G.canvas.width || G.fx.height !== G.canvas.height) {
      G.fx = document.createElement('canvas');
      G.fx.width = G.canvas.width; G.fx.height = G.canvas.height;
      G.fxCtx = G.fx.getContext('2d');
    }
    var cv = G.fx;
    var snapped = false;

    // --- pass 1: refraction of the frame already painted, in screen space ---
    var refracted = 0;
    for (var i = 0; i < G.thermals.length && refracted < 1; i++) {
      var th = G.thermals[i];
      var a = G.worldToScreen(th.x, th.bot);
      var b = G.worldToScreen(th.x, th.top);
      var halfS = th.w * 0.5 * z;
      var topY = Math.min(a.y, b.y), botY = Math.max(a.y, b.y);
      if (botY < -40 || topY > G.H + 40) continue;
      if (a.x + halfS * 2.2 < -40 || a.x - halfS * 2.2 > G.W + 40) continue;
      refracted++;
      if (!snapped) {
        G.fxCtx.setTransform(1, 0, 0, 1, 0, 0);
        G.fxCtx.clearRect(0, 0, G.fx.width, G.fx.height);
        G.fxCtx.drawImage(G.canvas, 0, 0);
        snapped = true;
      }

      // constant: the animation must not change character when the flock enters
      var intensity = 0.5;
      var y0 = Math.max(0, topY - 10), y1 = Math.min(G.H, botY + 6);
      var BAND = 5;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      for (var y = y0; y < y1; y += BAND) {
        var kh = (botY - y) / Math.max(40, botY - topY);          // 0 at roof, 1 at top
        var flare = 0.62 + kh * 0.95;
        var wBand = halfS * flare;
        var cxb = a.x + (b.x - a.x) * kh;
        var left = cxb - wBand, wpx = wBand * 2;
        if (wpx < 2 || left + wpx < 0 || left > G.W) continue;
        // slow, broad waves: heat over a roof on a still day
        var t1 = Math.sin(y * 0.030 - G.t * 1.7 + i) * 1.0;
        var t2 = Math.sin(y * 0.012 - G.t * 0.9 + i * 2.3) * 0.6;
        var amp = (3 + kh * 4.5) * intensity * z;
        var dx = (t1 + t2) * amp;
        var dy = -Math.abs(t2) * 1.6 * intensity;                 // the rise
        var sh = Math.min(BAND + 1, G.H - y);
        if (sh <= 0) continue;
        // fade the shift to nothing at the column's edges, so the
        // disturbance dies out into the still air around it
        var SEG = 3;
        for (var g2 = 0; g2 < SEG; g2++) {
          var u0 = g2 / SEG, u1 = (g2 + 1) / SEG;
          var uMid = (u0 + u1) * 0.5;
          var taper = Math.sin(uMid * Math.PI);          // 0 at edges, 1 mid
          taper *= taper;
          var segL = left + wpx * u0, segW = wpx / SEG;
          var sl = Math.max(0, segL), sr = Math.min(G.W, segL + segW);
          var sw = sr - sl;
          if (sw <= 1) continue;
          try {
            ctx.drawImage(
              cv,
              sl * dpr, y * dpr, sw * dpr, sh * dpr,
              sl + dx * taper, y + dy * taper, sw, sh
            );
          } catch (e) { /* source rect off-canvas; skip */ }
        }
      }
      ctx.restore();
    }

    // --- pass 2: the air itself, back in world space ---
    for (var t2i = 0; t2i < G.thermals.length; t2i++) {
      var t = G.thermals[t2i];
      var sx = t.x - G.cam.x, top = t.top - G.cam.y, bot = t.bot - G.cam.y;
      if (!onView(sx, 300)) continue;
      var half = t.w * 0.5;
      var H0 = Math.max(60, bot - top);
      var glow = 1.0;                 // constant, same reason as `intensity`
      var warm = global.PAL.mixHex(pal.sun.core, pal.haze, 0.38);
      var hotc = global.PAL.mixHex(pal.sun.core, '#fff2cc', 0.45);
      var dark = global.PAL.mixHex(pal.bird, warm, 0.30);
      var spin = t.spin || 1;
      ctx.save();

      // light scattering in the disturbed air — soft volumes, no edges
      ctx.globalCompositeOperation = 'screen';
      for (var s = 0; s < 7; s++) {
        var ks = ((G.t * 0.04 + s / 7) % 1);
        var sy2 = bot - ks * H0;
        var sr = half * (0.7 + ks * 0.9);
        var sg = ctx.createRadialGradient(sx, sy2, 1, sx, sy2, sr);
        sg.addColorStop(0, hotc.replace(/[\d.]+\)$/, (0.085 * (1 - ks * 0.6) * glow) + ')'));
        sg.addColorStop(1, hotc.replace(/[\d.]+\)$/, '0)'));
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.ellipse(sx, sy2, sr, sr * 0.62, 0, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';

      // the orbiting debris describes the column; a leaf takes ~25 s to top
      var rise = 0.030;               // constant: no speed-up when entered
      for (var m = 0; m < t.motes.length; m++) {
        var mo = t.motes[m];
        var hgt = (mo.p + G.t * mo.sp * rise) % 1;
        var ang = mo.a + hgt * 3.2 * spin + G.t * (0.22 + mo.sp * 0.18) * spin;
        var rad = half * (0.42 + hgt * 1.05) * (0.55 + mo.r2);
        var depth = Math.sin(ang);                     // -1 far … +1 near
        var mx = sx + Math.cos(ang) * rad;
        var my = bot - hgt * H0 + Math.sin(ang) * rad * 0.10;
        var persp = 0.62 + 0.38 * (depth * 0.5 + 0.5);
        var sz = (mo.s || 1) * persp;
        var fade = (1 - hgt * 0.5) * glow;
        ctx.globalAlpha = Math.min(1, (0.22 + 0.6 * (depth * 0.5 + 0.5)) * fade);
        ctx.fillStyle = depth > 0.15 ? dark
          : depth < -0.4 ? global.PAL.mixHex(warm, hotc, 0.6)
            : global.PAL.mixHex(dark, warm, 0.55);
        if (mo.k === 'leaf') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(ang * 1.6 + G.t * (mo.spin || 1) * 0.3);
          ctx.beginPath();
          ctx.ellipse(0, 0, 5.0 * sz, 2.0 * sz, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
        } else if (mo.k === 'glint') {
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = Math.min(1, (0.3 + 0.7 * (depth * 0.5 + 0.5)) * fade);
          ctx.fillStyle = hotc;
          ctx.beginPath(); ctx.arc(mx, my, 2.3 * sz, 0, TAU); ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        } else {
          ctx.beginPath(); ctx.arc(mx, my, 1.85 * sz, 0, TAU); ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  function drawPigeon(ctx, x, y, flap, s, col, pale) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(s, s);
    var up = Math.sin(flap) * 0.95;
    ctx.fillStyle = col;
    // blunt fan tail
    ctx.beginPath();
    ctx.moveTo(-4, -2); ctx.lineTo(-16, -6); ctx.lineTo(-16, 6); ctx.lineTo(-4, 3);
    ctx.closePath(); ctx.fill();
    // plump body
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 7.5, -0.12, 0, TAU); ctx.fill();
    if (pale) {
      ctx.fillStyle = pale;
      ctx.beginPath(); ctx.ellipse(-1, 3, 7.5, 3.6, -0.1, 0, TAU); ctx.fill();
      ctx.fillStyle = col;
    }
    // small round head
    ctx.beginPath(); ctx.arc(9, -4.5, 4.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(12.5, -4); ctx.lineTo(16.5, -2.6); ctx.lineTo(12.5, -1.6); ctx.closePath(); ctx.fill();
    // broad, rounded wings
    for (var w = 0; w < 2; w++) {
      ctx.save();
      ctx.rotate(-(w ? up * 0.82 : up) * 1.0);
      ctx.globalAlpha = w ? 0.78 : 1;
      ctx.beginPath();
      ctx.moveTo(1, 0);
      ctx.quadraticCurveTo(-3, -13, -12, -17);
      ctx.quadraticCurveTo(-11, -8, -8, 0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPigeons(ctx, pal) {
    var col = global.PAL.mixHex(pal.bird, pal.ambient, 0.40);
    var pale = global.PAL.mixHex(col, '#ffffff', 0.35);
    for (var i = 0; i < G.pigeons.length; i++) {
      var pg = G.pigeons[i];
      for (var b = 0; b < pg.birds.length; b++) {
        var bb = pg.birds[b];
        var sx = bb.x - G.cam.x, sy = bb.y - G.cam.y;
        if (!onView(sx, 90)) continue;
        var fl = pg.flushed ? bb.flap : Math.sin(bb.bob + G.t * 0.6) * 0.12;
        drawPigeon(ctx, sx, sy + (pg.flushed ? 0 : Math.sin(G.t * 1.4 + bb.bob) * 1.2), fl, bb.s * 0.95, col, pale);
      }
    }
  }

  function drawGulls(ctx, pal) {
    var body = global.PAL.mixHex('#f2f0ea', pal.ambient, 0.34);
    var mantle = global.PAL.mixHex('#9aa6ad', pal.ambient, 0.30);
    for (var i = 0; i < G.gulls.length; i++) {
      var gu = G.gulls[i];
      var sx = gu.x - G.cam.x, sy = gu.y - G.cam.y;
      if (!onView(sx, 150)) continue;
      ctx.save();
      ctx.translate(sx, sy); ctx.rotate(gu.heading);
      var s = 30;
      var up = Math.sin(gu.flap) * (1 - gu.glide) * 0.85;
      // squared tail
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(-s * 0.28, -s * 0.07); ctx.lineTo(-s * 0.78, -s * 0.13);
      ctx.lineTo(-s * 0.78, s * 0.13); ctx.lineTo(-s * 0.28, s * 0.07);
      ctx.closePath(); ctx.fill();
      // heavy body + head
      ctx.beginPath();
      ctx.moveTo(s * 0.60, 0);
      ctx.quadraticCurveTo(s * 0.18, -s * 0.22, -s * 0.30, -s * 0.08);
      ctx.quadraticCurveTo(s * 0.18, s * 0.26, s * 0.60, 0);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.50, -s * 0.05, s * 0.17, s * 0.15, -0.15, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8b23c';
      ctx.beginPath(); ctx.moveTo(s * 0.63, -s * 0.04); ctx.lineTo(s * 0.82, s * 0.005); ctx.lineTo(s * 0.63, s * 0.05); ctx.closePath(); ctx.fill();
      // long straight wings with black tips
      for (var w = 0; w < 2; w++) {
        ctx.save();
        ctx.rotate(-(w ? up * 0.85 : up) * 1.05);
        ctx.globalAlpha = w ? 0.82 : 1;
        var L = s * 1.75;
        ctx.fillStyle = w ? mantle : body;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-L * 0.02, -L * 0.5, -L * 0.30, -L * 0.98);
        ctx.quadraticCurveTo(-L * 0.34, -L * 0.62, -L * 0.26, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#2b2a2e';
        ctx.beginPath();
        ctx.moveTo(-L * 0.30, -L * 0.98);
        ctx.quadraticCurveTo(-L * 0.36, -L * 0.86, -L * 0.315, -L * 0.78);
        ctx.quadraticCurveTo(-L * 0.27, -L * 0.88, -L * 0.30, -L * 0.98);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function drawPickups(ctx, pal) {
    for (var i = 0; i < G.pickups.length; i++) {
      var pk = G.pickups[i];
      var sx = pk.x - G.cam.x, sy = pk.y - G.cam.y;
      if (!onView(sx, 90)) continue;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.22 + 0.14 * Math.sin(G.t * 3.2 + i);
      var g = ctx.createRadialGradient(sx, sy, 1, sx, sy, 52);
      g.addColorStop(0, pal.sun.core); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, 52, 0, TAU); ctx.fill();
      ctx.restore();
      featherGlyph(ctx, sx, sy, 11, global.PAL.mixHex(pal.sun.core, '#ffffff', 0.4), 0.95,
        Math.sin(G.t * 1.1 + i) * 0.5 - 0.4);
    }
  }

  function drawRecruits(ctx, pal) {
    // a non-finite coordinate here throws inside createRadialGradient and kills
    // the whole frame, so it is worth one cheap guard
    for (var i = 0; i < G.recruits.length; i++) {
      var r = G.recruits[i];
      var sx = r.x - G.cam.x, sy = r.y - G.cam.y;
      if (!onView(sx, 90) || !isFinite(sx) || !isFinite(sy)) continue;
      global.drawSwallow(ctx, {
        x: sx, y: sy, heading: -0.06, flap: Math.sin(r.flap) * 0.35, glide: 1,
        size: 13, turn: 0, body: pal.bird, accent: pal.birdAccent,
        pale: global.PAL.mixHex(pal.bird, pal.ambient, 0.55),
        farCol: global.PAL.mixHex(pal.bird, pal.haze, 0.35), perched: true
      });
      // a little beckoning glow
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.16 + 0.10 * Math.sin(G.t * 3 + i);
      var g = ctx.createRadialGradient(sx, sy, 1, sx, sy, 40);
      g.addColorStop(0, pal.sun.core); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, 40, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function drawFalcon(ctx, x, y, heading, flap, glide, col) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(heading);
    var s = 26;
    var up = Math.sin(flap) * (1 - glide) * 0.9 + glide * 0.12;
    ctx.fillStyle = col;
    // tail — broad, not forked
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, -s * 0.07);
    ctx.lineTo(-s * 0.95, -s * 0.20);
    ctx.lineTo(-s * 0.95, s * 0.20);
    ctx.lineTo(-s * 0.3, s * 0.07);
    ctx.closePath(); ctx.fill();
    // body
    ctx.beginPath();
    ctx.moveTo(s * 0.62, 0);
    ctx.quadraticCurveTo(s * 0.2, -s * 0.26, -s * 0.34, -s * 0.10);
    ctx.quadraticCurveTo(s * 0.2, s * 0.30, s * 0.62, 0);
    ctx.closePath(); ctx.fill();
    // head
    ctx.beginPath(); ctx.ellipse(s * 0.5, -s * 0.05, s * 0.19, s * 0.17, -0.2, 0, TAU); ctx.fill();
    // scythe wings
    for (var w = 0; w < 2; w++) {
      ctx.save();
      ctx.rotate(-(w ? up * 0.8 : up) * 1.25);
      ctx.globalAlpha = w ? 0.8 : 1;
      var L = s * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-L * 0.05, -L * 0.55, -L * 0.62, -L * 1.02);
      ctx.quadraticCurveTo(-L * 0.42, -L * 0.42, -L * 0.34, 0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFalcons(ctx, pal) {
    var col = global.PAL.mixHex(pal.bird, '#3a2418', 0.35);
    for (var i = 0; i < G.falcons.length; i++) {
      var f = G.falcons[i];
      var sx = f.x - G.cam.x, sy = f.y - G.cam.y;
      if (!onView(sx, 130)) continue;
      // menace glow
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.ellipse(sx, sy, 40, 22, f.heading, 0, TAU); ctx.fill();
      ctx.restore();
      drawFalcon(ctx, sx, sy, f.heading, f.flap, f.glide, col);
    }
  }

  /* The mark of attention under the pointer, so the hand is always visible. */
  function drawIntent(ctx, pal) {
    if (G.state === 'menu' || G.deathT > 0) return;
    var P = G.lead;
    var sx = P.x - G.cam.x, sy = P.y - G.cam.y;
    var call = G.call || 0;
    /* Refused surge: everything below shifts red and throbs until release. */
    var deny = G.surgeDenied ? 0.5 + 0.5 * Math.sin(G.t * 9) : 0;
    var denied = G.surgeDenied;
    var col = denied
      ? global.PAL.mixHex('#ff3b2a', '#ff8f7c', deny * 0.3)
      : global.PAL.mixHex(pal.sun.core, '#ffffff', 0.45);
    ctx.save();

    /* Denied is drawn in NORMAL compositing: 'screen' blending washes red
       into pale pink against a bright sky, which made the warning invisible
       exactly where it matters. */
    var blend = denied ? 'source-over' : 'screen';

    // a soft focus glow, brighter while calling, throbbing when refused
    ctx.globalCompositeOperation = blend;
    var gR = 50 + call * 34 + deny * 14;
    var gA = denied ? 0.20 + deny * 0.16 : 0.27 + call * 0.30;
    var gr = ctx.createRadialGradient(sx, sy, 1, sx, sy, gR);
    gr.addColorStop(0, col.replace(/[\d.]+\)$/, gA + ')'));
    gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(sx, sy, gR, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // a drifting wisp of light with orbiting motes — the flock's attention
    ctx.globalCompositeOperation = blend;
    for (var k = 0; k < 5; k++) {
      var a = G.t * (0.7 + k * 0.13) + k * 1.257;
      var rr = (10 + call * 5) + Math.sin(G.t * 1.7 + k) * 2.4;
      ctx.globalAlpha = (0.30 + call * 0.34 + deny * 0.10) * (0.55 + 0.45 * Math.sin(G.t * 2 + k * 2));
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr * 0.72, 1.7, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 0.62 + call * 0.30 + deny * 0.14;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 3.4 + call * 2.2 + deny * 1.2, 2.5 + call * 1.8 + deny * 0.9, 0, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // the call itself, as expanding rings — always in the ordinary warm
    // white: the denial lives on the pointer and the gauge, not here
    ctx.strokeStyle = global.PAL.mixHex(pal.sun.core, '#ffffff', 0.45);
    for (var i = 0; i < G.callRings.length; i++) {
      var t = G.callRings[i].t;
      ctx.globalAlpha = (1 - t) * 0.55;
      ctx.lineWidth = 2.4 * (1 - t) + 0.6;
      ctx.beginPath(); ctx.arc(sx, sy, 14 + t * 96, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  /* THE HIGH AIR.
     Empty blue would kill the whole idea, so the sky is built as layers with
     their own content and their own speed. The decisive one is the cumulus
     deck: you climb through it and come out ON TOP, and from then on its
     tops roll past underneath — nothing sells height like something close
     passing below you. Above that, thin cirrus barely moves and a contrail
     hangs almost still, so the eye always has three different rates at once. */
  function drawHighAir(ctx, pal) {
    if (G.alt < 0.02) return;
    var a = G.alt;
    var deck = G.deckY - G.cam.y;
    var warm = global.PAL.mixHex(pal.sun.core, '#ffffff', 0.5);
    var deep = global.PAL.mixHex(pal.sky[0], '#0a2d5e', clamp(a * 0.55, 0, 0.5));
    ctx.save();

    // the sky itself deepens and cleans up as the air thins
    ctx.globalAlpha = clamp(a * 0.55, 0, 0.55);
    var sg = ctx.createLinearGradient(0, G.view.y0, 0, G.view.y0 + (G.view.y1 - G.view.y0) * 0.7);
    sg.addColorStop(0, deep);
    sg.addColorStop(1, deep.replace(/[\d.]+\)$/, '0)'));
    ctx.fillStyle = sg;
    ctx.fillRect(G.view.x0, G.view.y0, G.view.x1 - G.view.x0, G.view.y1 - G.view.y0);

    // cirrus: high, thin, and almost stationary
    ctx.globalAlpha = clamp((a - 0.25) * 0.9, 0, 0.5);
    ctx.strokeStyle = warm;
    ctx.lineCap = 'round';
    for (var c = 0; c < 14; c++) {
      var span = G.W * 4;
      var cx0 = ((c * 421 - G.cam.x * 0.03) % span + span) % span - G.W;
      var cy0 = G.view.y0 + ((c * 137) % 400) - G.cam.y * 0.02;
      ctx.lineWidth = 1 + (c % 3);
      ctx.beginPath();
      ctx.moveTo(cx0, cy0);
      ctx.quadraticCurveTo(cx0 + 120, cy0 - 12 - (c % 4) * 5, cx0 + 260 + (c % 5) * 40, cy0 - 4);
      ctx.stroke();
    }

    // a contrail, hanging nearly still — a fixed mark far above everything
    if (a > 0.45) {
      ctx.globalAlpha = clamp((a - 0.45) * 1.2, 0, 0.32);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      var ty0 = G.view.y0 + 60 - G.cam.y * 0.012;
      var tx0 = ((-G.cam.x * 0.012) % (G.W * 3) + G.W * 3) % (G.W * 3) - G.W;
      ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.lineTo(tx0 + G.W * 1.6, ty0 - 26); ctx.stroke();
    }

    // THE DECK. Its tops are the fastest thing on screen once you are above it.
    var above = clamp((deck - (G.H * 0.5)) / (G.H * 0.5), -1, 1);
    ctx.globalAlpha = 1;
    var puffCol = global.PAL.mixHex('#ffffff', pal.haze, 0.28);
    var shadeCol = global.PAL.mixHex(puffCol, pal.sky[2], 0.55);
    var span2 = G.W * 3;
    for (var i = 0; i < 26; i++) {
      var seed = i * 9781;
      var px = ((seed % span2) - G.cam.x * 0.78) % span2;
      px = (px + span2) % span2 - G.W;
      var rw = 90 + (seed % 130);
      var py = deck + ((seed >> 3) % 60) - 30;
      if (px < G.view.x0 - rw * 2 || px > G.view.x1 + rw * 2) continue;
      ctx.globalAlpha = clamp(a * 1.6, 0, 1) * 0.92;
      // shaded underside, lit top — reads as a solid floor of cloud
      ctx.fillStyle = shadeCol;
      ctx.beginPath();
      ctx.ellipse(px, py + 16, rw, rw * 0.34, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = puffCol;
      for (var q = 0; q < 4; q++) {
        var ox = (q - 1.5) * rw * 0.44;
        var rr = rw * (0.36 + ((seed >> (q + 2)) % 20) / 60);
        ctx.beginPath();
        ctx.ellipse(px + ox, py - rr * 0.30, rr, rr * 0.72, 0, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /* A bird on the way down: wings half folded, tumbling slowly, fading. */
  function drawFalling(ctx, pal) {
    for (var i = 0; i < G.falling.length; i++) {
      var f = G.falling[i];
      var sx = f.x - G.cam.x, sy = f.y - G.cam.y;
      if (!onView(sx, 80)) continue;
      ctx.save();
      ctx.globalAlpha = clamp(1 - f.t * 0.10, 0.25, 1);
      global.drawSwallow(ctx, {
        x: sx, y: sy, heading: f.heading, flap: f.flap,
        glide: 0.85, size: f.size, turn: 0, bank: 0,
        body: global.PAL.mixHex(pal.bird, pal.haze, 0.22),
        accent: pal.birdAccent, pale: null,
        farCol: global.PAL.mixHex(pal.bird, pal.haze, 0.5)
      });
      ctx.restore();
    }
  }

  /* Show the accelerator bands, so the control is not a secret. */
  function drawClimbZones(ctx, pal) {
    if (G.state !== 'play' || !G.pointer.has) return;
    var f = G.pointer.y / G.H;
    var col = global.PAL.mixHex(pal.sun.core, '#ffffff', 0.4);
    var bands = [[0, G.H * 0.22, f < 0.22, -1], [G.H * 0.80, G.H * 0.20, f > 0.80, 1]];
    for (var i = 0; i < 2; i++) {
      var y0 = bands[i][0], hh = bands[i][1], on = bands[i][2], dir = bands[i][3];
      var g2 = ctx.createLinearGradient(0, dir < 0 ? y0 : y0 + hh, 0, dir < 0 ? y0 + hh : y0);
      var a = on ? 0.22 : 0.06;
      g2.addColorStop(0, col.replace(/[\d.]+\)$/, a + ')'));
      g2.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
      ctx.save();
      ctx.fillStyle = g2;
      ctx.fillRect(0, y0, G.W, hh);
      // chevrons pointing the way
      ctx.globalAlpha = on ? 0.75 : 0.22;
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (var c = -1; c <= 1; c++) {
        var cx = G.W * 0.5 + c * 46;
        var cy = dir < 0 ? 26 + (on ? Math.sin(G.t * 5) * 3 : 0) : G.H - 26 - (on ? Math.sin(G.t * 5) * 3 : 0);
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy + dir * 6);
        ctx.lineTo(cx, cy - dir * 6);
        ctx.lineTo(cx + 10, cy + dir * 6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawHail(ctx, pal) {
    if (!G.hail.length) return;
    ctx.save();
    ctx.fillStyle = global.PAL.mixHex('#eaf4ff', pal.haze, 0.2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (var i = 0; i < G.hail.length; i++) {
      var h = G.hail[i];
      var sx = h.x - G.cam.x, sy = h.y - G.cam.y;
      if (!onView(sx, 60)) continue;
      ctx.save();
      ctx.translate(sx, sy); ctx.rotate(h.a);
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -h.r); ctx.lineTo(h.r * 0.85, 0);
      ctx.lineTo(0, h.r); ctx.lineTo(-h.r * 0.85, 0);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.5; ctx.stroke();
      ctx.restore();
      // a short motion streak so it reads as falling hard
      ctx.globalAlpha = 0.22;
      ctx.beginPath(); ctx.moveTo(sx, sy - h.r); ctx.lineTo(sx, sy - h.r - 16); ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles(ctx, pal) {
    for (var i = 0; i < G.parts.length; i++) {
      var p = G.parts[i];
      var sx = p.x - G.cam.x, sy = p.y - G.cam.y;
      var a = clamp(p.life / p.max, 0, 1);
      if (p.kind === 'z' || p.kind === 'zf') {
        // electric: additive, white-blue, and gone in a blink
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        if (p.kind === 'zf') {
          var fg = ctx.createRadialGradient(sx, sy, 1, sx, sy, p.r);
          fg.addColorStop(0, 'rgba(224,240,255,' + (0.85 * a) + ')');
          fg.addColorStop(1, 'rgba(150,190,255,0)');
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(sx, sy, p.r, 0, TAU); ctx.fill();
        } else {
          // a spark is a tiny jagged streak along its own flight
          var vl = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
          var ux2 = p.vx / vl, uy2 = p.vy / vl;
          var L2 = p.r * (1.2 + a);
          var mx2 = sx - ux2 * L2 * 0.5 + uy2 * rnd(-2, 2);
          var my2 = sy - uy2 * L2 * 0.5 - ux2 * rnd(-2, 2);
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(158,200,255,' + (0.6 * a) + ')';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(sx - ux2 * L2, sy - uy2 * L2);
          ctx.lineTo(mx2, my2);
          ctx.lineTo(sx, sy);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(240,248,255,' + (0.95 * a) + ')';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      ctx.save();
      ctx.globalAlpha = a * (p.kind === 'd' ? 0.35 : 0.8);
      ctx.translate(sx, sy); ctx.rotate(p.a);
      ctx.fillStyle = p.kind === 'd' ? pal.ambient : (p.col || pal.bird);
      if (p.kind === 'f') {
        ctx.beginPath();
        ctx.moveTo(-p.r * 1.6, 0);
        ctx.quadraticCurveTo(0, -p.r * 0.8, p.r * 1.6, 0);
        ctx.quadraticCurveTo(0, p.r * 0.8, -p.r * 1.6, 0);
        ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(0, 0, p.r, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawRipples(ctx) {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    for (var i = 0; i < G.ripples.length; i++) {
      var r = G.ripples[i];
      ctx.globalAlpha = r.life * 0.35;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(r.x - G.cam.x, r.y - G.cam.y, r.r, r.r * 0.28, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWeather(ctx, pal) {
    var w = G.wth;
    // floating pollen / motes on warm days
    if (w.rain < 0.3) {
      ctx.save();
      for (var m = 0; m < G.motes.length; m++) {
        var mo = G.motes[m];
        var x = ((mo.x - G.cam.x * (0.2 + mo.d * 0.7) + Math.sin(G.t * 0.4 + mo.ph) * 26) % (G.W + 80) + G.W + 80) % (G.W + 80) - 40;
        var y = (mo.y + Math.sin(G.t * mo.sp * 0.08 + mo.ph) * 22 - G.cam.y * 0.3);
        ctx.globalAlpha = 0.10 + 0.22 * mo.d * clamp(pal.sun.power, 0.2, 1);
        ctx.fillStyle = global.PAL.mixHex(pal.sun.core, '#ffffff', 0.3);
        ctx.beginPath(); ctx.arc(x, y, mo.r, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    // wind streaks
    if (w.wind > 0.45) {
      ctx.save();
      ctx.strokeStyle = global.PAL.mixHex(pal.haze, '#ffffff', 0.4);
      ctx.lineCap = 'round';
      for (var g = 0; g < 22; g++) {
        var ph = G.t * (120 + g * 7) * (w.wind);
        var gx = ((g * 137 - ph) % (G.W + 300) + G.W + 300) % (G.W + 300) - 150;
        var gy = (g * 91) % G.H;
        var len = 40 + (w.wind * 90) + (g % 5) * 12;
        ctx.globalAlpha = 0.05 + 0.10 * w.gust;
        ctx.lineWidth = 1 + (g % 3) * 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + len * 0.5, gy - 6, gx + len, gy);
        ctx.stroke();
      }
      ctx.restore();
    }
    // rain
    if (w.rain > 0.02) {
      ctx.save();
      ctx.strokeStyle = global.PAL.mixHex(pal.haze, '#dff2ff', 0.65);
      ctx.lineWidth = 1.1;
      var slant = G.wind.x * 0.02 - 0.25;
      for (var i = 0; i < G.rain.length; i++) {
        var d = G.rain[i];
        var speed = 900 * d.s * w.rain;
        d.y += speed * 0.016;
        d.x += slant * speed * 0.016;
        if (d.y > G.H) { d.y = -20; d.x = Math.random() * (G.W + 200) - 100; }
        if (d.x < -120) d.x += G.W + 200;
        ctx.globalAlpha = 0.10 + 0.30 * w.rain * d.s * 0.5;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + slant * d.l * 2.2, d.y + d.l * d.s);
        ctx.stroke();
      }
      ctx.restore();
      // veil
      ctx.save();
      ctx.globalAlpha = w.fog * 0.5;
      ctx.fillStyle = pal.haze;
      ctx.fillRect(0, 0, G.W, G.H);
      ctx.restore();
    }
  }

  /* The lowering cloud base. It is drawn after the foreground so it reads as
     air the bird is genuinely under, and its underside is lumpy, not a line. */
  function drawCeiling(ctx, pal) {
    var y = G.ceiling - G.cam.y * 0.35;
    if (G.ceiling <= 0 || y < -140) return;
    var col = global.PAL.mixHex(pal.haze, pal.sky[0], 0.45);
    var g = ctx.createLinearGradient(0, y - G.H * 0.45, 0, y + 26);
    g.addColorStop(0, col.replace(/[\d.]+\)$/, '0.96)'));
    g.addColorStop(0.72, col.replace(/[\d.]+\)$/, '0.82)'));
    g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    ctx.save();
    ctx.fillStyle = g;
    var L = G.view.x0 - 60, R = G.view.x1 + 60;
    ctx.beginPath();
    ctx.moveTo(L, G.view.y0 - G.H);
    ctx.lineTo(R, G.view.y0 - G.H);
    var step = 46;
    for (var x = R; x >= L; x -= step) {
      var wx = x + G.cam.x * 0.55;
      var lump = Math.sin(wx * 0.0067) * 16 + Math.sin(wx * 0.0031 + 1.4) * 24 + Math.sin(wx * 0.017) * 7;
      ctx.lineTo(x, y + lump);
    }
    ctx.closePath();
    ctx.fill();
    // a soft lit edge along the underside
    ctx.globalAlpha = 0.30;
    ctx.strokeStyle = global.PAL.mixHex(pal.sun.core, col, 0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x2 = L, first = true; x2 <= R; x2 += step) {
      var wx2 = x2 + G.cam.x * 0.55;
      var l2 = Math.sin(wx2 * 0.0067) * 16 + Math.sin(wx2 * 0.0031 + 1.4) * 24 + Math.sin(wx2 * 0.017) * 7;
      if (first) { ctx.moveTo(x2, y + l2); first = false; } else ctx.lineTo(x2, y + l2);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawBolts(ctx) {
    for (var i = 0; i < G.bolts.length; i++) {
      var b = G.bolts[i];
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = clamp(b.life, 0, 1);
      ctx.strokeStyle = '#e8f0ff';
      ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(b.pts[0].x, b.pts[0].y);
      for (var p = 1; p < b.pts.length; p++) ctx.lineTo(b.pts[p].x, b.pts[p].y);
      ctx.stroke();
      ctx.lineWidth = 7; ctx.globalAlpha *= 0.25;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawGrade(ctx, pal) {
    ctx.save();
    ctx.fillStyle = pal.grade;
    ctx.fillRect(0, 0, G.W, G.H);
    // being hit reads instantly: a red rim closing in from the edges
    if (G.hurtFlash > 0.01) {
      var hv = ctx.createRadialGradient(G.W * 0.5, G.H * 0.5, Math.min(G.W, G.H) * 0.18,
        G.W * 0.5, G.H * 0.5, Math.max(G.W, G.H) * 0.66);
      hv.addColorStop(0, 'rgba(255,60,50,0)');
      hv.addColorStop(1, 'rgba(255,54,44,' + (0.55 * G.hurtFlash) + ')');
      ctx.fillStyle = hv;
      ctx.fillRect(0, 0, G.W, G.H);
      G.hurtFlash = Math.max(0, G.hurtFlash - 0.035);
    }
    // starving reads too: a slow red pulse around the frame
    if (G.state === 'play' && G.energy / G.energyMax < 0.28 && G.deathT <= 0) {
      var pulse = 0.16 + 0.16 * Math.sin(G.t * 5);
      var lv = ctx.createRadialGradient(G.W * 0.5, G.H * 0.5, Math.min(G.W, G.H) * 0.30,
        G.W * 0.5, G.H * 0.5, Math.max(G.W, G.H) * 0.72);
      lv.addColorStop(0, 'rgba(255,70,60,0)');
      lv.addColorStop(1, 'rgba(255,70,60,' + pulse + ')');
      ctx.fillStyle = lv;
      ctx.fillRect(0, 0, G.W, G.H);
    }
    var v = ctx.createRadialGradient(G.W * 0.5, G.H * 0.48, Math.min(G.W, G.H) * 0.32, G.W * 0.5, G.H * 0.5, Math.max(G.W, G.H) * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(8,6,16,0.42)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, G.W, G.H);
    ctx.restore();
  }

  /* ---------- HUD ---------- */
  var FONT = '"Avenir Next", "Segoe UI", "Helvetica Neue", system-ui, sans-serif';

  function setFont(ctx, size, weight, spacing) {
    ctx.font = (weight || 500) + ' ' + size + 'px ' + FONT;
    try { ctx.letterSpacing = (spacing || 0) + 'px'; } catch (e) {}
  }

  function drawPops(ctx, pal) {
    for (var i = 0; i < G.pops.length; i++) {
      var p = G.pops[i];
      var a = clamp(p.life / p.max, 0, 1);
      var s = G.worldToScreen(p.x, p.y);
      if (s.x < -80 || s.x > G.W + 80) continue;
      ctx.save();
      ctx.globalAlpha = a;
      setFont(ctx, p.big ? 22 : 15, 600, 1);
      ctx.textAlign = 'center';
      ctx.fillStyle = p.col || global.PAL.mixHex(pal.sun.core, '#ffffff', 0.35);
      ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 6;
      ctx.fillText(p.text, s.x, s.y);
      ctx.restore();
    }
  }

  /* Caption and framing for a full-scene moment. */
  function drawCine(ctx, pal) {
    if (!G.cine) return;
    var e = G.cine.env || 0;
    if (e <= 0.01) return;
    ctx.save();
    // widescreen bars and a warm push in the grade
    var bar = G.H * 0.055 * e;
    ctx.fillStyle = 'rgba(6,5,12,0.72)';
    ctx.fillRect(0, 0, G.W, bar);
    ctx.fillRect(0, G.H - bar, G.W, bar);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = global.PAL.mixHex(pal.sun.glow, '#ffffff', 0.3)
      .replace(/[\d.]+\)$/, (0.06 * e) + ')');
    ctx.fillRect(0, 0, G.W, G.H);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }


  function featherGlyph(ctx, x, y, s, col, alpha, rot) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y); ctx.rotate(rot === undefined ? -0.5 : rot);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.62, -s * 0.1, 0, s);
    ctx.quadraticCurveTo(-s * 0.62, -s * 0.1, 0, -s);
    ctx.fill();
    ctx.restore();
  }

  function drawHUD(ctx, pal) {
    var pad = Math.max(16, Math.min(30, G.W * 0.03));
    var ink = '#ffffff';
    var dim = 'rgba(255,255,255,0.62)';
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 8;

    // score
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    setFont(ctx, 11, 600, 3.4);
    ctx.fillStyle = dim;
    ctx.fillText(global.I18N.t('score').toUpperCase(), pad, pad);
    setFont(ctx, Math.min(44, G.W * 0.062), 300, 0.5);
    ctx.fillStyle = ink;
    ctx.fillText(String(Math.round(G.score)), pad, pad + 16);

    // combo
    if (G.combo > 1) {
      setFont(ctx, 14, 600, 1);
      ctx.fillStyle = global.PAL.mixHex(pal.sun.core, '#ffffff', 0.4);
      ctx.fillText('×' + (1 + G.combo * 0.1).toFixed(1), pad, pad + 16 + Math.min(44, G.W * 0.062) + 4);
    }

    // level + weather, top right — kept clear of the pause chip
    var rx = G.W - pad - 46;
    ctx.textAlign = 'right';
    setFont(ctx, 11, 600, 3.4);
    ctx.fillStyle = dim;
    ctx.fillText((global.I18N.t('level') + ' ' + G.level).toUpperCase(), rx, pad);
    setFont(ctx, Math.min(19, G.W * 0.040), 400, 0.6);
    ctx.fillStyle = ink;
    var nm = global.I18N.t(global.PAL.STAGES[G.plan.stage].nameKey);
    ctx.fillText(nm, rx, pad + 16);
    setFont(ctx, 12, 500, 1.6);
    ctx.fillStyle = dim;
    ctx.fillText(global.I18N.t((G.wth && G.wth.nameKey) || 'wClear'), rx, pad + 40);

    // quota bar (top right, under)
    var bw = Math.min(160, G.W * 0.34), bh = 3;
    var bx = rx - bw, by = pad + 62;
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = global.PAL.mixHex(pal.sun.core, '#ffffff', 0.3);
    ctx.fillRect(bx, by, bw * clamp(G.eaten / G.quota, 0, 1), bh);

    ctx.shadowBlur = 6;

    // energy arc + flock count, bottom left

    var ex = pad, ey = G.H - pad - 42;
    var ew = Math.min(240, G.W * 0.34), eh = 12;
    var eFrac = clamp(G.energy / G.energyMax, 0, 1);
    var lowE = eFrac < 0.30;
    ctx.shadowBlur = 0;
    ctx.save();
    setFont(ctx, 10, 600, 2.8);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = lowE ? 'rgba(255,150,140,0.95)' : dim;
    ctx.fillText(global.I18N.t('energy').toUpperCase(), ex, ey - 6);
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.fillRect(ex - 1, ey - 1, ew + 2, eh + 2);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(ex, ey, ew, eh);
    var pulse = lowE ? 0.72 + 0.28 * Math.sin(G.t * 7) : 1;
    ctx.globalAlpha = pulse;
    var sgh = G.surge || 0;
    ctx.fillStyle = lowE
      ? 'rgba(255,96,84,0.98)'
      : sgh > 0.03
        ? global.PAL.mixHex(pal.sun.core, '#ffffff', 0.2 + sgh * 0.55)
        : global.PAL.mixHex(pal.sun.core, '#ffffff', 0.2);
    ctx.fillRect(ex, ey, ew * eFrac, eh);
    ctx.globalAlpha = 1;
    // surge state lives on the gauge: racing stripes and a throbbing halo
    // while active, all of it stopping dead the moment the surge cuts out
    if (sgh > 0.03) {
      var throb = 0.5 + 0.5 * Math.sin(G.t * 10);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = (0.30 + 0.62 * throb) * sgh;
      ctx.fillStyle = '#fff3d0';
      var swell = 2 + throb * 4 * sgh;
      ctx.fillRect(ex - 1, ey - swell * 0.5, ew * eFrac + 2, eh + swell);
      ctx.restore();
      ctx.save();
      ctx.beginPath(); ctx.rect(ex, ey, ew * eFrac, eh); ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      var stride = 26;
      var off = (G.t * 340) % stride;
      for (var sx2 = ex - stride + off; sx2 < ex + ew; sx2 += stride) {
        var lg2 = ctx.createLinearGradient(sx2, 0, sx2 + 16, 0);
        lg2.addColorStop(0, 'rgba(255,255,255,0)');
        lg2.addColorStop(0.5, 'rgba(255,250,228,' + (0.9 * sgh) + ')');
        lg2.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = lg2;
        // slanted, so the motion reads as flow, not a scanline
        ctx.beginPath();
        ctx.moveTo(sx2, ey + eh); ctx.lineTo(sx2 + 7, ey);
        ctx.lineTo(sx2 + 16, ey); ctx.lineTo(sx2 + 9, ey + eh);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      ctx.save();
      ctx.shadowColor = 'rgba(255,206,120,' + sgh + ')';
      ctx.shadowBlur = 12 + throb * 22 * sgh;
      ctx.strokeStyle = 'rgba(255,240,200,' + ((0.5 + throb * 0.5) * sgh) + ')';
      ctx.lineWidth = 2 + throb * 1.6;
      ctx.strokeRect(ex - 2, ey - 2 - swell * 0.5, ew + 4, eh + 4 + swell);
      ctx.restore();
    }
    /* Surge refused: the gauge itself throbs red under the held button, so
       the eye lands exactly on the reason the burst is not coming. */
    if (G.surgeDenied) {
      var dp = 0.5 + 0.5 * Math.sin(G.t * 9);
      ctx.save();
      ctx.shadowColor = 'rgba(255,80,64,' + (0.5 + 0.5 * dp) + ')';
      ctx.shadowBlur = 12 + dp * 22;
      ctx.strokeStyle = 'rgba(255,96,80,' + (0.5 + 0.5 * dp) + ')';
      ctx.lineWidth = 2 + dp * 1.6;
      ctx.strokeRect(ex - 2, ey - 2, ew + 4, eh + 4);
      ctx.restore();
    }
    // a marked danger line, so the threshold is a place, not a feeling
    ctx.fillStyle = G.surgeDenied
      ? 'rgba(255,120,104,' + (0.7 + 0.3 * Math.sin(G.t * 9)) + ')'
      : 'rgba(255,255,255,0.55)';
    ctx.fillRect(ex + ew * 0.30, ey - 2, 1.5, eh + 4);
    ctx.strokeStyle = lowE ? 'rgba(255,150,140,0.9)' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ex - 0.5, ey - 0.5, ew + 1, eh + 1);
    ctx.restore();

    // flock counter with a swallow glyph
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.shadowBlur = 6;
    var fy = G.H - pad - 62;
    ctx.save();
    ctx.translate(pad + 8, fy - 6);
    ctx.scale(0.5, 0.5);
    global.drawSwallow(ctx, {
      x: 0, y: 0, heading: -0.25, flap: G.t * 6, glide: 0.4, size: 16, turn: 0,
      body: ink, accent: null, pale: null, farCol: 'rgba(255,255,255,0.5)'
    });
    ctx.restore();
    // The flock count IS the health bar: every one of these is a life.
    var n = G.flock.count();
    var peril = n <= 4;
    setFont(ctx, peril ? 22 : 19, 600, 1);
    ctx.fillStyle = peril
      ? 'rgba(255,' + Math.round(120 + 60 * Math.sin(G.t * 8)) + ',110,1)'
      : ink;
    ctx.fillText(String(n), pad + 24, fy + 2);
    // every bird raises the multiplier
    var mult = 1 + n * 0.09;
    var nw = ctx.measureText(String(n)).width + 4;
    setFont(ctx, 13, 600, 0.5);
    ctx.fillStyle = n > 0
      ? global.PAL.mixHex(pal.sun.core, '#ffffff', 0.35)
      : 'rgba(255,255,255,0.45)';
    ctx.fillText('×' + mult.toFixed(2), pad + 24 + nw + 12, fy);

    if (G.formationT > 0) G.formationT -= 1 / 60;

    ctx.restore();
  }

  function drawBanner(ctx, pal) {
    if (G.hint) {
      var ha = clamp(G.hint.life, 0, 1) * clamp((5.5 - G.hint.life) * 3, 0, 1);
      ctx.save();
      ctx.globalAlpha = ha * 0.9;
      ctx.textAlign = 'center';
      setFont(ctx, Math.min(15, G.W * 0.032), 400, 0.8);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 10;
      wrapText(ctx, G.hint.text, G.W / 2, G.H * 0.80, G.W * 0.8, 20);
      ctx.restore();
    }
    if (!G.banner) return;
    var b = G.banner;
    var t = 1 - b.life / b.max;
    var a = clamp(b.life * 1.6, 0, 1) * clamp(t * 6, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    var y = G.H * 0.30 - (1 - clamp(t * 4, 0, 1)) * 18;
    setFont(ctx, Math.min(46, G.W * 0.072), 200, Math.min(10, G.W * 0.012));
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 16;
    ctx.fillText(b.main, G.W / 2, y);
    if (b.sub) {
      setFont(ctx, Math.min(16, G.W * 0.028), 400, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(b.sub.toUpperCase(), G.W / 2, y + 30);
    }
    if (b.bonus) {
      setFont(ctx, Math.min(15, G.W * 0.026), 600, 1);
      ctx.fillStyle = global.PAL.mixHex(pal.sun.core, '#ffffff', 0.4);
      ctx.fillText('+' + b.bonus, G.W / 2, y + 56);
    }
    ctx.restore();
  }

  function wrapText(ctx, text, x, y, maxW, lh) {
    var words = String(text).split(' ');
    var line = '', lines = [];
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = words[i]; }
      else line = test;
    }
    if (line) lines.push(line);
    for (var l = 0; l < lines.length; l++) ctx.fillText(lines[l], x, y + l * lh);
  }

  global.GAME = G;
})(window);
