/* HIRUNDO — menus, settings, localization binding */
(function (global) {
  'use strict';

  var el = {};
  var soundOn = true;
  var settingsFrom = 'menu';

  function $(id) { return document.getElementById(id); }

  function applyI18n() {
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = global.I18N.t(nodes[i].getAttribute('data-i18n'));
    }
    el.soundVal.textContent = global.I18N.t(soundOn ? 'on' : 'off');
    var btns = el.langGrid.querySelectorAll('button');
    for (var b = 0; b < btns.length; b++) {
      btns[b].classList.toggle('sel', btns[b].dataset.lang === global.I18N.lang);
    }
  }

  function show(name) {
    ['menu', 'settings', 'pause', 'over'].forEach(function (k) {
      el[k].classList.toggle('hidden', k !== name);
    });
    el.overlay.classList.toggle('hidden', name === null);
    document.body.classList.toggle('playing', name === null);
  }

  var UI = {
    init: function () {
      el.overlay = $('overlay');
      el.menu = $('screen-menu');
      el.settings = $('screen-settings');
      el.pause = $('screen-pause');
      el.over = $('screen-over');
      el.langGrid = $('lang-grid');
      el.soundVal = $('sound-val');
      el.finalScore = $('final-score');
      el.bestScore = $('best-score');
      el.newBest = $('new-best');

      // language buttons
      global.I18N.order.forEach(function (code) {
        var b = document.createElement('button');
        b.className = 'lang';
        b.dataset.lang = code;
        b.textContent = global.I18N.nameOf(code);
        b.addEventListener('click', function () {
          global.I18N.set(code);
          applyI18n();
          global.SND.ui(true);
        });
        el.langGrid.appendChild(b);
      });

      try {
        var s = localStorage.getItem('hirundo.sound');
        if (s !== null) soundOn = s === '1';
      } catch (e) {}

      $('btn-play').addEventListener('click', function () {
        global.SND.resume(); global.SND.setEnabled(soundOn); global.SND.ui(true);
        show(null); global.GAME.start();
      });
      $('btn-settings').addEventListener('click', function () {
        settingsFrom = 'menu'; global.SND.ui(true); show('settings');
      });
      $('btn-settings-pause').addEventListener('click', function () {
        settingsFrom = 'pause'; global.SND.ui(true); show('settings');
      });
      $('btn-back').addEventListener('click', function () {
        global.SND.ui(false); show(settingsFrom);
      });
      $('btn-sound').addEventListener('click', function () {
        soundOn = !soundOn;
        try { localStorage.setItem('hirundo.sound', soundOn ? '1' : '0'); } catch (e) {}
        global.SND.resume();
        global.SND.setEnabled(soundOn);
        applyI18n();
        if (soundOn) global.SND.chirp(0.7, 1);
      });
      $('btn-resume').addEventListener('click', function () {
        global.SND.ui(true); UI.resume();
      });
      $('btn-restart-pause').addEventListener('click', function () {
        global.SND.ui(true); show(null); global.GAME.start();
      });
      $('btn-restart').addEventListener('click', function () {
        global.SND.ui(true); show(null); global.GAME.start();
      });
      $('btn-menu').addEventListener('click', function () {
        global.SND.ui(false); UI.showMenu();
      });
      $('btn-pause').addEventListener('click', function () {
        if (global.GAME.state === 'play') UI.pause();
      });
      el.btnForm = $('btn-form');
      el.formName = $('form-name');
      el.formGlyph = $('form-glyph');
      el.btnForm.addEventListener('click', function (e) {
        e.stopPropagation();
        global.GAME.callFlock();
      });

      global.addEventListener('blur', function () {
        if (global.GAME.state === 'play') UI.pause();
      });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden && global.GAME.state === 'play') UI.pause();
      });

      // landscape lock works only for installed apps / fullscreen;
      // elsewhere it is a silent no-op
      try {
        if (screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(function () {});
        }
      } catch (e) {}

      applyI18n();
      global.SND.setEnabled(soundOn);
      show('menu');
    },

    showMenu: function () {
      global.GAME.state = 'menu';
      global.GAME.demo();
      show('menu');
    },

    pause: function () {
      global.GAME.state = 'paused';
      show('pause');
    },

    resume: function () {
      global.GAME.state = 'play';
      global.GAME.last = performance.now();
      show(null);
    },

    gameOver: function (score, best, causeKey) {
      el.finalScore.textContent = String(score);
      el.bestScore.textContent = String(best);
      var c = document.getElementById('death-cause');
      if (c) c.textContent = causeKey ? global.I18N.t(causeKey) : '';
      el.newBest.classList.toggle('hidden', score < best || score === 0);
      if (el.btnForm) el.btnForm.hidden = true;
      setTimeout(function () {
        if (global.GAME.state === 'over') show('over');
      }, 900);
    },

    /* Dot-diagram of the current shape; the name goes to aria-label only. */
    setFormation: function (key, label, available) {
      if (!el.btnForm) return;
      el.btnForm.hidden = !available;
      if (!available) return;
      el.formName.style.display = 'none';
      el.btnForm.setAttribute('aria-label', label);   // assistive tech only
      var dots = {
        forage: [[4, 5], [12, 3], [20, 8], [28, 4], [9, 14], [18, 15], [26, 13]],
        line: [[3, 14], [8, 12], [13, 10], [18, 8], [23, 6], [28, 4]],
        ball: [[14, 8], [19, 7], [17, 12], [12, 12], [21, 11], [16, 5]],
        wheel: [[17, 3], [24, 5], [28, 10], [24, 15], [17, 17], [10, 15], [6, 10], [10, 5]]
      }[key] || [];
      var s = '';
      for (var i = 0; i < dots.length; i++) {
        s += '<circle cx="' + dots[i][0] + '" cy="' + dots[i][1] + '" r="1.7"/>';
      }
      el.formGlyph.innerHTML = s;
      el.btnForm.classList.add('flash');
      setTimeout(function () { el.btnForm.classList.remove('flash'); }, 420);
    },

    get soundOn() { return soundOn; }
  };

  global.UI = UI;
  document.addEventListener('DOMContentLoaded', function () {
    global.I18N.init();
    UI.init();
    global.GAME.init(document.getElementById('game'));
  });
})(window);
