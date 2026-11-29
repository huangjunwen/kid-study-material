(function () {
  var S = window.Sesame, D = window.SESAME_DATA;
  function $(id) { return document.getElementById(id); }
  var board = $('sg-board'), modal = $('sg-modal'), sheet = $('sg-sheet'), backdrop = $('sg-backdrop'), over = $('sg-over');
  var hudEl = $('sg-hud'), fill = $('sg-fill'), growthEl = $('sg-growth'), numEl = $('sg-num'), goalEl = $('sg-goal'), qnoEl = $('sg-qno');
  var pillEl = $('sg-pill'), resumeBtn = $('sg-resume'), toastEl = $('sg-toast'), tipEl = $('sg-tip');
  var muteBtn = $('sg-mute'), voiceBtn = $('sg-voice'), restartBtn = $('sg-restart');
  var KEY = 'sesame.stats.v1', VKEY = 'sesame.voice.v1';
  var SPK = '<img src="img/ui-speaker.svg" alt="🔊">', EYE = '<img src="img/ui-eye.svg" alt="👁">';
  var FEMALE = ['kate', 'serena', 'hazel', 'sonia', 'libby', 'martha', 'samantha', 'ava', 'allison', 'susan', 'zira', 'victoria', 'karen', 'moira', 'tessa', 'fiona', 'aria', 'jenny', 'michelle', 'octavia', 'charlette', 'coral', 'julia', 'pattie', 'sandy', 'shelley', 'female', 'google us english'];
  var MALE = ['daniel', 'alex', 'arthur', 'fred', 'nathan', 'tom', 'evan', 'oliver', 'lee', 'graham', 'ryan', 'guy', 'reed', 'rocko', 'grandpa', 'male', 'david', 'mark', 'james', 'brian', 'george', 'christopher', 'eric', 'andrew', 'rishi', 'thomas', 'william', 'aaron', 'arman', 'bob'];
  var HINTS = {
    tissue: '点纸巾，再点便便，就能擦干净',
    mop: '点拖把，擦掉一行一列的便便',
    robot: '点机器人，擦掉全部便便',
    wand: '点魔法棒，再点一个食物或清洁工具，升一级',
    cap: '点帽子，芝麻戴上，成长值 +2',
    tophat: '点帽子，芝麻戴上，成长值 +2',
    crown: '点帽子，芝麻戴上，成长值 +2',
    gift: '点惊喜盒，拆开有随机礼物'
  };
  var SPR = 'img/sesame/';
  var POSE = {
    idle: [['front-a', 0]],
    talk: [['front-a', 0], ['front-b', 0]],
    walkR: [['side-r-a', 0], ['side-r-b', 0], ['side-r-c', 0]],
    walkL: [['side-l-a', 0], ['side-l-b', 0], ['side-l-c', 0]],
    walkUp: [['back-a', 0], ['back-b', 0], ['back-a', 0]],
    walkDown: [['front-b', 0], ['front-a', 0], ['front-b', 0]],
    flyR: [['fly-a', 1], ['fly-c', 0], ['fly-b', 1]],
    flyL: [['fly-a', 0], ['fly-c', 1], ['fly-b', 0]]
  };
  var BIG = { intro: 'front-a', won: 'front-open', starve: 'front-b', fly: 'back-open' };

  var s = null, phase = 'intro', busy = false, hinted = false, picked = [], timers = [], muted = false;
  var cur = null, resultAt = 0, pending = null, toastT = null, sayDone = true, hoverIdx = -1;
  var cellEls = [], birdEl = null, hatEl = null, sayEl = null, ac = null, voice = null, voiceOK = null, saySeq = 0, spoken = [];
  var bodyImg = null, birdAt = 12, poseSeq = 0, talkT = null;
  var vset = { name: '', lang: '', pitch: 1.3 };

  function wait(ms, fn) { var id = setTimeout(fn, ms); timers.push(id); return id; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  function loadVSet() {
    var v;
    try { v = JSON.parse(localStorage.getItem(VKEY) || 'null'); } catch (e) { v = null; }
    if (v && typeof v === 'object') vset = { name: v.name || '', lang: v.lang || '', pitch: +v.pitch || 1.3 };
  }
  function saveVSet() { try { localStorage.setItem(VKEY, JSON.stringify(vset)); } catch (e) {} }
  function allVoices() { return window.speechSynthesis ? speechSynthesis.getVoices() : []; }
  function isEn(v) { return /^en/i.test(v.lang); }

  function scoreVoice(v) {
    var n = v.name.toLowerCase(), sc = isEn(v) ? (/^en[-_]gb/i.test(v.lang) ? 2 : 1) : -5, i;
    for (i = 0; i < FEMALE.length; i++) if (n.indexOf(FEMALE[i]) >= 0) sc += 4;
    for (i = 0; i < MALE.length; i++) if (n.indexOf(MALE[i]) >= 0) sc -= 3;
    return sc;
  }
  function sortVoices(vs) { return vs.slice().sort(function (a, b) { return scoreVoice(b) - scoreVoice(a); }); }

  function loadVoices() {
    var vs, pick;
    voice = null;
    if (!window.speechSynthesis) { voiceOK = false; return; }
    vs = speechSynthesis.getVoices();
    if (!vs.length) return;
    if (vset.name) {
      pick = vs.filter(function (v) { return v.name === vset.name && v.lang === vset.lang; })[0];
      if (pick) voice = pick;
    }
    if (!voice) voice = sortVoices(vs.filter(isEn))[0] || null;
    voiceOK = !!voice || vs.some(isEn);
  }
  function textMode() { return muted || voiceOK === false || !window.speechSynthesis; }
  function birdTalk(on) {
    if (!birdEl) return;
    birdEl.classList.toggle('talk', on);
    if (talkT) { clearTimeout(talkT); talkT = null; }
    if (!on) { restPose(); return; }
    var i = 0;
    var tick = function () {
      if (!birdEl.classList.contains('talk')) return;
      if (!birdEl.classList.contains('fly') && !birdEl.classList.contains('walk') && !birdEl.classList.contains('hop')) setPose(POSE.talk[i++ % POSE.talk.length]);
      talkT = setTimeout(tick, 180);
    };
    tick();
  }

  function estMs(text) {
    var w = text.split(/\s+/).length, p = (text.match(/[,.!?;:]/g) || []).length;
    return Math.min(9000, Math.max(1200, 600 + 380 * w + 250 * p));
  }
  function said() { if (sayDone) return; sayDone = true; saySeq++; setCont(); }
  function listening() { return phase === 'result' && !sayDone; }
  function sayLock(text) {
    sayDone = !text || textMode();
    speak(text);
    setCont();
  }
  function setCont() {
    var el = document.querySelector('.sg-res .sg-cont');
    if (!el) return;
    el.classList.toggle('listening', listening());
    el.textContent = listening() ? '🔊 芝麻正在读，听完再继续' : '👆 点一下继续';
  }

  function speak(text, sync, force) {
    if (!text || (!force && textMode())) return;
    spoken.push(text);
    var u = new SpeechSynthesisUtterance(text), seq = ++saySeq;
    u.lang = voice && voice.lang ? voice.lang : 'en-GB';
    if (voice) u.voice = voice;
    u.rate = 0.95;
    u.pitch = vset.pitch;
    u.onstart = function () { birdTalk(true); };
    u.onend = u.onerror = function () { if (seq !== saySeq) return; birdTalk(false); said(); };
    if (sync) speechSynthesis.speak(u);
    else { speechSynthesis.cancel(); wait(80, function () { if (seq === saySeq) speechSynthesis.speak(u); }); }
    wait(estMs(text), function () { if (seq === saySeq) { birdTalk(false); said(); } });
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
    hop: function () { tone(500, 700, 0, 0.1, 'sine', 0.12); tone(600, 820, 0.13, 0.1, 'sine', 0.12); },
    magic: function () { tone(880, 1760, 0, 0.25, 'sine', 0.12); tone(1320, 2200, 0.1, 0.25, 'triangle', 0.1); },
    open: function () { tone(400, 900, 0, 0.15, 'triangle', 0.15); tone(900, 1400, 0.15, 0.2, 'triangle', 0.15); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, i * 0.14, 0.3, 'triangle', 0.2); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, f, i * 0.18, 0.3, 'triangle', 0.16); }); }
  };

  function tier(k) { var v = S.ITEMS[k] && S.ITEMS[k].v; return v >= 50 ? 4 : v >= 15 ? 3 : v >= 4 ? 2 : 1; }
  function icon(k) { var it = S.info(k); return it.icon ? '<img src="img/' + it.icon + '.svg" alt="">' : it.e; }
  function picImg(p, v) { return p ? '<img src="img/pic/' + p + '.svg" alt="">' : esc(v || ''); }
  function hintHtml(q) {
    var w = q.word, sh = q.show || {};
    if (w && (sh.pic || sh.e)) return picImg(sh.pic, sh.e) + ' ' + esc(sh.zh);
    if (q.kind === 'dlg') return esc(sh.q) + '<br>' + esc(sh.qzh);
    return esc(q.hint);
  }

  function buildBoard() {
    var i, d;
    board.innerHTML = '';
    cellEls = [];
    for (i = 0; i < s.n * s.n; i++) {
      d = document.createElement('div');
      d.className = 'sg-cell empty';
      d.setAttribute('data-i', i);
      d.addEventListener('mouseenter', (function (idx) { return function () { showTip(idx); }; })(i));
      d.addEventListener('mouseleave', clearTip);
      board.appendChild(d);
      cellEls.push(d);
    }
    birdEl = document.createElement('div');
    birdEl.id = 'sg-bird';
    hatEl = document.createElement('div');
    hatEl.className = 'sg-hat';
    birdEl.appendChild(hatEl);
    bodyImg = document.createElement('img');
    bodyImg.alt = '';
    d = document.createElement('div');
    d.className = 'sg-bird-body';
    d.appendChild(bodyImg);
    birdEl.appendChild(d);
    sayEl = document.createElement('div');
    sayEl.className = 'sg-say';
    birdEl.appendChild(sayEl);
    board.appendChild(birdEl);
    birdEl.addEventListener('click', function (e) { e.stopPropagation(); tapBird(); });
    birdEl.addEventListener('mouseenter', function () { showTip(s.bird); });
    birdEl.addEventListener('mouseleave', clearTip);
    board.addEventListener('mouseleave', clearTip);
    setBird(s.bird, null);
  }

  function fit() {
    var w = board.clientWidth;
    if (w) board.style.setProperty('--cell', ((w - 16 - 4 * (s.n - 1)) / s.n).toFixed(2) + 'px');
  }

  function setPose(fr) {
    var name = fr[0], grp = name.split('-')[0] + (name.indexOf('side-') === 0 ? '-' + name.split('-')[1] : '');
    if (bodyImg.getAttribute('src') !== SPR + name + '.webp') bodyImg.src = SPR + name + '.webp';
    bodyImg.style.transform = fr[1] ? 'scaleX(-1)' : '';
    birdEl.classList.remove('p-front', 'p-side-r', 'p-side-l', 'p-back', 'p-fly');
    birdEl.classList.add('p-' + grp);
  }

  function restPose() {
    if (/(?:^|\s)(?:fly|walk|hop|talk)(?:\s|$)/.test(birdEl.className)) return;
    poseSeq++;
    setPose(POSE.idle[0]);
  }

  function playFrames(list, step, dur) {
    var seq = poseSeq, i, n = Math.ceil(dur / step);
    for (i = 0; i < n; i++) {
      (function (k) { wait(k * step, function () { if (seq === poseSeq) setPose(list[k % list.length]); }); })(i);
    }
    wait(dur, restPose);
  }

  function setBird(idx, mode) {
    var dc = S.col(s, idx) - S.col(s, birdAt), dr = S.row(s, idx) - S.row(s, birdAt), list, cls = mode, dur = 0;
    birdAt = idx;
    birdEl.style.setProperty('--r', S.row(s, idx));
    birdEl.style.setProperty('--c', S.col(s, idx));
    birdEl.classList.toggle('below', S.row(s, idx) === 0);
    if (mode === 'fly') { list = dc < 0 ? POSE.flyL : POSE.flyR; dur = 600; }
    else if (mode === 'hop') {
      cls = dc ? 'walk' : 'hop';
      list = dc > 0 ? POSE.walkR : dc < 0 ? POSE.walkL : dr < 0 ? POSE.walkUp : POSE.walkDown;
      dur = 450;
    }
    if (mode) {
      birdEl.classList.add(cls);
      wait(dur, function () { birdEl.classList.remove(cls); });
      playFrames(list, mode === 'fly' ? 130 : dur / list.length, dur);
    }
  }

  function setHat(k) {
    hatEl.innerHTML = k ? '<img src="img/' + S.info(k).icon + '.svg" alt="">' : '';
    hatEl.classList.toggle('on', !!k);
  }

  function bubble() {
    var on = phase === 'idle' && !busy && !s.hand;
    sayEl.classList.toggle('on', on);
    if (on) sayEl.textContent = s.growth <= 3 ? '🥺 我饿了… 点我答题' : '👆 点我答题';
  }

  function draw(view, fx) {
    fx = fx || {};
    cellEls.forEach(function (el, i) {
      var c = view[i], k = c ? c.k : '', cls = 'sg-cell' + (c ? '' : ' empty');
      if (fx.pop && fx.pop.indexOf(i) >= 0) cls += ' pop';
      if (fx.drop && fx.drop.indexOf(i) >= 0) cls += ' drop';
      if (fx.fade && fx.fade.indexOf(i) >= 0) cls += ' fade';
      if (fx.sel === i) cls += ' sel';
      if (el.className !== cls) el.className = cls;
      if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = k ? icon(k) : ''; }
    });
    markTargets();
  }

  function markTargets() {
    var live = s && phase === 'idle' && !busy, can = live ? S.targets(s).can : [], area = live && hoverIdx >= 0 ? S.area(s, hoverIdx) : [];
    cellEls.forEach(function (el, j) {
      el.classList.toggle('can', can.indexOf(j) >= 0);
      el.classList.toggle('area', area.indexOf(j) >= 0);
    });
  }

  function showTip(i) {
    var text;
    if (!s || phase !== 'idle' || busy) return;
    text = S.hint(s, i);
    hoverIdx = text ? i : -1;
    tipEl.textContent = text;
    tipEl.classList.toggle('on', !!text);
    markTargets();
  }

  function clearTip() {
    hoverIdx = -1;
    if (!tipEl) return;
    tipEl.textContent = '';
    tipEl.classList.remove('on');
    markTargets();
  }

  function updateHud(bump) {
    fill.style.width = Math.min(100, s.growth / s.cfg.target * 100) + '%';
    growthEl.textContent = s.growth;
    qnoEl.textContent = s.qNo ? (s.review ? '补习 第 ' : '第 ') + s.qNo + ' 题' : '';
    hudEl.classList.toggle('hungry', s.growth <= 3);
    if (bump) {
      numEl.classList.remove('bump');
      void numEl.offsetWidth;
      numEl.classList.add('bump');
    }
  }

  function showPill() {
    var it = s && s.hand ? S.info(s.hand) : null, h;
    board.classList.toggle('placing', !!it);
    pillEl.classList.toggle('on', !!it);
    if (!it) return;
    if (it.icon) board.style.setProperty('--hand', 'url("img/' + it.icon + '.svg")');
    h = '把 ' + icon(it.k) + ' <b>' + esc(it.en) + '</b> ' + esc(it.zh) + ' 放到一个空格子里';
    h += '<small>' + esc(HINTS[it.k] || '放好后点它，芝麻会飞过去吃掉；3 个一样的挨在一起会合成更好的') + '</small>';
    if (it && S.info(it.k).clean && S.poops(s).length) h += '<small>直接点便便就能用；放到空格子里可以留着合成</small>';
    else if (it && it.k === 'wand' && S.upgradables(s).length) h += '<small>直接点食物就能升级</small>';
    pillEl.innerHTML = h;
  }

  function toast(text) {
    if (!text) return;
    toastEl.textContent = text;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 1800);
  }

  function asking() { return phase === 'asking' || phase === 'result'; }
  function openModal() { modal.classList.remove('off'); resumeBtn.classList.add('off'); }
  function closeModal() { modal.classList.add('off'); resumeBtn.classList.add('off'); }
  function collapsed() { return modal.classList.contains('off'); }
  function collapse() {
    if (!asking()) return;
    if (listening()) { toast('先听完哦'); return; }
    modal.classList.add('off');
    resumeBtn.classList.remove('off');
  }
  function expand() {
    if (!asking()) return;
    openModal();
    if (phase === 'asking' && cur) speak(cur.say);
  }

  function tl(prev, events, done) {
    var view = prev.slice(), t = 120, gone;
    busy = true;
    bubble();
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
          wait(t, function () { toast('一次合成 4 个！奖励纸巾'); showPill(); });
          break;
        case 'eat':
          wait(t, function () { setBird(ev.idx, 'fly'); sfx.fly(); });
          wait(t + 500, function () { draw(view, { fade: [ev.idx] }); });
          wait(t + 760, function () { view[ev.idx] = null; draw(view); updateHud(true); sfx.eat(); });
          t += 1100;
          break;
        case 'poop':
          wait(t, function () { view[ev.idx] = { k: 'poop' }; draw(view, { drop: [ev.idx] }); });
          t += 450;
          break;
        case 'fly':
          wait(t, function () { setBird(ev.to, 'fly'); sfx.fly(); });
          t += 650;
          break;
        case 'walk':
          wait(t, function () { setBird(ev.to, 'hop'); sfx.hop(); });
          t += 500;
          break;
        case 'select':
          wait(t, function () {
            draw(view, { sel: ev.on ? ev.idx : -1, up: ev.on });
            toast(ev.on ? (view[ev.idx] && view[ev.idx].k === 'wand' ? '再点一下要升级的物品' : '再点一下要擦的便便') : '');
          });
          break;
        case 'wipe':
          gone = (ev.cleaner >= 0 ? [ev.cleaner] : []).concat(ev.poops);
          wait(t, function () { draw(view, { fade: gone }); sfx.wipe(); });
          wait(t + 260, function () { gone.forEach(function (i) { view[i] = null; }); draw(view); });
          t += 380;
          break;
        case 'upgrade':
          wait(t, function () { if (ev.wand >= 0) draw(view, { fade: [ev.wand] }); sfx.magic(); });
          wait(t + 300, function () { if (ev.wand >= 0) view[ev.wand] = null; view[ev.idx] = { k: ev.to }; draw(view, { pop: [ev.idx] }); });
          t += 640;
          break;
        case 'wear':
          wait(t, function () { draw(view, { fade: [ev.idx] }); });
          wait(t + 260, function () {
            view[ev.idx] = null;
            draw(view);
            setHat(ev.k);
            updateHud(true);
            sfx.ok();
            toast('芝麻戴上了' + S.info(ev.k).zh);
          });
          t += 640;
          break;
        case 'open':
          wait(t, function () { view[ev.idx] = { k: ev.k }; draw(view, { pop: [ev.idx] }); sfx.open(); });
          t += 500;
          break;
        case 'needSpace':
          wait(t, function () { toast('棋盘满啦！先喂芝麻或擦便便，腾出格子'); });
          break;
      }
    });
    wait(t, function () {
      draw(s.cells, { sel: s.select, up: s.select != null });
      busy = false; markTargets();
      restPose();
      done();
    });
  }

  function loadStats() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function saveStats() {
    if (!s) return;
    try { localStorage.setItem(KEY, JSON.stringify(S.mergeStats(s.saved, s.stats))); } catch (e) {}
  }

  function newGame(opts) {
    clearTimers();
    if (window.speechSynthesis) speechSynthesis.cancel();
    s = S.createGame(opts && opts.review ? { review: true } : null, Math.random, loadStats());
    phase = 'idle';
    busy = false; markTargets();
    hinted = false;
    picked = [];
    cur = null;
    pending = null;
    over.classList.add('off');
    closeModal();
    setHat(null);
    birdEl.classList.remove('talk', 'fly', 'walk', 'hop', 'wiggle');
    if (talkT) { clearTimeout(talkT); talkT = null; }
    setBird(s.bird, null);
    restPose();
    draw(s.cells);
    goalEl.textContent = s.cfg.target;
    updateHud();
    showPill();
    bubble();
  }

  function renderQ(q) {
    var h = '<div class="sg-grab"></div><div class="sg-head"><button class="sg-replay" type="button" title="再听一遍">' + SPK + '</button><div class="sg-prompt">' + esc(q.prompt) + '</div>';
    var tm = textMode(), m, sf, i;
    if (!tm) h += '<button class="sg-eye" type="button"' + (hinted ? ' disabled' : '') + '>' + EYE + '提示</button>';
    h += '</div><div class="sg-hint' + ((tm || hinted) ? ' on' : '') + '">' + hintHtml(q) + '</div>';
    if (q.options) {
      h += '<div class="sg-opts' + (q.type === 'word2pic' ? ' pics' : '') + '">';
      q.options.forEach(function (o, i) { h += '<button class="sg-opt" type="button" data-i="' + i + '">' + (q.type === 'word2pic' ? picImg(o.pic, o.v) : esc(o.v)) + '</button>'; });
      h += '</div>';
    } else {
      m = Math.max.apply(null, S.chunks(q.word).map(function (c) { return c.length; }));
      sf = m >= 7 ? 15 : m >= 5 ? 18 : 23;
      h += '<div class="sg-spell" style="--sf:' + sf + 'px;--sw:' + Math.min(24 + m * sf * 0.64, 96).toFixed(0) + 'px"><div class="sg-slots">';
      for (i = 0; i < q.len; i++) h += '<button class="sg-slot" type="button" data-i="' + i + '"></button>';
      h += '</div><div class="sg-tiles">';
      q.tiles.forEach(function (c, j) { h += '<button class="sg-tile" type="button" data-j="' + j + '">' + esc(c) + '</button>'; });
      h += '</div></div>';
    }
    sheet.className = 'sg-sheet';
    sheet.innerHTML = h;
    sheet.scrollTop = 0;
    sheet.querySelector('.sg-replay').addEventListener('click', function () { speak(q.say); });
    var eye = sheet.querySelector('.sg-eye');
    if (eye) eye.addEventListener('click', useHint);
    Array.prototype.forEach.call(sheet.querySelectorAll('.sg-opt'), function (b) {
      b.addEventListener('click', function () { submit(!!q.options[+b.getAttribute('data-i')].ok, b); });
    });
    Array.prototype.forEach.call(sheet.querySelectorAll('.sg-tile'), function (b) {
      b.addEventListener('click', function () { pickTile(q, +b.getAttribute('data-j')); });
    });
    Array.prototype.forEach.call(sheet.querySelectorAll('.sg-slot'), function (b) {
      b.addEventListener('click', function () {
        var i = +b.getAttribute('data-i');
        if (busy || phase !== 'asking' || picked[i] == null) return;
        picked.splice(i, 1);
        updateSpell(q);
      });
    });
    if (!q.options) updateSpell(q);
  }

  function useHint() {
    var eye;
    if (phase !== 'asking' || hinted || textMode()) return;
    hinted = true;
    sheet.querySelector('.sg-hint').classList.add('on');
    eye = sheet.querySelector('.sg-eye');
    if (eye) eye.disabled = true;
  }

  function refreshTextMode() {
    var eye;
    if (phase !== 'asking' || !cur) return;
    sheet.querySelector('.sg-hint').classList.toggle('on', textMode() || hinted);
    eye = sheet.querySelector('.sg-eye');
    if (eye && textMode()) eye.remove();
  }

  function updateSpell(q) {
    Array.prototype.forEach.call(sheet.querySelectorAll('.sg-slot'), function (el, i) {
      var j = picked[i];
      el.textContent = j == null ? '' : q.tiles[j];
      el.classList.toggle('filled', j != null);
    });
    Array.prototype.forEach.call(sheet.querySelectorAll('.sg-tile'), function (el, j) {
      el.classList.toggle('used', picked.indexOf(j) >= 0);
    });
  }

  function pickTile(q, j) {
    if (busy || phase !== 'asking' || picked.length >= q.len || picked.indexOf(j) >= 0) return;
    picked.push(j);
    updateSpell(q);
    if (picked.length === q.len) {
      busy = true;
      wait(350, function () {
        busy = false; markTargets();
        submit(picked.map(function (x) { return q.tiles[x]; }).join('') === q.word.w, null);
      });
    }
  }

  function answerSpeech(q) { return q.kind === 'word' ? q.word.w + '. ' + q.sayMore : q.sayMore; }

  function renderResult(q, correct, chosen, reward, praise) {
    var sh = q.show, h = '<div class="sg-res">', says = [], right;
    function spk(text) { says.push(text); return '<button class="sg-sp" type="button" data-s="' + (says.length - 1) + '">' + SPK + '</button>'; }
    sheet.classList.add('done');
    Array.prototype.forEach.call(sheet.querySelectorAll('button'), function (b) { b.disabled = true; });
    Array.prototype.forEach.call(sheet.querySelectorAll('.sg-opt'), function (b, i) {
      var o = q.options[i];
      if (o.ok) b.classList.add('ok');
      else if (b === chosen) b.classList.add('bad');
      else b.classList.add('dim');
    });
    if (!q.options) {
      right = S.chunks(q.word).join('') === picked.map(function (x) { return q.tiles[x]; }).join('');
      Array.prototype.forEach.call(sheet.querySelectorAll('.sg-slot'), function (el) { el.classList.add(correct ? 'ok' : 'bad'); });
      Array.prototype.forEach.call(sheet.querySelectorAll('.sg-tile'), function (el) { el.classList.add('used'); });
    }
    h += '<div class="st ' + (correct ? 'ok' : 'bad') + '">' + (correct ? '✅ ' + esc(praise) : '❌ 再记一记～') + '</div>';
    if (q.kind === 'word') {
      h += '<div class="sg-ans"><div class="pic">' + picImg(sh.pic, sh.e) + '</div><div class="tx"><div class="en">' + esc(sh.en) + '</div><div class="zh">' + esc(sh.zh) + '</div>'
        + (sh.parts.length > 1 ? '<div class="parts">' + esc(sh.parts.join(' · ')) + '</div>' : '') + '</div>' + spk(sh.en) + '</div>';
      h += '<div class="sg-ex"><div class="tx"><div class="en">' + esc(sh.ex) + '</div><div class="zh">' + esc(sh.exzh) + '</div></div>' + spk(sh.ex) + '</div>';
    } else if (q.kind === 'sent') {
      h += '<div class="sg-ans"><div class="tx"><div class="en">' + esc(sh.en) + '</div><div class="zh">' + esc(sh.zh) + '</div></div>' + spk(sh.en) + '</div>';
    } else {
      h += '<div class="sg-ans"><div class="tx"><div class="en">' + esc(sh.q) + '</div><div class="zh">' + esc(sh.qzh) + '</div></div>' + spk(sh.q) + '</div>';
      h += '<div class="sg-ans"><div class="tx"><div class="en">' + esc(sh.a) + '</div><div class="zh">' + esc(sh.azh) + '</div></div>' + spk(sh.a) + '</div>';
    }
    if (reward) h += '<div class="sg-get">奖励 ' + icon(reward.k) + ' ' + esc(reward.en) + '</div>';
    h += '<div class="sg-cont">👆 点一下继续</div></div>';
    sheet.insertAdjacentHTML('beforeend', h);
    Array.prototype.forEach.call(sheet.querySelectorAll('.sg-sp'), function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); sayLock(says[+b.getAttribute('data-s')]); });
    });
    setCont();
  }

  function submit(correct, chosen) {
    var q = cur, res, prev, praise;
    if (!q || phase !== 'asking' || busy) return;
    phase = 'result';
    resultAt = Date.now();
    prev = s.cells.slice();
    res = S.answer(s, q, correct, hinted);
    saveStats();
    pending = { prev: prev, events: res.events };
    praise = D.praise[Math.floor(Math.random() * D.praise.length)];
    renderResult(q, correct, chosen, correct ? S.info(res.events[0].reward) : null, praise);
    if (correct) {
      sfx.ok();
      sayLock(praise + ' ' + answerSpeech(q));
    } else {
      sfx.bad();
      birdEl.classList.add('wiggle');
      wait(500, function () { birdEl.classList.remove('wiggle'); });
      sayLock('Oops. ' + answerSpeech(q));
    }
  }

  function closeResult() {
    if (phase !== 'result') return;
    if (Date.now() - resultAt < 800 || !sayDone) {
      var c = document.querySelector('.sg-res .sg-cont');
      if (c && !sayDone) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
      return;
    }
    phase = 'closing';
    closeModal();
    cur = null;
    tl(pending.prev, pending.events, function () {
      if (s.status !== 'playing') return end(s.status);
      phase = 'idle';
      updateHud(true);
      showPill();
      bubble();
      markTargets();
    });
  }

  function ask() {
    var q;
    hinted = false;
    picked = [];
    q = S.nextQuestion(s);
    updateHud(true);
    if (!q) { if (s.status !== 'playing') return end(s.status); return; }
    cur = q;
    phase = 'asking';
    renderQ(q);
    openModal();
    bubble();
    speak(q.say);
  }

  function tapBird() {
    if (!s || busy || phase === 'intro' || phase === 'over' || phase === 'closing') return;
    if (asking()) { if (collapsed()) expand(); else if (cur) speak(cur.say); return; }
    if (s.hand) { toast('先把手里的奖励放到空格子里'); return; }
    ask();
  }

  function tapCell(i) {
    var prev, res;
    if (!s || busy || phase === 'intro' || phase === 'over' || phase === 'closing') return;
    if (asking()) { toast('先答完这题哦'); return; }
    if (i === s.bird) return tapBird();
    prev = s.cells.slice();
    res = S.tap(s, i);
    if (!res.ok) {
      if (res.reason === 'nopoop') toast('现在没有便便可擦');
      else if (res.reason === 'nothing') toast('没有可以升级的物品');
      else if (res.reason === 'notupgrade') toast('魔法棒只能升级食物和清洁工具');
      else if (res.reason === 'notissue') toast('需要纸巾、拖把或机器人来擦');
      else if (res.reason === 'notpoop') toast('只能对便便使用');
      return;
    }
    tl(prev, res.events, function () {
      if (s.status !== 'playing') return end(s.status);
      updateHud(res.events.some(function (e) { return e.type === 'eat' || e.type === 'wear'; }));
      showPill();
      bubble();
    });
  }

  function textOf(key) {
    var w = D.words.filter(function (x) { return 'w:' + x.w === key; })[0], i;
    if (w) return w.w;
    i = +key.slice(2);
    return key.charAt(0) === 's' ? D.sentences[i].s : D.dialogues[i].q + ' ' + D.dialogues[i].a;
  }

  function rowHtml(r) {
    var sh = r.show || {};
    if (r.key.charAt(0) === 'w') return '<b>' + esc(sh.en) + '</b> ' + esc(sh.zh);
    if (r.key.charAt(0) === 's') return esc(sh.en) + '<br><span class="z">' + esc(sh.zh) + '</span>';
    return esc(sh.q) + '<br><span class="z">' + esc(sh.a) + '</span>';
  }

  function end(status) {
    var won = status === 'won', rows = S.review(s), okN = s.log.filter(function (x) { return x.correct; }).length;
    var need = rows.filter(function (r) { return r.wrong > 0; }), done = rows.filter(function (r) { return r.wrong === 0; }), h;
    var rv = s.wonBy === 'review', st = S.mergeStats(s.saved, s.stats), big = won ? BIG.won : s.lostReason === 'starve' ? BIG.starve : BIG.fly;
    var title = rv ? '📖 错题补完啦！' : won ? '🎉 ' + D.win : s.lostReason === 'starve' ? '🍽️ ' + D.starve : '🛁 ' + D.lose;
    phase = 'over';
    busy = false; markTargets();
    closeModal();
    showPill();
    bubble();
    saveStats();
    if (won) sfx.win(); else sfx.lose();
    h = '<div class="sg-panel end"><div class="sg-big"><img src="' + SPR + big + '.webp" alt=""></div><h2>' + esc(title) + '</h2>'
      + '<div class="sg-stat">' + (rv ? '补完了 ' + rows.length + ' 个错题 · ' : '') + '答对 ' + okN + ' / ' + s.log.length + ' 题' + (won && !rv ? ' · 成长值 ' + s.growth : '') + '</div>';
    if (need.length) {
      h += '<div class="sg-list">';
      need.forEach(function (r) {
        h += '<div class="sg-row ' + (r.last ? 'fix' : 'bad') + '"><span class="m">' + (r.last ? '🔁' : '❌') + '</span><span class="tx">' + rowHtml(r) + '</span><span class="sg-cnt">✓ ' + (st[r.key] ? st[r.key].ok : 0) + ' / ' + (st[r.key] ? st[r.key].seen : 0) + '</span><button class="sp" type="button" data-k="' + esc(r.key) + '">' + SPK + '</button></div>';
      });
      h += '</div>';
    }
    if (done.length) {
      h += '<div class="sg-chips"><span class="lab">✅ 一次就答对 ' + done.length + ' 题</span>';
      done.forEach(function (r) { if (r.key.charAt(0) === 'w') h += '<button class="chip" type="button" data-k="' + esc(r.key) + '">' + esc(r.show.en) + '</button>'; });
      h += '</div>';
    }
    h += '<button class="go" type="button">再玩一局</button></div>';
    over.innerHTML = h;
    over.classList.remove('off');
    Array.prototype.forEach.call(over.querySelectorAll('.sp,.chip'), function (b) {
      b.addEventListener('click', function () { speak(textOf(b.getAttribute('data-k'))); });
    });
    over.querySelector('.go').addEventListener('click', function () { start(); });
    if (won) speak(rv ? 'Great! You fixed all your mistakes!' : 'You win! I am a big bird now!');
  }

  function voiceList() {
    var vs = allVoices(), en = vs.filter(isEn);
    return sortVoices(en.length ? en : vs);
  }

  function voicePanel() {
    var list = voiceList(), h = '<div class="sg-voice"><div class="vt">🎙 芝麻的声音</div><div class="vrow"><select class="sg-vsel"><option value="">自动选择（优先英式女声）</option>';
    list.forEach(function (v, i) { h += '<option value="' + i + '"' + (voice && v.name === voice.name && v.lang === voice.lang ? ' selected' : '') + '>' + esc(v.name) + '</option>'; });
    h += '</select><button class="sg-btn sg-vtry" type="button">试听</button></div>';
    h += '<label class="sg-vpitch">音调 <input type="range" min="0.8" max="1.6" step="0.05" value="' + vset.pitch + '"><span>' + vset.pitch.toFixed(2) + '</span></label>';
    h += '<p class="sg-vnote">' + (voiceOK === false ? '这台设备没有英文语音，题目会直接显示英文' : '没有声音时，题目会自动显示英文') + '</p></div>';
    return h;
  }

  function bindVoice(box) {
    var list = voiceList(), sel = box.querySelector('.sg-vsel'), range = box.querySelector('input'), out = box.querySelector('.sg-vpitch span');
    sel.addEventListener('change', function () {
      var v = list[+sel.value];
      vset.name = v ? v.name : '';
      vset.lang = v ? v.lang : '';
      saveVSet();
      loadVoices();
      speak('Hello! I am Sesame!', true, true);
    });
    range.addEventListener('input', function () { vset.pitch = +range.value; out.textContent = vset.pitch.toFixed(2); });
    range.addEventListener('change', function () { saveVSet(); speak('Hello! I am Sesame!', true, true); });
    box.querySelector('.sg-vtry').addEventListener('click', function () { speak("Hello! I am Sesame! Let's learn English together!", true, true); });
  }

  function keyInfo(key) {
    var w = D.words.filter(function (x) { return 'w:' + x.w === key; })[0], i = +key.slice(2), d;
    if (w) return { en: w.w, zh: w.zh };
    if (key.charAt(0) === 's') return { en: D.sentences[i].s, zh: D.sentences[i].zh };
    d = D.dialogues[i];
    return { en: d.q + ' — ' + d.a, zh: d.qzh + ' — ' + d.azh };
  }

  function wrongBook() {
    var stats = loadStats(), keys = S.wrongKeys(stats, S.CONFIG), h = '<div class="sg-panel book"><h2>📖 错题本</h2><div class="sg-list">';
    phase = 'book';
    keys.forEach(function (k) {
      var inf = keyInfo(k), st = stats[k] || { seen: 0, ok: 0 };
      h += '<div class="sg-row bad"><span class="tx"><b>' + esc(inf.en) + '</b><br><span class="z">' + esc(inf.zh) + '</span></span><span class="sg-cnt">✓ ' + st.ok + ' / ' + st.seen + '</span><button class="sp" type="button" data-k="' + esc(k) + '">' + SPK + '</button></div>';
    });
    h += '</div><button class="go bk" type="button">开始补习</button><button class="go" type="button">返回</button></div>';
    over.innerHTML = h;
    over.classList.remove('off');
    Array.prototype.forEach.call(over.querySelectorAll('.sp'), function (b) {
      b.addEventListener('click', function () { speak(textOf(b.getAttribute('data-k'))); });
    });
    over.querySelector('.go.bk').addEventListener('click', function () { start({ review: true }); });
    over.querySelector('.go:not(.bk)').addEventListener('click', intro);
  }

  function intro() {
    var wn = S.wrongKeys(loadStats(), S.CONFIG);
    var h = '<div class="sg-panel intro"><div class="sg-big"><img src="' + SPR + BIG.intro + '.webp" alt=""></div><h2>🐦 芝麻快长大</h2><ul class="sg-rules">'
      + '<li>👆 点芝麻出题：听一听，选出正确答案</li>'
      + '<li>✅ 答对得到奖励，放到空格子里；3 个一样的挨在一起会合成更好的</li>'
      + '<li>🍽️ 点食物，芝麻就去吃掉。每出一题芝麻会饿 1 点，只吃种子刚刚吃饱，合成高级食物才能长大</li>'
      + '<li>❌ 答错芝麻会拉便便：用 ' + icon('tissue') + ' 纸巾、' + icon('mop') + ' 拖把、' + icon('robot') + ' 机器人擦干净</li>'
      + '<li>' + icon('wand') + ' 魔法棒给物品升级，' + icon('cap') + ' 帽子戴上加分，' + icon('gift') + ' 惊喜盒拆出礼物</li>'
      + '<li>🏆 成长值到 ' + S.CONFIG.target + ' 就赢；芝麻饿扁或没地方站就输</li>'
      + '</ul>' + voicePanel()
      + (wn.length ? '<button class="go bk" type="button">📖 补习错题 · ' + wn.length + ' 题</button>' : '')
      + '<button class="go" type="button">开始游戏</button></div>';
    phase = 'intro';
    over.innerHTML = h;
    over.classList.remove('off');
    bindVoice(over.querySelector('.sg-voice'));
    over.querySelector('.go:not(.bk)').addEventListener('click', function () { start(); });
    if (wn.length) over.querySelector('.go.bk').addEventListener('click', wrongBook);
  }

  function openSettings() {
    over.innerHTML = '<div class="sg-panel">' + voicePanel() + '<button class="go" type="button">好的</button></div>';
    over.classList.remove('off');
    bindVoice(over.querySelector('.sg-voice'));
    over.querySelector('.go').addEventListener('click', function () { over.classList.add('off'); });
  }

  function start(opts) {
    audio();
    newGame(opts);
    speak('Hello! I am Sesame! Tap me!', true);
  }

  function init() {
    loadVSet();
    goalEl.textContent = S.CONFIG.target;
    s = S.createGame();
    buildBoard();
    Object.keys(POSE).concat(Object.keys(BIG)).forEach(function (k) {
      (POSE[k] || [[BIG[k], 0]]).forEach(function (f) { var im = new Image(); im.src = SPR + f[0] + '.webp'; });
    });
    draw(s.cells);
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(board);
    else window.addEventListener('resize', fit);
    board.addEventListener('click', function (e) {
      var t = e.target.closest('.sg-cell');
      if (t) tapCell(+t.getAttribute('data-i'));
    });
    backdrop.addEventListener('click', collapse);
    resumeBtn.addEventListener('click', expand);
    sheet.addEventListener('click', function (e) { if (phase === 'result' && !e.target.closest('.sg-sp')) closeResult(); });
    muteBtn.addEventListener('click', function () {
      muted = !muted;
      muteBtn.textContent = muted ? '🔇 静音中' : '🔊 声音';
      if (muted && window.speechSynthesis) speechSynthesis.cancel();
      refreshTextMode();
    });
    voiceBtn.addEventListener('click', function () { if (phase !== 'intro' && phase !== 'over') openSettings(); });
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
        get modal() { return collapsed() ? (resumeBtn.classList.contains('off') ? 'closed' : 'collapsed') : 'open'; },
        start: start,
        answer: function (c) { submit(!!c, null); },
        tap: function (i) { tapCell(i); },
        bird: tapBird,
        close: closeResult,
        collapse: collapse,
        expand: expand,
        hint: useHint,
        pose: function (n, hat, flip) { setHat(hat || null); restPose(); setPose([n, !!flip]); },
        voices: allVoices
      };
    }
  }

  init();
})();
