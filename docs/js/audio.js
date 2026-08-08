/* HIRUNDO — fully synthesised audio (no assets).
   Summer bed + swallow twitter + weather. Unobtrusive by design. */
(function (global) {
  'use strict';

  var A = {
    ctx: null, ready: false, enabled: true,
    master: null, bedGain: null, windGain: null, rainGain: null, cicadaGain: null,
    windFilter: null, rainFilter: null, noiseBuf: null, padOsc: [], started: false,
    _lastChirp: 0
  };

  function makeNoise(ctx, seconds) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function loopNoise(ctx, dest, type, freq, q, gain) {
    var src = ctx.createBufferSource();
    src.buffer = A.noiseBuf;
    src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    var g = ctx.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(dest);
    src.start();
    return { src: src, filter: f, gain: g };
  }

  A.init = function () {
    if (A.ctx) return;
    var C = global.AudioContext || global.webkitAudioContext;
    if (!C) { A.enabled = false; return; }
    var ctx = new C();
    A.ctx = ctx;
    A.noiseBuf = makeNoise(ctx, 3);

    A.master = ctx.createGain();
    A.master.gain.value = 0.0;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 24; comp.ratio.value = 4;
    A.master.connect(comp); comp.connect(ctx.destination);

    // wind bed; two incommensurate slow swells keep the level moving
    var w = loopNoise(ctx, A.master, 'lowpass', 240, 0.7, 0.0);
    A.windGain = w.gain; A.windFilter = w.filter;
    // a second pole in series: one 12 dB/oct lowpass still hisses at 1–2 kHz
    w.filter.disconnect();
    var w2 = ctx.createBiquadFilter();
    w2.type = 'lowpass'; w2.frequency.value = 240; w2.Q.value = 0.5;
    w.filter.connect(w2); w2.connect(w.gain);
    A.windFilter2 = w2;
    A.windSwell = ctx.createGain(); A.windSwell.gain.value = 0;
    [0.047, 0.083].forEach(function (f, i) {
      var lfo = ctx.createOscillator(); lfo.type = 'sine';
      lfo.frequency.value = f;
      var lg = ctx.createGain(); lg.gain.value = i ? 0.35 : 0.65;
      lfo.connect(lg); lg.connect(A.windSwell); lfo.start();
    });
    A.windSwell.connect(A.windGain.gain);
    // rain bed
    var r = loopNoise(ctx, A.master, 'bandpass', 2600, 0.6, 0.0);
    A.rainGain = r.gain; A.rainFilter = r.filter;
    A.cicadaGain = ctx.createGain(); A.cicadaGain.gain.value = 0.0;
    A.cicadaGain.connect(A.master);

    /* Cicadas are tymbals: a ribbed membrane buckling 120–600 times a second,
       each buckle a damped click near 4 kHz with a quieter ~6 kHz pop on the
       rebound — a rapid click-train, not a tone. Species rhythm on top:
       Cicada orni chops the train into short chirps, Lyristes plebejus runs
       it continuously in slow swells. Each voice is such a click-train
       rendered into a seamless loop buffer. */
    var cLow = ctx.createBiquadFilter();
    cLow.type = 'lowpass'; cLow.frequency.value = 6600; cLow.Q.value = 0.5;
    var cHigh = ctx.createBiquadFilter();
    cHigh.type = 'highpass'; cHigh.frequency.value = 1600;
    A.cicadaGain.disconnect();
    A.cicadaGain.connect(cLow); cLow.connect(cHigh); cHigh.connect(A.master);

    function addPulse(d, sr, t0, f, amp, tau) {
      var n0 = Math.round(t0 * sr), L = Math.round(tau * 7 * sr), N = d.length;
      var w = 2 * Math.PI * f / sr, k = 1 / (tau * sr);
      for (var i = 0; i < L; i++) {
        var n = n0 + i;
        if (n >= N) break;
        d[n] += amp * Math.exp(-i * k) * Math.sin(w * i);
      }
    }

    function renderCicadaSong(kind, seed) {
      var sr = ctx.sampleRate;
      // long loops keep the repetition outside what an ear tracks
      var dur = kind === 'orni' ? 9.7 : 6.9;
      var buf = ctx.createBuffer(1, Math.round(sr * dur), sr);
      var d = buf.getChannelData(0);
      var s2 = seed >>> 0;
      var rnd2 = function () {
        s2 ^= s2 << 13; s2 >>>= 0; s2 ^= s2 >> 17; s2 ^= s2 << 5; s2 >>>= 0;
        return s2 / 4294967296;
      };
      var rate = 320 + rnd2() * 90;                    // tymbal buckles per second
      var t = rnd2() / rate;
      while (t < dur) {
        var period = 1 / (rate * (0.92 + rnd2() * 0.16));
        addPulse(d, sr, t, 3900 + rnd2() * 700, 0.9 + rnd2() * 0.25, 0.0011);     // in-click
        addPulse(d, sr, t + period * 0.46, 6100 + rnd2() * 500, 0.22, 0.0007);    // out-pop
        t += period;
      }
      var N = d.length, i;
      if (kind === 'orni') {
        /* The chirp schedule wanders — varying lengths, drifting gaps,
           quick double-chirps, an occasional near-second pause — because a
           fixed on/off period is audibly a tremolo. */
        var env = new Float32Array(N);
        var tt = 0.10 + rnd2() * 0.2;
        while (tt < dur - 0.3) {
          var on = 0.062 + rnd2() * 0.055;             // 62–117 ms chirp
          var amp = 0.68 + rnd2() * 0.32;              // each at its own strength
          var n0 = Math.round(tt * sr), n1 = Math.round((tt + on) * sr);
          for (var n = n0; n < n1 && n < N; n++) {
            var ph = (n - n0) / sr;
            var atk = Math.min(1, ph / 0.011);
            var rel = Math.min(1, (on - ph) / 0.019);
            env[n] = amp * atk * rel * (0.72 + 0.28 * (ph / on));
          }
          var roll = rnd2();
          var gap = roll < 0.11 ? 0.32 + rnd2() * 0.65   // a real pause
                  : roll < 0.30 ? 0.040 + rnd2() * 0.038 // quick double-chirp
                  : 0.085 + rnd2() * 0.15;               // ordinary wandering gap
          tt += on + gap;
        }
        for (i = 0; i < N; i++) d[i] *= env[i];
      } else {
        // plebejus: two unequal breaths per loop
        for (i = 0; i < N; i++) {
          var x = i / N;
          var swell = 0.30 + 0.42 * Math.sin(Math.PI * x)
                    + 0.28 * Math.max(0, Math.sin(Math.PI * 2 * x + 1.1));
          var rough = 1 + 0.16 * Math.sin(2 * Math.PI * 27 * (i / sr))
                    + 0.09 * Math.sin(2 * Math.PI * 6.3 * (i / sr) + 0.7);
          var edge = Math.min(1, i / (sr * 0.05), (N - i) / (sr * 0.05));
          d[i] *= swell * rough * edge;
        }
      }
      var pk = 0;
      for (i = 0; i < N; i++) if (Math.abs(d[i]) > pk) pk = Math.abs(d[i]);
      if (pk > 0) for (i = 0; i < N; i++) d[i] *= 0.85 / pk;
      return buf;
    }

    /* Two orni whose rhythms drift in and out of phase (different playback
       rates), one plebejus whirring underneath. */
    A.chorus = [];
    [
      { kind: 'orni', seed: 0xA11CE7, pan: -0.55, vol: 0.85, rate: 1.0 },
      { kind: 'orni', seed: 0xB0B0B1, pan: 0.62, vol: 0.42, rate: 0.93 },
      { kind: 'pleb', seed: 0xC0FFEE, pan: 0.12, vol: 0.5, rate: 1.06 }
    ].forEach(function (v) {
      var src = ctx.createBufferSource();
      src.buffer = renderCicadaSong(v.kind, v.seed);
      src.loop = true;
      src.playbackRate.value = v.rate;
      var g = ctx.createGain(); g.gain.value = v.vol;
      src.connect(g);
      if (ctx.createStereoPanner) {
        var pan = ctx.createStereoPanner();
        pan.pan.value = v.pan;
        g.connect(pan); pan.connect(A.cicadaGain);
      } else {
        g.connect(A.cicadaGain);
      }
      src.start(ctx.currentTime + Math.random() * 1.4);
      A.chorus.push({ src: src, gain: g });
    });

    A.insectBus = ctx.createGain();
    A.insectBus.gain.value = 1;
    A.insectBus.connect(A.master);
    A._startInsects();

    // night air: high thin voices on independent slow swells, silent by day
    A.bedGain = ctx.createGain(); A.bedGain.gain.value = 0.0;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.3;
    A.bedGain.connect(lp); lp.connect(A.master);
    [329.63, 493.88, 659.25, 987.77].forEach(function (f, i) {
      var o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = f;
      var g = ctx.createGain(); g.gain.value = 0.0001;
      // independent, incommensurate swells so nothing ever sits still
      var amp = ctx.createOscillator(); amp.type = 'sine';
      amp.frequency.value = 0.023 + i * 0.017;
      var ampG = ctx.createGain(); ampG.gain.value = [0.030, 0.020, 0.013, 0.008][i];
      amp.connect(ampG); ampG.connect(g.gain); amp.start();
      var lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.041 + i * 0.029;
      var lg = ctx.createGain(); lg.gain.value = f * 0.0016;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start();
      o.connect(g); g.connect(A.bedGain); o.start();
      A.padOsc.push(o);
    });

    A.ready = true;
  };

  /* ---- crickets & cicadas ---- */
  A._insectDensity = 0;
  A._insectTone = 0.5;      // 0 = low, slow night cricket … 1 = hot cicada

  /* One insect. `near` decides whether it sits on the next roof or three
     gardens away — a real field is a few loud ones over a wash of distant
     ones, and that contrast is most of what makes it sound alive. */
  A._chirpInsect = function (near) {
    var ctx = A.ctx, t = ctx.currentTime + Math.random() * 0.04;
    var tone = A._insectTone;
    if (near === undefined) near = Math.random() < 0.34;

    var base = 2500 + tone * 3300 + (Math.random() - 0.5) * 1000;
    // crickets alternate short chirps with long trills
    var trill = Math.random() < (tone > 0.5 ? 0.22 : 0.3);
    var pulses = trill
      ? 8 + Math.floor(Math.random() * 9)
      : 2 + Math.floor(Math.random() * (tone > 0.5 ? 5 : 3));
    var period = (tone > 0.5 ? 0.020 : 0.033) * (0.75 + Math.random() * 0.6);
    var peak = (0.075 + Math.random() * 0.065) * (0.6 + tone * 0.5) * (near ? 1.0 : 0.40);

    // a field cricket is very nearly a pure tone; a cicada is buzzier
    var tonal = 1 - tone * 0.5;
    var dest = A.insectBus;
    if (ctx.createStereoPanner) {
      var pan = ctx.createStereoPanner();
      pan.pan.value = (Math.random() * 2 - 1) * (near ? 0.6 : 0.9);
      pan.connect(A.insectBus);
      dest = pan;
    }

    // shared stridulation envelope
    function pulseEnv(g, amp) {
      g.gain.setValueAtTime(0.0001, t);
      var end = 0;
      for (var i = 0; i < pulses; i++) {
        var t0 = t + i * period;
        var shape = trill
          ? (i < 2 ? 0.5 + i * 0.25 : i > pulses - 3 ? 0.55 : 1)   // trills fade in and out
          : 0.7 + 0.3 * Math.sin(i / pulses * Math.PI);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp * shape), t0 + period * 0.35);
        g.gain.exponentialRampToValueAtTime(0.0002, t0 + period * 0.92);
        end = t0 + period;
      }
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
      return end;
    }

    var dur = 0;

    // tonal core
    if (tonal > 0.02) {
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(base, t);
      var vib = ctx.createOscillator(); vib.type = 'sine';
      vib.frequency.value = 5 + Math.random() * 9;
      var vg = ctx.createGain(); vg.gain.value = base * 0.012;
      vib.connect(vg); vg.connect(o.frequency);
      var gt = ctx.createGain();
      dur = pulseEnv(gt, peak * tonal);
      var post = gt;
      if (!near) {                       // distance rolls off the top end
        var soft = ctx.createBiquadFilter();
        soft.type = 'lowpass'; soft.frequency.value = 3800 + Math.random() * 2200;
        gt.connect(soft); post = soft;
      }
      o.connect(gt); post.connect(dest);
      vib.start(t); o.start(t);
      vib.stop(dur + 0.16); o.stop(dur + 0.16);
    }

    // buzzy noise layer — compensated for the bandpass insertion loss
    if (tonal < 0.98) {
      var src = ctx.createBufferSource();
      src.buffer = A.noiseBuf;
      src.playbackRate.value = 0.8 + Math.random() * 0.5;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = base;
      bp.Q.value = (near ? 6 : 4) + Math.random() * 6;
      var gn = ctx.createGain();
      var d2 = pulseEnv(gn, peak * (1 - tonal) * 7.5);
      if (d2 > dur) dur = d2;
      src.connect(bp); bp.connect(gn); gn.connect(dest);
      src.start(t); src.stop(dur + 0.16);
    }
  };

  /* The dusk crickets are a fixed cast of individuals: each owns one carrier
     (~4–5 kHz, nearly pure) and repeats its few-pulse chirp at its own steady
     pace — one close soloist, distant answering voices. */
  A._voices = null;
  function ensureVoices() {
    if (A._voices) return;
    A._voices = [];
    for (var i = 0; i < 5; i++) {
      A._voices.push({
        freq: 3900 + Math.random() * 950,          // this individual's pitch
        period: 0.027 + Math.random() * 0.009,     // its pulse rate
        pulses: 3 + (Math.random() < 0.4 ? 1 : 0), // its chirp length
        gap: 0.62 + Math.random() * 0.85,          // its steady repeat interval
        pan: (Math.random() * 2 - 1) * 0.85,
        vol: i === 0 ? 1.0 : 0.18 + Math.random() * 0.4,   // one close, the rest far
        next: Math.random() * 1.8
      });
    }
  }

  A._cricketVoice = function (v) {
    var ctx = A.ctx, t = ctx.currentTime + 0.01;
    var dest = A.insectBus;
    if (ctx.createStereoPanner) {
      var pan = ctx.createStereoPanner();
      pan.pan.value = v.pan;
      pan.connect(A.insectBus);
      dest = pan;
    }
    // very nearly a pure tone, with a whisper of second partial for body
    var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = v.freq;
    var o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = v.freq * 2;
    var g = ctx.createGain(), g2 = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g2.gain.setValueAtTime(0.0001, t);
    var peak = 0.085 * v.vol;
    var end = t;
    for (var i = 0; i < v.pulses; i++) {
      var t0 = t + i * v.period;
      var s = 0.75 + 0.25 * Math.sin((i + 0.5) / v.pulses * Math.PI);
      g.gain.exponentialRampToValueAtTime(peak * s, t0 + v.period * 0.4);
      g.gain.exponentialRampToValueAtTime(0.0002, t0 + v.period * 0.95);
      g2.gain.exponentialRampToValueAtTime(peak * s * 0.10, t0 + v.period * 0.4);
      g2.gain.exponentialRampToValueAtTime(0.0002, t0 + v.period * 0.95);
      end = t0 + v.period;
    }
    g.gain.exponentialRampToValueAtTime(0.0001, end + 0.04);
    g2.gain.exponentialRampToValueAtTime(0.0001, end + 0.04);
    var post = g;
    if (v.vol < 0.6) {                 // distance dulls the top end
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 4400;
      g.connect(lp); post = lp;
    }
    o.connect(g); o2.connect(g2);
    post.connect(dest); g2.connect(dest);
    o.start(t); o2.start(t);
    o.stop(end + 0.1); o2.stop(end + 0.1);
  };

  A._startInsects = function () {
    if (A._insectTimer) return;
    A._insectTimer = setInterval(function () {
      if (!A.ready || !A.enabled || A._insectDensity < 0.02) return;
      if (A.ctx.state !== 'running') return;
      var d = A._insectDensity;
      // long evening calls, dense enough to feel like a FLOCK talking:
      // at full factors roughly one every 1.5 s, often answered by another
      if (Math.random() < (A._swCallD || 0) * 0.225) {
        A.longCall();
        if (Math.random() < 0.35) {
          // the answer only comes if the calling is still on (rain kills it)
          setTimeout(function () {
            if (A.enabled && (A._swCallD || 0) > 0.02) A.longCall();
          }, 140 + Math.random() * 320);
        }
      }
      if (A._insectTone < 0.35) {
        // dusk: the fixed cast of crickets, each on its own clock
        ensureVoices();
        for (var i = 0; i < A._voices.length; i++) {
          var v = A._voices[i];
          v.next -= 0.13;
          if (v.next <= 0) {
            // slight jitter around the voice's own interval
            v.next = v.gap * (0.94 + Math.random() * 0.12);
            if (Math.random() < d * (0.5 + v.vol * 0.5)) A._cricketVoice(v);
          }
        }
      } else {
        // daytime cicada regime: the loose stochastic field
        if (Math.random() < d * 0.26) A._chirpInsect(true);
        if (Math.random() < d * 0.58) A._chirpInsect(false);
        if (Math.random() < d * 0.28) {
          setTimeout(function () { A._chirpInsect(false); }, 40 + Math.random() * 200);
        }
      }
    }, 130);
  };

  A.resume = function () {
    if (!A.ctx) A.init();
    if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
  };

  A.setEnabled = function (on) {
    A.enabled = !!on;
    if (!A.ctx) { if (on) A.init(); }
    if (A.master && A.ctx) {
      A.master.gain.cancelScheduledValues(A.ctx.currentTime);
      A.master.gain.setTargetAtTime(A.enabled ? 0.85 : 0.0, A.ctx.currentTime, 0.25);
    }
  };

  /* Live mix, all 0..1. `evening` is the insect season of the day: silent
     at noon, loudest at dusk. */
  A.setAmbience = function (wind, rain, warmth, night, alt, evening, swCall) {
    alt = alt || 0;
    evening = evening === undefined ? 0 : evening;
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime, k = 0.6;
    // the wind is the sound of altitude
    var windLvl = (0.010 + wind * 0.030) * (1 + alt * 2.6);
    A.windGain.gain.setTargetAtTime(windLvl, t, k);
    A.windSwell.gain.setTargetAtTime(windLvl * 0.55, t, k);   // ±55% breathing
    // Keep it below the band where broadband noise reads as breaking surf.
    var wf = 300 + wind * 520 + alt * 380;
    A.windFilter.frequency.setTargetAtTime(wf, t, k);
    if (A.windFilter2) A.windFilter2.frequency.setTargetAtTime(wf, t, k);
    A.rainGain.gain.setTargetAtTime(rain * 0.075, t, k);
    A.cicadaGain.gain.setTargetAtTime(evening * 0.034, t, 2.2);
    A.bedGain.gain.setTargetAtTime(night * 0.032, t, 2.5);   // silent by day
    // rain and wind quiet the insects
    A._insectDensity = Math.max(0, evening * (1 - rain * 2.0) * (1 - wind * 0.5));
    /* Long swallow calls: the game hands in a ready density — its own
       mid-evening curve × flock size × strength, zeroed in rain upstream.
       Wind still leans on it here like on everything airborne. */
    A._swCallD = Math.min(1, swCall === undefined ? 0 : swCall) * (1 - wind * 0.4);
    A._insectTone = A._insectTone + (Math.max(0, 0.42 - evening * 0.34) - A._insectTone) * 0.05;
  };

  /* The long evening call: a drawn-out "peeeee" of a swallow sweeping past.
     Three contours — a sailing glide down, a held note with a falling tail,
     and a quick rise into a long descent. Quieter than the everyday chirps
     and much rarer, so it colours the background without covering it. */
  /* The feeding-frenzy shriek: LOUD, bright and rising, and it ends with a
     hard cut — never a fade (a fade is what read as plaintive). Harmonics
     give it squeal, not flute. It usually comes as a volley:
     "iiiii! iiiii! iiiiiiiiiii!" */
  A.longCall = function () {
    if (!A.ready || !A.enabled) return;
    var ctx = A.ctx, t = ctx.currentTime;
    var kind = Math.floor(Math.random() * 3);
    var base = 4200 + Math.random() * 1400;
    var pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    var dest = A.master;
    if (pan) { pan.pan.value = (Math.random() * 2 - 1) * 0.7; pan.connect(A.master); dest = pan; }
    var peak = 0.085 + Math.random() * 0.02;

    function shriek(t0, d, mul) {
      /* Locked 1:2:3 partials ring like a doorbell. A living voice is one
         dominant tone, a SOFTLY DETUNED second partial that beats gently,
         non-periodic micro-jitter in the pitch (noise-driven — roughness,
         not a warble), and a breath of air under it. */
      var f0 = base * mul;
      var g = ctx.createGain();
      /* Triangle, not sine: the odd harmonics give the note the hard little
         edge of a SQUEAK — a pure sine reads as somebody whistling. */
      var o1 = ctx.createOscillator(); o1.type = 'triangle';
      var o2 = ctx.createOscillator(); o2.type = 'sine';
      var g2 = ctx.createGain(); g2.gain.value = 0.30;
      [o1, o2].forEach(function (o, i) {
        var f = i ? f0 * 2.013 : f0;      // detuned, never bell-locked
        /* the "p" of "pi!": a tiny overshoot from ABOVE at onset — a
           consonant, not a swell */
        o.frequency.setValueAtTime(f * 1.12, t0);
        o.frequency.exponentialRampToValueAtTime(f, t0 + 0.022);
        // and from there the note only ever RISES
        o.frequency.exponentialRampToValueAtTime(f * 1.08, t0 + d);
      });
      var nz = ctx.createBufferSource(); nz.buffer = A.noiseBuf; nz.loop = true;
      nz.playbackRate.value = 0.5 + Math.random() * 0.5;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 30;
      var jg = ctx.createGain(); jg.gain.value = f0 * 0.007;
      nz.connect(lp); lp.connect(jg);
      jg.connect(o1.frequency); jg.connect(o2.frequency);
      var br = ctx.createBufferSource(); br.buffer = A.noiseBuf;
      br.playbackRate.value = 1.2;
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = f0; bp.Q.value = 9;
      var bg = ctx.createGain(); bg.gain.value = 0.35;
      br.connect(bp); bp.connect(bg); bg.connect(g);
      o1.connect(g); o2.connect(g2); g2.connect(g);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
      g.gain.setValueAtTime(peak, t0 + d - 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.025);  // hard cut
      g.connect(dest);
      var end = t0 + d + 0.05;
      o1.start(t0); o2.start(t0); nz.start(t0); br.start(t0);
      o1.stop(end); o2.stop(end); nz.stop(end); br.stop(end);
    }

    if (kind === 0) {
      shriek(t, 0.55 + Math.random() * 0.3, 1);            // iiiiiiiiii!
    } else if (kind === 1) {
      shriek(t, 0.26, 1);                                  // iiiii! iiiii!
      shriek(t + 0.38, 0.30, 1.04);
    } else {
      shriek(t, 0.22, 1);                                  // iiiii! iiiii! iiiiiiiiiii!
      shriek(t + 0.33, 0.22, 1.05);
      shriek(t + 0.66, 0.55 + Math.random() * 0.25, 1.09);
    }
  };

  function env(g, t0, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  /* The swallow's twitter: a fast rising-falling whistle with a rattle tail. */
  A.chirp = function (bright, vol) {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    if (t - A._lastChirp < 0.045) return;
    A._lastChirp = t;
    bright = bright === undefined ? 0.5 : bright;
    vol = (vol === undefined ? 1 : vol) * 0.10;
    var base = 3200 + bright * 2600 + Math.random() * 900;
    var o = A.ctx.createOscillator(); o.type = 'sine';
    var g = A.ctx.createGain();
    var pan = A.ctx.createStereoPanner ? A.ctx.createStereoPanner() : null;
    o.frequency.setValueAtTime(base * 0.62, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.026);
    o.frequency.exponentialRampToValueAtTime(base * 0.80, t + 0.075);
    env(g, t, 0.012, 0.075, vol);
    o.connect(g);
    if (pan) { pan.pan.value = (Math.random() * 2 - 1) * 0.55; g.connect(pan); pan.connect(A.master); }
    else g.connect(A.master);
    o.start(t); o.stop(t + 0.13);

    if (Math.random() < 0.4) {
      var o2 = A.ctx.createOscillator(); o2.type = 'square';
      var g2 = A.ctx.createGain();
      o2.frequency.setValueAtTime(base * 1.1, t + 0.07);
      o2.frequency.linearRampToValueAtTime(base * 0.9, t + 0.15);
      var lfo = A.ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 46;
      var lg = A.ctx.createGain(); lg.gain.value = base * 0.16;
      lfo.connect(lg); lg.connect(o2.frequency); lfo.start(t + 0.07); lfo.stop(t + 0.17);
      env(g2, t + 0.07, 0.01, 0.07, vol * 0.35);
      o2.connect(g2);
      if (pan) g2.connect(pan); else g2.connect(A.master);
      o2.start(t + 0.07); o2.stop(t + 0.18);
    }
  };

  A.eat = function (pitch) {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    var o = A.ctx.createOscillator(); o.type = 'triangle';
    var g = A.ctx.createGain();
    var f = 900 + (pitch || 0) * 90;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.7, t + 0.05);
    env(g, t, 0.005, 0.055, 0.045);
    o.connect(g); g.connect(A.master);
    o.start(t); o.stop(t + 0.08);
  };

  A.join = function () {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    [0, 0.09, 0.18].forEach(function (d, i) {
      var o = A.ctx.createOscillator(); o.type = 'sine';
      var g = A.ctx.createGain();
      o.frequency.setValueAtTime([784, 1046, 1318][i], t + d);
      env(g, t + d, 0.01, 0.22, 0.05);
      o.connect(g); g.connect(A.master);
      o.start(t + d); o.stop(t + d + 0.3);
    });
  };

  A.levelUp = function () {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
      var d = i * 0.085;
      var o = A.ctx.createOscillator(); o.type = i > 2 ? 'sine' : 'triangle';
      var g = A.ctx.createGain();
      o.frequency.value = f;
      env(g, t + d, 0.015, 0.5, 0.075);
      o.connect(g); g.connect(A.master);
      o.start(t + d); o.stop(t + d + 0.7);
    });
  };

  A.boost = function () {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    var s = A.ctx.createBufferSource(); s.buffer = A.noiseBuf;
    var f = A.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(3400, t + 0.25);
    var g = A.ctx.createGain();
    env(g, t, 0.03, 0.28, 0.055);
    s.connect(f); f.connect(g); g.connect(A.master);
    s.start(t); s.stop(t + 0.35);
  };

  A.thunder = function (near) {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    var s = A.ctx.createBufferSource(); s.buffer = A.noiseBuf; s.loop = true;
    var f = A.ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(near ? 900 : 400, t);
    f.frequency.exponentialRampToValueAtTime(70, t + 2.2);
    var g = A.ctx.createGain();
    var peak = near ? 0.30 : 0.13;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.05);
    g.gain.exponentialRampToValueAtTime(peak * 0.5, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    s.connect(f); f.connect(g); g.connect(A.master);
    s.start(t); s.stop(t + 2.8);
  };

  /* The clatter of a pigeon flock leaving a roof. */
  A.flush = function () {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    for (var i = 0; i < 9; i++) {
      var d = i * 0.045 + Math.random() * 0.05;
      var s = A.ctx.createBufferSource();
      s.buffer = A.noiseBuf;
      s.playbackRate.value = 0.6 + Math.random() * 0.8;
      var f = A.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 700 + Math.random() * 1400; f.Q.value = 1.1;
      var g = A.ctx.createGain();
      env(g, t + d, 0.008, 0.075, 0.035 + Math.random() * 0.025);
      s.connect(f); f.connect(g); g.connect(A.master);
      s.start(t + d); s.stop(t + d + 0.14);
    }
  };

  /* A mid-air knock with another bird: costs tempo. */
  A.bump = function () {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    var o = A.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(320, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.16);
    var g = A.ctx.createGain(); env(g, t, 0.005, 0.18, 0.10);
    o.connect(g); g.connect(A.master); o.start(t); o.stop(t + 0.24);
    var s = A.ctx.createBufferSource(); s.buffer = A.noiseBuf;
    var bf = A.ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 1100; bf.Q.value = 0.7;
    var g2 = A.ctx.createGain(); env(g2, t, 0.005, 0.12, 0.055);
    s.connect(bf); bf.connect(g2); g2.connect(A.master); s.start(t); s.stop(t + 0.18);
  };

  /* A bird clipping a power line: crackle ticks and a thin falling whine. */
  A._lastZap = 0;
  A.zap = function () {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    if (t - A._lastZap < 0.09) return;
    A._lastZap = t;
    // crackle: sharp noise ticks, each through its own bright bandpass
    var ticks = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (var i = 0; i < ticks; i++) {
      var d = i * (0.026 + Math.random() * 0.03);
      var s = A.ctx.createBufferSource();
      s.buffer = A.noiseBuf;
      s.playbackRate.value = 1.3 + Math.random() * 0.9;
      var f = A.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 3200 + Math.random() * 2600;
      f.Q.value = 1.6;
      var g = A.ctx.createGain();
      env(g, t + d, 0.003, 0.045, 0.13 * (1 - i * 0.28));
      s.connect(f); f.connect(g); g.connect(A.master);
      s.start(t + d); s.stop(t + d + 0.09);
    }
    // the electric whine: a fast descending tone with a shiver of FM
    var o = A.ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(2900 + Math.random() * 700, t);
    o.frequency.exponentialRampToValueAtTime(240, t + 0.11);
    var sh = A.ctx.createOscillator(); sh.type = 'square'; sh.frequency.value = 170;
    var shg = A.ctx.createGain(); shg.gain.value = 420;
    sh.connect(shg); shg.connect(o.frequency);
    var hp = A.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    var g2 = A.ctx.createGain();
    env(g2, t, 0.004, 0.10, 0.055);
    o.connect(hp); hp.connect(g2); g2.connect(A.master);
    sh.start(t); o.start(t);
    sh.stop(t + 0.14); o.stop(t + 0.14);
  };

  A.hit = function () {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    var o = A.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.32);
    var g = A.ctx.createGain(); env(g, t, 0.006, 0.36, 0.22);
    o.connect(g); g.connect(A.master); o.start(t); o.stop(t + 0.42);
    var s = A.ctx.createBufferSource(); s.buffer = A.noiseBuf;
    var bf = A.ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 1500; bf.Q.value = 0.8;
    var g2 = A.ctx.createGain(); env(g2, t, 0.005, 0.2, 0.10);
    s.connect(bf); bf.connect(g2); g2.connect(A.master); s.start(t); s.stop(t + 0.25);
  };

  A.gameOver = function () {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    [440, 349.23, 293.66, 220].forEach(function (f, i) {
      var d = i * 0.18;
      var o = A.ctx.createOscillator(); o.type = 'triangle';
      var g = A.ctx.createGain(); o.frequency.value = f;
      env(g, t + d, 0.03, 0.8, 0.07);
      o.connect(g); g.connect(A.master); o.start(t + d); o.stop(t + d + 1.0);
    });
  };

  A.ui = function (up) {
    if (!A.ready || !A.enabled) return;
    var t = A.ctx.currentTime;
    var o = A.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(up ? 660 : 520, t);
    o.frequency.exponentialRampToValueAtTime(up ? 990 : 390, t + 0.06);
    var g = A.ctx.createGain(); env(g, t, 0.005, 0.08, 0.05);
    o.connect(g); g.connect(A.master); o.start(t); o.stop(t + 0.12);
  };

  global.SND = A;
})(window);
