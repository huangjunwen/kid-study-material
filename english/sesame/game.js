(function () {
  var S = window.Sesame, D = window.SESAME_DATA;
  var board = document.getElementById('sg-board'), card = document.getElementById('sg-card'), over = document.getElementById('sg-over');
  var fill = document.getElementById('sg-fill'), growthEl = document.getElementById('sg-growth');
  var numEl = document.getElementById('sg-num'), goalEl = document.getElementById('sg-goal'), qnoEl = document.getElementById('sg-qno');
  var muteBtn = document.getElementById('sg-mute'), restartBtn = document.getElementById('sg-restart');
  var KEY = 'sesame.stats.v1';
  var SVG = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">'
    + '<path d="M58 70 L92 92 L84 97 L76 94 L54 78 Z" fill="#9aa5b1"/>'
    + '<path d="M44 84 L44 95 M56 84 L56 95" stroke="#8a95a2" stroke-width="3" stroke-linecap="round" fill="none"/>'
    + '<ellipse cx="50" cy="62" rx="23" ry="25" fill="#b4bdc7" stroke="#95a0ac" stroke-width="1.5"/>'
    + '<path d="M46 54 C60 46 74 54 72 70 C68 80 54 80 46 68 Z" fill="#95a0ac"/>'
    + '<path d="M38 22 C34 10 26 5 19 9 C27 11 33 15 36 23 Z" fill="#fff" stroke="#c5cdd6" stroke-width="1.2" stroke-linejoin="round"/>'
    + '<path d="M43 19 C42 6 36 0 29 2 C37 5 39 10 40 20 Z" fill="#fff" stroke="#c5cdd6" stroke-width="1.2" stroke-linejoin="round"/>'
    + '<path d="M48 19 C52 8 58 3 65 6 C57 8 53 13 51 21 Z" fill="#fff" stroke="#c5cdd6" stroke-width="1.2" stroke-linejoin="round"/>'
    + '<circle cx="46" cy="36" r="18" fill="#fff" stroke="#c5cdd6" stroke-width="1.5"/>'
    + '<circle cx="39" cy="41" r="4.5" fill="#e6ebf0"/>'
    + '<path d="M30 35 L17 40 L30 45 Z" fill="#8e99a6"/>'
    + '<circle cx="40" cy="33" r="3.4" fill="#2c3e50"/>'
    + '<circle cx="41.2" cy="31.8" r="1.1" fill="#fff"/>'
    + '</svg>';

  var s = null, phase = 'intro', busy = false, hinted = false, picked = [], timers = [], muted = false;
  var cellEls = [], birdEl = null, ac = null, voice = null, voiceOK = null, saySeq = 0, spoken = [];

  function $(id) { return document.getElementById(id); }
  function wait(ms, fn) { var id = setTimeout(fn, ms); timers.push(id); return id; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  function pickVoice(vs) {
    var pref = ['Daniel', 'Kate', 'Serena', 'Sonia', 'Libby', 'Ryan', 'Google UK English', 'Hazel', 'Susan', 'Arthur'];
    var en = vs.filter(function (v) { return /^en/i.test(v.lang); }), gb, i, j;
    if (!en.length) return null;
    gb = en.filter(function (v) { return /^en[-_]GB/i.test(v.lang); });
    for (i = 0; i < pref.length; i++) for (j = 0; j < gb.length; j++) if (gb[j].name.indexOf(pref[i]) >= 0) return gb[j];
    return gb[0] || en[0];
  }

  function loadVoices() {
    if (!window.speechSynthesis) { voiceOK = false; return; }
    var vs = speechSynthesis.getVoices();
    if (!vs.length) return;
    voice = pickVoice(vs);
    voiceOK = !!voice;
  }

  function textMode() { return muted || voiceOK === false || !window.speechSynthesis; }

  function birdTalk(on) { if (birdEl) birdEl.classList.toggle('talk', on); }

  function speak(text, sync) {
    if (!text || textMode() || voiceOK === false) return;
    spoken.push(text);
    var u = new SpeechSynthesisUtterance(text), seq;
    u.lang = voice && voice.lang ? voice.lang : 'en-GB';
    if (voice) u.voice = voice;
    u.rate = 0.95;
    u.pitch = 1.15;
    u.onstart = function () { birdTalk(true); };
    u.onend = u.onerror = function () { birdTalk(false); };
    if (sync) { speechSynthesis.speak(u); return; }
    speechSynthesis.cancel();
    seq = ++saySeq;
    wait(80, function () { if (seq === saySeq) speechSynthesis.speak(u); });
    wait(text.length * 90 + 1500, function () { if (seq === saySeq) birdTalk(false); });
  }

  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }

  function tone(f0, f1, t0, dur, type, vol) {
    var c = audio(), o, g, t;
    if (!c || muted) return;
    o = c.createOscillator();
    g = c.createGain();
    t = c.currentTime + t0;
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  var sfx = {
    ok: function () { tone(523, 523, 0, 0.12, 'triangle', 0.2); tone(784, 784, 0.1, 0.18, 'triangle', 0.2); },
    bad: function () { tone(300, 90, 0, 0.4, 'sawtooth', 0.1); },
    pop: function (tier) { tone(300 + tier * 120, 600 + tier * 160, 0, 0.12, 'sine', 0.2); },
    eat: function () { tone(600, 900, 0, 0.08, 'square', 0.08); tone(500, 800, 0.1, 0.08, 'square', 0.08); },
    wipe: function () { tone(900, 300, 0, 0.25, 'sine', 0.12); },
    fly: function () { tone(400, 900, 0, 0.3, 'sine', 0.08); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, i * 0.14, 0.3, 'triangle', 0.2); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, f, i * 0.18, 0.3, 'triangle', 0.16); }); }
  };

  function tier(k) { var v = S.ITEMS[k] && S.ITEMS[k].v; return v >= 50 ? 4 : v >= 15 ? 3 : v >= 4 ? 2 : 1; }

  function buildBoard() {
    var i, d;
    board.innerHTML = '';
    cellEls = [];
    for (i = 0; i < s.n * s.n; i++) {
      d = document.createElement('div');
      d.className = 'sg-cell empty';
      d.setAttribute('data-i', i);
      board.appendChild(d);
      cellEls.push(d);
    }
    birdEl = document.createElement('div');
    birdEl.id = 'sg-bird';
    d = document.createElement('div');
    d.className = 'sg-bird-body';
    d.innerHTML = SVG;
    birdEl.appendChild(d);
    board.appendChild(birdEl);
    birdEl.addEventListener('click', function (e) { e.stopPropagation(); if (s && s.cur) speak(s.cur.say); });
    setBird(s.bird, false);
  }

  function fit() {
    var w = board.clientWidth;
    if (w) board.style.setProperty('--cell', ((w - 16 - 4 * (s.n - 1)) / s.n).toFixed(2) + 'px');
  }

  function setBird(idx, fly) {
    birdEl.style.setProperty('--r', S.row(s, idx));
    birdEl.style.setProperty('--c', S.col(s, idx));
    if (fly) {
      birdEl.classList.add('fly');
      wait(600, function () { birdEl.classList.remove('fly'); });
    }
  }

  function draw(view, fx) {
    fx = fx || {};
    cellEls.forEach(function (el, i) {
      var c = view[i], cls = 'sg-cell' + (c ? '' : ' empty');
      if (fx.pop && fx.pop.indexOf(i) >= 0) cls += ' pop';
      if (fx.drop && fx.drop.indexOf(i) >= 0) cls += ' drop';
      if (fx.fade && fx.fade.indexOf(i) >= 0) cls += ' fade';
      if (fx.sel === i) cls += ' sel';
      if (el.className !== cls) el.className = cls;
      el.textContent = c ? S.info(c.k).e : '';
    });
  }

  function updateHud(bump) {
    fill.style.width = Math.min(100, s.growth / s.cfg.target * 100) + '%';
    growthEl.textContent = s.growth;
    qnoEl.textContent = s.qNo ? '第 ' + s.qNo + ' 题' : '';
    if (bump) {
      numEl.classList.remove('bump');
      void numEl.offsetWidth;
      numEl.classList.add('bump');
    }
  }

  function notice(text) { var n = card.querySelector('.sg-notice'); if (n) n.textContent = text; }
  function fb(kind, html) { var el = card.querySelector('.sg-fb'); if (el) { el.className = 'sg-fb ' + kind; el.innerHTML = html; } }

  function tl(prev, events, done) {
    var view = prev.slice(), t = 120, gone;
    busy = true;
    events.forEach(function (ev) {
      switch (ev.type) {
        case 'place':
          wait(t, function () { view[ev.idx] = { k: ev.k }; draw(view, { pop: [ev.idx] }); sfx.pop(tier(ev.k)); });
          t += 340;
          break;
        case 'merge':
          wait(t, function () { draw(view, { fade: ev.from }); });
          wait(t + 260, function () {
            ev.from.forEach(function (i) { view[i] = null; });
            view[ev.at] = { k: ev.to };
            draw(view, { pop: [ev.at] });
            sfx.pop(2);
          });
          t += 620;
          break;
        case 'bonus':
          wait(t, function () { notice('一次合成 4 个！奖励 🧻 ' + S.ITEMS.tissue.en); });
          break;
        case 'eat':
          wait(t, function () { setBird(ev.idx, true); sfx.fly(); });
          wait(t + 500, function () { draw(view, { fade: [ev.idx] }); });
          wait(t + 760, function () { view[ev.idx] = null; draw(view); updateHud(true); sfx.eat(); });
          t += 1100;
          break;
        case 'poop':
          wait(t, function () { view[ev.idx] = { k: 'poop' }; draw(view, { drop: [ev.idx] }); });
          t += 450;
          break;
        case 'fly':
          wait(t, function () { setBird(ev.to, true); sfx.fly(); });
          t += 650;
          break;
        case 'select':
          wait(t, function () { draw(view, { sel: ev.on ? ev.idx : -1 }); notice(ev.on ? '再点一下要擦的便便' : ''); });
          break;
        case 'wipe':
          gone = [ev.cleaner].concat(ev.poops);
          wait(t, function () { draw(view, { fade: gone }); sfx.wipe(); });
          wait(t + 260, function () { gone.forEach(function (i) { view[i] = null; }); draw(view); });
          t += 380;
          break;
        case 'needSpace':
          wait(t, function () { notice('棋盘满啦！先喂芝麻或擦便便，腾出格子'); });
          break;
      }
    });
    wait(t, function () {
      draw(s.cells, { sel: s.select });
      busy = false;
      done();
    });
  }

  function loadStats() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function saveStats() {
    if (!s) return;
    try { localStorage.setItem(KEY, JSON.stringify(S.mergeStats(s.saved, s.stats))); } catch (e) {}
  }

  function newGame() {
    clearTimers();
    if (window.speechSynthesis) speechSynthesis.cancel();
    s = S.createGame(null, Math.random, loadStats());
    phase = 'question';
    busy = false;
    hinted = false;
    picked = [];
    over.classList.add('off');
    board.classList.remove('placing');
    setBird(s.bird, false);
    draw(s.cells);
    goalEl.textContent = s.cfg.target;
    updateHud();
  }

  function renderQ(q) {
    var h = '<div class="sg-bubble"><button class="sg-replay" type="button" title="再听一遍">🔊</button><div class="sg-prompt">' + esc(q.prompt) + '</div>';
    card.classList.remove('place');
    var tm = textMode();
    if (!tm) h += '<button class="sg-eye" type="button"' + (hinted ? ' disabled' : '') + '>👁 提示</button>';
    h += '</div><div class="sg-hint' + ((tm || hinted) ? ' on' : '') + '">' + esc(q.hint) + '</div><div class="sg-body">';
    if (q.options) {
      h += '<div class="sg-opts' + (q.type === 'word2pic' ? ' pics' : '') + '">';
      q.options.forEach(function (o, i) { h += '<button class="sg-opt" type="button" data-i="' + i + '">' + esc(o.v) + '</button>'; });
      h += '</div>';
    } else {
      h += '<div class="sg-slots">';
      for (var i = 0; i < q.len; i++) h += '<button class="sg-slot" type="button" data-i="' + i + '"></button>';
      h += '</div><div class="sg-tiles">';
      q.tiles.forEach(function (c, j) { h += '<button class="sg-tile" type="button" data-j="' + j + '">' + esc(c) + '</button>'; });
      h += '</div>';
    }
    h += '</div><div class="sg-fb"></div><div class="sg-notice"></div>';
    card.innerHTML = h;
    card.querySelector('.sg-replay').addEventListener('click', function () { speak(q.say); });
    var eye = card.querySelector('.sg-eye');
    if (eye) {
      eye.addEventListener('click', function () {
        hinted = true;
        card.querySelector('.sg-hint').classList.add('on');
        eye.disabled = true;
      });
    }
    Array.prototype.forEach.call(card.querySelectorAll('.sg-opt'), function (b) {
      b.addEventListener('click', function () { submit(!!q.options[+b.getAttribute('data-i')].ok, b); });
    });
    Array.prototype.forEach.call(card.querySelectorAll('.sg-tile'), function (b) {
      b.addEventListener('click', function () { pickTile(q, +b.getAttribute('data-j')); });
    });
    Array.prototype.forEach.call(card.querySelectorAll('.sg-slot'), function (b) {
      b.addEventListener('click', function () {
        var i = +b.getAttribute('data-i');
        if (busy || phase !== 'question' || picked[i] == null) return;
        picked.splice(i, 1);
        updateSpell(q);
      });
    });
    if (!q.options) updateSpell(q);
  }

  function updateSpell(q) {
    Array.prototype.forEach.call(card.querySelectorAll('.sg-slot'), function (el, i) {
      var j = picked[i];
      el.textContent = j == null ? '' : q.tiles[j];
      el.classList.toggle('filled', j != null);
    });
    Array.prototype.forEach.call(card.querySelectorAll('.sg-tile'), function (el, j) {
      el.classList.toggle('used', picked.indexOf(j) >= 0);
    });
  }

  function pickTile(q, j) {
    if (busy || phase !== 'question' || picked.length >= q.len || picked.indexOf(j) >= 0) return;
    picked.push(j);
    updateSpell(q);
    if (picked.length === q.len) {
      busy = true;
      wait(350, function () {
        busy = false;
        submit(picked.map(function (x) { return q.tiles[x]; }).join('') === q.word.w, null);
      });
    }
  }

  function showResult(q, correct, chosen) {
    Array.prototype.forEach.call(card.querySelectorAll('.sg-opt'), function (b, i) {
      var o = q.options[i];
      b.disabled = true;
      if (o.ok) b.classList.add('ok');
      else if (b === chosen) b.classList.add('bad');
      else b.classList.add('dim');
    });
    if (!q.options) {
      var right = S.chunks(q.word);
      Array.prototype.forEach.call(card.querySelectorAll('.sg-slot'), function (el, i) {
        el.textContent = right[i];
        el.disabled = true;
        el.classList.add(correct ? 'ok' : 'bad');
      });
      Array.prototype.forEach.call(card.querySelectorAll('.sg-tile'), function (el) { el.disabled = true; el.classList.add('used'); });
    }
  }

  function submit(correct, chosen) {
    var q = s && s.cur, prev, res, it, praise;
    if (!q || phase !== 'question' || busy) return;
    phase = 'reveal';
    prev = s.cells.slice();
    res = S.answer(s, q, correct, hinted);
    saveStats();
    showResult(q, correct, chosen);
    if (correct) {
      it = S.info(res.events[0].reward);
      praise = D.praise[Math.floor(Math.random() * D.praise.length)];
      fb('ok', '✅ ' + esc(praise) + '　得到 ' + it.e + ' ' + esc(it.en));
      speak(praise + ' ' + (q.kind === 'word' ? q.word.w + '!' : ''));
      sfx.ok();
      tl(prev, res.events, function () {
        if (s.status !== 'playing') return end(s.status);
        wait(900, function () {
          phase = 'place';
          renderPlace();
        });
      });
    } else {
      fb('bad', '❌ 正确答案：' + esc(q.reveal));
      speak('Oops. ' + q.say + (q.kind !== 'word' ? ' ' + q.answerText : ''));
      sfx.bad();
      birdEl.classList.add('wiggle');
      wait(500, function () { birdEl.classList.remove('wiggle'); });
      tl(prev, res.events, function () {
        if (s.status !== 'playing') return end(s.status);
        wait(1600, next);
      });
    }
  }

  function renderPlace() {
    var it = S.info(s.hand), cleaner = !!S.isCleaner(s.hand);
    board.classList.add('placing');
    card.classList.add('place');
    card.innerHTML = '<div class="sg-title">把奖励放到一个空格子里</div>'
      + '<button class="sg-item" type="button" title="听芝麻说">' + it.e + ' ' + esc(it.en) + ' 🔊</button>'
      + '<div class="sg-notice">' + (cleaner ? '点纸巾，再点便便，就能擦干净' : '3 个一样的挨在一起，会合成更好的东西') + '</div>'
      + '<div class="sg-notice">点一点食物，芝麻会飞过去吃掉</div>';
    card.querySelector('.sg-item').addEventListener('click', function () { speak(it.en); });
  }

  function tapCell(i) {
    var prev, res, c;
    if (!s || busy || phase === 'reveal' || phase === 'over' || phase === 'intro') return;
    if (i === s.bird) return;
    prev = s.cells.slice();
    c = s.cells[i];
    res = S.tap(s, i);
    if (!res.ok) {
      if (res.reason === 'nopoop') notice(c && S.isCleaner(c.k) ? '现在没有便便可擦' : '');
      return;
    }
    tl(prev, res.events, function () {
      if (s.status !== 'playing') return end(s.status);
      if (s.hand) { phase = 'place'; renderPlace(); }
      else if (phase === 'place') { phase = 'question'; board.classList.remove('placing'); next(); }
    });
  }

  function next(first) {
    var q;
    phase = 'question';
    hinted = false;
    picked = [];
    board.classList.remove('placing');
    q = S.nextQuestion(s);
    if (!q) {
      if (s.status !== 'playing') return end(s.status);
      return;
    }
    updateHud();
    renderQ(q);
    if (first) speak('Hello! I am Sesame! ' + q.say, true);
    else wait(500, function () { if (s && s.cur === q) speak(q.say); });
  }

  function textOf(key) {
    var w = D.words.filter(function (x) { return 'w:' + x.w === key; })[0], i;
    if (w) return w.w;
    i = +key.slice(2);
    return key.charAt(0) === 's' ? D.sentences[i].s : D.dialogues[i].q + ' ' + D.dialogues[i].a;
  }

  function end(status) {
    var won = status === 'won', rows = S.review(s), okN = s.log.filter(function (x) { return x.correct; }).length, h, m, cls;
    phase = 'over';
    busy = false;
    board.classList.remove('placing');
    saveStats();
    if (won) sfx.win(); else sfx.lose();
    h = '<div class="sg-panel"><div class="sg-big">' + SVG + '</div><h2>' + (won ? '🎉 ' + esc(D.win) : '🛁 ' + esc(D.lose)) + '</h2>'
      + '<div class="sg-stat">答对 ' + okN + ' / ' + s.log.length + ' 题' + (won ? ' · 成长值 ' + s.growth : '') + '</div>';
    if (rows.length) {
      h += '<div class="sg-list">';
      rows.forEach(function (r) {
        m = r.wrong === 0 ? '✅' : r.last ? '🔁' : '❌';
        cls = r.wrong === 0 ? 'ok' : r.last ? 'fix' : 'bad';
        h += '<div class="sg-row ' + cls + '"><span class="m">' + m + '</span><span class="tx">' + esc(r.reveal) + '</span><button class="sp" type="button" data-k="' + esc(r.key) + '">🔊</button></div>';
      });
      h += '</div>';
    }
    h += '<button class="go" type="button">再玩一局</button></div>';
    over.innerHTML = h;
    over.classList.remove('off');
    Array.prototype.forEach.call(over.querySelectorAll('.sp'), function (b) {
      b.addEventListener('click', function () { speak(textOf(b.getAttribute('data-k'))); });
    });
    over.querySelector('.go').addEventListener('click', start);
    if (won) speak('You win! I am a big bird now!');
  }

  function intro() {
    var h = '<div class="sg-panel"><div class="sg-big">' + SVG + '</div><h2>🐦 芝麻快长大</h2><ul class="sg-rules">'
      + '<li>👂 听芝麻说什么，选出正确答案</li>'
      + '<li>✅ 答对得到奖励，放到空格子里；3 个一样的会合成更好的</li>'
      + '<li>🌱 点一点食物，芝麻飞过去吃掉，就会长大</li>'
      + '<li>❌ 答错芝麻会拉便便，用 🧻 纸巾擦干净</li>'
      + '<li>🏆 成长值到 ' + S.CONFIG.target + ' 就赢啦；没有空格子就输</li>'
      + '</ul>';
    if (voiceOK === false) h += '<p class="sg-warn">这台设备没有英文语音，题目会直接显示英文</p>';
    h += '<button class="go" type="button">开始游戏</button></div>';
    phase = 'intro';
    over.innerHTML = h;
    over.classList.remove('off');
    over.querySelector('.go').addEventListener('click', start);
  }

  function start() {
    audio();
    newGame();
    next(true);
  }

  function init() {
    goalEl.textContent = S.CONFIG.target;
    s = S.createGame();
    buildBoard();
    draw(s.cells);
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(board);
    else window.addEventListener('resize', fit);
    board.addEventListener('click', function (e) {
      var t = e.target.closest('.sg-cell');
      if (t) tapCell(+t.getAttribute('data-i'));
    });
    muteBtn.addEventListener('click', function () {
      muted = !muted;
      muteBtn.textContent = muted ? '🔇 静音中' : '🔊 声音';
      if (muted && window.speechSynthesis) speechSynthesis.cancel();
      if (s && s.cur && phase === 'question') renderQ(s.cur);
    });
    restartBtn.addEventListener('click', function () {
      if (phase !== 'intro' && phase !== 'over' && !confirm('要重新开始吗？')) return;
      start();
    });
    loadVoices();
    if (window.speechSynthesis) {
      speechSynthesis.onvoiceschanged = function () {
        var was = voiceOK;
        loadVoices();
        if (phase === 'intro' && was !== voiceOK) intro();
      };
    }
    intro();
    if (/[?&]debug=1/.test(location.search)) {
      window.__sg = {
        get state() { return s; },
        get phase() { return phase; },
        get busy() { return busy; },
        get spoken() { return spoken.slice(); },
        start: start,
        answer: function (c) { submit(!!c, null); },
        tap: function (i) { tapCell(i); },
        replay: function () { if (s && s.cur) speak(s.cur.say); }
      };
    }
  }

  init();
})();
