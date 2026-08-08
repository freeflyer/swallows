/* HIRUNDO — procedural vector city with 2.5D parallax.
   Six depth planes, every shape drawn as vectors, no sprites. */
(function (global) {
  'use strict';

  function rngFrom(seed) {
    var s = seed >>> 0;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return (s >>> 0) / 4294967296;
    };
  }
  function rr(r, a, b) { return a + r() * (b - a); }
  function ri(r, a, b) { return Math.floor(a + r() * (b - a + 1)); }

  var W = 800, H = 600, groundY = 500;
  /* The visible rectangle in pre-transform screen space. The camera can zoom
     out to frame the whole flock, so backgrounds must fill — and culling must
     respect — more than the nominal canvas. */
  var VX0 = 0, VY0 = 0, VX1 = 800, VY1 = 600;
  /* UW = horizontal unit, HH = vertical unit for building sizes.
     Keeps the skyline in proportion on a narrow portrait phone. */
  var UW = 800, HH = 600;

  /* ---------- one parallax plane ---------- */
  function Plane(opts) {
    this.factor = opts.factor;
    this.depth = opts.depth;          // 0 = far … 1 = near
    this.baseFrac = opts.baseFrac;    // where its ground line sits
    this.hMin = opts.hMin; this.hMax = opts.hMax;
    this.wMin = opts.wMin; this.wMax = opts.wMax;
    this.gapMin = opts.gapMin; this.gapMax = opts.gapMax;
    this.detail = opts.detail;        // 0 silhouette … 2 full
    this.seed = opts.seed;
    this.items = [];
    this.cursor = 0;
    this.start = 0;
  }

  Plane.prototype.reset = function (x0) {
    this.items.length = 0;
    this.cursor = Math.floor(x0 / 400) * 400 - 800;
    this.start = this.cursor;
  };

  Plane.prototype.ensure = function (x0, x1) {
    if (!this.items.length) this.reset(x0);
    while (this.cursor < x1 + 600) this.emit();
    while (this.items.length && this.items[0].x + this.items[0].w < x0 - 900) this.items.shift();
  };

  var ROOFS = ['flat', 'flat', 'flat', 'gable', 'gable', 'step', 'mansard', 'dome', 'saw'];

  Plane.prototype.emit = function () {
    var r = rngFrom((this.seed ^ (this.cursor * 2654435761)) >>> 0);
    var gy = this.gy;
    var w = rr(r, this.wMin, this.wMax) * UW;
    var h = rr(r, this.hMin, this.hMax) * HH;
    var roof = ROOFS[ri(r, 0, ROOFS.length - 1)];
    if (this.depth < 0.4 && (roof === 'dome' || roof === 'mansard')) roof = 'flat';
    var b = {
      kind: 'b', x: this.cursor, w: w, h: h, top: gy - h, roof: roof,
      accent: r() < 0.22, tone: rr(r, -0.10, 0.12),
      chimneys: [], ants: [], win: null, tank: r() < 0.12 && this.detail > 1,
      awning: r() < 0.30 && this.detail > 1, dish: r() < 0.18 && this.detail > 1
    };
    // roof furniture
    var nch = this.detail > 0 ? ri(r, 0, roof === 'gable' ? 3 : 2) : 0;
    for (var i = 0; i < nch; i++) {
      var cw = rr(r, 6, 13) * (0.5 + this.depth * 0.9);
      b.chimneys.push({ ox: rr(r, 0.08, 0.9) * w, w: cw, h: rr(r, 12, 34) * (0.4 + this.depth), pots: ri(r, 1, 3) });
    }
    if (this.detail > 0 && r() < 0.45) {
      b.ants.push({ ox: rr(r, 0.15, 0.85) * w, h: rr(r, 20, 62) * (0.4 + this.depth), arms: ri(r, 2, 5) });
    }
    // windows
    if (this.detail > 0) {
      var cols = Math.max(1, Math.round(w / rr(r, 26, 40)));
      var rows = Math.max(1, Math.round(h / rr(r, 30, 46)));
      var lit = [];
      for (var k = 0; k < cols * rows; k++) lit.push(r());
      b.win = { cols: cols, rows: rows, lit: lit, style: r() < 0.3 ? 'arch' : 'rect' };
    }
    this.items.push(b);
    this.cursor += w + rr(r, this.gapMin, this.gapMax) * UW;
  };

  /* ---------- main (gameplay) plane: buildings, canals, wires, lamps ---------- */
  var main = {
    items: [], cursor: 0, wires: [], lamps: [], perches: [], gy: 500, feat: {}, ceil: 0
  };

  function mainReset(x0) {
    main.items.length = 0; main.wires.length = 0; main.lamps.length = 0; main.perches.length = 0;
    main.cursor = Math.floor(x0 / 500) * 500 - 700;
  }

  function mainEmit() {
    var r = rngFrom((0xB16D5 ^ (main.cursor * 2246822519)) >>> 0);
    var gy = main.gy;
    var kind = r();
    var f = main.feat || {};

    if (kind < 0.14) {
      // canal / open water — a place to skim and drink on the wing
      var ww = rr(r, 0.30, 0.55) * UW;
      main.items.push({ kind: 'water', x: main.cursor, w: ww, top: gy + H * 0.012, h: H * 0.26 });
      main.cursor += ww;
      return;
    }
    if (kind < 0.22) {
      // park / square: low trees, open air
      var pw = rr(r, 0.22, 0.40) * UW;
      var trees = [];
      for (var t = 0; t < ri(r, 2, 5); t++) trees.push({ ox: rr(r, 0.05, 0.95) * pw, s: rr(r, 0.7, 1.35), k: ri(r, 0, 2) });
      main.items.push({ kind: 'park', x: main.cursor, w: pw, top: gy + H * 0.02, trees: trees });
      main.cursor += pw;
      return;
    }

    if (f.cranes && r() < 0.13) {
      // tower crane: mast, counter-jib, jib and a load on the hook
      var mh = rr(r, 0.42, 0.66) * HH;
      var jib = rr(r, 0.16, 0.28) * UW;
      var back = jib * 0.36;
      var cr = {
        kind: 'crane', x: main.cursor, w: jib + back, mast: mh, jib: jib, back: back,
        top: gy - mh, hookX: rr(r, 0.35, 0.85), hookLen: rr(r, 0.10, 0.34) * HH,
        flip: r() < 0.5
      };
      var mx = cr.x + back;
      cr.boxes = [
        { x: mx - 7, y: cr.top, w: 14, h: mh + 40 },                       // mast
        { x: cr.x, y: cr.top - 16, w: jib + back, h: 13 },                 // jib arm
        { x: mx + jib * cr.hookX - 8, y: cr.top - 3 + cr.hookLen, w: 20, h: 22 } // hanging load
      ];
      main.items.push(cr);
      main.cursor += cr.w + rr(r, 0.04, 0.12) * UW;
      return;
    }

    var isTower = f.towers && r() < 0.16;
    var w = rr(r, 0.10, 0.22) * UW;
    var h = isTower ? rr(r, 0.42, 0.60) * HH : rr(r, 0.10, 0.36) * HH;
    if (isTower) w = rr(r, 0.055, 0.10) * UW;
    // Under a low cloud base, nothing may grow tall enough to seal the gap —
    // otherwise a tower becomes an unpassable wall in a side-on world.
    if (main.ceil > 0) {
      var maxH = gy - (main.ceil + 155);
      if (h > maxH) h = Math.max(HH * 0.08, maxH);
    }
    var roof = ROOFS[ri(r, 0, ROOFS.length - 1)];
    if (isTower) roof = r() < 0.5 ? 'flat' : 'step';
    var b = {
      kind: 'b', x: main.cursor, w: w, h: h, top: gy - h, roof: roof,
      accent: r() < 0.25, tone: rr(r, -0.08, 0.14), tower: isTower,
      chimneys: [], ants: [], win: null,
      tank: !isTower && r() < 0.16, awning: r() < 0.35, dish: r() < 0.22,
      ledge: r() < 0.5
    };
    var nch = ri(r, 0, roof === 'gable' ? 3 : 2);
    for (var i = 0; i < nch; i++) {
      b.chimneys.push({ ox: rr(r, 0.08, 0.9) * w, w: rr(r, 8, 16), h: rr(r, 16, 44), pots: ri(r, 1, 3) });
    }
    if (r() < 0.5 || isTower) {
      b.ants.push({ ox: rr(r, 0.2, 0.8) * w, h: rr(r, 26, isTower ? 130 : 72), arms: ri(r, 2, 6) });
    }
    var cols = Math.max(2, Math.round(w / rr(r, 30, 44)));
    var rows = Math.max(2, Math.round(h / rr(r, 34, 50)));
    var lit = [];
    for (var k = 0; k < cols * rows; k++) lit.push(r());
    b.win = { cols: cols, rows: rows, lit: lit, style: r() < 0.32 ? 'arch' : 'rect' };
    main.items.push(b);

    // solid obstacles derived from the building
    b.boxes = [{ x: b.x, y: b.top, w: b.w, h: h + 400 }];
    for (var c = 0; c < b.chimneys.length; c++) {
      var ch = b.chimneys[c];
      b.boxes.push({ x: b.x + ch.ox, y: b.top - ch.h, w: ch.w, h: ch.h });
    }
    for (var a2 = 0; a2 < b.ants.length; a2++) {
      var an = b.ants[a2];
      b.boxes.push({ x: b.x + an.ox - 3, y: b.top - an.h, w: 6, h: an.h });
    }
    if (b.tank) b.boxes.push({ x: b.x + b.w * 0.55, y: b.top - 34, w: 34, h: 34 });

    // perch spots on the ridge
    main.perches.push({ x: b.x + b.w * rr(r, 0.2, 0.8), y: b.top - 4, kind: 'roof' });

    var gap = rr(r, 0.03, 0.14) * UW;
    /* Street lamps live in the OPEN GAP after the building, not against its
       facade — a lamp inside the footprint glowed on the wall, and its moth
       swarm read as fireflies crawling over the house. */
    if (f.lamps && r() < 0.5) {
      main.lamps.push({ x: b.x + b.w + gap * rr(r, 0.25, 0.75), y: gy + H * 0.02, h: rr(r, 60, 100) });
    }
    // power lines strung across the gap between two roofs
    if (f.wires && r() < 0.62) {
      var pole = { x: b.x + b.w - 8, y: b.top - rr(r, 16, 52) };
      main.wires.push({ x1: pole.x, y1: pole.y, poleH: pole.y, pending: true,
        foot1: roofYAt(b, b.w - 8) });
    }
    main.cursor += w + gap;
  }

  function finishWires() {
    // attach each pending wire to the next building's roof
    for (var i = 0; i < main.wires.length; i++) {
      var w0 = main.wires[i];
      if (!w0.pending) continue;
      var nxt = null;
      for (var j = 0; j < main.items.length; j++) {
        var it = main.items[j];
        if (it.kind === 'b' && it.x > w0.x1 + 20) { nxt = it; break; }
      }
      if (!nxt) continue;
      w0.x2 = nxt.x + Math.min(24, nxt.w * 0.3);
      // the far end lands on the next roof; too steep a drop for one span
      // means no wire is strung at all
      w0.y2 = nxt.top - 26;
      if (Math.abs(w0.y2 - w0.y1) > 210) {
        // never leave a half-built wire behind: birds perch on these
        w0.dead = true; w0.pending = false; w0.sag = 0; w0.n = 0;
        continue;
      }
      w0.roof2 = nxt.top;
      w0.foot2 = roofYAt(nxt, w0.x2 - nxt.x);
      w0.sag = Math.min(70, (w0.x2 - w0.x1) * 0.13);
      w0.pending = false;
      w0.n = 2 + ((i * 7) % 3);
    }
  }

  /* ---------- planes ---------- */
  var planes = [];
  function buildPlanes() {
    planes = [
      new Plane({ factor: 0.10, depth: 0.05, baseFrac: 1, hMin: 0.04, hMax: 0.12, wMin: 0.10, wMax: 0.30, gapMin: 0.005, gapMax: 0.04, detail: 0, seed: 101 }),
      new Plane({ factor: 0.22, depth: 0.25, baseFrac: 1, hMin: 0.07, hMax: 0.22, wMin: 0.07, wMax: 0.20, gapMin: 0.01, gapMax: 0.05, detail: 1, seed: 202 }),
      new Plane({ factor: 0.45, depth: 0.55, baseFrac: 1, hMin: 0.10, hMax: 0.30, wMin: 0.07, wMax: 0.18, gapMin: 0.01, gapMax: 0.06, detail: 1, seed: 303 }),
      new Plane({ factor: 1.75, depth: 1.0, baseFrac: 1, hMin: 0.13, hMax: 0.32, wMin: 0.22, wMax: 0.55, gapMin: 0.45, gapMax: 1.4, detail: 2, seed: 404 })
    ];
    planes[0].gy = groundY + H * 0.02;
    planes[1].gy = groundY + H * 0.055;
    planes[2].gy = groundY + H * 0.10;
    planes[3].gy = groundY + H * 0.27;
  }

  /* ---------- clouds & stars ---------- */
  var clouds = [], stars = [];
  function buildSky() {
    clouds.length = 0; stars.length = 0;
    var r = rngFrom(7717);
    for (var i = 0; i < 16; i++) {
      var puffs = [];
      var n = ri(r, 3, 6);
      for (var p = 0; p < n; p++) puffs.push({ ox: (p - n / 2) * rr(r, 24, 40), oy: rr(r, -12, 12), rr: rr(r, 22, 52) });
      clouds.push({ x: rr(r, 0, 6000), y: rr(r, 0.05, 0.52) * H, s: rr(r, 0.6, 1.9), a: rr(r, 0.25, 0.75), puffs: puffs, f: rr(r, 0.02, 0.09) });
    }
    for (var s = 0; s < 190; s++) {
      stars.push({ x: rr(r, 0, 4000), y: rr(r, 0, 0.72) * H, r: rr(r, 0.5, 1.7), tw: rr(r, 0, 6.28), f: rr(r, 0.01, 0.05) });
    }
  }

  /* ---------- drawing helpers ---------- */
  function roofPath(ctx, b, x, top) {
    var w = b.w;
    ctx.beginPath();
    switch (b.roof) {
      case 'gable':
        ctx.moveTo(x - 4, top + 22);
        ctx.lineTo(x + w * 0.5, top - 10);
        ctx.lineTo(x + w + 4, top + 22);
        ctx.lineTo(x + w, top + 22);
        ctx.lineTo(x + w, top + 4000);
        ctx.lineTo(x, top + 4000);
        ctx.closePath();
        break;
      case 'mansard':
        ctx.moveTo(x, top + 26);
        ctx.lineTo(x + w * 0.16, top);
        ctx.lineTo(x + w * 0.84, top);
        ctx.lineTo(x + w, top + 26);
        ctx.lineTo(x + w, top + 4000);
        ctx.lineTo(x, top + 4000);
        ctx.closePath();
        break;
      case 'step':
        ctx.moveTo(x, top + 30);
        ctx.lineTo(x + w * 0.18, top + 30);
        ctx.lineTo(x + w * 0.18, top + 14);
        ctx.lineTo(x + w * 0.36, top + 14);
        ctx.lineTo(x + w * 0.36, top);
        ctx.lineTo(x + w * 0.64, top);
        ctx.lineTo(x + w * 0.64, top + 14);
        ctx.lineTo(x + w * 0.82, top + 14);
        ctx.lineTo(x + w * 0.82, top + 30);
        ctx.lineTo(x + w, top + 30);
        ctx.lineTo(x + w, top + 4000);
        ctx.lineTo(x, top + 4000);
        ctx.closePath();
        break;
      case 'dome':
        ctx.moveTo(x, top + 30);
        ctx.lineTo(x, top + 4000);
        ctx.lineTo(x + w, top + 4000);
        ctx.lineTo(x + w, top + 30);
        ctx.quadraticCurveTo(x + w * 0.5, top - 30, x, top + 30);
        ctx.closePath();
        break;
      case 'saw':
        ctx.moveTo(x, top + 24);
        var seg = w / 3;
        for (var i = 0; i < 3; i++) {
          ctx.lineTo(x + seg * i, top + 24);
          ctx.lineTo(x + seg * i + seg * 0.55, top);
          ctx.lineTo(x + seg * (i + 1), top + 24);
        }
        ctx.lineTo(x + w, top + 4000);
        ctx.lineTo(x, top + 4000);
        ctx.closePath();
        break;
      default:
        ctx.rect(x, top, w, 4000);
    }
  }

  /* y of the roof surface at horizontal offset ox into building b —
     mirrors the profiles drawn by roofPath */
  function roofYAt(b, ox) {
    var u = Math.max(0, Math.min(1, ox / b.w));
    var t = b.top;
    switch (b.roof) {
      case 'gable': return t + 22 - 32 * (1 - Math.abs(u - 0.5) * 2);
      case 'mansard':
        if (u < 0.16) return t + 26 - (u / 0.16) * 26;
        if (u > 0.84) return t + 26 - ((1 - u) / 0.16) * 26;
        return t;
      case 'step':
        return t + (u < 0.18 || u > 0.82 ? 30 : (u < 0.36 || u > 0.64 ? 14 : 0));
      case 'dome': return t + 30 - 120 * u * (1 - u);
      case 'saw': {
        var seg = u * 3 - Math.floor(u * 3);
        return seg < 0.55 ? t + 24 - (seg / 0.55) * 24 : t + ((seg - 0.55) / 0.45) * 24;
      }
      default: return t;
    }
  }

  function shadeHex(hex, amt) {
    var c = global.PAL.hex2rgb(hex);
    var t = amt > 0 ? [255, 255, 255] : [0, 0, 0];
    return global.PAL.rgb2css(global.PAL.mixRGB(c, t, Math.abs(amt)));
  }

  function drawBuilding(ctx, b, sx, sy, pal, colIdx, detail, rimCol, rimSide, lightMul) {
    var top = b.top + sy;
    var fill = pal.layers[colIdx];
    ctx.fillStyle = b.tone !== 0 ? shadeHex(fill, b.tone) : fill;
    roofPath(ctx, b, sx, top);
    ctx.fill();

    // rim light on the sun-facing edge
    if (rimCol && detail > 0) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = detail > 1 ? 2 : 1.2;
      ctx.beginPath();
      if (b.roof === 'gable') {
        ctx.moveTo(sx - 4, top + 22); ctx.lineTo(sx + b.w * 0.5, top - 10); ctx.lineTo(sx + b.w + 4, top + 22);
      } else if (b.roof === 'dome') {
        ctx.moveTo(sx, top + 30); ctx.quadraticCurveTo(sx + b.w * 0.5, top - 30, sx + b.w, top + 30);
      } else {
        ctx.moveTo(sx, top + (b.roof === 'flat' ? 0 : 26)); ctx.lineTo(sx + b.w, top + (b.roof === 'flat' ? 0 : 26));
      }
      ctx.stroke();
      // vertical edge catching light
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      var ex = rimSide > 0 ? sx + b.w : sx;
      ctx.moveTo(ex, top + 26); ctx.lineTo(ex, top + b.h + 60);
      ctx.stroke();
      ctx.restore();
    }

    if (detail > 0 && b.win) {
      var wgrid = b.win, pad = Math.min(10, b.w * 0.10);
      var iw = (b.w - pad * 2) / wgrid.cols, ih = (b.h - 34) / wgrid.rows;
      var ww = Math.max(1.5, iw * 0.42), wh = Math.max(2, ih * 0.46);
      if (ww > 1 && wh > 1) {
        var litT = pal.windowLit * lightMul;
        ctx.fillStyle = pal.windowCol;
        /* The grid continues below the building's nominal foot: facades run
           past the frame's bottom, and a low camera used to expose a long
           blank wall under the last row of windows. */
        var extraRows = Math.max(2, Math.ceil(380 / Math.max(8, ih)));
        var totalRows = wgrid.rows + extraRows;
        for (var c = 0; c < wgrid.cols; c++) {
          for (var rw = 0; rw < totalRows; rw++) {
            var v = wgrid.lit[(rw * wgrid.cols + c) % wgrid.lit.length];
            var wx = sx + pad + iw * c + (iw - ww) / 2;
            var wy = top + 26 + ih * rw + (ih - wh) / 2;
            if (wy < top + 20) continue;
            if (wy > VY1 + 60) break;      // below the visible frame — stop
            var on = v < litT;
            ctx.globalAlpha = on ? 0.85 : 0.10 + 0.05 * v;
            if (wgrid.style === 'arch' && detail > 1) {
              ctx.beginPath();
              ctx.moveTo(wx, wy + wh);
              ctx.lineTo(wx, wy + ww * 0.5);
              ctx.quadraticCurveTo(wx + ww / 2, wy - ww * 0.25, wx + ww, wy + ww * 0.5);
              ctx.lineTo(wx + ww, wy + wh);
              ctx.closePath(); ctx.fill();
            } else {
              ctx.fillRect(wx, wy, ww, wh);
            }
          }
        }
        ctx.globalAlpha = 1;
      }
    }

    // chimneys / antennas / tanks
    ctx.fillStyle = b.tone !== 0 ? shadeHex(fill, b.tone - 0.06) : shadeHex(fill, -0.06);
    for (var i = 0; i < b.chimneys.length; i++) {
      var ch = b.chimneys[i];
      var cx = sx + ch.ox;
      var footC = roofYAt(b, ch.ox + ch.w * 0.5) + sy;
      ctx.fillRect(cx, top - ch.h, ch.w, footC - (top - ch.h) + 5);
      if (detail > 0) {
        ctx.fillRect(cx - 2, top - ch.h - 4, ch.w + 4, 5);
        for (var p = 0; p < ch.pots; p++) {
          ctx.fillRect(cx + 1 + p * (ch.w / ch.pots), top - ch.h - 11, Math.max(2, ch.w / ch.pots - 2), 8);
        }
      }
    }
    if (b.tank && detail > 1) {
      var tx = sx + b.w * 0.55;
      ctx.fillRect(tx, top - 34, 34, 26);
      ctx.fillRect(tx + 3, top - 8, 4, 10);
      ctx.fillRect(tx + 27, top - 8, 4, 10);
      ctx.beginPath(); ctx.ellipse(tx + 17, top - 34, 17, 6, 0, 0, 6.2832); ctx.fill();
    }
    ctx.strokeStyle = ctx.fillStyle;
    for (var a = 0; a < b.ants.length; a++) {
      var an = b.ants[a], ax = sx + an.ox;
      ctx.lineWidth = detail > 1 ? 2.2 : 1.4;
      ctx.beginPath(); ctx.moveTo(ax, roofYAt(b, an.ox) + sy + 4); ctx.lineTo(ax, top - an.h); ctx.stroke();
      if (detail > 0) {
        ctx.lineWidth = 1.4;
        for (var k = 0; k < an.arms; k++) {
          var ay = top - an.h + 6 + k * (an.h / (an.arms + 1));
          var hw = 5 + k * 1.6;
          ctx.beginPath(); ctx.moveTo(ax - hw, ay); ctx.lineTo(ax + hw, ay); ctx.stroke();
        }
      }
    }
    if (b.dish && detail > 1) {
      var dx = sx + b.w * 0.25, dy = top + 6;
      ctx.beginPath(); ctx.arc(dx, dy, 7, Math.PI * 0.85, Math.PI * 2.0); ctx.fill();
    }
  }

  function drawWater(ctx, it, sx, sy, pal, t) {
    var y = it.top + sy;
    // the canal mirrors the sky, darkening with depth
    var g = ctx.createLinearGradient(0, y, 0, y + it.h);
    g.addColorStop(0, global.PAL.mixHex(pal.sky[4], pal.sky[2], 0.30));
    g.addColorStop(0.32, global.PAL.mixHex(pal.sky[3], pal.layers[1], 0.45));
    g.addColorStop(1, global.PAL.mixHex(pal.layers[3], '#000000', 0.25));
    ctx.fillStyle = g;
    ctx.fillRect(sx, y, it.w, it.h);

    // embankment lip
    ctx.fillStyle = global.PAL.mixHex(pal.layers[3], '#000000', 0.15);
    ctx.fillRect(sx, y - 7, it.w, 7);

    // sun glitter, tracking the light source across the canal
    ctx.save();
    var col = pal.sun.power > 0.05 ? pal.sun.core : pal.ambient;
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    var gx = sx + it.w * (0.2 + pal.sun.x * 0.6);
    for (var i = 0; i < 16; i++) {
      var yy = y + 5 + i * 7;
      if (yy > y + it.h) break;
      var ph = Math.sin(t * 1.1 + i * 1.9 + sx * 0.004);
      var spread = 12 + i * 9;
      var len = (14 + i * 6) * (0.55 + 0.45 * Math.abs(ph));
      var x0 = gx + ph * spread - len / 2;
      ctx.globalAlpha = 0.34 * (1 - i / 18) * Math.max(0.25, pal.sun.power);
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + len, yy); ctx.stroke();
      // cross-ripples further out
      if (i % 3 === 0) {
        ctx.globalAlpha *= 0.45;
        var rx = sx + it.w * (0.12 + ((i * 37) % 70) / 100);
        ctx.beginPath(); ctx.moveTo(rx, yy); ctx.lineTo(rx + 16 + ph * 8, yy); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawCrane(ctx, it, sx, sy, pal, t) {
    var top = it.top + sy, mx = sx + it.back;
    var col = shadeHex(pal.layers[3], -0.06);
    var lat = shadeHex(pal.layers[3], 0.10);
    ctx.save();
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'butt';

    /* The mast runs far past the frame's bottom, exactly as building facades
       do (their fills drop 4000 px). Stopping at street level left a bare
       stub hanging mid-air wherever the background planes' gaps lined up
       and open sky showed below the street line. */
    var mastEnd = top + it.mast + H + 200;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(mx - 6, top); ctx.lineTo(mx - 6, mastEnd);
    ctx.moveTo(mx + 6, top); ctx.lineTo(mx + 6, mastEnd);
    ctx.stroke();
    ctx.strokeStyle = lat; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (var y = top + 6; y < mastEnd - 8; y += 18) {
      ctx.moveTo(mx - 6, y); ctx.lineTo(mx + 6, y + 9);
      ctx.moveTo(mx + 6, y); ctx.lineTo(mx - 6, y + 9);
    }
    ctx.stroke();

    // cab, jib and counter-jib
    ctx.fillStyle = col;
    ctx.fillRect(mx - 11, top - 4, 22, 14);
    ctx.fillRect(sx, top - 15, it.w, 8);
    ctx.strokeStyle = lat; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var x = sx + 4; x < sx + it.w - 4; x += 16) {
      ctx.moveTo(x, top - 15); ctx.lineTo(x + 8, top - 7);
      ctx.moveTo(x + 8, top - 15); ctx.lineTo(x, top - 7);
    }
    ctx.stroke();
    // counterweight
    ctx.fillStyle = shadeHex(pal.layers[3], -0.14);
    ctx.fillRect(sx, top - 22, 20, 20);
    // tie bars
    ctx.strokeStyle = col; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(mx, top - 34); ctx.lineTo(mx + it.jib * 0.9, top - 15);
    ctx.moveTo(mx, top - 34); ctx.lineTo(sx + 8, top - 22);
    ctx.moveTo(mx, top - 4); ctx.lineTo(mx, top - 34);
    ctx.stroke();

    // hook and load, swinging gently
    var sw = Math.sin(t * 0.55 + it.x * 0.01) * 5;
    var hx = mx + it.jib * it.hookX + sw, hy = top - 7 + it.hookLen;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(mx + it.jib * it.hookX, top - 7); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = shadeHex(pal.layers[3], -0.16);
    ctx.fillRect(hx - 10, hy, 20, 16);
    // warning light
    var blink = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(t * 1.6)), 6);
    ctx.fillStyle = 'rgba(255,90,70,' + (blink * Math.max(0.35, pal.windowLit + 0.3)) + ')';
    ctx.beginPath(); ctx.arc(mx, top - 36, 3.2, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  function drawPark(ctx, it, sx, sy, pal, t) {
    var y = it.top + sy;
    ctx.fillStyle = pal.layers[3];
    ctx.fillRect(sx, y + 26, it.w, 400);
    for (var i = 0; i < it.trees.length; i++) {
      var tr = it.trees[i], tx = sx + tr.ox, s = tr.s;
      var sway = Math.sin(t * 0.8 + i * 2.1) * 2.5 * s;
      ctx.fillStyle = shadeHex(pal.layers[3], 0.05);
      ctx.beginPath();
      ctx.moveTo(tx - 3 * s, y + 30);
      ctx.quadraticCurveTo(tx - 1 * s + sway * 0.4, y - 10 * s, tx + sway, y - 28 * s);
      ctx.lineTo(tx + 3 * s + sway, y - 28 * s);
      ctx.quadraticCurveTo(tx + 2 * s + sway * 0.4, y - 10 * s, tx + 4 * s, y + 30);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = shadeHex(pal.layers[2], -0.04);
      var lobes = tr.k === 0 ? 5 : tr.k === 1 ? 4 : 6;
      for (var l = 0; l < lobes; l++) {
        var ang = (l / lobes) * 6.2832 + i;
        var rx = tx + sway + Math.cos(ang) * 16 * s;
        var ry = y - 34 * s + Math.sin(ang) * 11 * s;
        ctx.beginPath(); ctx.ellipse(rx, ry, 17 * s, 14 * s, ang * 0.2, 0, 6.2832); ctx.fill();
      }
    }
  }

  var CITY = {
    get groundY() { return groundY; },
    get W() { return W; },
    get H() { return H; },
    items: main.items,
    wires: main.wires,
    lamps: main.lamps,

    setSize: function (w, h) {
      W = w; H = h;
      var portrait = h > w * 1.15;
      groundY = h * (portrait ? 0.80 : 0.88);
      UW = Math.max(w, h * 0.58);
      HH = h * Math.max(0.6, Math.min(1, w / (h * 0.85)));
      main.gy = groundY;
      buildPlanes();
      buildSky();
      mainReset(0);
    },

    restart: function (feat) {
      main.feat = feat || {};
      mainReset(0);
      for (var i = 0; i < planes.length; i++) planes[i].reset(0);
      this.items = main.items; this.wires = main.wires; this.lamps = main.lamps;
    },

    setFeat: function (feat) { main.feat = feat || {}; },

    setViewport: function (x0, y0, x1, y1) { VX0 = x0; VY0 = y0; VX1 = x1; VY1 = y1; },
    get vx0() { return VX0; }, get vy0() { return VY0; },
    get vx1() { return VX1; }, get vy1() { return VY1; },

    /* y of the cloud base the city must stay under (0 = open sky) */
    setCeiling: function (y) { main.ceil = y > 0 ? y : 0; },

    update: function (camX, viewW) {
      var VW = Math.max(W, viewW || W);
      for (var i = 0; i < planes.length; i++) planes[i].ensure(camX * planes[i].factor - VW, camX * planes[i].factor + VW * 2);
      while (main.cursor < camX + VW * 2.2) mainEmit();
      finishWires();
      while (main.items.length && main.items[0].x + (main.items[0].w || 0) < camX - W) main.items.shift();
      while (main.wires.length && main.wires[0].x2 !== undefined && main.wires[0].x2 < camX - W) main.wires.shift();
      while (main.lamps.length && main.lamps[0].x < camX - W) main.lamps.shift();
      while (main.perches.length && main.perches[0].x < camX - W) main.perches.shift();
      this.items = main.items; this.wires = main.wires; this.lamps = main.lamps;
    },

    /* --- sky --- */
    drawSky: function (ctx, cam, pal, t, flash) {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      for (var i = 0; i < pal.sky.length; i++) g.addColorStop(i / (pal.sky.length - 1), pal.sky[i]);
      ctx.fillStyle = g;
      ctx.fillRect(VX0, VY0, VX1 - VX0, VY1 - VY0);

      if (pal.stars > 0.02) {
        ctx.save();
        for (var s = 0; s < stars.length; s++) {
          var st = stars[s];
          var x = ((st.x - cam.x * st.f) % (W + 200) + W + 200) % (W + 200) - 100;
          var tw = 0.55 + 0.45 * Math.sin(t * 1.7 + st.tw);
          ctx.globalAlpha = pal.stars * tw * 0.9;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(x, st.y - cam.y * 0.05, st.r, 0, 6.2832); ctx.fill();
        }
        ctx.restore();
      }

      // sun / moon
      if (pal.sun.r > 0.001) {
        var sx = pal.sun.x * W, sy = pal.sun.y * H - cam.y * 0.06;
        var R = pal.sun.r * Math.min(W, H);
        var gl = ctx.createRadialGradient(sx, sy, R * 0.4, sx, sy, R * 9);
        gl.addColorStop(0, global.PAL.mixHex(pal.sun.glow, '#ffffff', 0.2));
        gl.addColorStop(0.18, pal.sun.glow);
        gl.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.42 * pal.sun.power;
        ctx.fillStyle = gl;
        ctx.fillRect(VX0, VY0, VX1 - VX0, VY1 - VY0);
        ctx.restore();
        var disc = ctx.createRadialGradient(sx, sy, R * 0.55, sx, sy, R * 1.10);
        disc.addColorStop(0, pal.sun.core);
        disc.addColorStop(0.82, pal.sun.core);
        disc.addColorStop(1, global.PAL.mixHex(pal.sun.core, pal.sun.glow, 0.9).replace(/,1\)$/, ',0)'));
        ctx.fillStyle = disc;
        ctx.globalAlpha = 0.95;
        ctx.beginPath(); ctx.arc(sx, sy, R * 1.10, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 1;
      }

      // clouds
      ctx.save();
      for (var c = 0; c < clouds.length; c++) {
        var cl = clouds[c];
        var span = W * 3 + 400;
        var x = ((cl.x - cam.x * cl.f + t * 5 * cl.f * 4) % span + span) % span - 200;
        var y = cl.y - cam.y * 0.04;
        ctx.globalAlpha = cl.a * (0.35 + 0.4 * pal.sun.power) * 0.8;
        var grd = ctx.createLinearGradient(0, y - 50 * cl.s, 0, y + 40 * cl.s);
        grd.addColorStop(0, global.PAL.mixHex(pal.sun.core, '#ffffff', 0.3));
        grd.addColorStop(1, pal.haze);
        ctx.fillStyle = grd;
        for (var p = 0; p < cl.puffs.length; p++) {
          var pf = cl.puffs[p];
          ctx.beginPath();
          ctx.ellipse(x + pf.ox * cl.s, y + pf.oy * cl.s, pf.rr * cl.s, pf.rr * cl.s * 0.62, 0, 0, 6.2832);
          ctx.fill();
        }
      }
      ctx.restore();

      if (flash > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = 'rgba(210,225,255,' + (flash * 0.75) + ')';
        ctx.fillRect(VX0, VY0, VX1 - VX0, VY1 - VY0);
        ctx.restore();
      }
    },

    drawBack: function (ctx, cam, pal, t, alt) {
      alt = alt || 0;
      var rim = global.PAL.mixHex(pal.sun.core, pal.haze, 0.45);
      var rimSide = pal.sun.x > 0.5 ? 1 : -1;
      for (var i = 0; i < 3; i++) {
        var pl = planes[i];
        var off = -cam.x * pl.factor;
        var vy = -cam.y * (0.12 + pl.factor * 0.5);
        for (var j = 0; j < pl.items.length; j++) {
          var b = pl.items[j];
          var sx = b.x + off;
          if (sx > VX1 + 60 || sx + b.w < VX0 - 60) continue;
          drawBuilding(ctx, b, sx, vy, pal, i, pl.detail, i > 0 ? rim : null, rimSide, 0.55 + i * 0.2);
        }
        // haze wash between planes
        ctx.save();
        // the higher the flock, the more the city is lost in haze
        ctx.globalAlpha = Math.min(0.92, pal.hazeA * (0.62 - i * 0.19) + alt * (0.42 - i * 0.06));
        ctx.fillStyle = pal.haze;
        ctx.fillRect(VX0, VY0, VX1 - VX0, VY1 - VY0);
        ctx.restore();
      }
    },

    drawMain: function (ctx, cam, pal, t, alt) {
      alt = alt || 0;
      var off = -cam.x, vy = -cam.y;
      var rim = global.PAL.mixHex(pal.sun.core, pal.haze, 0.3);
      var rimSide = pal.sun.x > 0.5 ? 1 : -1;

      for (var j = 0; j < main.items.length; j++) {
        var it = main.items[j];
        var sx = it.x + off;
        if (sx > VX1 + 200 || sx + (it.w || 0) < VX0 - 200) continue;
        if (it.kind === 'b') drawBuilding(ctx, it, sx, vy, pal, 3, 2, rim, rimSide, 1);
        else if (it.kind === 'water') drawWater(ctx, it, sx, vy, pal, t);
        else if (it.kind === 'park') drawPark(ctx, it, sx, vy, pal, t);
        else if (it.kind === 'crane') drawCrane(ctx, it, sx, vy, pal, t);
      }

      // street lamps with pooled light
      for (var l = 0; l < main.lamps.length; l++) {
        var lp = main.lamps[l], lx = lp.x + off, ly = lp.y + vy;
        if (lx < VX0 - 80 || lx > VX1 + 80) continue;
        ctx.strokeStyle = pal.layers[3];
        ctx.lineWidth = 3;
        ctx.beginPath();
        // the post runs far below the street line, like every other vertical
        // in the city — a post cut off at ground level floats whenever the
        // background gaps line up and show sky beneath it
        ctx.moveTo(lx, ly + H);
        ctx.lineTo(lx, ly - lp.h);
        ctx.quadraticCurveTo(lx, ly - lp.h - 12, lx + 16, ly - lp.h - 12);
        ctx.stroke();
        var glowA = pal.windowLit;
        if (glowA > 0.15) {
          var gg = ctx.createRadialGradient(lx + 18, ly - lp.h - 10, 2, lx + 18, ly - lp.h - 10, 90);
          gg.addColorStop(0, 'rgba(255,214,140,' + (0.55 * glowA) + ')');
          gg.addColorStop(1, 'rgba(255,190,110,0)');
          ctx.save(); ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = gg;
          ctx.beginPath(); ctx.arc(lx + 18, ly - lp.h - 10, 90, 0, 6.2832); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = glowA > 0.15 ? '#ffe0a8' : pal.layers[3];
        ctx.beginPath(); ctx.ellipse(lx + 18, ly - lp.h - 8, 6, 5, 0, 0, 6.2832); ctx.fill();
      }

      // power lines
      ctx.save();
      ctx.lineCap = 'round';
      for (var w = 0; w < main.wires.length; w++) {
        var wi = main.wires[w];
        if (wi.pending || wi.dead) continue;
        var x1 = wi.x1 + off, x2 = wi.x2 + off;
        if (x2 < VX0 - 100 || x1 > VX1 + 100) continue;
        var y1 = wi.y1 + vy, y2 = wi.y2 + vy;
        // poles
        ctx.strokeStyle = shadeHex(pal.layers[3], -0.15);
        ctx.lineWidth = 3.2;
        var f1 = (wi.foot1 !== undefined ? wi.foot1 : wi.y1 + 60) + vy;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1, f1 + 5); ctx.stroke();
        // a matching pole at the far end, planted on its roof
        var footY = (wi.foot2 !== undefined ? wi.foot2 : (wi.roof2 !== undefined ? wi.roof2 : wi.y2 + 60)) + vy;
        ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2, footY + 5); ctx.stroke();
        var armY = (wi.n - 1) * 4.5;
        ctx.beginPath(); ctx.moveTo(x2 - 9, y2 + armY); ctx.lineTo(x2 + 9, y2 + armY); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1 - 9, y1 + armY); ctx.lineTo(x1 + 9, y1 + armY); ctx.stroke();
        for (var k = 0; k < wi.n; k++) {
          var dy = k * 9;
          ctx.strokeStyle = shadeHex(pal.layers[3], -0.22);
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.moveTo(x1, y1 + dy);
          ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + dy + wi.sag * 2, x2, y2 + dy);
          ctx.stroke();
        }
      }
      ctx.restore();
    },

    drawFore: function (ctx, cam, pal, t) {
      var pl = planes[3];
      var off = -cam.x * pl.factor, vy = -cam.y * 1.6;
      var col = global.PAL.mixHex(pal.layers[3], '#000000', 0.34);
      var rim = global.PAL.mixHex(col, pal.haze, 0.55);
      ctx.save();
      ctx.globalAlpha = 1;
      for (var j = 0; j < pl.items.length; j++) {
        var b = pl.items[j];
        var sx = b.x + off;
        if (sx > VX1 + 300 || sx + b.w < VX0 - 300) continue;
        var top = b.top + vy;
        ctx.fillStyle = col;
        roofPath(ctx, b, sx, top);
        ctx.fill();
        for (var c = 0; c < b.chimneys.length; c++) {
          var ch = b.chimneys[c];
          var cw = ch.w * 1.8, cx = sx + ch.ox;
          ctx.fillRect(cx, top - ch.h * 1.4, cw, ch.h * 1.4 + 60);
          ctx.fillRect(cx - 4, top - ch.h * 1.4 - 7, cw + 8, 8);
        }
        for (var a = 0; a < b.ants.length; a++) {
          var an = b.ants[a], ax = sx + an.ox;
          ctx.strokeStyle = col; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(ax, top + 40); ctx.lineTo(ax, top - an.h * 1.5); ctx.stroke();
          ctx.lineWidth = 3;
          for (var k = 0; k < an.arms; k++) {
            var ay = top - an.h * 1.5 + 10 + k * (an.h * 1.5 / (an.arms + 1));
            ctx.beginPath(); ctx.moveTo(ax - 10 - k * 3, ay); ctx.lineTo(ax + 10 + k * 3, ay); ctx.stroke();
          }
        }
        // a thin lit edge keeps the near plane from reading as a black hole
        ctx.strokeStyle = rim; ctx.lineWidth = 2; ctx.globalAlpha = 0.5;
        ctx.beginPath();
        if (b.roof === 'gable') { ctx.moveTo(sx - 4, top + 22); ctx.lineTo(sx + b.w * 0.5, top - 10); ctx.lineTo(sx + b.w + 4, top + 22); }
        else { ctx.moveTo(sx, top + (b.roof === 'flat' ? 0 : 26)); ctx.lineTo(sx + b.w, top + (b.roof === 'flat' ? 0 : 26)); }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    },

    /* --- queries --- */
    /* Highest roof (smallest y) near x — where it is actually safe to recover
       after a crash. Falling back to the local surface can drop the bird into
       a street canyon and straight into the next wall. */
    safeY: function (x, span) {
      var best = groundY;
      for (var i = 0; i < main.items.length; i++) {
        var it = main.items[i];
        if (!it.boxes) continue;
        var w = it.w || 0;
        if (it.x + w < x - span || it.x > x + span) continue;
        for (var b = 0; b < it.boxes.length; b++) {
          if (it.boxes[b].y < best) best = it.boxes[b].y;
        }
      }
      return best;
    },

    /* Highest building roof in a span, ignoring masts and jibs. */
    roofTop: function (x, span) {
      var best = groundY;
      for (var i = 0; i < main.items.length; i++) {
        var it = main.items[i];
        if (it.kind !== 'b') continue;
        if (it.x + it.w < x - span || it.x > x + span) continue;
        if (it.top < best) best = it.top;
      }
      return best;
    },

    hit: function (x, y, r) {
      for (var i = 0; i < main.items.length; i++) {
        var it = main.items[i];
        if (!it.boxes) continue;
        if (x + r < it.x || x - r > it.x + (it.w || 0) + 40) continue;
        for (var b = 0; b < it.boxes.length; b++) {
          var bx = it.boxes[b];
          if (x + r > bx.x && x - r < bx.x + bx.w && y + r > bx.y && y - r < bx.y + bx.h) return true;
        }
      }
      return false;
    },

    wireHit: function (x, y, r) {
      for (var i = 0; i < main.wires.length; i++) {
        var wi = main.wires[i];
        if (wi.pending || wi.dead) continue;
        if (x < wi.x1 - r || x > wi.x2 + r) continue;
        var tpar = (x - wi.x1) / (wi.x2 - wi.x1);
        if (tpar < 0 || tpar > 1) continue;
        var mt = 1 - tpar;
        for (var k = 0; k < wi.n; k++) {
          var dy = k * 9;
          var yy = mt * mt * (wi.y1 + dy) + 2 * mt * tpar * ((wi.y1 + wi.y2) / 2 + dy + wi.sag * 2) + tpar * tpar * (wi.y2 + dy);
          if (Math.abs(y - yy) < r + 2) return true;
        }
      }
      return false;
    },

    /* nearest surface below a point: rooftop, water or street */
    surfaceY: function (x) {
      for (var i = 0; i < main.items.length; i++) {
        var it = main.items[i];
        if (x >= it.x && x <= it.x + (it.w || 0)) {
          if (it.kind === 'b') return it.top;
          if (it.kind === 'water') return it.top;
          if (it.kind === 'crane') return groundY;   // open air under the jib
          return it.top + 20;
        }
      }
      return groundY;
    },

    isWaterAt: function (x) {
      for (var i = 0; i < main.items.length; i++) {
        var it = main.items[i];
        if (it.kind === 'water' && x >= it.x && x <= it.x + it.w) return it;
      }
      return null;
    },

    /* a point on a wire, for perching swallows */
    wirePoint: function (wi, tpar) {
      var mt = 1 - tpar;
      return {
        x: mt * mt * wi.x1 + 2 * mt * tpar * (wi.x1 + wi.x2) / 2 + tpar * tpar * wi.x2,
        y: mt * mt * wi.y1 + 2 * mt * tpar * ((wi.y1 + wi.y2) / 2 + wi.sag * 2) + tpar * tpar * wi.y2
      };
    },

    perchSpots: function () { return main.perches; },
    allWires: function () { return main.wires; }
  };

  global.CITY = CITY;
})(window);
