(function (root) {
  var D = root.SESAME_DATA;
  if (!D && typeof require === 'function') D = require('./words.js');

  var CONFIG = {
    n: 5,
    target: 32,
    start: 10,
    hunger: 1,
    flyProb: 0.25,
    hatJoy: 2,
    toolProb: 0.12,
    toolW: { wand: 5, cap: 4, gift: 3 },
    giftW: { seed: 20, millet: 22, salad: 12, feast: 4, tissue: 14, mop: 5, robot: 3, wand: 5, cap: 5 },
    mergeMin: 3,
    tissueBase: 0.25,
    tissuePerPoop: 0.10,
    tissueMax: 0.6,
    tissueIdle: 0.08,
    retestMin: 2,
    retestMax: 3,
    masteredStreak: 3,
    wrongWeight: 3,
    masteredWeight: 0.6,
    reviewStreak: 2
  };

  var ITEMS = {
    seed: { k: 'seed', zh: '种子', en: 'seed', e: '🌱', icon: 'seed', v: 1, up: 'millet' },
    millet: { k: 'millet', zh: '小米穗', en: 'millet', e: '🌾', icon: 'millet', v: 6, up: 'salad' },
    salad: { k: 'salad', zh: '沙拉', en: 'salad', e: '🥗', icon: 'salad', v: 20, up: 'feast' },
    feast: { k: 'feast', zh: '大餐', en: 'feast', e: '🍱', icon: 'feast', v: 60 },
    tissue: { k: 'tissue', zh: '纸巾', en: 'tissue', e: '🧻', icon: 'tissue', clean: 1, up: 'mop' },
    mop: { k: 'mop', zh: '拖把', en: 'mop', e: '🧹', icon: 'mop', clean: 'cross', up: 'robot' },
    robot: { k: 'robot', zh: '扫地机器人', en: 'robot', e: '🤖', icon: 'robot', clean: 'all' },
    wand: { k: 'wand', zh: '魔法棒', en: 'magic wand', e: '🪄', icon: 'wand', up: null },
    cap: { k: 'cap', zh: '鸭舌帽', en: 'cap', e: '🧢', icon: 'cap', hat: 1, up: 'tophat' },
    tophat: { k: 'tophat', zh: '绅士帽', en: 'top hat', e: '🎩', icon: 'tophat', hat: 2, up: 'crown' },
    crown: { k: 'crown', zh: '王冠', en: 'crown', e: '👑', icon: 'crown', hat: 3 },
    gift: { k: 'gift', zh: '惊喜盒', en: 'present', e: '🎁', icon: 'gift', open: 1 }
  };
  var POOP = { k: 'poop', zh: '便便', en: 'poop', e: '💩', icon: 'poop' };

  var TYPE_WEIGHTS = {
    easy: { word2pic: 20, word2zh: 40, sent2zh: 18, respond: 12, spell: 10 },
    mid: { word2pic: 10, word2zh: 25, sent2zh: 20, respond: 20, spell: 25 },
    hard: { word2pic: 5, word2zh: 10, sent2zh: 18, respond: 22, spell: 45 }
  };
  var TYPE_DIFF = { word2pic: 'easy', word2zh: 'easy', sent2zh: 'medium', respond: 'medium', spell: 'hard' };
  var PROMPTS = {
    word2pic: '听一听，芝麻说的是哪张图？',
    word2zh: '芝麻说的是什么意思？',
    sent2zh: '芝麻说了什么？',
    respond: '回答芝麻的问题',
    spell: '把芝麻说的单词拼出来'
  };
  var CONF = {
    a: 'ou', b: 'dp', c: 'ks', d: 'bp', e: 'ia', f: 't', g: 'j', h: 'n', i: 'le', j: 'g',
    k: 'c', l: 'i', m: 'n', n: 'mr', o: 'au', p: 'bq', q: 'p', r: 'n', s: 'c', t: 'd',
    u: 'v', v: 'u', w: 'v', x: 's', y: 'i', z: 's'
  };
  var VOWEL_SWAP = { a: 'e', e: 'a', i: 'o', o: 'i', u: 'e', y: 'i' };

  function createGame(cfg, rng, saved) {
    var C = {}, k, cells = [], i;
    for (k in CONFIG) C[k] = cfg && cfg[k] != null ? cfg[k] : CONFIG[k];
    for (i = 0; i < C.n * C.n; i++) cells.push(null);
    return {
      cfg: C, n: C.n, cells: cells, bird: Math.floor(C.n * C.n / 2),
      hand: null, select: null, hat: null, growth: C.start, status: 'playing', lostReason: null, wonBy: null,
      rng: rng || Math.random, saved: saved || {}, stats: {},
      recent: [], asked: [], retest: [], qNo: 0, cur: null, log: [],
      review: !!(cfg && cfg.review), reviewKeys: cfg && cfg.review ? wrongKeys(saved || {}, C).filter(keyOk) : []
    };
  }

  function info(k) { return k === 'poop' ? POOP : ITEMS[k]; }

  function wrongKeys(saved, C) {
    var out = [], k, st, ms = (C && C.reviewStreak) || CONFIG.reviewStreak;
    for (k in saved) {
      st = saved[k];
      if (st && st.seen > st.ok && (st.streak || 0) < ms) out.push(k);
    }
    return out.sort(function (a, b) { return (saved[b].seen - saved[b].ok) - (saved[a].seen - saved[a].ok); });
  }

  function cleanerFor(s, p) {
    var t = find(s, 'tissue'), m = find(s, 'mop').filter(function (j) { return row(s, j) === row(s, p) || col(s, j) === col(s, p); });
    if (t.length) return t[0];
    if (m.length) return m[0];
    return find(s, 'robot')[0];
  }

  function area(s, i) {
    var c = s.cells[i], k = c && c.k, src = i, mode, out = [];
    if (s.status !== 'playing' || !c) return out;
    if (k === 'poop') {
      if (s.select != null && s.cells[s.select] && s.cells[s.select].k === 'tissue') return [i];
      if (isCleaner(s.hand)) { k = s.hand; src = -1; } else { src = cleanerFor(s, i); if (src == null) return out; k = s.cells[src].k; }
    } else if (isCleaner(k)) src = i;
    mode = ITEMS[k] && ITEMS[k].clean;
    if (mode === 1) return src === i ? poops(s) : [i];
    if (mode === 'cross') {
      if (k === 'mop' && src === i) return s.cells.map(function (x, j) { return row(s, j) === row(s, i) || col(s, j) === col(s, i) ? j : -1; }).filter(function (j) { return j >= 0; });
      return poops(s).filter(function (p) { return row(s, p) === row(s, i) || col(s, p) === col(s, i); });
    }
    if (mode === 'all') return poops(s);
    return out;
  }

  function targets(s) {
    var can = [], i, c, sel = s.select != null ? s.cells[s.select] : null, wand = (sel && sel.k === 'wand') || s.hand === 'wand';
    if (s.status !== 'playing') return { can: [] };
    for (i = 0; i < s.cells.length; i++) {
      c = s.cells[i];
      if (!c) continue;
      if (c.k === 'poop' && ((sel && sel.k === 'tissue') || isCleaner(s.hand) || cleanerFor(s, i) != null)) can.push(i);
      else if (wand && ITEMS[c.k] && ITEMS[c.k].up) can.push(i);
    }
    return { can: can };
  }

  function hint(s, i) {
    var c = s.cells[i], sel = s.select != null ? s.cells[s.select] : null, k, j, up;
    if (s.status !== 'playing') return '';
    if (i === s.bird) return s.hand ? '' : '点击芝麻出下一题';
    if (!c) return s.hand ? '把' + info(s.hand).zh + '放在这里' : '';
    if (c.k === 'poop') {
      if (sel && sel.k === 'tissue') return '点击用纸巾擦掉';
      if (isCleaner(s.hand)) return '点击用' + info(s.hand).zh + '擦掉' + (ITEMS[s.hand].clean === 1 ? '' : ITEMS[s.hand].clean === 'all' ? '全部便便' : '这一行一列的便便');
      j = cleanerFor(s, i);
      if (j == null) return '有便便！需要纸巾、拖把或机器人';
      k = s.cells[j].k;
      return '点击用' + ITEMS[k].zh + '擦掉' + (ITEMS[k].clean === 1 ? '' : ITEMS[k].clean === 'all' ? '全部便便' : '这一行一列的便便');
    }
    up = ITEMS[c.k] && ITEMS[c.k].up;
    if (sel && sel.k === 'wand') return up ? '点击升级成' + ITEMS[up].zh : '';
    if (s.hand === 'wand' && up) return '点击用魔法棒升级成' + ITEMS[up].zh;
    if (isFood(c.k)) return '点击让芝麻吃掉：成长 +' + ITEMS[c.k].v;
    if (c.k === 'tissue') return poops(s).length ? '点击选中纸巾，再点便便' : '现在没有便便';
    if (c.k === 'mop') return '点击擦掉这一行一列的便便';
    if (c.k === 'robot') return '点击擦掉全部便便';
    if (c.k === 'wand') return upgradables(s).length ? '点击拿起魔法棒，再点食物升级' : '没有可以升级的物品';
    if (isHat(c.k)) return '点击给芝麻戴上：成长 +' + s.cfg.hatJoy;
    if (c.k === 'gift') return '点击打开惊喜盒';
    return '';
  }
  function isFood(k) { return !!(ITEMS[k] && ITEMS[k].v != null); }
  function isCleaner(k) { return !!(ITEMS[k] && ITEMS[k].clean != null); }
  function isHat(k) { return !!(ITEMS[k] && ITEMS[k].hat != null); }
  function row(s, i) { return Math.floor(i / s.n); }
  function col(s, i) { return i % s.n; }

  function neighbors(s, i) {
    var r = row(s, i), c = col(s, i), out = [];
    if (c > 0) out.push(i - 1);
    if (c < s.n - 1) out.push(i + 1);
    if (r > 0) out.push(i - s.n);
    if (r < s.n - 1) out.push(i + s.n);
    return out;
  }

  function group(s, start) {
    var c = s.cells[start], seen = {}, out = [], stack = [start], i, j, nb, x;
    if (!c) return out;
    seen[start] = true;
    while (stack.length) {
      i = stack.pop();
      out.push(i);
      nb = neighbors(s, i);
      for (j = 0; j < nb.length; j++) {
        x = nb[j];
        if (!seen[x] && s.cells[x] && s.cells[x].k === c.k) { seen[x] = true; stack.push(x); }
      }
    }
    return out;
  }

  function empties(s) {
    var out = [], i;
    for (i = 0; i < s.cells.length; i++) if (!s.cells[i] && i !== s.bird) out.push(i);
    return out;
  }

  function find(s, k) {
    var out = [], i;
    for (i = 0; i < s.cells.length; i++) if (s.cells[i] && s.cells[i].k === k) out.push(i);
    return out;
  }

  function poops(s) { return find(s, 'poop'); }

  function upgradables(s) {
    var out = [], i;
    for (i = 0; i < s.cells.length; i++) if (s.cells[i] && (ITEMS[s.cells[i].k] || {}).up) out.push(i);
    return out;
  }

  function fail(reason) { return { ok: false, reason: reason, events: [] }; }

  function hasTarget(s, i) {
    var ps = poops(s), mode;
    if (!ps.length || !s.cells[i]) return false;
    mode = ITEMS[s.cells[i].k].clean;
    if (mode !== 'cross') return true;
    return ps.some(function (p) { return row(s, p) === row(s, i) || col(s, p) === col(s, i); });
  }

  function canFree(s) {
    var i, c;
    for (i = 0; i < s.cells.length; i++) {
      c = s.cells[i];
      if (c && (isFood(c.k) || isHat(c.k) || (isCleaner(c.k) && hasTarget(s, i)))) return true;
    }
    return false;
  }

  function recheck(s, ev) {
    if (s.status !== 'playing') return;
    if (s.growth >= s.cfg.target) { s.status = 'won'; ev.push({ type: 'won' }); return; }
    if (!empties(s).length) {
      if (!canFree(s)) { s.status = 'lost'; s.lostReason = 'nospace'; ev.push({ type: 'lost', reason: 'nospace' }); return; }
      if (s.hand) ev.push({ type: 'needSpace' });
    }
  }

  function cascade(s, cur, ev) {
    var guard = 0, k, up, g, j, from;
    while (guard++ < 20) {
      k = s.cells[cur].k;
      up = ITEMS[k] && ITEMS[k].up;
      if (!up) break;
      g = group(s, cur);
      if (g.length < s.cfg.mergeMin) break;
      from = g.slice();
      for (j = 0; j < g.length; j++) s.cells[g[j]] = null;
      s.cells[cur] = { k: up };
      ev.push({ type: 'merge', from: from, k: k, to: up, at: cur });
      if (g.length >= 4 && !s.hand) { s.hand = 'tissue'; ev.push({ type: 'bonus', k: 'tissue' }); }
    }
  }

  function moveBird(s, ev) {
    var emp = empties(s), nb, adj, to, walk;
    if (!emp.length) return;
    nb = neighbors(s, s.bird);
    adj = emp.filter(function (i) { return nb.indexOf(i) >= 0; });
    walk = adj.length > 0 && s.rng() >= s.cfg.flyProb;
    to = walk ? adj[Math.floor(s.rng() * adj.length)] : emp[Math.floor(s.rng() * emp.length)];
    ev.push({ type: walk ? 'walk' : 'fly', from: s.bird, to: to });
    s.bird = to;
  }

  function place(s, i) {
    if (s.status !== 'playing') return fail('over');
    if (!s.hand) return fail('nohand');
    if (i === s.bird || i < 0 || i >= s.cells.length || s.cells[i]) return fail('occupied');
    var ev = [{ type: 'place', idx: i, k: s.hand }];
    s.cells[i] = { k: s.hand };
    s.hand = null;
    cascade(s, i, ev);
    if (!s.hand) moveBird(s, ev);
    recheck(s, ev);
    return { ok: true, events: ev };
  }

  function feed(s, i) {
    var c = s.cells[i], it;
    if (s.status !== 'playing') return fail('over');
    if (!c || !isFood(c.k)) return fail('nofood');
    it = ITEMS[c.k];
    s.cells[i] = null;
    s.bird = i;
    s.select = null;
    s.growth += it.v;
    var ev = [{ type: 'eat', idx: i, k: c.k, v: it.v }];
    recheck(s, ev);
    return { ok: true, events: ev };
  }

  function useCleaner(s, i, target) {
    var c = s.cells[i], mode, ps, ev = [];
    if (s.status !== 'playing') return fail('over');
    if (!c || !isCleaner(c.k)) return fail('nocleaner');
    mode = ITEMS[c.k].clean;
    if (mode === 1) {
      if (target == null) {
        if (!poops(s).length) return fail('nopoop');
        s.select = s.select === i ? null : i;
        return { ok: true, events: [{ type: 'select', idx: i, on: s.select === i }] };
      }
      if (!s.cells[target] || s.cells[target].k !== 'poop') return fail('notpoop');
      ps = [target];
    } else {
      ps = poops(s).filter(function (p) {
        return mode === 'all' || row(s, p) === row(s, i) || col(s, p) === col(s, i);
      });
      if (!ps.length) return fail('nopoop');
    }
    s.cells[i] = null;
    ps.forEach(function (p) { s.cells[p] = null; });
    s.select = null;
    ev.push({ type: 'wipe', cleaner: i, poops: ps, k: c.k });
    recheck(s, ev);
    return { ok: true, events: ev };
  }

  function useWand(s, i, target) {
    var c = s.cells[i], t, up, ev;
    if (s.status !== 'playing') return fail('over');
    if (!c || c.k !== 'wand') return fail('nowand');
    if (target == null || target === i) {
      if (target == null && !upgradables(s).length) return fail('nothing');
      s.select = s.select === i ? null : i;
      return { ok: true, events: [{ type: 'select', idx: i, on: s.select === i }] };
    }
    t = s.cells[target];
    up = t && ITEMS[t.k] && ITEMS[t.k].up;
    if (!up) return fail('notupgrade');
    s.cells[i] = null;
    s.select = null;
    s.cells[target] = { k: up };
    ev = [{ type: 'upgrade', wand: i, idx: target, from: t.k, to: up }];
    cascade(s, target, ev);
    recheck(s, ev);
    return { ok: true, events: ev };
  }

  function wearHat(s, i) {
    var c = s.cells[i], ev;
    if (s.status !== 'playing') return fail('over');
    if (!c || !isHat(c.k)) return fail('nohat');
    ev = [{ type: 'wear', idx: i, k: c.k, prev: s.hat, v: s.cfg.hatJoy }];
    s.cells[i] = null;
    s.hat = c.k;
    s.select = null;
    s.growth += s.cfg.hatJoy;
    recheck(s, ev);
    return { ok: true, events: ev };
  }

  function openGift(s, i) {
    var c = s.cells[i], k, ev;
    if (s.status !== 'playing') return fail('over');
    if (!c || c.k !== 'gift') return fail('nogift');
    k = pickWeighted(s.cfg.giftW, s.rng);
    s.cells[i] = { k: k };
    ev = [{ type: 'open', idx: i, k: k }];
    cascade(s, i, ev);
    recheck(s, ev);
    return { ok: true, events: ev };
  }

  function useHand(s, i) {
    var k = s.hand, c = s.cells[i], mode, ps, ev = [], up;
    if (s.status !== 'playing') return fail('over');
    if (isCleaner(k)) {
      if (!c || c.k !== 'poop') return fail('notpoop');
      mode = ITEMS[k].clean;
      ps = poops(s).filter(function (p) { return mode === 1 ? p === i : mode === 'all' || row(s, p) === row(s, i) || col(s, p) === col(s, i); });
      s.hand = null;
      s.select = null;
      ps.forEach(function (p) { s.cells[p] = null; });
      ev.push({ type: 'wipe', cleaner: -1, poops: ps, k: k });
    } else if (k === 'wand') {
      up = c && ITEMS[c.k] && ITEMS[c.k].up;
      if (!up) return fail('notupgrade');
      s.hand = null;
      s.select = null;
      s.cells[i] = { k: up };
      ev.push({ type: 'upgrade', wand: -1, idx: i, from: c.k, to: up });
      cascade(s, i, ev);
    } else return fail('nothing');
    if (!s.hand) moveBird(s, ev);
    recheck(s, ev);
    return { ok: true, events: ev };
  }

  function tap(s, i) {
    var c = s.cells[i], sel, j;
    if (s.status !== 'playing') return fail('over');
    if (s.hand && !c && i !== s.bird) return place(s, i);
    sel = s.select != null ? s.cells[s.select] : null;
    if (sel && sel.k === 'wand' && c) return useWand(s, s.select, i);
    if (sel && sel.k === 'tissue' && c && c.k === 'poop') return useCleaner(s, s.select, i);
    if (s.hand === 'wand' && c && ITEMS[c.k] && ITEMS[c.k].up) return useHand(s, i);
    if (c && c.k === 'poop') {
      if (isCleaner(s.hand)) return useHand(s, i);
      j = cleanerFor(s, i);
      if (j != null) return useCleaner(s, j, i);
      return fail('notissue');
    }
    if (!c) return fail('nothing');
    if (isFood(c.k)) return feed(s, i);
    if (isCleaner(c.k)) return useCleaner(s, i);
    if (c.k === 'wand') return useWand(s, i);
    if (isHat(c.k)) return wearHat(s, i);
    if (c.k === 'gift') return openGift(s, i);
    return fail('nothing');
  }

  function statOf(s, key) { return s.stats[key] || s.saved[key]; }

  function record(s, key, correct) {
    var base = s.saved[key] || { streak: 0 }, st = s.stats[key];
    if (!st) st = s.stats[key] = { seen: 0, ok: 0, streak: base.streak || 0 };
    st.seen++;
    if (correct) { st.ok++; st.streak++; } else st.streak = 0;
  }

  function weightOf(s, key) {
    var st = statOf(s, key), w = 1;
    if (st && st.seen > 0) {
      if (st.streak < 2) w = s.cfg.wrongWeight;
      else if (st.streak >= s.cfg.masteredStreak) w = s.cfg.masteredWeight;
    }
    return w;
  }

  function reward(s, diff, hinted) {
    var n = poops(s).length;
    if (hinted) return 'seed';
    if (s.rng() < (n ? Math.min(s.cfg.tissueMax, s.cfg.tissueBase + s.cfg.tissuePerPoop * n) : s.cfg.tissueIdle)) return 'tissue';
    if (s.rng() < s.cfg.toolProb) return pickWeighted(s.cfg.toolW, s.rng);
    if (diff === 'easy') return 'seed';
    if (diff === 'medium') return s.rng() < 0.8 ? 'seed' : 'millet';
    return s.rng() < 0.2 ? 'seed' : 'millet';
  }

  function answer(s, q, correct, hinted) {
    if (s.status !== 'playing') return fail('over');
    var ev = [], emp, to, r;
    s.recent.push(!!correct);
    if (s.recent.length > 5) s.recent.shift();
    record(s, q.key, !!correct);
    s.log.push({ key: q.key, reveal: q.reveal, type: q.type, correct: !!correct, show: q.show });
    s.retest = s.retest.filter(function (x) { return x.key !== q.key; });
    if (correct) {
      r = reward(s, q.difficulty, hinted);
      s.hand = r;
      ev.push({ type: 'correct', reward: r });
      recheck(s, ev);
    } else {
      s.cells[s.bird] = { k: 'poop' };
      ev.push({ type: 'poop', idx: s.bird });
      s.retest.push({
        key: q.key, type: q.type, word: q.word, ref: q.ref,
        due: s.qNo + 1 + s.cfg.retestMin + Math.floor(s.rng() * (s.cfg.retestMax - s.cfg.retestMin + 1))
      });
      emp = empties(s);
      if (!emp.length) {
        s.status = 'lost';
        s.lostReason = 'nofloor';
        ev.push({ type: 'lost', reason: 'nofloor' });
      } else {
        to = emp[Math.floor(s.rng() * emp.length)];
        ev.push({ type: 'fly', from: s.bird, to: to });
        s.bird = to;
      }
    }
    s.cur = null;
    return { ok: true, events: ev };
  }

  function shuffle(arr, rng) {
    var a = arr.slice(), i, j, t;
    for (i = a.length - 1; i > 0; i--) {
      j = Math.floor(rng() * (i + 1));
      t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function weighted(ws, rng) {
    var total = 0, i, r;
    for (i = 0; i < ws.length; i++) total += ws[i];
    r = rng() * total;
    for (i = 0; i < ws.length; i++) { r -= ws[i]; if (r < 0) return i; }
    return ws.length - 1;
  }

  function pickWeighted(obj, rng) {
    var ks = Object.keys(obj), ws = [], i;
    for (i = 0; i < ks.length; i++) ws.push(obj[ks[i]]);
    return ks[weighted(ws, rng)];
  }

  function bias(s) {
    var r = s.recent.slice(-5), acc;
    if (r.length < 3) return 'mid';
    acc = r.filter(Boolean).length / r.length;
    if (acc < 0.6) return 'easy';
    if (acc > 0.9) return 'hard';
    return 'mid';
  }

  function hasPic(s) {
    return D.words.some(function (w) { return w.e && s.asked.indexOf('w:' + w.w) < 0; });
  }

  function pickType(s, first) {
    var w, types, total = 0, r, i;
    if (first) return hasPic(s) && s.rng() < 0.5 ? 'word2pic' : 'word2zh';
    w = TYPE_WEIGHTS[bias(s)];
    types = Object.keys(w);
    for (i = 0; i < types.length; i++) total += w[types[i]];
    r = s.rng() * total;
    for (i = 0; i < types.length; i++) {
      r -= w[types[i]];
      if (r < 0) return types[i] === 'word2pic' && !hasPic(s) ? 'word2zh' : types[i];
    }
    return 'word2zh';
  }

  function pickWord(s, type) {
    var cands = D.words.filter(function (w) {
      return s.asked.indexOf('w:' + w.w) < 0 && (type !== 'word2pic' || w.e);
    }), ws, i;
    if (!cands.length) {
      cands = type === 'word2pic' ? D.words.filter(function (w) { return w.e; }) : D.words;
    }
    ws = cands.map(function (w) { return weightOf(s, 'w:' + w.w); });
    return cands[weighted(ws, s.rng)];
  }

  function pickContent(s, list, pre) {
    var cands = [], ws = [], i;
    for (i = 0; i < list.length; i++) if (s.asked.indexOf(pre + i) < 0) { cands.push(i); ws.push(weightOf(s, pre + i)); }
    if (!cands.length) for (i = 0; i < list.length; i++) { cands.push(i); ws.push(weightOf(s, pre + i)); }
    return cands[weighted(ws, s.rng)];
  }

  function chunks(w) { return w.syl ? w.syl.split('|') : w.w.split(''); }

  function fakeChunks(w) {
    var real = chunks(w), out = [], i, j, c, v;
    for (i = 0; i < real.length; i++) {
      c = real[i];
      for (j = 0; j < c.length; j++) {
        if (!VOWEL_SWAP[c[j]]) continue;
        v = c.slice(0, j) + VOWEL_SWAP[c[j]] + c.slice(j + 1);
        if (real.indexOf(v) < 0 && out.indexOf(v) < 0) out.push(v);
      }
    }
    return out;
  }

  function spellTiles(s, w) {
    var real = chunks(w), extra = 2, cands = [], pool = [], alpha, i, j, x;
    if (w.syl) {
      pool = fakeChunks(w);
      if (pool.length < extra) {
        x = shuffle(D.words.filter(function (o) { return o.syl && o.w !== w.w; }), s.rng)
          .map(function (o) { return o.syl.split('|')[0]; })
          .filter(function (c) { return real.indexOf(c) < 0 && pool.indexOf(c) < 0; });
        pool = pool.concat(x);
      }
      pool = shuffle(pool, s.rng);
    } else {
      for (i = 0; i < real.length; i++) {
        x = CONF[real[i]] || '';
        for (j = 0; j < x.length; j++) if (w.w.indexOf(x[j]) < 0 && cands.indexOf(x[j]) < 0) cands.push(x[j]);
      }
      cands = shuffle(cands, s.rng);
      if (cands.length < extra) {
        alpha = 'abcdefghijklmnopqrstuvwxyz'.split('');
        for (i = 0; i < alpha.length && cands.length < extra; i++) {
          if (w.w.indexOf(alpha[i]) < 0 && cands.indexOf(alpha[i]) < 0) cands.push(alpha[i]);
        }
      }
      pool = cands;
    }
    return shuffle(real.concat(pool.slice(0, extra)), s.rng);
  }

  function pickDistractors(s, pool, w, map, count) {
    var same = [], other = [], out = [], seen = {}, i, right = map(w).v, nSame, list, d;
    for (i = 0; i < pool.length; i++) {
      if (pool[i] === w) continue;
      (pool[i].t === w.t ? same : other).push(pool[i]);
    }
    same = shuffle(same, s.rng);
    other = shuffle(other, s.rng);
    nSame = Math.min(same.length, count >= 3 ? 2 : 1);
    list = same.slice(0, nSame).concat(other, same.slice(nSame));
    for (i = 0; i < list.length && out.length < count; i++) {
      d = map(list[i]);
      if (!seen[d.v] && d.v !== right) { seen[d.v] = true; out.push(d); }
    }
    return out;
  }

  function buildWordQ(s, type, w) {
    if (type === 'word2pic' && w && !w.e) type = 'word2zh';
    if (!w) w = pickWord(s, type) || D.words[0];
    if (type === 'word2pic' && !w.e) type = 'word2zh';
    var q = {
      kind: 'word', key: 'w:' + w.w, word: w, type: type, difficulty: TYPE_DIFF[type],
      prompt: PROMPTS[type], say: w.w, answerText: w.w,
      hint: (w.e ? w.e + ' ' : '') + w.zh,
      reveal: w.w + ' ' + w.zh + (w.e ? ' ' + w.e : ''),
      show: { en: w.w, zh: w.zh, pic: w.pic, e: w.e, ex: w.ex, exzh: w.exzh, parts: chunks(w) },
      sayMore: w.ex
    };
    if (type === 'word2zh') {
      q.options = shuffle([{ v: w.zh, ok: true }].concat(pickDistractors(s, D.words, w, function (o) { return { v: o.zh }; }, 3)), s.rng);
    } else if (type === 'word2pic') {
      q.options = shuffle([{ v: w.e, ok: true, pic: w.pic }].concat(pickDistractors(s, D.words.filter(function (o) { return o.e; }), w, function (o) { return { v: o.e, pic: o.pic }; }, 2)), s.rng);
    } else {
      q.tiles = spellTiles(s, w);
      q.len = chunks(w).length;
    }
    return q;
  }

  function buildSentenceQ(s, type, idx) {
    var list = type === 'sent2zh' ? D.sentences : D.dialogues;
    var pre = type === 'sent2zh' ? 's:' : 'd:';
    var i = idx == null ? pickContent(s, list, pre) : idx;
    var it = list[i], q = { type: type, difficulty: TYPE_DIFF[type], prompt: PROMPTS[type], key: pre + i, ref: i };
    if (type === 'sent2zh') {
      q.kind = 'sent'; q.say = it.s; q.answerText = it.zh; q.hint = it.s; q.reveal = it.s + ' — ' + it.zh;
      q.show = { en: it.s, zh: it.zh }; q.sayMore = it.s;
    } else {
      q.kind = 'dlg'; q.say = it.q; q.answerText = it.a; q.hint = it.q; q.reveal = it.q + ' — ' + it.a;
      q.show = { q: it.q, qzh: it.qzh, a: it.a, azh: it.azh }; q.sayMore = it.q + ' ' + it.a;
    }
    q.options = shuffle([{ v: q.answerText, ok: true }, { v: it.wrong[0] }, { v: it.wrong[1] }], s.rng);
    return q;
  }

  function nextQuestion(s) {
    if (s.status !== 'playing' || s.hand) return null;
    var i, r = null, q, type, first = s.qNo === 0;
    if (!first && !s.review) {
      s.growth -= s.cfg.hunger;
      if (s.growth <= 0) {
        s.growth = 0;
        s.status = 'lost';
        s.lostReason = 'starve';
        return null;
      }
    }
    for (i = 0; i < s.retest.length; i++) {
      if (s.retest[i].due <= s.qNo + 1) { r = s.retest.splice(i, 1)[0]; break; }
    }
    s.qNo++;
    if (r) {
      q = r.type === 'sent2zh' || r.type === 'respond' ? buildSentenceQ(s, r.type, r.ref) : buildWordQ(s, r.type, r.word);
    } else if (s.review) {
      q = pickReview(s);
      if (!q) {
        s.qNo--;
        s.status = 'won';
        s.wonBy = 'review';
        return null;
      }
    } else {
      type = pickType(s, first);
      q = type === 'sent2zh' || type === 'respond' ? buildSentenceQ(s, type, null) : buildWordQ(s, type, null);
    }
    s.cur = q;
    s.asked.push(q.key);
    if (s.asked.length > 4) s.asked.shift();
    return q;
  }

  function keyOk(k) {
    var i = +k.slice(2);
    return k.charAt(0) === 'w' ? D.words.some(function (w) { return w.w === k.slice(2); }) : k.charAt(0) === 's' ? i < D.sentences.length : i < D.dialogues.length;
  }

  function pickReviewType(s, w) {
    var tw = TYPE_WEIGHTS[bias(s)], types = w.e ? ['word2pic', 'word2zh', 'spell'] : ['word2zh', 'spell'], total = 0, r, i;
    for (i = 0; i < types.length; i++) total += tw[types[i]];
    r = s.rng() * total;
    for (i = 0; i < types.length; i++) { r -= tw[types[i]]; if (r < 0) return types[i]; }
    return 'word2zh';
  }

  function pickReview(s) {
    var ks = s.reviewKeys.filter(function (k) { var st = statOf(s, k); return !(st && st.streak >= s.cfg.reviewStreak); }), live, ws, key, w, q;
    if (!ks.length) return null;
    live = ks.filter(function (k) { return s.asked.indexOf(k) < 0; });
    if (!live.length) live = ks;
    ws = live.map(function (k) { return weightOf(s, k); });
    key = live[weighted(ws, s.rng)];
    if (key.charAt(0) === 'w') {
      w = D.words.filter(function (x) { return x.w === key.slice(2); })[0];
      if (!w) return null;
      q = buildWordQ(s, pickReviewType(s, w), w);
    } else q = buildSentenceQ(s, key.charAt(0) === 's' ? 'sent2zh' : 'respond', +key.slice(2));
    q.review = true;
    return q;
  }

  function mergeStats(saved, session) {
    var out = {}, k, a, b;
    for (k in saved) out[k] = { seen: saved[k].seen || 0, ok: saved[k].ok || 0, streak: saved[k].streak || 0 };
    for (k in session) {
      a = out[k] || { seen: 0, ok: 0, streak: 0 };
      b = session[k];
      out[k] = { seen: a.seen + b.seen, ok: a.ok + b.ok, streak: b.streak };
    }
    return out;
  }

  function review(s) {
    var out = [], pos = {}, i, e, m;
    for (i = 0; i < s.log.length; i++) {
      e = s.log[i];
      if (pos[e.key] == null) { pos[e.key] = out.length; out.push({ key: e.key, reveal: e.reveal, type: e.type, show: e.show, wrong: 0, last: true }); }
      m = out[pos[e.key]];
      if (e.correct) m.last = true; else { m.wrong++; m.last = false; }
    }
    return out;
  }

  var api = {
    CONFIG: CONFIG, ITEMS: ITEMS, POOP: POOP, TYPE_WEIGHTS: TYPE_WEIGHTS, PROMPTS: PROMPTS,
    createGame: createGame, info: info, isFood: isFood, isCleaner: isCleaner, isHat: isHat,
    row: row, col: col, neighbors: neighbors, group: group, empties: empties, find: find, poops: poops,
    upgradables: upgradables,
    hasTarget: hasTarget, canFree: canFree, place: place, feed: feed, useCleaner: useCleaner, tap: tap,
    useWand: useWand, wearHat: wearHat, openGift: openGift, moveBird: moveBird, useHand: useHand,
    cleanerFor: cleanerFor, area: area, targets: targets, hint: hint, wrongKeys: wrongKeys,
    reward: reward, answer: answer, bias: bias, nextQuestion: nextQuestion,
    buildWordQ: buildWordQ, buildSentenceQ: buildSentenceQ, spellTiles: spellTiles, chunks: chunks,
    weightOf: weightOf, mergeStats: mergeStats, review: review, shuffle: shuffle, pickWeighted: pickWeighted
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Sesame = api;
})(typeof window !== 'undefined' ? window : globalThis);
