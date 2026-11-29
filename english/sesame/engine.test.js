var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var S = require('./engine.js');
var D = require('./words.js');

function rng(seed) {
  return function () {
    seed |= 0;
    seed = seed + 0x6D2B79F5 | 0;
    var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function seq(vals) {
  var i = 0;
  return function () { var v = vals[Math.min(i, vals.length - 1)]; i++; return v; };
}

function game(seed, cfg, saved) {
  return S.createGame(cfg, rng(seed), saved);
}

function put(s, i, k) { s.cells[i] = { k: k }; }

function only(res, type) {
  return res.events.filter(function (e) { return e.type === type; });
}

function moves(res) {
  return res.events.filter(function (e) { return e.type === 'walk' || e.type === 'fly'; });
}

function kinds(s) {
  return s.cells.map(function (c) { return c ? c.k : null; });
}

function easyQ(key) {
  return { key: key, type: 'word2zh', difficulty: 'easy', reveal: key };
}

function hardQ(key) {
  return { key: key, type: 'spell', difficulty: 'hard', reveal: key };
}

function midQ(key) {
  return { key: key, type: 'sent2zh', difficulty: 'medium', reveal: key };
}

function bestCell(s) {
  var e = S.empties(s), best = e[0], score = -1, i, j, sc, nb;
  for (i = 0; i < e.length; i++) {
    sc = 0;
    nb = S.neighbors(s, e[i]);
    for (j = 0; j < nb.length; j++) if (s.cells[nb[j]] && s.cells[nb[j]].k === s.hand) sc++;
    if (sc > score) { score = sc; best = e[i]; }
  }
  return best;
}

function firstOf(s, list) {
  var i, k;
  for (i = 0; i < list.length; i++) {
    k = S.find(s, list[i])[0];
    if (k != null) return k;
  }
  return null;
}

function autoPlay(s) {
  var i, ps, k, idx, guard = 0;
  while (s.status === 'playing' && guard++ < 80) {
    if (s.hand && S.empties(s).length) { S.place(s, bestCell(s)); continue; }
    if (!S.empties(s).length && !s.hand) break;
    ps = S.poops(s);
    if (ps.length >= 3) {
      idx = firstOf(s, ['robot', 'mop', 'tissue']);
      if (idx != null) {
        if (S.useCleaner(s, idx).ok && s.cells[idx]) S.useCleaner(s, idx, ps[0]);
        continue;
      }
    }
    idx = firstOf(s, ['wand']);
    if (idx != null && S.upgradables(s).length) {
      S.useWand(s, idx);
      S.useWand(s, idx, S.upgradables(s)[0]);
      continue;
    }
    idx = firstOf(s, ['gift']);
    if (idx != null) { S.openGift(s, idx); continue; }
    idx = firstOf(s, ['crown', 'tophat', 'cap']);
    if (idx != null) { S.wearHat(s, idx); continue; }
    idx = firstOf(s, ['feast', 'salad']);
    if (idx == null && (s.growth <= 3 || S.empties(s).length < 5)) idx = firstOf(s, ['millet', 'seed']);
    if (idx == null) break;
    S.feed(s, idx);
  }
}

test('词库数据完整', function () {
  var seen = {}, zh = {}, i, w, k;
  assert.equal(D.words.length, 50);
  assert.equal(D.sentences.length, 20);
  assert.equal(D.dialogues.length, 10);
  assert.equal(Object.keys(D.topics).length, 5);
  for (i = 0; i < D.words.length; i++) {
    w = D.words[i];
    assert.ok(/^[a-z]+$/i.test(w.w), '单词只能是字母: ' + w.w);
    assert.ok(D.topics[w.t], '主题不存在: ' + w.w);
    assert.ok(w.zh && !zh[w.zh], '中文释义重复: ' + w.zh);
    assert.ok(!seen[w.w], '单词重复: ' + w.w);
    if (w.syl) {
      assert.equal(w.syl.split('|').join(''), w.w, '音节切分错误: ' + w.w);
      assert.ok(w.syl.split('|').length >= 2, '音节数太少: ' + w.w);
    } else {
      assert.ok(w.w.length <= 6, '超过 6 个字母必须切音节: ' + w.w);
    }
    assert.ok(w.ex && w.exzh, '缺少例句: ' + w.w);
    assert.ok(w.ex.toLowerCase().indexOf(w.w.toLowerCase()) >= 0, '例句里没有用到单词: ' + w.w);
    if (w.pic) assert.ok(fs.existsSync(path.join(__dirname, 'img', 'pic', w.pic + '.svg')), '缺少图片: ' + w.pic);
    seen[w.w] = zh[w.zh] = true;
  }
  for (k in S.ITEMS) assert.ok(fs.existsSync(path.join(__dirname, 'img', S.ITEMS[k].icon + '.svg')), '缺少图标: ' + k);
  assert.ok(fs.existsSync(path.join(__dirname, 'img', S.POOP.icon + '.svg')), '缺少便便图标');
  assert.ok(D.praise.length >= 3);
  assert.ok(D.win && D.lose && D.starve);
  D.sentences.forEach(function (it) {
    assert.equal(it.wrong.length, 2);
    assert.notEqual(it.wrong[0], it.zh);
    assert.notEqual(it.wrong[1], it.zh);
    assert.notEqual(it.wrong[0], it.wrong[1]);
  });
  D.dialogues.forEach(function (it) {
    assert.equal(it.wrong.length, 2);
    assert.notEqual(it.wrong[0], it.a);
    assert.notEqual(it.wrong[1], it.a);
    assert.notEqual(it.wrong[0], it.wrong[1]);
    assert.ok(it.qzh && it.azh, '问答缺少中文: ' + it.q);
  });
});

test('开局：5x5 棋盘，芝麻在正中，带着初始成长值', function () {
  var s = game(1);
  assert.equal(s.n, 5);
  assert.equal(s.cells.length, 25);
  assert.equal(s.bird, 12);
  assert.equal(S.empties(s).length, 24);
  assert.equal(s.status, 'playing');
  assert.equal(s.hand, null);
  assert.equal(s.hat, null);
  assert.equal(s.growth, S.CONFIG.start);
});

test('放置：放到空格，不合成', function () {
  var s = game(1), res;
  s.hand = 'seed';
  res = S.place(s, 0);
  assert.equal(res.ok, true);
  assert.deepEqual(only(res, 'place').map(function (e) { return [e.idx, e.k]; }), [[0, 'seed']]);
  assert.equal(only(res, 'merge').length, 0);
  assert.equal(s.cells[0].k, 'seed');
  assert.equal(s.hand, null);
});

test('放置：不能放在芝麻的格子、已有东西的格子，手里没东西也不能放', function () {
  var s = game(1), res;
  assert.equal(S.place(s, 0).reason, 'nohand');
  s.hand = 'seed';
  put(s, 3, 'poop');
  assert.equal(S.place(s, 12).reason, 'occupied');
  assert.equal(S.place(s, 3).reason, 'occupied');
  assert.equal(s.hand, 'seed');
});

test('合成：3 个种子合成 1 个小米穗', function () {
  var s = game(1), res, m;
  put(s, 0, 'seed');
  put(s, 1, 'seed');
  s.hand = 'seed';
  res = S.place(s, 2);
  m = only(res, 'merge');
  assert.equal(m.length, 1);
  assert.equal(m[0].from.length, 3);
  assert.equal(m[0].k, 'seed');
  assert.equal(m[0].to, 'millet');
  assert.equal(m[0].at, 2);
  assert.deepEqual(kinds(s).slice(0, 3), [null, null, 'millet']);
  assert.equal(S.find(s, 'seed').length, 0);
});

test('合成：连锁反应', function () {
  var s = game(1), res, m;
  put(s, 0, 'seed');
  put(s, 1, 'seed');
  put(s, 3, 'millet');
  put(s, 7, 'millet');
  s.hand = 'seed';
  res = S.place(s, 2);
  m = only(res, 'merge');
  assert.equal(m.length, 2);
  assert.equal(m[0].to, 'millet');
  assert.equal(m[1].to, 'salad');
  assert.equal(s.cells[2].k, 'salad');
  assert.deepEqual(kinds(s).slice(0, 4), [null, null, 'salad', null]);
  assert.equal(s.cells[7], null);
});

test('合成：隔一格不相邻的不合成', function () {
  var s = game(1), res;
  put(s, 0, 'seed');
  put(s, 1, 'seed');
  put(s, 4, 'seed');
  s.hand = 'seed';
  res = S.place(s, 2);
  assert.deepEqual(only(res, 'merge')[0].from.slice().sort(), [0, 1, 2]);
  assert.equal(s.cells[2].k, 'millet');
  assert.equal(s.cells[4].k, 'seed');
});

test('合成：4 个一起合成送一张纸巾', function () {
  var s = game(1), res;
  put(s, 1, 'seed');
  put(s, 5, 'seed');
  put(s, 7, 'seed');
  s.hand = 'seed';
  res = S.place(s, 6);
  assert.equal(only(res, 'merge')[0].from.length, 4);
  assert.equal(s.cells[6].k, 'millet');
  assert.equal(s.hand, 'tissue');
  assert.deepEqual(only(res, 'bonus').map(function (e) { return e.k; }), ['tissue']);
});

test('合成：纸巾→拖把→扫地机器人；便便不参与合成', function () {
  var s = game(1), res;
  put(s, 0, 'tissue');
  put(s, 1, 'tissue');
  s.hand = 'tissue';
  res = S.place(s, 2);
  assert.deepEqual(only(res, 'merge')[0].to, 'mop');
  assert.equal(s.cells[2].k, 'mop');
  s.bird = 12;
  put(s, 3, 'mop');
  s.hand = 'mop';
  res = S.place(s, 7);
  assert.deepEqual(only(res, 'merge')[0].to, 'robot');
  assert.equal(s.cells[7].k, 'robot');
  assert.equal(S.find(s, 'mop').length, 0);

  s = game(1);
  put(s, 0, 'poop');
  put(s, 1, 'poop');
  s.hand = 'seed';
  res = S.place(s, 2);
  assert.equal(only(res, 'merge').length, 0);
  assert.equal(s.cells[2].k, 'seed');
  assert.equal(S.poops(s).length, 2);
});

test('挪动：放好奖励后芝麻往旁边走，或飞到别的空格', function () {
  var s = game(1), res, mv;
  s.hand = 'seed';
  s.rng = seq([0.99, 0]);
  res = S.place(s, 0);
  mv = moves(res);
  assert.equal(mv.length, 1);
  assert.equal(mv[0].type, 'walk');
  assert.equal(mv[0].from, 12);
  assert.equal(s.bird, mv[0].to);
  assert.ok(S.neighbors(s, 12).indexOf(s.bird) >= 0, '走到的格子必须和原来相邻');
  assert.equal(s.cells[12], null);

  s = game(1);
  s.hand = 'seed';
  s.rng = seq([0.1, 0.99]);
  res = S.place(s, 0);
  assert.equal(moves(res)[0].type, 'fly');

  s = game(1, { flyProb: 1 });
  s.hand = 'seed';
  res = S.place(s, 0);
  assert.equal(moves(res)[0].type, 'fly');

  s = game(1, { flyProb: 0 });
  s.hand = 'seed';
  s.rng = seq([0.5, 0.5]);
  res = S.place(s, 0);
  assert.equal(moves(res)[0].type, 'walk');
});

test('挪动：旁边没有空格就飞；没有空格就不动；手里还有东西时先不挪', function () {
  var   s = game(1), res, i;
  for (i = 0; i < 25; i++) if ([0, 11, 13, 7, 17].indexOf(i) < 0) put(s, i, 'poop');
  s.hand = 'seed';
  s.rng = seq([0.99, 0]);
  res = S.place(s, 0);
  assert.equal(moves(res)[0].type, 'walk');
  assert.ok([11, 13, 7, 17].indexOf(s.bird) >= 0, '走到旁边的空格: ' + s.bird);

  s = game(1);
  for (i = 0; i < 25; i++) if (i !== 12) put(s, i, 'seed');
  s.hand = 'seed';
  res = S.feed(s, 0);
  assert.equal(moves(res).length, 0);
  res = S.place(s, 12);
  assert.equal(moves(res).length, 0);
  assert.equal(s.bird, 0);

  s = game(1);
  put(s, 1, 'seed');
  put(s, 5, 'seed');
  put(s, 7, 'seed');
  s.hand = 'seed';
  s.rng = seq([0.99, 0]);
  res = S.place(s, 6);
  assert.equal(s.hand, 'tissue');
  assert.equal(moves(res).length, 0);
  res = S.place(s, 0);
  assert.equal(s.hand, null);
  assert.equal(moves(res).length, 1);
});

test('喂食：芝麻飞过去吃掉，成长值增加', function () {
  var s = game(1), res;
  put(s, 20, 'salad');
  res = S.feed(s, 20);
  assert.equal(res.ok, true);
  assert.equal(s.growth, S.CONFIG.start + S.ITEMS.salad.v);
  assert.equal(s.bird, 20);
  assert.equal(s.cells[20], null);
  assert.equal(S.empties(s).length, 24);
  assert.equal(S.feed(s, 20).reason, 'nofood');
  put(s, 4, 'poop');
  assert.equal(S.feed(s, 4).reason, 'nofood');
});

test('饥饿：每出一题扣 1，扣到 0 就输；第一题不扣', function () {
  var s = game(1), n = 0, q;
  assert.equal(S.nextQuestion(s).difficulty, 'easy');
  assert.equal(s.growth, S.CONFIG.start);
  while (s.status === 'playing') {
    q = S.nextQuestion(s);
    if (s.status !== 'playing') { assert.equal(q, null); break; }
    n++;
    S.answer(s, q, true);
    s.hand = null;
    if (s.status === 'playing') assert.equal(s.growth, S.CONFIG.start - n, '第 ' + (n + 1) + ' 题后的成长值');
  }
  assert.equal(n, S.CONFIG.start - 1);
  assert.equal(s.growth, 0);
  assert.equal(s.status, 'lost');
  assert.equal(s.lostReason, 'starve');
  assert.equal(S.nextQuestion(s), null);
  assert.equal(S.tap(s, 0).reason, 'over');
});

test('纸巾：先点纸巾，再点便便', function () {
  var s = game(1), res;
  put(s, 0, 'tissue');
  assert.equal(S.useCleaner(s, 0).reason, 'nopoop');
  put(s, 4, 'poop');
  res = S.useCleaner(s, 0);
  assert.equal(res.ok, true);
  assert.equal(s.select, 0);
  put(s, 8, 'salad');
  assert.equal(S.useCleaner(s, 0, 8).reason, 'notpoop');
  assert.equal(s.select, 0);
  S.useCleaner(s, 0);
  assert.equal(s.select, null);
  S.useCleaner(s, 0);
  res = S.useCleaner(s, 0, 4);
  assert.equal(res.ok, true);
  assert.deepEqual(only(res, 'wipe')[0].poops, [4]);
  assert.equal(s.cells[0], null);
  assert.equal(s.cells[4], null);
});

test('拖把：擦掉所在的一行和一列', function () {
  var s = game(1), res;
  [2, 8, 10, 11, 13, 14].forEach(function (i) { put(s, i, 'poop'); });
  put(s, 5, 'mop');
  res = S.useCleaner(s, 5);
  assert.equal(res.ok, true);
  assert.deepEqual(only(res, 'wipe')[0].poops, [8, 10]);
  assert.deepEqual(S.poops(s), [2, 11, 13, 14]);
  assert.equal(s.cells[5], null);
});

test('扫地机器人：擦掉全部便便', function () {
  var s = game(1), res;
  [0, 7, 24].forEach(function (i) { put(s, i, 'poop'); });
  put(s, 12, 'robot');
  s.bird = 6;
  res = S.useCleaner(s, 12);
  assert.equal(res.ok, true);
  assert.equal(only(res, 'wipe')[0].poops.length, 3);
  assert.equal(S.poops(s).length, 0);
  assert.equal(s.cells[12], null);
});

test('魔法棒：点棒再点食物或清洁工具，升一级；不能升级的会提示', function () {
  var s = game(1), res;
  put(s, 0, 'wand');
  assert.equal(S.useWand(s, 0).reason, 'nothing');
  put(s, 3, 'seed');
  res = S.useWand(s, 0);
  assert.equal(res.ok, true);
  assert.equal(s.select, 0);
  assert.deepEqual(only(res, 'select').map(function (e) { return e.on; }), [true]);
  put(s, 4, 'poop');
  assert.equal(S.useWand(s, 0, 4).reason, 'notupgrade');
  assert.equal(s.select, 0);
  put(s, 1, 'crown');
  assert.equal(S.useWand(s, 0, 1).reason, 'notupgrade');
  res = S.useWand(s, 0, 3);
  assert.equal(res.ok, true);
  assert.deepEqual(only(res, 'upgrade').map(function (e) { return [e.wand, e.idx, e.from, e.to]; }), [[0, 3, 'seed', 'millet']]);
  assert.equal(s.cells[3].k, 'millet');
  assert.equal(s.cells[0], null);
  assert.equal(s.select, null);
  assert.equal(S.useWand(s, 0).reason, 'nowand');

  put(s, 5, 'tissue');
  put(s, 6, 'wand');
  S.useWand(s, 6);
  res = S.useWand(s, 6, 5);
  assert.equal(s.cells[5].k, 'mop');

  put(s, 10, 'wand');
  put(s, 11, 'seed');
  S.useWand(s, 10);
  assert.equal(s.select, 10);
  res = S.useWand(s, 10);
  assert.equal(res.ok, true);
  assert.equal(s.select, null);
  assert.equal(s.cells[10].k, 'wand');
  assert.equal(s.cells[11].k, 'seed');
});

test('魔法棒：升级后凑满 3 个照样合成；选着魔法棒时点食物是升级不是吃掉', function () {
  var s = game(1), res;
  put(s, 2, 'millet');
  put(s, 8, 'millet');
  put(s, 7, 'seed');
  put(s, 13, 'wand');
  S.useWand(s, 13);
  res = S.useWand(s, 13, 7);
  assert.equal(s.cells[7].k, 'salad');
  assert.equal(only(res, 'merge').length, 1);
  assert.equal(s.cells[2], null);
  assert.equal(s.cells[8], null);

  s = game(1);
  put(s, 0, 'wand');
  put(s, 5, 'salad');
  assert.equal(S.tap(s, 0).ok, true);
  res = S.tap(s, 5);
  assert.equal(res.ok, true);
  assert.equal(s.cells[5].k, 'feast');
  assert.equal(s.growth, S.CONFIG.start);
  assert.equal(s.bird, 12);
});

test('帽子：点一下芝麻就戴上，加成长值，格子腾空，芝麻不挪窝', function () {
  var s = game(1), res;
  put(s, 3, 'cap');
  res = S.tap(s, 3);
  assert.equal(res.ok, true);
  assert.equal(s.hat, 'cap');
  assert.equal(s.cells[3], null);
  assert.equal(s.growth, S.CONFIG.start + s.cfg.hatJoy);
  assert.equal(s.bird, 12);
  assert.deepEqual(only(res, 'wear').map(function (e) { return [e.idx, e.k, e.prev]; }), [[3, 'cap', null]]);
  put(s, 4, 'tophat');
  S.tap(s, 4);
  assert.equal(s.hat, 'tophat');
  assert.equal(s.growth, S.CONFIG.start + 2 * s.cfg.hatJoy);
  assert.equal(S.wearHat(s, 5).reason, 'nohat');
});

test('帽子链：鸭舌帽→绅士帽→王冠，三个同级合成', function () {
  var s = game(1), res, i;
  put(s, 0, 'cap');
  put(s, 1, 'cap');
  s.hand = 'cap';
  res = S.place(s, 2);
  assert.equal(only(res, 'merge')[0].to, 'tophat');
  assert.equal(s.cells[2].k, 'tophat');
  s.bird = 12;
  put(s, 6, 'tophat');
  put(s, 7, 'tophat');
  s.hand = 'tophat';
  res = S.place(s, 5);
  assert.equal(only(res, 'merge')[0].to, 'crown');
  assert.equal(s.cells[5].k, 'crown');

  s = game(1);
  for (i = 0; i < 25; i++) if (i !== 12) put(s, i, 'crown');
  assert.equal(S.canFree(s), true);
  assert.equal(S.tap(s, 0).ok, true);
  assert.equal(s.status, 'playing');
  assert.equal(S.empties(s).length, 1);
});

test('惊喜盒：点开原地变出随机物品，可能触发合成', function () {
  var s = game(1), res, keys, i, got = {}, total, cum;
  put(s, 3, 'gift');
  s.rng = seq([0]);
  res = S.tap(s, 3);
  assert.equal(res.ok, true);
  assert.deepEqual(only(res, 'open').map(function (e) { return [e.idx, e.k]; }), [[3, 'seed']]);
  assert.equal(s.cells[3].k, 'seed');
  assert.equal(S.openGift(s, 0).reason, 'nogift');

  s = game(1);
  put(s, 3, 'gift');
  s.rng = seq([0.999]);
  res = S.openGift(s, 3);
  assert.equal(only(res, 'open')[0].k, 'cap');

  s = game(1);
  put(s, 2, 'seed');
  put(s, 4, 'seed');
  put(s, 3, 'gift');
  s.rng = seq([0]);
  res = S.tap(s, 3);
  assert.equal(only(res, 'merge')[0].to, 'millet');
  assert.equal(s.cells[3].k, 'millet');

  keys = Object.keys(S.CONFIG.giftW);
  total = keys.reduce(function (a, k) { return a + S.CONFIG.giftW[k]; }, 0);
  cum = 0;
  for (i = 0; i < keys.length; i++) {
    s = game(1);
    put(s, 3, 'gift');
    s.rng = seq([(cum + S.CONFIG.giftW[keys[i]] / 2) / total]);
    cum += S.CONFIG.giftW[keys[i]];
    S.openGift(s, 3);
    got[s.cells[3].k] = true;
  }
  assert.equal(Object.keys(got).length, keys.length);
});

test('点击格子：按内容自动分派', function () {
  var s = game(1), res;
  s.hand = 'seed';
  assert.equal(S.tap(s, 0).ok, true);
  assert.equal(s.cells[0].k, 'seed');
  s.bird = 12;
  assert.equal(S.tap(s, 12).reason, 'nothing');
  put(s, 1, 'millet');
  assert.equal(S.tap(s, 1).ok, true);
  assert.equal(s.growth, S.CONFIG.start + S.ITEMS.millet.v);
  assert.equal(s.bird, 1);
  put(s, 2, 'poop');
  assert.equal(S.tap(s, 2).reason, 'notissue');
  put(s, 3, 'tissue');
  assert.equal(S.tap(s, 3).ok, true);
  assert.equal(s.select, 3);
  assert.equal(S.tap(s, 2).ok, true);
  assert.equal(s.cells[2], null);
  assert.equal(s.cells[3], null);
  put(s, 4, 'poop');
  put(s, 5, 'tissue');
  res = S.tap(s, 4);
  assert.equal(res.ok, true);
  assert.equal(only(res, 'wipe')[0].cleaner, 5);
  assert.equal(s.cells[4], null);
  assert.equal(s.cells[5], null);
});

test('答错：芝麻脚下出现便便，并飞到一个空格', function () {
  var s = game(3), q = S.nextQuestion(s), res, fly;
  res = S.answer(s, q, false);
  assert.equal(res.ok, true);
  assert.equal(s.cells[12].k, 'poop');
  fly = only(res, 'fly');
  assert.equal(fly.length, 1);
  assert.equal(fly[0].from, 12);
  assert.equal(s.bird, fly[0].to);
  assert.equal(s.cells[s.bird], null);
  assert.equal(s.status, 'playing');
  assert.equal(s.retest.length, 1);
  assert.equal(s.retest[0].key, q.key);
  assert.equal(s.retest[0].type, q.type);
  assert.equal(s.stats[q.key].streak, 0);
  assert.equal(s.cur, null);
});

test('答错：没有空格可飞就输了', function () {
  var s = game(3), i, res;
  for (i = 0; i < 25; i++) if (i !== 12) put(s, i, 'poop');
  res = S.answer(s, S.nextQuestion(s), false);
  assert.equal(s.status, 'lost');
  assert.equal(s.lostReason, 'nofloor');
  assert.deepEqual(only(res, 'lost').map(function (e) { return e.reason; }), ['nofloor']);
  assert.equal(s.bird, 12);
});

test('答对：按难度发奖励，偶尔发道具', function () {
  var s, res;
  s = game(1);
  s.rng = seq([0.99]);
  res = S.answer(s, easyQ('w:owl'), true);
  assert.equal(s.hand, 'seed');
  assert.deepEqual(only(res, 'correct').map(function (e) { return e.reward; }), ['seed']);
  assert.equal(s.stats['w:owl'].streak, 1);

  s = game(1);
  s.rng = seq([0.5, 0.5, 0.9]);
  S.answer(s, hardQ('w:owl'), true);
  assert.equal(s.hand, 'millet');

  s = game(1);
  s.rng = seq([0.5, 0.5, 0.1]);
  S.answer(s, hardQ('w:owl'), true);
  assert.equal(s.hand, 'seed');

  s = game(1);
  s.rng = seq([0.5, 0.5, 0.5]);
  S.answer(s, midQ('w:owl'), true);
  assert.equal(s.hand, 'seed');

  s = game(1);
  s.rng = seq([0.5, 0.5, 0.9]);
  S.answer(s, midQ('w:owl'), true);
  assert.equal(s.hand, 'millet');

  s = game(1);
  s.rng = seq([0.5, 0.05, 0.1]);
  S.answer(s, midQ('w:owl'), true);
  assert.equal(s.hand, 'wand');

  s = game(1);
  s.rng = seq([0.5, 0.05, 0.5]);
  S.answer(s, midQ('w:owl'), true);
  assert.equal(s.hand, 'cap');

  s = game(1);
  s.rng = seq([0.5, 0.05, 0.99]);
  S.answer(s, easyQ('w:owl'), true);
  assert.equal(s.hand, 'gift');

  s = game(1);
  s.rng = seq([0.5, 0.05, 0.5]);
  S.answer(s, hardQ('w:owl'), true, true);
  assert.equal(s.hand, 'seed');

  s = game(1);
  s.rng = seq([0.99]);
  S.answer(s, easyQ('w:owl'), true);
  assert.equal(s.hand, 'seed');
  put(s, 0, 'poop');
  put(s, 1, 'poop');
  put(s, 2, 'poop');
  put(s, 3, 'poop');
  s.hand = null;
  s.rng = seq([0.5]);
  S.answer(s, easyQ('w:owl'), true);
  assert.equal(s.hand, 'tissue');
  s.hand = null;
  s.rng = seq([0.99, 0.5]);
  S.answer(s, easyQ('w:owl'), true);
  assert.equal(s.hand, 'seed');
});

test('棋盘满了：有食物、帽子还能腾格子就继续，没有就输', function () {
  var s = game(1), i, res;
  for (i = 0; i < 25; i++) if (i !== 12) put(s, i, 'seed');
  s.rng = seq([0.99]);
  res = S.answer(s, easyQ('w:owl'), true);
  assert.equal(only(res, 'needSpace').length, 1);
  assert.equal(s.status, 'playing');
  assert.equal(S.canFree(s), true);
  res = S.feed(s, 0);
  assert.equal(res.ok, true);
  assert.equal(s.status, 'playing');
  assert.equal(S.empties(s).length, 1);
  assert.equal(S.place(s, 12).ok, true);
  assert.equal(s.status, 'playing');

  s = game(1);
  for (i = 0; i < 25; i++) if (i !== 12) put(s, i, 'crown');
  assert.equal(S.canFree(s), true);

  s = game(1);
  for (i = 0; i < 25; i++) if (i !== 12 && i !== 0) put(s, i, 'robot');
  s.hand = 'robot';
  res = S.place(s, 0);
  assert.equal(s.status, 'lost');
  assert.deepEqual(only(res, 'lost').map(function (e) { return e.reason; }), ['nospace']);
});

test('通关：成长值达到目标', function () {
  var s = game(1), res;
  s.growth = s.cfg.target - 1;
  put(s, 3, 'seed');
  res = S.feed(s, 3);
  assert.equal(s.status, 'won');
  assert.equal(only(res, 'won').length, 1);
  assert.equal(S.feed(s, 3).reason, 'over');
  assert.equal(S.nextQuestion(s), null);
});

test('出题：第一题一定是简单题，手里有道具时不出题', function () {
  var types = {}, i, s, q;
  for (i = 0; i < 40; i++) {
    s = game(i);
    q = S.nextQuestion(s);
    types[q.type] = (types[q.type] || 0) + 1;
    assert.equal(q.difficulty, 'easy');
  }
  assert.deepEqual(Object.keys(types).sort(), ['word2pic', 'word2zh']);
  s = game(1);
  S.answer(s, S.nextQuestion(s), true);
  assert.equal(S.nextQuestion(s), null);
});

test('出题：答得差变简单，答得好变难', function () {
  function spread(seed, results) {
    var s = game(seed, { hunger: 0 }), i, q, hard = 0, easy = 0, n = 120;
    s.recent = results.slice();
    for (i = 0; i < n; i++) {
      q = S.nextQuestion(s);
      if (q.type === 'spell') hard++;
      if (q.type === 'word2zh' || q.type === 'word2pic') easy++;
      s.recent = results.slice();
      s.asked = [];
      s.hand = null;
    }
    return { hard: hard / n, easy: easy / n };
  }
  assert.ok(spread(1, [false, false, true, false, false]).easy > 0.5);
  assert.ok(spread(1, [false, false, true, false, false]).hard < 0.15);
  assert.ok(spread(1, [true, true, true, true, true]).hard > 0.35);
});

test('出题：答错的题过 2–3 题会以相同题型再出现', function () {
  var seeds, ok = 0, total = 0;
  for (seeds = 1; seeds <= 30; seeds++) {
    var s = game(seeds, { hunger: 0 }), first = S.nextQuestion(s), q, i, gap = null;
    assert.equal(first.type === 'word2pic' || first.type === 'word2zh', true);
    S.answer(s, first, false);
    for (i = 0; i < 6 && gap === null; i++) {
      q = S.nextQuestion(s);
      if (q.key === first.key) gap = i;
      S.answer(s, q, true);
      s.hand = null;
    }
    total++;
    if (gap !== null && gap >= 2 && gap <= 3) ok++;
  }
  assert.equal(ok, total);
  var s2 = game(5, { hunger: 0 }), f2 = S.nextQuestion(s2);
  S.answer(s2, f2, false);
  s2.retest[0].due = 4;
  assert.notEqual(S.nextQuestion(s2).key, f2.key);
  assert.notEqual(S.nextQuestion(s2).key, f2.key);
  q = S.nextQuestion(s2);
  assert.equal(q.key, f2.key);
  assert.equal(q.type, f2.type);
  assert.equal(s2.retest.length, 0);
});

test('出题：选项唯一且只有一个正确', function () {
  var s = game(2), i, q, okCount, vals;
  for (i = 0; i < D.words.length; i++) {
    ['word2pic', 'word2zh'].forEach(function (type) {
      var w = D.words[i];
      if (type === 'word2pic' && !w.e) return;
      q = S.buildWordQ(s, type, w);
      assert.equal(q.options.length, type === 'word2zh' ? 4 : 3, w.w);
      okCount = q.options.filter(function (o) { return o.ok; }).length;
      assert.equal(okCount, 1, w.w);
      vals = q.options.map(function (o) { return o.v; });
      assert.equal(new Set(vals).size, vals.length, w.w + ' 选项重复');
      assert.ok(vals.indexOf(type === 'word2zh' ? w.zh : w.e) >= 0);
      assert.equal(q.say, w.w);
      assert.equal(q.answerText, w.w);
      if (type === 'word2pic') {
        q.options.forEach(function (o) { assert.ok(o.v && (o.pic == null || fs.existsSync(path.join(__dirname, 'img', 'pic', o.pic + '.svg')))); });
      }
    });
  }
  ['sent2zh', 'respond'].forEach(function (type) {
    var list = type === 'sent2zh' ? D.sentences : D.dialogues;
    for (i = 0; i < list.length; i++) {
      q = S.buildSentenceQ(s, type, i);
      assert.equal(q.options.length, 3);
      assert.equal(q.options.filter(function (o) { return o.ok; }).length, 1);
      vals = q.options.map(function (o) { return o.v; });
      assert.equal(new Set(vals).size, 3);
      assert.ok(q.say && q.hint && q.reveal);
    }
  });
});

test('出题：结果页数据完整（答案、中文、例句）', function () {
  var s = game(2), i, q, w, it;
  for (i = 0; i < D.words.length; i++) {
    w = D.words[i];
    q = S.buildWordQ(s, 'spell', w);
    assert.deepEqual(q.show, { en: w.w, zh: w.zh, pic: w.pic, e: w.e, ex: w.ex, exzh: w.exzh, parts: S.chunks(w) });
    assert.equal(q.sayMore, w.ex);
    assert.equal(q.reveal.indexOf(w.w), 0);
  }
  for (i = 0; i < D.sentences.length; i++) {
    it = D.sentences[i];
    q = S.buildSentenceQ(s, 'sent2zh', i);
    assert.deepEqual(q.show, { en: it.s, zh: it.zh });
    assert.equal(q.sayMore, it.s);
  }
  for (i = 0; i < D.dialogues.length; i++) {
    it = D.dialogues[i];
    q = S.buildSentenceQ(s, 'respond', i);
    assert.deepEqual(q.show, { q: it.q, qzh: it.qzh, a: it.a, azh: it.azh });
    assert.equal(q.sayMore, it.q + ' ' + it.a);
  }
});

test('出题：拼单词的方块数量正确，正确答案一定能拼出来', function () {
  var s = game(2), i, q, real, tiles, count, j, x, need;
  for (i = 0; i < D.words.length; i++) {
    q = S.buildWordQ(s, 'spell', D.words[i]);
    real = S.chunks(D.words[i]);
    tiles = q.tiles.slice();
    assert.equal(tiles.length, real.length + 2, D.words[i].w);
    assert.equal(q.len, real.length);
    need = {};
    for (j = 0; j < real.length; j++) need[real[j]] = (need[real[j]] || 0) + 1;
    for (j = 0; j < tiles.length; j++) {
      x = tiles[j];
      if (need[x] > 0) { need[x]--; tiles.splice(j, 1); j--; }
    }
    assert.equal(tiles.length, 2, D.words[i].w + ' 多余方块数');
    assert.equal(q.hint, (D.words[i].e ? D.words[i].e + ' ' : '') + D.words[i].zh);
  }
  q = S.buildWordQ(s, 'spell', D.words.filter(function (w) { return w.w === 'lazy'; })[0]);
  assert.equal(q.tiles.length, 4);
});

test('出题：同一道题不会连续出现', function () {
  var s = game(7, { hunger: 0, target: 1e9 }), i, q, recent = [], key, j, e;
  for (i = 0; i < 80; i++) {
    q = S.nextQuestion(s);
    if (!q) break;
    key = q.key;
    for (j = 0; j < recent.length; j++) assert.notEqual(recent[j], key, '第 ' + i + ' 题重复: ' + key);
    recent.push(key);
    if (recent.length > 4) recent.shift();
    S.answer(s, q, true);
    autoPlay(s);
    if (s.status !== 'playing') break;
  }
  assert.ok(i > 10, '对局太短: ' + i);
});

test('统计：会话记录合并进本地存储，错词权重更高', function () {
  var saved = { 'w:owl': { seen: 2, ok: 0, streak: 0 }, 'w:fog': { seen: 5, ok: 5, streak: 5 } };
  var s = game(1, null, saved), merged;
  assert.equal(S.weightOf(s, 'w:owl'), 3);
  assert.equal(S.weightOf(s, 'w:fog'), 0.6);
  assert.equal(S.weightOf(s, 'w:shark'), 1);
  S.answer(s, easyQ('w:owl'), true);
  S.answer(s, easyQ('w:owl'), true);
  assert.equal(S.weightOf(s, 'w:owl'), 1);
  assert.equal(S.weightOf(s, 'w:shark'), 1);
  S.answer(s, hardQ('w:shark'), false);
  assert.equal(S.weightOf(s, 'w:shark'), 3);
  merged = S.mergeStats(saved, s.stats);
  assert.deepEqual(merged['w:owl'], { seen: 4, ok: 2, streak: 2 });
  assert.deepEqual(merged['w:shark'], { seen: 1, ok: 0, streak: 0 });
  assert.deepEqual(merged['w:fog'], { seen: 5, ok: 5, streak: 5 });
});

test('复盘：记录每题对错，重复出现的题取最后一次', function () {
  var s = game(1), r;
  function a(key, correct) {
    S.answer(s, easyQ(key), correct);
    s.hand = null;
  }
  a('w:a', true);
  a('w:b', false);
  a('w:c', false);
  a('w:b', true);
  r = S.review(s);
  assert.deepEqual(r.map(function (x) { return [x.key, x.wrong, x.last]; }), [['w:a', 0, true], ['w:b', 1, true], ['w:c', 1, false]]);
});

test('完整对局：一直答对就能通关，一直答错会输', function () {
  var s = game(11), i, q;
  for (i = 0; i < 200 && s.status === 'playing'; i++) {
    q = S.nextQuestion(s);
    if (!q) { assert.notEqual(s.status, 'playing', '没有出题'); break; }
    S.answer(s, q, true);
    autoPlay(s);
  }
  assert.equal(s.status, 'won');
  assert.ok(i >= 10 && i <= 40, '题数: ' + i);

  s = game(12);
  for (i = 0; i < 200 && s.status === 'playing'; i++) {
    q = S.nextQuestion(s);
    if (!q) { assert.notEqual(s.status, 'playing', '没有出题'); break; }
    S.answer(s, q, false);
    autoPlay(s);
  }
  assert.equal(s.status, 'lost');
  assert.ok(s.lostReason === 'starve' || s.lostReason === 'nofloor' || s.lostReason === 'nospace', s.lostReason);
  assert.ok(i <= 30, '题数: ' + i);
});

test('手里的清洁工具：点便便直接使用，不用先放下', function () {
  var s = game(3), res;
  put(s, 0, 'poop'); put(s, 1, 'poop'); put(s, 24, 'poop');
  s.hand = 'tissue';
  res = S.tap(s, 0);
  assert.ok(res.ok);
  assert.deepEqual(only(res, 'wipe')[0].poops, [0]);
  assert.equal(only(res, 'wipe')[0].cleaner, -1);
  assert.equal(s.hand, null);
  assert.equal(s.cells[0], null);
  assert.equal(s.cells[1].k, 'poop');
  assert.equal(moves(res).length, 1);
  s.hand = 'mop';
  res = S.tap(s, 1);
  assert.ok(res.ok);
  assert.deepEqual(only(res, 'wipe')[0].poops, [1]);
  assert.equal(s.cells[1], null);
  assert.equal(s.cells[24].k, 'poop');
  s.hand = 'robot';
  res = S.tap(s, 24);
  assert.ok(res.ok);
  assert.deepEqual(only(res, 'wipe')[0].poops, [24]);
  assert.equal(S.poops(s).length, 0);
  put(s, 5, 'seed');
  s.hand = 'tissue';
  assert.equal(S.useHand(s, 5).reason, 'notpoop');
});

test('手里的魔法棒：点食物直接升级', function () {
  var s = game(4), res;
  put(s, 0, 'seed'); put(s, 7, 'feast');
  s.hand = 'wand';
  res = S.tap(s, 0);
  assert.ok(res.ok);
  assert.equal(only(res, 'upgrade')[0].wand, -1);
  assert.equal(s.cells[0].k, 'millet');
  assert.equal(s.hand, null);
  assert.equal(moves(res).length, 1);
  s.hand = 'wand';
  assert.equal(S.useHand(s, 7).reason, 'notupgrade');
  s.hand = 'tissue';
  assert.equal(S.useHand(s, 7).reason, 'notpoop');
});

test('棋盘上有清洁工具时，点便便会自动拿来用', function () {
  var s = game(5), res;
  put(s, 0, 'poop'); put(s, 17, 'poop');
  put(s, 6, 'mop');
  assert.equal(S.tap(s, 0).reason, 'notissue');
  put(s, 3, 'mop');
  res = S.tap(s, 0);
  assert.ok(res.ok);
  assert.equal(only(res, 'wipe')[0].cleaner, 3);
  assert.deepEqual(only(res, 'wipe')[0].poops, [0]);
  assert.equal(s.cells[3], null);
  put(s, 20, 'robot');
  res = S.tap(s, 17);
  assert.ok(res.ok);
  assert.equal(only(res, 'wipe')[0].cleaner, 20);
  assert.equal(S.poops(s).length, 0);
});

test('悬停提示和可点目标', function () {
  var s = game(6);
  put(s, 0, 'poop'); put(s, 1, 'tissue'); put(s, 2, 'seed'); put(s, 3, 'mop'); put(s, 4, 'cap'); put(s, 5, 'gift'); put(s, 7, 'wand');
  put(s, 6, 'poop'); put(s, 10, 'poop');
  assert.equal(S.hint(s, s.bird), '点击芝麻出下一题');
  assert.match(S.hint(s, 0), /纸巾/);
  assert.match(S.hint(s, 2), /吃掉/);
  assert.match(S.hint(s, 4), /戴上/);
  assert.match(S.hint(s, 5), /打开/);
  assert.match(S.hint(s, 7), /魔法棒/);
  assert.match(S.hint(s, 3), /一行一列/);
  assert.ok(S.targets(s).can.indexOf(0) >= 0);
  assert.equal(S.targets(s).can.indexOf(2) < 0, true);
  s.hand = 'wand';
  assert.ok(S.targets(s).can.indexOf(2) >= 0);
  assert.match(S.hint(s, 2), /魔法棒/);
  s.hand = null;
  assert.deepEqual(S.area(s, 1), [0, 6, 10]);
  assert.deepEqual(S.area(s, 6), [6]);
  assert.equal(S.area(s, 3).length, 9);
  assert.deepEqual(S.area(s, 12), []);
});

test('错题本：错过且还没连对两次的词', function () {
  var saved = { 'w:owl': { seen: 4, ok: 1, streak: 0 }, 'w:fog': { seen: 2, ok: 1, streak: 2 }, 'w:shark': { seen: 5, ok: 5, streak: 5 }, 's:0': { seen: 2, ok: 0, streak: 1 } };
  assert.deepEqual(S.wrongKeys(saved), ['w:owl', 's:0']);
  assert.deepEqual(S.wrongKeys({}), []);
});

test('补习模式：只出错题，连对两次算补完', function () {
  var saved = { 'w:owl': { seen: 2, ok: 0, streak: 0 }, 'w:fog': { seen: 3, ok: 1, streak: 1 }, 's:0': { seen: 2, ok: 0, streak: 0 } };
  var s = game(7, { review: true }, saved), q, i, keys = {};
  for (i = 0; i < 100; i++) {
    q = S.nextQuestion(s);
    if (!q) break;
    keys[q.key] = (keys[q.key] || 0) + 1;
    assert.ok(saved[q.key], '只出错的题: ' + q.key);
    assert.equal(q.review, true);
    S.answer(s, q, true);
    autoPlay(s);
  }
  assert.deepEqual(Object.keys(keys).sort(), ['s:0', 'w:fog', 'w:owl']);
  assert.equal(i, 5);
  assert.equal(s.status, 'won');
  assert.equal(s.wonBy, 'review');
  assert.ok(s.growth >= S.CONFIG.start, '补习模式不扣饥饿值');
  assert.equal(S.review(s).length, 3);
  assert.equal(game(8).review, false);
});
