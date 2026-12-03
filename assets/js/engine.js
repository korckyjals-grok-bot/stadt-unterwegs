/* Lógica pura (sin DOM): puntaje, marca verde, selección sin repetir, cola del Desafío sin tiempo. v1.1.0
   Mismas convenciones que Mein Tag in der Stadt 1.1.x / Pronomen 1.0.x / Fahrzeuge 1.1.x. */
(function (g) {
  'use strict';
  var CK = 'aleman_check_stadt', BK = 'stadt_best', TOPICS = ['orte', 'dativ', 'verkehr', 'weg'];
  var BK_UNTIMED = 'stadt_best_untimed', UNTIMED_N = 10;
  function qualifies(score, done) { return score >= 13 && done === score; }
  function getChecks(st) { try { var v = JSON.parse(st.getItem(CK) || '[]'); return Array.isArray(v) ? v.filter(function (t) { return TOPICS.indexOf(t) >= 0; }) : []; } catch (e) { return []; } }
  /* Guarda récord y checks. Devuelve {record, granted, checks} */
  function applyChallenge(st, topics, score, done) {
    var out = { record: false, granted: false, checks: getChecks(st) };
    var best = +(st.getItem(BK) || 0);
    if (score > best) { st.setItem(BK, String(score)); out.record = true; }
    if (qualifies(score, done)) {
      (topics || []).forEach(function (t) { if (TOPICS.indexOf(t) >= 0 && out.checks.indexOf(t) < 0) out.checks.push(t); });
      st.setItem(CK, JSON.stringify(out.checks));
      out.granted = true;
    }
    return out;
  }
  function pool(items, topics, chal) {
    return items.filter(function (it) {
      if (topics.indexOf(it.topic) < 0) return false;
      if (chal) return it.kind === 'mc' && it.fast === true && !it.map;
      return true;
    });
  }
  function rightOf(it) { return it.kind === 'order' ? it.ord.join(' ') : it.a; }
  function isRight(it, given) { return (Array.isArray(given) ? given.join(' ') : given) === rightOf(it); }
  /* Elige tema al azar y luego ítem; evita los últimos N ids */
  function makePicker(list, rng, recentN) {
    rng = rng || Math.random;
    var recent = [], byTopic = {};
    list.forEach(function (it) { (byTopic[it.topic] = byTopic[it.topic] || []).push(it); });
    var topics = Object.keys(byTopic);
    var N = Math.min(recentN == null ? 12 : recentN, Math.max(0, list.length - 1));
    return function () {
      for (var tries = 0; tries < 60; tries++) {
        var t = topics[Math.floor(rng() * topics.length)], arr = byTopic[t];
        var it = arr[Math.floor(rng() * arr.length)];
        if (recent.indexOf(it.id) >= 0) continue;
        recent.push(it.id); if (recent.length > N) recent.shift();
        return it;
      }
      var rest = list.filter(function (x) { return recent.indexOf(x.id) < 0; });
      var pick = rest.length ? rest[0] : list[0];
      recent.push(pick.id); if (recent.length > N) recent.shift();
      return pick;
    };
  }
  function shuffle(a, rng) { rng = rng || Math.random; a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- Desafío sin tiempo ---------- */
  function clampUntimedBest(v, max) {
    max = max == null ? UNTIMED_N : max;
    var s = v == null ? '' : String(v);
    if (!/^(0|[1-9]\d*)$/.test(s)) return 0;
    var n = Number(s);
    return Number.isInteger(n) && n >= 0 && n <= max ? n : 0;
  }
  function getUntimedBest(st) { try { return clampUntimedBest(st.getItem(BK_UNTIMED)); } catch (e) { return 0; } }
  /* Solo BK_UNTIMED, solo si la ronda se completó y supera la mejor marca. Nunca toca CK ni BK. */
  function applyUntimed(st, score, goal, completed) {
    var best = getUntimedBest(st), out = { record: false, best: best, saved: false };
    if (!completed) return out;
    if (clampUntimedBest(score, goal) !== score) return out;
    if (score > best) { st.setItem(BK_UNTIMED, String(score)); out.record = true; out.best = score; out.saved = true; }
    return out;
  }

  var ARTS = ['der', 'die', 'das', 'dem', 'den', 'des', 'zum', 'zur', 'im', 'ins', 'am', 'vom', 'beim', 'ein', 'eine', 'einen', 'einem', 'einer'];
  var CONTR = { zum: 'zu + dem', zur: 'zu + der', im: 'in + dem', ins: 'in + das', am: 'an + dem', vom: 'von + dem', beim: 'bei + dem' };
  var NOUNS = null, ES = {};
  function catalog() {
    if (NOUNS) return NOUNS;
    var set = {}, D = g.STADT_DATA;
    (D && D.PLACES || []).forEach(function (p) { set[p.n] = 1; if (p.es) ES[p.n] = p.es; });
    (D && D.VEHICLES || []).forEach(function (v) { var n = v.n || v.k; if (n) set[n] = 1; if (v.es) ES[n] = v.es; });
    NOUNS = Object.keys(set).sort(function (a, b) { return b.length - a.length; });
    return NOUNS;
  }
  function norm(x) { return ' ' + String(x || '').replace(/<[^>]+>/g, ' ').replace(/[^\p{L}\p{N}-]+/gu, ' ').toLowerCase().trim() + ' '; }
  function hasW(t, w) { var n = norm(w).trim(); return n ? t.indexOf(' ' + n + ' ') >= 0 : false; }
  function filled(it) { return String(it.de || '').replace('___', it.a); }
  function strip(x) { return String(x || '').replace(/<[^>]+>/g, ' '); }
  var MEMO = {}, NMEMO = {};
  function allText(it) {
    if (MEMO[it.id]) return MEMO[it.id];
    return MEMO[it.id] = norm([it.q, filled(it), it.de, strip(it.e), it.help, it.pic, it.a, it.sentence].concat(it.o || []).join(' | '));
  }
  function nounsOf(it) {
    if (NMEMO[it.id]) return NMEMO[it.id];
    var found = [], list = catalog(), i, n;
    var pref = String(it.id || '').split('-');
    if (pref.length >= 2 && (pref[0] === 'art' || pref[0] === 'zu' || pref[0] === 'pic' || pref[0] === 'geg' || pref[0] === 'mit')) {
      n = pref.slice(1).join('-');
      if (list.indexOf(n) >= 0) found.push(n);
    }
    var blob = allText(it);
    for (i = 0; i < list.length; i++) {
      if (found.indexOf(list[i]) < 0 && hasW(blob, list[i])) found.push(list[i]);
    }
    return NMEMO[it.id] = found;
  }
  var CLOSED = ' der die das dem den des zum zur im ins am vom beim ein eine einen einem einer zu in an mit von bei links rechts geradeaus dativ akkusativ über erste zweite dritte geh fahr nimm gehen fahren nehmen geht bitte weit drüben ende ecke wo wohin ';
  function isClosed(a) { return CLOSED.indexOf(' ' + norm(a).trim() + ' ') >= 0; }
  function gapCtx(b) {
    if (!b.de || String(b.de).indexOf('___') < 0) return [];
    if (isClosed(b.a)) return [];
    var p = String(b.de).split('___'), l = norm(p[0]).trim().split(' ').filter(Boolean), r = norm(p[1] || '').trim().split(' ').filter(Boolean), a = norm(b.a).trim(), out = [];
    if (l.length && a) out.push(l[l.length - 1] + ' ' + a);
    if (r.length && a) out.push(a + ' ' + r[0]);
    return out;
  }
  function artForms(noun) {
    var out = [], i;
    for (i = 0; i < ARTS.length; i++) out.push(ARTS[i] + ' ' + noun);
    return out;
  }
  function reveals(a, b) {
    if (a === b) return false;
    var t = allText(a), gc = gapCtx(b), i, nouns, forms;
    if (b.de && String(b.de).indexOf('___') >= 0 && hasW(t, filled(b))) return 'frase';
    for (i = 0; i < gc.length; i++) if (hasW(t, gc[i])) return 'frase';
    if (b.kind !== 'order' && b.a && String(b.a).split(/\s+/).length >= 3 && hasW(t, b.a)) return 'frase';
    nouns = nounsOf(b);
    for (i = 0; i < nouns.length; i++) {
      forms = artForms(nouns[i]);
      for (var j = 0; j < forms.length; j++) if (hasW(t, forms[j])) return 'art';
    }
    /* dibujo: el mismo emoji identifica el lugar/vehículo de B */
    if (b.pic && a.pic && b.pic === a.pic && nounsOf(a).some(function (n) { return nouns.indexOf(n) >= 0; })) return 'dibujo';
    /* contracción: la pregunta «¿De qué palabras viene? zum» */
    var bid = String(b.id || '');
    if (bid.indexOf('contr-') === 0) {
      var w = bid.slice(6), src = norm([filled(a), a.a, strip(a.e)].join(' | '));
      if (hasW(src, w) || hasW(src, CONTR[w] || '')) return 'contr';
    }
    if (bid === 'rule-zu' && hasW(t, 'zu') && hasW(t, 'Dativ')) return 'regla';
    if (bid === 'rule-mit' && hasW(t, 'mit') && hasW(t, 'Dativ')) return 'regla';
    /* ES ↔ DE: el nombre alemán y su traducción juntos delatan el artículo/lugar */
    for (i = 0; i < nouns.length; i++) {
      if (ES[nouns[i]] && hasW(t, nouns[i]) && hasW(t, ES[nouns[i]])) return 'esde';
    }
    return false;
  }
  function clash(a, b) {
    if (a === b || a.id === b.id) return true;
    var na = nounsOf(a), nb = nounsOf(b), i;
    for (i = 0; i < na.length; i++) if (nb.indexOf(na[i]) >= 0) return true;
    return !!(reveals(a, b) || reveals(b, a));
  }
  function clashMap(items) {
    MEMO = {}; NMEMO = {};
    var m = {}; items.forEach(function (x) { m[x.id] = {}; });
    for (var i = 0; i < items.length; i++) for (var j = i + 1; j < items.length; j++) if (clash(items[i], items[j])) { m[items[i].id][items[j].id] = 1; m[items[j].id][items[i].id] = 1; }
    return m;
  }
  function wshuffle(list, rng) {
    return list.map(function (it) { return [Math.max(1e-12, -Math.log(1 - rng())), it]; })
      .sort(function (x, y) { return x[0] - y[0]; }).map(function (x) { return x[1]; });
  }
  var CMAP = { list: null, map: null }, STATS = { rounds: 0, attempts: 0, fallback: 0 };
  /* n preguntas ÚNICAS del mismo pozo que el Desafío 60 s, sin dos que choquen.
     Mezcla por tema como el 60 s (tema al azar, luego ítem): 2 o 3 por tema en una ronda de 10. */
  function topicQuota(n, topics, rng) {
    var q = {}, i, base = Math.floor(n / topics.length), rem = n - base * topics.length;
    topics.forEach(function (t) { q[t] = base; });
    shuffle(topics.slice(), rng).forEach(function (t) { if (rem > 0) { q[t]++; rem--; } });
    return q;
  }
  function buildUntimedQueue(items, n, rng) {
    rng = rng || Math.random; n = n == null ? UNTIMED_N : n;
    var goal = Math.min(n, items.length);
    if (!goal) return [];
    if (CMAP.list !== items) { CMAP.list = items; CMAP.map = clashMap(items); }
    var M = CMAP.map;
    function free(it, chosen) { for (var i = 0; i < chosen.length; i++) if (M[it.id][chosen[i].id]) return false; return true; }
    var topics = [];
    items.forEach(function (it) { if (topics.indexOf(it.topic) < 0) topics.push(it.topic); });
    for (var attempt = 0; attempt < 400; attempt++) {
      var quota = topicQuota(goal, topics, rng), used = {}, out = [], cand = wshuffle(items, rng); STATS.attempts++;
      topics.forEach(function (t) { used[t] = 0; });
      for (var i = 0; i < cand.length && out.length < goal; i++) {
        var it = cand[i];
        if (used[it.topic] >= quota[it.topic]) continue;
        if (free(it, out)) { out.push(it); used[it.topic]++; }
      }
      /* si un tema no se pudo llenar por choques, completar con cualquier tema libre */
      if (out.length < goal) {
        for (i = 0; i < cand.length && out.length < goal; i++) {
          if (out.indexOf(cand[i]) < 0 && free(cand[i], out)) out.push(cand[i]);
        }
      }
      if (out.length === goal) { STATS.rounds++; return shuffle(out, rng); }
    }
    STATS.fallback++;
    var res = [], rest = [];
    shuffle(items, rng).forEach(function (it) { if (res.length < goal && free(it, res)) res.push(it); else rest.push(it); });
    while (res.length < goal && rest.length) res.push(rest.shift());
    return res;
  }

  g.STADT_ENGINE = { CK: CK, BK: BK, TOPICS: TOPICS, qualifies: qualifies, getChecks: getChecks, applyChallenge: applyChallenge, pool: pool, isRight: isRight, rightOf: rightOf, makePicker: makePicker, shuffle: shuffle,
    BK_UNTIMED: BK_UNTIMED, UNTIMED_N: UNTIMED_N, clampUntimedBest: clampUntimedBest, getUntimedBest: getUntimedBest, applyUntimed: applyUntimed,
    buildUntimedQueue: buildUntimedQueue, clash: clash, reveals: reveals, clashMap: clashMap, nounsOf: nounsOf, STATS: STATS };
})(typeof window !== 'undefined' ? window : globalThis);
