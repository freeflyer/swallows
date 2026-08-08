/* HIRUNDO — time-of-day palettes, weather, level plan */
(function (global) {
  'use strict';

  /* Accepts "#rgb", "#rrggbb" and "rgb()/rgba()" — blended palettes are
     handed back in as inputs, so every helper must survive its own output. */
  function hex2rgb(h) {
    if (typeof h !== 'string') return [0, 0, 0];
    if (h.charCodeAt(0) === 114 /* r */) {
      var m = h.match(/-?\d+(\.\d+)?/g);
      if (m && m.length >= 3) return [+m[0], +m[1], +m[2]];
      return [0, 0, 0];
    }
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return [r || 0, g || 0, b || 0];
  }
  function ch(v) { v = Math.round(v); return v < 0 ? 0 : v > 255 ? 255 : v; }
  function rgb2css(c, a) {
    return 'rgba(' + ch(c[0]) + ',' + ch(c[1]) + ',' + ch(c[2]) + ',' + (a === undefined ? 1 : a) + ')';
  }
  function mixRGB(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function mixHex(a, b, t) { return rgb2css(mixRGB(hex2rgb(a), hex2rgb(b), t)); }

  /* Each stage: sky stops top->bottom, sun, four city layers far->near, accents. */
  var STAGES = {
    dawn: {
      nameKey: 'lvlDawn',
      sky: ['#20294f', '#453f78', '#8a5f8e', '#e8a184', '#f7c9a0'],
      sun: { x: 0.72, y: 0.70, r: 0.10, core: '#fff0d0', glow: '#ffb877', power: 0.75 },
      layers: ['#54608c', '#414c76', '#2f375a', '#1e2340'],
      windowCol: '#ffd9a0', windowLit: 0.30,
      haze: '#e8a184', hazeA: 0.24,
      bird: '#161428', birdAccent: '#c2603c',
      stars: 0.45, ambient: '#5b5f92', grade: 'rgba(90,70,130,0.16)'
    },
    morning: {
      nameKey: 'lvlMorning',
      sky: ['#4fbde4', '#7fd2ea', '#b3e4ef', '#ffe9c8', '#fff3dd'],
      sun: { x: 0.80, y: 0.62, r: 0.075, core: '#fffdf0', glow: '#ffe6a8', power: 0.9 },
      layers: ['#bdd2e4', '#95b1cd', '#6b8bb0', '#3f5f8b'],
      windowCol: '#fff4d2', windowLit: 0.06,
      haze: '#ffe9c8', hazeA: 0.22,
      bird: '#141327', birdAccent: '#c2603c',
      stars: 0, ambient: '#cfe6f2', grade: 'rgba(255,235,190,0.10)'
    },
    noon: {
      nameKey: 'lvlNoon',
      sky: ['#1f8fd0', '#3fa6dd', '#79c8e8', '#bde5f2', '#e2f4f9'],
      sun: { x: 0.5, y: 0.14, r: 0.055, core: '#ffffff', glow: '#ffffff', power: 1.0 },
      layers: ['#b9d3e2', '#8fb4cd', '#6592b4', '#3e6a95'],
      windowCol: '#ffffff', windowLit: 0.03,
      haze: '#dff2fa', hazeA: 0.18,
      bird: '#101024', birdAccent: '#c2603c',
      stars: 0, ambient: '#e6f5fb', grade: 'rgba(200,240,255,0.06)'
    },
    afternoon: {
      nameKey: 'lvlAfternoon',
      sky: ['#2b93cc', '#54abda', '#93cfe6', '#d6ebe9', '#ffe7c4'],
      sun: { x: 0.24, y: 0.26, r: 0.062, core: '#fffbe8', glow: '#ffe9b0', power: 0.95 },
      layers: ['#c6d2d9', '#9dadbb', '#74889d', '#4c6178'],
      windowCol: '#fff0cc', windowLit: 0.05,
      haze: '#ffe7c4', hazeA: 0.20,
      bird: '#121223', birdAccent: '#c2603c',
      stars: 0, ambient: '#dfeaef', grade: 'rgba(255,225,180,0.09)'
    },
    golden: {
      nameKey: 'lvlGolden',
      sky: ['#3f9dc4', '#79b8cc', '#ffc98a', '#ffab63', '#ff9d55'],
      sun: { x: 0.78, y: 0.58, r: 0.095, core: '#fff4cd', glow: '#ffb662', power: 1.15 },
      layers: ['#dcb997', '#b78e72', '#835f52', '#4d3739'],
      windowCol: '#ffd591', windowLit: 0.22,
      haze: '#ffb066', hazeA: 0.28,
      bird: '#16101c', birdAccent: '#e0764a',
      stars: 0, ambient: '#ffcf9a', grade: 'rgba(255,160,90,0.14)'
    },
    sunset: {
      nameKey: 'lvlSunset',
      sky: ['#33265f', '#6b3474', '#c0508a', '#ff8b5e', '#ffc46b'],
      sun: { x: 0.83, y: 0.74, r: 0.11, core: '#ffeab0', glow: '#ff7a52', power: 1.1 },
      layers: ['#8a5279', '#673a63', '#48284c', '#2b1834'],
      windowCol: '#ffcf8a', windowLit: 0.38,
      haze: '#ff8b5e', hazeA: 0.26,
      bird: '#120d1c', birdAccent: '#e8764a',
      stars: 0.15, ambient: '#c86a7a', grade: 'rgba(190,70,110,0.16)'
    },
    dusk: {
      nameKey: 'lvlDusk',
      sky: ['#111a44', '#282a5e', '#4d3a72', '#8a557f', '#d98a6d'],
      sun: { x: 0.88, y: 0.84, r: 0.08, core: '#ffd6a0', glow: '#e0704f', power: 0.6 },
      layers: ['#4e4877', '#3a355e', '#282447', '#17142c'],
      windowCol: '#ffce85', windowLit: 0.55,
      haze: '#8a557f', hazeA: 0.24,
      bird: '#0d0b18', birdAccent: '#d4694a',
      stars: 0.55, ambient: '#5a5083', grade: 'rgba(60,50,120,0.20)'
    },
    storm: {
      nameKey: 'lvlStorm',
      sky: ['#1d2732', '#2c3945', '#425059', '#5c6870', '#7b848a'],
      sun: { x: 0.6, y: 0.5, r: 0.0, core: '#ffffff', glow: '#ffffff', power: 0 },
      layers: ['#616b74', '#4b545e', '#373e47', '#232830'],
      windowCol: '#ffdca8', windowLit: 0.42,
      haze: '#8b949a', hazeA: 0.30,
      bird: '#0c0f14', birdAccent: '#b8563a',
      stars: 0, ambient: '#7d868d', grade: 'rgba(40,55,70,0.22)'
    },
    night: {
      nameKey: 'lvlNight',
      sky: ['#05081c', '#0b1230', '#152049', '#22305e', '#334272'],
      sun: { x: 0.2, y: 0.2, r: 0.038, core: '#f2f6ff', glow: '#9fb6e8', power: 0.45 },
      layers: ['#2d3862', '#212a4c', '#161c36', '#0b0f20'],
      windowCol: '#ffd08a', windowLit: 0.62,
      haze: '#22305e', hazeA: 0.30,
      bird: '#07060f', birdAccent: '#c2603c',
      stars: 1.0, ambient: '#33406e', grade: 'rgba(20,30,80,0.24)'
    }
  };

  /* Weather profiles. Sun is deliberately the most common. */
  var WEATHER = {
    clear: { key: 'clear', nameKey: 'wClear', wind: 0.12, gust: 0.0, rain: 0, lightning: 0, insectLow: 0.0, fog: 0.0 },
    breeze: { key: 'breeze', nameKey: 'wClear', wind: 0.35, gust: 0.35, rain: 0, lightning: 0, insectLow: 0.05, fog: 0.02 },
    wind: { key: 'wind', nameKey: 'wWind', wind: 0.8, gust: 1.0, rain: 0, lightning: 0, insectLow: 0.2, fog: 0.05 },
    rain: { key: 'rain', nameKey: 'wRain', wind: 0.45, gust: 0.45, rain: 0.6, lightning: 0, insectLow: 0.85, fog: 0.22 },
    storm: { key: 'storm', nameKey: 'wStorm', wind: 1.0, gust: 1.35, rain: 1.0, lightning: 1, insectLow: 1.0, fog: 0.30 }
  };

  /* Each level advances the hour, adds one world element (`adds` is the
     announcement key, `feat` is cumulative) and may unlock a formation. */
  var LEVELS = [
    { stage: 'morning', weather: 'clear', quota: 190, adds: null, unlock: null, ceil: 0,
      feat: {} },
    /* pigeons ramp in beside the first falcons — the decoy must exist as soon
       as there is something to decoy (the value scales the spawn rate) */
    { stage: 'noon', weather: 'clear', quota: 270, adds: 'newThermals', unlock: 'line', ceil: 0,
      feat: { thermals: 1, falcon: 1, pigeons: 0.5 } },
    { stage: 'afternoon', weather: 'breeze', quota: 350, adds: 'newWires', unlock: 'ball', ceil: 0,
      feat: { thermals: 1, wires: 1, falcon: 1, pigeons: 0.75 } },
    { stage: 'golden', weather: 'clear', quota: 430, adds: 'newPigeons', unlock: 'wheel', ceil: 0,
      feat: { thermals: 1, wires: 1, pigeons: 0.75, towers: 1, falcon: 1 } },
    { stage: 'sunset', weather: 'clear', quota: 510, adds: 'newFalcon', unlock: 'escape', ceil: 0,
      feat: { thermals: 1, wires: 1, pigeons: 0.75, falcon: 1, towers: 1 } },
    { stage: 'dusk', weather: 'rain', quota: 590, adds: 'newRain', unlock: 'wheel', ceil: 0,
      feat: { thermals: 1, wires: 1, pigeons: 0.75, falcon: 1, towers: 1, rain: 1, mayfly: 1 } },
    /* 'storm' is WEATHER, not an hour — as a stage it printed «Гроза · ясно».
       The hour here is deep dusk; the level merely OPENS in a storm. */
    { stage: 'dusk', weather: 'storm', quota: 670, adds: 'newStorm', unlock: 'split', ceil: 0,
      feat: { thermals: 1, wires: 1, pigeons: 0.75, falcon: 1, towers: 1, rain: 1, mayfly: 1, shear: 1, wind: 1 } },
    { stage: 'night', weather: 'clear', quota: 750, adds: 'newLamps', unlock: 'funnel', ceil: 0,
      feat: { thermals: 1, wires: 1, pigeons: 0.75, falcon: 1, towers: 1, mayfly: 1, lamps: 1 } },
    { stage: 'dawn', weather: 'breeze', quota: 840, adds: 'newCranes', unlock: null, ceil: 0,
      feat: { thermals: 1, wires: 1, pigeons: 0.75, falcon: 1, towers: 1, mayfly: 1, lamps: 1, cranes: 1 } },
    { stage: 'morning', weather: 'wind', quota: 930, adds: 'newGulls', unlock: null, ceil: 0,
      feat: { thermals: 1, wires: 1, pigeons: 0.75, falcon: 1, towers: 1, mayfly: 1, lamps: 1, cranes: 1, wind: 1, gulls: 1 } }
  ];

  // hours only — 'storm' lives in WEATHER, never here
  var LOOP_STAGES = ['morning', 'noon', 'golden', 'afternoon', 'sunset', 'dusk', 'night', 'dawn'];
  var LOOP_WEATHER = ['clear', 'clear', 'clear', 'breeze', 'clear', 'wind', 'rain', 'clear', 'storm', 'clear'];

  function levelPlan(n, rnd) {
    if (n <= LEVELS.length) {
      var p = LEVELS[n - 1];
      return {
        stage: p.stage, weather: p.weather, quota: p.quota, adds: p.adds,
        unlock: p.unlock, ceil: p.ceil, feat: p.feat, n: n
      };
    }
    var i = n - 1;
    var st = LOOP_STAGES[i % LOOP_STAGES.length];
    var w = LOOP_WEATHER[(i * 3 + 1) % LOOP_WEATHER.length];
    if (st === 'night' && w === 'storm') w = 'clear';
    var k = n - LEVELS.length;
    return {
      stage: st, weather: w, quota: 930 + k * 70, adds: k % 3 === 1 ? 'newMore' : null, n: n,
      unlock: null, ceil: Math.min(0.42, 0.30 + k * 0.02),
      feat: {
        thermals: 1, wires: 1, pigeons: 0.75, towers: 1, mayfly: 1, cranes: 1, wind: 2,
        falcon: Math.min(4, 1 + Math.ceil(k / 3)),
        gulls: Math.min(3, 1 + Math.floor(k / 4)),
        lamps: st === 'night' || st === 'dusk' ? 1 : 0,
        rain: w === 'rain' || w === 'storm' ? 1 : 0,
        shear: w === 'storm' ? 1 : 0
      }
    };
  }

  /* Blend two stage palettes for smooth level transitions. */
  function blend(a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    var out = {
      nameKey: t < 0.5 ? a.nameKey : b.nameKey,
      sky: [], layers: [],
      sun: {
        x: a.sun.x + (b.sun.x - a.sun.x) * t,
        y: a.sun.y + (b.sun.y - a.sun.y) * t,
        r: a.sun.r + (b.sun.r - a.sun.r) * t,
        core: mixHex(a.sun.core, b.sun.core, t),
        glow: mixHex(a.sun.glow, b.sun.glow, t),
        power: a.sun.power + (b.sun.power - a.sun.power) * t
      },
      windowCol: mixHex(a.windowCol, b.windowCol, t),
      windowLit: a.windowLit + (b.windowLit - a.windowLit) * t,
      haze: mixHex(a.haze, b.haze, t),
      hazeA: a.hazeA + (b.hazeA - a.hazeA) * t,
      bird: mixHex(a.bird, b.bird, t),
      birdAccent: mixHex(a.birdAccent, b.birdAccent, t),
      stars: a.stars + (b.stars - a.stars) * t,
      ambient: mixHex(a.ambient, b.ambient, t),
      grade: t < 0.5 ? a.grade : b.grade
    };
    for (var i = 0; i < a.sky.length; i++) out.sky.push(mixHex(a.sky[i], b.sky[i], t));
    for (var j = 0; j < a.layers.length; j++) out.layers.push(mixHex(a.layers[j], b.layers[j], t));
    return out;
  }

  function blendWeather(a, b, t) {
    var o = {};
    for (var k in a) {
      if (typeof a[k] === 'number') o[k] = a[k] + (b[k] - a[k]) * t;
      else o[k] = t < 0.5 ? a[k] : b[k];
    }
    return o;
  }

  global.PAL = {
    STAGES: STAGES, WEATHER: WEATHER, LEVELS: LEVELS,
    levelPlan: levelPlan, blend: blend, blendWeather: blendWeather,
    mixHex: mixHex, hex2rgb: hex2rgb, rgb2css: rgb2css, mixRGB: mixRGB
  };
})(window);
