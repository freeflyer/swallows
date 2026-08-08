/* HIRUNDO — swallow flight model and collective behaviour.

   Grounded in the field literature rather than invented:

   · Birds track a fixed number of nearest neighbours (~7) — a topological
     rule, not a metric radius. That is why a real flock is not torn apart
     by an attack.
   · Flight is flap-glide: dive to trade height for speed, flap to climb,
     and turn rate falls away with airspeed.
   · Collective escape has named, distinct shapes (Hemelrijk & Zanardi):
     the AGITATION WAVE — dark bands pulsing through the flock away from the
     predator, produced by birds banking to show more wing; FLASH EXPANSION —
     a radial burst, seen when the predator comes in fast; the VACUOLE — a
     hole opening around the attacker; the SPLIT; the COLLECTIVE TURN.
     Wave events dominate at medium attack speed, flash expansion at high.
   · Swallows gather before roosting into a dense cloud that swirls like a
     living tornado, circling lower and lower before pouring down — the
     FUNNEL here.
   · They circle to climb in thermals — the VORTEX here.
*/
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function angDiff(a, b) {
    var d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }

  /* ---------------- vector swallow ---------------- */
  function drawSwallow(ctx, o) {
    var s = o.size, flap = o.flap, glide = o.glide;
    var bank = o.bank || 0;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.heading);
    if (o.mirror) ctx.scale(1, -1);
    var body = o.body, accent = o.accent, pale = o.pale;

    var flapA = Math.sin(flap);
    var open = 0.45 + 0.55 * (1 - glide);
    var sweep = 0.55 + glide * 0.42;
    var wingUp = flapA * open;

    // A banking bird shows the broad side of its wings — this is exactly what
    // makes the dark bands of an agitation wave visible from the ground.
    var spanBoost = 1 + bank * 0.55;

    drawWing(ctx, s, wingUp * 0.86 - 0.05, sweep, o.farCol, 0.82, spanBoost);

    var spread = (0.16 + 0.30 * (1 - glide) + Math.abs(o.turn) * 1.1) * (o.perched ? 0.35 : 1);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-s * 0.26, -s * 0.05);
    ctx.quadraticCurveTo(-s * 0.72, -s * 0.06, -s * (1.02 + spread * 0.35), -s * (0.10 + spread));
    ctx.lineTo(-s * (0.86 + spread * 0.2), -s * (0.06 + spread * 0.55));
    ctx.quadraticCurveTo(-s * 0.62, -s * 0.02, -s * 0.52, 0);
    ctx.quadraticCurveTo(-s * 0.62, s * 0.02, -s * (0.86 + spread * 0.2), s * (0.06 + spread * 0.55));
    ctx.lineTo(-s * (1.02 + spread * 0.35), s * (0.10 + spread));
    ctx.quadraticCurveTo(-s * 0.72, s * 0.06, -s * 0.26, s * 0.05);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(s * 0.56, 0);
    ctx.quadraticCurveTo(s * 0.30, -s * 0.20, -s * 0.10, -s * 0.15);
    ctx.quadraticCurveTo(-s * 0.42, -s * 0.09, -s * 0.52, 0);
    ctx.quadraticCurveTo(-s * 0.42, s * 0.10, -s * 0.10, s * 0.17);
    ctx.quadraticCurveTo(s * 0.30, s * 0.21, s * 0.56, 0);
    ctx.closePath();
    ctx.fill();

    if (pale && bank < 0.4) {
      ctx.fillStyle = pale;
      ctx.globalAlpha = 0.85 * (1 - bank * 2.5);
      ctx.beginPath();
      ctx.moveTo(s * 0.34, s * 0.06);
      ctx.quadraticCurveTo(s * 0.05, s * 0.20, -s * 0.24, s * 0.12);
      ctx.quadraticCurveTo(s * 0.02, s * 0.10, s * 0.34, s * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(s * 0.46, -s * 0.03, s * 0.17, s * 0.145, -0.2, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.60, -s * 0.02);
    ctx.lineTo(s * 0.74, s * 0.015);
    ctx.lineTo(s * 0.60, s * 0.06);
    ctx.closePath();
    ctx.fill();
    if (accent) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(s * 0.50, s * 0.06, s * 0.11, s * 0.075, -0.15, 0, TAU);
      ctx.fill();
    }

    drawWing(ctx, s, wingUp, sweep, body, 1, spanBoost);
    ctx.restore();
  }

  function drawWing(ctx, s, up, sweep, col, alpha, spanBoost) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = col;
    ctx.translate(s * 0.08, 0);
    ctx.rotate(-up * 1.15);
    var L = s * 1.42 * (spanBoost || 1);
    var back = sweep;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-L * 0.10 * back, -L * 0.52, -L * 0.52 * back, -L * 0.98);
    ctx.quadraticCurveTo(-L * 0.60 * back, -L * 0.98, -L * 0.66 * back, -L * 0.90);
    ctx.quadraticCurveTo(-L * 0.44 * back, -L * 0.40, -L * 0.30, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ---------------- a single bird ---------------- */
  function Bird(x, y, opts) {
    opts = opts || {};
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.heading = 0;
    this.speed = opts.speed || 240;
    this.flap = Math.random() * TAU;
    this.flapRate = 12 + Math.random() * 3;
    this.glide = 0;
    this.turn = 0;
    this.size = opts.size || 15;
    this.wander = Math.random() * TAU;
    this.mode = 'fly';
    this.energy = 1;
    this.jitter = 0.6 + Math.random() * 0.8;
    this.slot = Math.random();
    this.rank = 0;
    this.bank = 0;
    this.waveHit = -1;
    this.orbA = Math.random() * TAU;
    this.orbR = 0.4 + Math.random() * 0.6;
    this.orbW = 0.7 + Math.random() * 0.7;
    this.scatter = 0;
    this.hurtT = 0;
    this.alive = true;
  }

  Bird.prototype.steerTo = function (dx, dy, dt, cfg) {
    var want = Math.atan2(dy, dx);
    var d = angDiff(this.heading, want);
    var rate = cfg.turnRate * (0.35 + 0.65 * clamp(this.speed / cfg.cruise, 0, 1.6));
    var step = clamp(d, -rate * dt, rate * dt);
    this.heading += step;
    this.turn = this.turn * 0.86 + (step / Math.max(dt, 0.0001)) / rate * 0.14;
    return d;
  };

  Bird.prototype.physics = function (dt, cfg, wind) {
    var sin = Math.sin(this.heading);
    var acc = sin * cfg.dive - cfg.drag * this.speed;
    var need = clamp((cfg.cruise - this.speed) / cfg.cruise, 0, 1) + clamp(-sin, 0, 1) * 0.7;
    this.glide += ((need < 0.12 ? 1 : 0) - this.glide) * Math.min(1, dt * 5);
    acc += cfg.thrust * need;
    this.speed = clamp(this.speed + acc * dt, cfg.min, cfg.max);
    this.flapRate = 9 + need * 12 + (1 - this.glide) * 3;
    this.flap += this.flapRate * dt * TAU * 0.16;
    this.vx = Math.cos(this.heading) * this.speed + (wind ? wind.x : 0);
    this.vy = Math.sin(this.heading) * this.speed + (wind ? wind.y : 0);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
  };

  /* ---------------- the flock ---------------- */

  /* Shapes the player can hold. Escape shapes are reflexive and take over
     on their own, then hand control back. */
  var FORMATIONS = ['forage', 'line', 'ball', 'wheel'];

  function Flock() {
    this.birds = [];
    this.k = 7;
    this.scale = 1;
    this.cfg = { cruise: 300, min: 120, max: 640, dive: 400, drag: 0.52, thrust: 320, turnRate: 5.2 };

    this.mode = 'forage';          // what the player has chosen
    this.unlocked = ['forage'];
    this.active = 'forage';        // what is actually being flown right now
    this.overrideT = 0;
    this.wave = null;              // {x, y, t, speed, dir}
    this.trail = [];               // intent trail, for the line/skein
    this.trailLen = 0;
    this.centre = { x: 0, y: 0 };
    this.wheelPhase = 0;
    this.lagFix = 0;      // measured lag compensation, see update()
    this.spin = 1;
    this.funnel = null;            // {x, y, t}
    this.vortex = null;            // {x, top, bot}
    this.splitSide = 0;
    this._nbD = new Float32Array(16);
    this._nbB = new Array(16);
    this.lastEvent = null;         // name of the last escape shape, for the HUD
    this.eventT = 0;
  }

  Flock.prototype.unlock = function (name) {
    if (this.unlocked.indexOf(name) < 0) this.unlocked.push(name);
  };

  Flock.prototype.cycle = function () {
    var list = this.unlocked.filter(function (m) { return FORMATIONS.indexOf(m) >= 0; });
    if (list.length < 2) return this.mode;
    var i = list.indexOf(this.mode);
    this.mode = list[(i + 1) % list.length];
    return this.mode;
  };

  Flock.prototype.add = function (x, y, heading) {
    var b = new Bird(x, y, { size: 12 + Math.random() * 4 });
    b.heading = heading || 0;
    b.speed = 200 + Math.random() * 60;
    b.rank = this.birds.length;
    this.birds.push(b);
    this.reRank();
    return b;
  };

  Flock.prototype.reRank = function () {
    for (var i = 0; i < this.birds.length; i++) this.birds[i].rank = i;
  };

  Flock.prototype.count = function () {
    var n = 0;
    for (var i = 0; i < this.birds.length; i++) if (this.birds[i].mode === 'fly') n++;
    return n;
  };

  /* --- reflexive escape shapes ------------------------------------------ */

  /* Flash expansion: a fast attack makes the flock burst radially outwards. */
  Flock.prototype.flash = function (x, y, power) {
    this.active = 'flash';
    this.overrideT = Math.max(this.overrideT, 1.1);
    this.threat = { x: x, y: y };
    this.lastEvent = 'flash'; this.eventT = 1.6;
    for (var i = 0; i < this.birds.length; i++) {
      var b = this.birds[i];
      var dx = b.x - x, dy = b.y - y;
      var d = Math.sqrt(dx * dx + dy * dy) + 0.001;
      if (d < 420 * this.scale) {
        b.scatter = Math.max(b.scatter, power * (1 - d / (420 * this.scale)));
        b.bank = Math.min(1, b.bank + 0.7);
      }
    }
  };

  /* Agitation wave: a band of banking birds travels outwards from the
     attack point, faster than any bird actually moves. */
  Flock.prototype.agitate = function (x, y) {
    this.active = 'wave';
    this.overrideT = Math.max(this.overrideT, 1.5);
    this.threat = { x: x, y: y };
    // Slow enough to actually see crossing the flock. A literal field speed
    // would sweep a 300 px flock in under a fifth of a second — invisible.
    // Real waves also arrive as a train of pulses, not one.
    this.wave = { x: x, y: y, t: 0, speed: 240 * this.scale, pulses: 3, gap: 150 * this.scale };
    this.lastEvent = 'wave'; this.eventT = 1.8;
    for (var i = 0; i < this.birds.length; i++) this.birds[i].waveHit = -1;
  };

  /* Vacuole: the flock opens a hole around the predator but holds together. */
  Flock.prototype.vacuole = function (x, y) {
    this.active = 'vacuole';
    this.overrideT = Math.max(this.overrideT, 1.4);
    this.threat = { x: x, y: y };
    this.lastEvent = 'vacuole'; this.eventT = 1.6;
  };

  /* Split: the flock divides into two lobes, then merges again. */
  Flock.prototype.split = function () {
    this.active = 'split';
    this.overrideT = Math.max(this.overrideT, 2.2);
    this.splitSide = 0;
    this.lastEvent = 'split'; this.eventT = 2.2;
    for (var i = 0; i < this.birds.length; i++) this.birds[i].side = (i % 2) ? 1 : -1;
  };

  Flock.prototype.startVortex = function (x, top, bot) {
    this.vortex = { x: x, top: top, bot: bot };
    this.active = 'vortex';
    this.overrideT = Math.max(this.overrideT, 0.45);
    if (this.lastEvent !== 'vortex') { this.lastEvent = 'vortex'; this.eventT = 1.6; }
  };

  Flock.prototype.startFunnel = function (x, y, secs) {
    this.funnel = { x: x, y: y, t: 0 };
    this.active = 'funnel';
    this.overrideT = Math.max(this.overrideT, secs || 4);
    this.lastEvent = 'funnel'; this.eventT = 2.4;
  };

  Flock.prototype.scatter = function (x, y, power) {
    for (var i = 0; i < this.birds.length; i++) {
      var b = this.birds[i];
      var dx = b.x - x, dy = b.y - y;
      var d2 = dx * dx + dy * dy;
      var R = 320 * this.scale;
      if (d2 < R * R) b.scatter = Math.max(b.scatter, power * (1 - Math.sqrt(d2) / R));
    }
  };

  /* --- where each bird wants to be, per shape --------------------------- */

  Flock.prototype.goalFor = function (b, i, n, leader, dt) {
    var sc = this.scale;
    var shape = this.active;
    var lh = leader.heading;

    switch (shape) {
      case 'line': {
        // a snaking skein along the intent's trail, half of it ranging ahead
        var gap = clamp(900 / Math.max(8, n), 15, 34) * sc;
        var want = (b.rank - n * 0.45) * gap;
        var p = this.sampleTrail(want);
        // a real skein is ragged, birds staggered either side of the track
        var lateral = ((b.rank % 3) - 1) * 15 * sc + Math.sin(b.rank * 1.7) * 6 * sc;
        return {
          x: p.x - Math.sin(lh) * lateral,
          y: p.y + Math.cos(lh) * lateral,
          w: 2.3, coh: 0.35, ali: 1.1, sep: 0.75
        };
      }
      case 'ball': {
        var R = (34 + Math.sqrt(n) * 9) * sc;
        var a = b.orbA + this.wheelPhase * 0.6 * b.orbW;
        return {
          x: this.centre.x + Math.cos(a) * R * b.orbR,
          y: this.centre.y + Math.sin(a) * R * b.orbR * 0.8,
          w: 2.6, coh: 1.5, ali: 0.9, sep: 1.5
        };
      }
      case 'wheel': {
        // a murmuration: everyone orbits a drifting centre, the ring
        // stretching and compressing as it goes
        var breathe = 1 + Math.sin(this.wheelPhase * 0.7 + b.orbA) * 0.35;
        var Rw = (70 + Math.sqrt(n) * 11) * sc * b.orbR * breathe;
        var aw = b.orbA + this.wheelPhase * b.orbW * this.spin;
        return {
          x: this.centre.x + Math.cos(aw) * Rw * 1.45,
          y: this.centre.y + Math.sin(aw) * Rw * 0.66,
          w: 2.4, coh: 0.7, ali: 0.8, sep: 1.1
        };
      }
      case 'vortex': {
        var v = this.vortex;
        var h = clamp((b.y - v.top) / Math.max(40, v.bot - v.top), 0, 1);
        var Rv = (26 + h * 74) * sc * b.orbR;
        var av = b.orbA + this.wheelPhase * 1.5 * b.orbW;
        return {
          x: v.x + Math.cos(av) * Rv,
          y: b.y - 60 * sc,              // always climbing
          w: 2.2, coh: 0.8, ali: 0.7, sep: 1.2
        };
      }
      case 'funnel': {
        // the pre-roost tornado: circling, tightening, sinking
        var f = this.funnel;
        var prog = clamp(f.t / 4.2, 0, 1);
        var Rf = (200 - 165 * prog) * sc * (0.5 + b.orbR * 0.7);
        var af = b.orbA + this.wheelPhase * (1.4 + prog * 2.4) * b.orbW;
        return {
          x: f.x + Math.cos(af) * Rf * 1.15,
          y: f.y - (170 * sc) * (1 - prog) + Math.sin(af) * Rf * 0.42,
          w: 2.8, coh: 1.2, ali: 0.7, sep: 1.0
        };
      }
      case 'flash': {
        var dxf = b.x - this.threat.x, dyf = b.y - this.threat.y;
        var df = Math.sqrt(dxf * dxf + dyf * dyf) + 0.001;
        return {
          x: b.x + (dxf / df) * 420 * sc,
          y: b.y + (dyf / df) * 420 * sc,
          w: 3.4, coh: 0.05, ali: 0.2, sep: 2.4
        };
      }
      case 'vacuole': {
        var dxv = b.x - this.threat.x, dyv = b.y - this.threat.y;
        var dv = Math.sqrt(dxv * dxv + dyv * dyv) + 0.001;
        var hole = 165 * sc;
        var gx = this.centre.x, gy = this.centre.y;
        if (dv < hole) { gx = this.threat.x + (dxv / dv) * hole * 1.35; gy = this.threat.y + (dyv / dv) * hole * 1.35; }
        return { x: gx, y: gy, w: 2.5, coh: 1.3, ali: 1.0, sep: 1.4 };
      }
      case 'split': {
        var side = b.side || 1;
        var open = Math.sin(clamp(this.overrideT / 2.2, 0, 1) * Math.PI) * 210 * sc;
        return {
          x: this.centre.x - Math.sin(lh) * side * open,
          y: this.centre.y + Math.cos(lh) * side * open,
          w: 2.4, coh: 1.0, ali: 1.0, sep: 1.2
        };
      }
      case 'wave':
      default: {
        // loose foraging spread around the point of intent — how swallows
        // actually hunt over a field
        var along = (b.slot - 0.5) * 300 * sc;
        var sideF = Math.sin(b.slot * 21.7 + b.rank) * (70 + b.slot * 150) * sc;
        return {
          x: this.centre.x + Math.cos(lh) * along - Math.sin(lh) * sideF,
          y: this.centre.y + Math.sin(lh) * along + Math.cos(lh) * sideF,
          w: 1.5, coh: 0.45, ali: 0.7, sep: 1.0
        };
      }
    }
  };

  Flock.prototype.pushTrail = function (leader) {
    var t = this.trail;
    var last = t.length ? t[t.length - 1] : null;
    if (!last) { t.push({ x: leader.x, y: leader.y, d: 0 }); return; }
    var dx = leader.x - last.x, dy = leader.y - last.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < 9) return;
    t.push({ x: leader.x, y: leader.y, d: last.d + d });
    while (t.length > 2 && t[t.length - 1].d - t[0].d > 3200) t.shift();
  };

  /* Negative `back` means ahead of the head of the trail — extrapolate. */
  Flock.prototype.sampleTrail = function (back) {
    var t = this.trail;
    if (!t.length) return { x: 0, y: 0 };
    var head = t[t.length - 1];
    if (back < 0) {
      var prev = t.length > 1 ? t[t.length - 2] : head;
      var ux = head.x - prev.x, uy = head.y - prev.y;
      var ul = Math.sqrt(ux * ux + uy * uy) || 1;
      return { x: head.x - (ux / ul) * back, y: head.y - (uy / ul) * back };
    }
    var target = head.d - back;
    if (target <= t[0].d) return { x: t[0].x, y: t[0].y };
    for (var i = t.length - 1; i > 0; i--) {
      if (t[i - 1].d <= target) {
        var a = t[i - 1], bb = t[i];
        var f = (target - a.d) / Math.max(0.001, bb.d - a.d);
        return { x: a.x + (bb.x - a.x) * f, y: a.y + (bb.y - a.y) * f };
      }
    }
    return { x: head.x, y: head.y };
  };

  /* --- main update ------------------------------------------------------ */

  Flock.prototype.update = function (dt, leader, world) {
    var birds = this.birds, n = birds.length, cfg = this.cfg, sc = this.scale;
    var swarms = world.swarms || [], threats = world.threats || [], wind = world.wind;
    var city = global.CITY;
    var k = this.k;

    this.pushTrail(leader);
    this.wheelPhase += dt * 1.15;
    if (this.eventT > 0) this.eventT -= dt;

    /* Birds chasing a moving goal settle some distance behind it, and the
       distance depends on speed, flock size and formation — so this measures
       the mean along-track offset and drives it to zero, centring the flock
       on the intent point. */
    var ch = Math.cos(leader.heading), sh2 = Math.sin(leader.heading);
    if (n) {
      var meanAlong = 0;
      for (var q0 = 0; q0 < n; q0++) {
        meanAlong += (birds[q0].x - leader.x) * ch + (birds[q0].y - leader.y) * sh2;
      }
      meanAlong /= n;
      this.lagFix = clamp(this.lagFix - meanAlong * dt * 1.6, -200, 900);
    }
    var cx = leader.x + ch * this.lagFix;
    var cy = leader.y + sh2 * this.lagFix;
    this.centre.x += (cx - this.centre.x) * Math.min(1, dt * 3.2);
    this.centre.y += (cy - this.centre.y) * Math.min(1, dt * 3.2);

    if (this.funnel) this.funnel.t += dt;

    // hand control back to the player's chosen shape when the reflex ends
    if (this.overrideT > 0) {
      this.overrideT -= dt;
      if (this.overrideT <= 0) {
        this.active = this.mode;
        this.wave = null; this.funnel = null; this.vortex = null;
      }
    } else if (this.active !== this.mode) {
      this.active = this.mode;
    }

    // the agitation wave front travels outwards on its own
    if (this.wave) {
      this.wave.t += dt;
      if (this.wave.t > 2.2) this.wave = null;
    }

    for (var i = 0; i < n; i++) {
      var b = birds[i];
      if (b.mode === 'perched') { b.flap += dt * 2; continue; }

      // --- topological neighbourhood: the k nearest, whatever the density ---
      var cnt = 0, worst = Infinity;
      var nbD = this._nbD, nbB = this._nbB;
      for (var j = 0; j < n; j++) {
        if (j === i) continue;
        var o = birds[j];
        if (o.mode !== 'fly') continue;
        var ddx = o.x - b.x, ddy = o.y - b.y;
        var d2 = ddx * ddx + ddy * ddy;
        if (d2 > 700 * 700) continue;
        if (cnt < k) {
          nbD[cnt] = d2; nbB[cnt] = o; cnt++;
          if (cnt === k) { worst = 0; for (var w1 = 0; w1 < k; w1++) if (nbD[w1] > worst) worst = nbD[w1]; }
        } else if (d2 < worst) {
          var wi = 0, wv = -1;
          for (var w2 = 0; w2 < k; w2++) if (nbD[w2] > wv) { wv = nbD[w2]; wi = w2; }
          nbD[wi] = d2; nbB[wi] = o;
          worst = 0; for (var w3 = 0; w3 < k; w3++) if (nbD[w3] > worst) worst = nbD[w3];
        }
      }

      var g = this.goalFor(b, i, n, leader, dt);

      /* The call: the flock abandons its spread and packs in on the cursor. */
      var callAmt = world.call || 0;
      if (callAmt > 0.01) {
        var tight = 26 + Math.sqrt(n) * 7;
        var ca = b.orbA + this.wheelPhase * 0.9;
        // around the compensated centre, not the raw cursor, or the called
        // flock bunches up behind the mark instead of on it
        var tx2 = this.centre.x + Math.cos(ca) * tight * b.orbR * sc;
        var ty2 = this.centre.y + Math.sin(ca) * tight * b.orbR * 0.8 * sc;
        g.x += (tx2 - g.x) * callAmt * 0.9;
        g.y += (ty2 - g.y) * callAmt * 0.9;
        g.w *= 1 + callAmt * 2.2;
        g.sep *= 1 - callAmt * 0.45;
        g.coh += callAmt * 0.8;
      }

      /* Every shape's goal is clamped to the frame around the intent point:
         a goal anchored to a fixed world position (thermal, roost) would send
         birds off-screen. Clamping here covers all shapes at once. */
      var behind = (world.viewW || 1000) * 0.34;
      var ahead = (world.viewW || 1000) * 0.30;
      if (g.x < leader.x - behind) g.x = leader.x - behind;
      if (g.x > leader.x + ahead) g.x = leader.x + ahead;
      var vBand = (world.viewH || 700) * 0.42;
      if (g.y < leader.y - vBand) g.y = leader.y - vBand;
      if (g.y > leader.y + vBand) g.y = leader.y + vBand;

      /* A direct push on a bird is fought by its own steering back to its
         slot; biasing the goal upward inside a thermal makes the steering
         agree with the lift. */
      var ths = world.thermals;
      if (ths && ths.length) {
        for (var tq = 0; tq < ths.length; tq++) {
          var T = ths[tq];
          var hf = T.w * 0.5;
          if (b.x > T.x - hf && b.x < T.x + hf && b.y < T.bot && b.y > T.top) {
            g.y -= 105 * (T.str || 1) * sc;
            break;
          }
        }
      }

      // never aim a bird into a roof or a cloud base
      var gLim = city.surfaceY(g.x) - 85 * sc;
      if (g.y > gLim) g.y = gLim;
      var gTop = world.ceiling ? world.ceiling + 55 : (world.skyTop !== undefined ? world.skyTop + 80 : -300);
      if (g.y < gTop) g.y = gTop;

      var sepX = 0, sepY = 0, aliX = 0, aliY = 0, cohX = 0, cohY = 0;
      // Personal space has to be smaller than the spacing the shape asks for,
      // or separation simply tears the shape apart.
      var want;
      switch (this.active) {
        case 'line': want = 12; break;
        case 'ball': case 'funnel': case 'vortex': want = 17 + b.size * 0.5; break;
        case 'wheel': want = 20 + b.size * 0.6; break;
        default: want = 30 + b.size * 1.4;
      }
      want *= sc;
      for (var m = 0; m < cnt; m++) {
        var o2 = nbB[m], dd = Math.sqrt(nbD[m]) + 0.001;
        var ux = (o2.x - b.x) / dd, uy = (o2.y - b.y) / dd;
        cohX += ux; cohY += uy;
        aliX += Math.cos(o2.heading); aliY += Math.sin(o2.heading);
        if (dd < want) {
          var push = (want - dd) / want;
          sepX -= ux * push * 3.2; sepY -= uy * push * 3.2;
        }
      }
      if (cnt) { cohX /= cnt; cohY /= cnt; aliX /= cnt; aliY /= cnt; }

      // pull toward this bird's place in the current shape
      var gdx = g.x - b.x, gdy = g.y - b.y;
      var gd = Math.sqrt(gdx * gdx + gdy * gdy) + 0.001;
      var pull = clamp(gd / (240 * sc), 0.25, 2.6);
      var goX = (gdx / gd) * pull * g.w, goY = (gdy / gd) * pull * g.w;

      // --- batch foraging: dart at the nearest midge swarm ---
      var forX = 0, forY = 0;
      if (this.active === 'forage' || this.active === 'wheel') {
        var bestD = 340 * 340 * sc * sc, best = null;
        for (var s = 0; s < swarms.length; s++) {
          var sw = swarms[s];
          var sdx = sw.x - b.x, sdy = sw.y - b.y;
          var sd2 = sdx * sdx + sdy * sdy;
          if (sd2 < bestD) { bestD = sd2; best = sw; }
        }
        if (best) {
          var bd = Math.sqrt(bestD) + 0.001;
          // a mild pull toward food; the call cancels it
          var fw = (this.active === 'forage' ? 0.45 : 0.25) * (1 - (world.call || 0));
          forX = (best.x - b.x) / bd * fw; forY = (best.y - b.y) / bd * fw;
        }
      }

      // --- predators ---
      var flX = 0, flY = 0;
      for (var t2 = 0; t2 < threats.length; t2++) {
        var th = threats[t2];
        var tdx = b.x - th.x, tdy = b.y - th.y;
        var td = Math.sqrt(tdx * tdx + tdy * tdy) + 0.001;
        // evasion is deliberately not absolute, or no raptor could ever strike
        if (td < 200 * sc) {
          var wgt = (1 - td / (200 * sc));
          flX += (tdx / td) * wgt * 3.0; flY += (tdy / td) * wgt * 3.0;
          b.bank = Math.min(1, b.bank + wgt * dt * 2.4);
        }
      }

      // --- the agitation wave: a train of banking bands rolling outwards ---
      if (this.wave) {
        var wv = this.wave;
        var wdx = b.x - wv.x, wdy = b.y - wv.y;
        var wd = Math.sqrt(wdx * wdx + wdy * wdy);
        var lead = wv.t * wv.speed;
        var strength = 0;
        for (var pu = 0; pu < wv.pulses; pu++) {
          var band = Math.abs(wd - (lead - pu * wv.gap));
          if (band < 95 * sc) {
            var s2 = (1 - band / (95 * sc)) * (1 - pu * 0.28);
            if (s2 > strength) strength = s2;
          }
        }
        if (strength > 0) {
          b.bank = Math.min(1, b.bank + strength * dt * 14);
          var nx = wdx / (wd + 0.001), ny = wdy / (wd + 0.001);
          flX += -ny * strength * 3.0 + nx * strength * 1.2;
          flY += nx * strength * 3.0 + ny * strength * 1.2;
        }
      }

      if (b.scatter > 0) {
        b.wander += dt * 9;
        flX += Math.cos(b.wander * 3.1) * b.scatter * 2.6;
        flY += Math.sin(b.wander * 2.7) * b.scatter * 2.6;
        b.scatter = Math.max(0, b.scatter - dt * 1.5);
      }

      b.bank = Math.max(0, b.bank - dt * 0.9);

      // --- terrain ---
      var surf = Math.min(
        city.surfaceY(b.x + Math.cos(b.heading) * 70),
        city.surfaceY(b.x + Math.cos(b.heading) * 150)
      );
      var avY = 0;
      var clearance = surf - b.y;
      if (clearance < 95) avY -= (95 - clearance) / 95 * 6.5;
      var lid = world.skyTop !== undefined ? world.skyTop + 60 : -300;
      if (b.y < lid) avY += (lid - b.y) / 40 * 4.0;
      if (world.ceiling && b.y < world.ceiling + 40) avY += (world.ceiling + 40 - b.y) / 40 * 3.0;

      b.wander += dt * (0.7 + b.jitter);
      var jw = this.active === 'forage' ? 1 : 0.35;
      var wnX = Math.cos(b.wander * 1.3) * 0.34 * b.jitter * jw;
      var wnY = Math.sin(b.wander) * 0.40 * b.jitter * jw;

      var dx2 = goX + cohX * g.coh + aliX * g.ali + sepX * g.sep + forX + flX + wnX;
      var dy2 = goY + cohY * g.coh + aliY * g.ali + sepY * g.sep + forY + flY + avY + wnY;
      if (dx2 === 0 && dy2 === 0) dx2 = 1;

      b.steerTo(dx2, dy2, dt, cfg);

      // a bird that has fallen behind pushes hard to rejoin
      var far = clamp((gd - 100 * sc) / (300 * sc), 0, 1);
      var boost = this.active === 'flash' ? 0.8 : far * 1.05;
      /* Each bird surges by what it has left: a recently fed bird pulls
         away, a hungry one barely answers — the flock draws into a stream. */
      var sg = world.surge || 0;
      if (sg > 0.01) {
        var since = (world.now || 0) - (b.fed === undefined ? -22 : b.fed);
        var vigour = clamp(1 - since / 22, 0, 1);
        boost += sg * 0.5 * (0.28 + 0.72 * vigour);
      }
      var localCfg = cfg;
      if (boost > 0) {
        localCfg = {
          cruise: cfg.cruise * (1 + boost), min: cfg.min, max: cfg.max * (1 + sg * 0.5),
          dive: cfg.dive, drag: cfg.drag,
          thrust: cfg.thrust * (1 + boost * 1.4), turnRate: cfg.turnRate
        };
      }
      b.physics(dt, localCfg, wind);
    }
  };

  Flock.prototype.draw = function (ctx, cam, pal) {
    var far = global.PAL.mixHex(pal.bird, pal.haze, 0.35);
    var dark = global.PAL.mixHex(pal.bird, '#000000', 0.35);
    var C = global.CITY;
    for (var i = 0; i < this.birds.length; i++) {
      var b = this.birds[i];
      var sx = b.x - cam.x, sy = b.y - cam.y;
      if (sx < C.vx0 - 120 || sx > C.vx1 + 120 || sy < C.vy0 - 120 || sy > C.vy1 + 120) continue;
      // banking birds read darker — the dark bands of an agitation wave
      var body = b.bank > 0.05 ? global.PAL.mixHex(pal.bird, dark, b.bank) : pal.bird;
      drawSwallow(ctx, {
        x: sx, y: sy, heading: b.heading, flap: b.flap, glide: b.glide,
        size: b.size, turn: b.turn, bank: b.bank,
        body: body, accent: pal.birdAccent,
        pale: global.PAL.mixHex(pal.bird, pal.ambient, 0.55), farCol: far,
        perched: b.mode === 'perched'
      });
    }
  };

  global.Bird = Bird;
  global.Flock = Flock;
  global.FORMATIONS = FORMATIONS;
  global.drawSwallow = drawSwallow;
  global.angDiff = angDiff;
  global.clampN = clamp;
})(window);
