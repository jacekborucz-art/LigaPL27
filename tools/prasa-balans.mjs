// Testy eksperta futbolu dla rozluźnienia faworyta (briefings.js COMPLACENCY) i zgodności meczów w tle.
// Opis i wyniki: docs/konferencja-prasowa.md rozdz. 9.
//
// Uruchom:
//   node tools/prasa-balans.mjs sila [mecze=2000] [z=-1] [ton=mix|asystent|praise|...]
//     Test 1: te same mecze faworyta (pełny silnik, te same ziarna) z rozluźnieniem i bez niego (COMPLACENCY.z = 0);
//     wynik: spadek punktów faworyta na mecz (parami) z błędem standardowym.
//   node tools/prasa-balans.mjs qs [k=0]
//     Test 2: spadek punktów faworyta w meczu w tle przy mnożniku średniej goli faworyta (1 - k) (wartość oczekiwana
//     z rozkładu wyników quickSim, bez losowania).
//   node tools/prasa-balans.mjs calosc [mecze=2000]
//     Test 4 (pomocniczy): cała zmiana B kontra B wyłączone, faworyt z tonem zalecanym przez asystenta.
//   node tools/prasa-balans.mjs czestosc [sezony=50]
//     Test 4 (pomocniczy): ile meczów ligowych klubu w sezonie Ekstraklasy spełnia warunek rozluźnienia.
//   node tools/prasa-balans.mjs ai [odprawy=1000]
//     Test 3: średnie Z kadry AI (mot od 0,5 do 1) kontra średnie Z gracza z tonem zalecanym przez asystenta,
//     te same kadry i ta sama sytuacja (flaga rozluźnienia).

import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createTactics } from '../src/engine/lineup.js';
import { CLUBS_PL, clubById } from '../src/data/clubs_pl.js';
import { createMatch, runToEnd } from '../src/engine/match/match.js';
import { quickMatch, outcomeProbs } from '../src/engine/quickSim.js';
import { Rng } from '../src/core/rng.js';
import {
  COMPLACENCY, TONE_KEYS, preMatchBriefing, assistantAdvice, aiBriefing, newSpeechMemory, complacencyFlag,
} from '../src/match/briefings.js';

const mode = process.argv[2] ?? 'sila';
// Próby bez zmiany kodu: COMPL_Z=-1 ustawia COMPLACENCY.z, COMPL_OFF=1 wyłącza rozluźnienie (odniesienie testu 3)
if (process.env.COMPL_Z) COMPLACENCY.z = Number(process.env.COMPL_Z);
if (process.env.COMPL_OFF) COMPLACENCY.enabled = false;
const world = generateWorld(42);
const EK = CLUBS_PL.filter((c) => c.tier === 1);
const sq = Object.fromEntries(EK.map((c) => [c.id, squadOf(world, c.id)]));
const tac = Object.fromEntries(EK.map((c) => [c.id, createTactics(sq[c.id])]));

// Pary faworyt (gospodarz) i rywal: szansa gospodarza na zwycięstwo z modelu meczów w tle co najmniej COMPLACENCY.pWin
function favouritePairs() {
  const out = [];
  for (const h of EK) {
    for (const a of EK) {
      if (h.id === a.id) continue;
      const m = quickMatch({ squad: sq[h.id] }, { squad: sq[a.id] }, {}, new Rng(`p:${h.id}:${a.id}`));
      const pr = outcomeProbs(m.model.lH, m.model.lA);
      if (pr.home >= COMPLACENCY.pWin) out.push({ h: h.id, a: a.id, pWin: pr.home, lH: m.model.lH, lA: m.model.lA });
    }
  }
  return out;
}

function briefCtx(pair, i) {
  const xi = tac[pair.h].xi.filter(Boolean);
  const byId = new Map(sq[pair.h].map((p) => [p.id, p]));
  return {
    rank: 0, pWin: pair.pWin, last5: ['R', 'W', 'W', 'W'], boardExpectation: 'win', clubId: pair.h,
    xi, leaderInXI: xi.some((id) => byId.get(id)?.persona === 'Lider'), luzSeed: `luz${i}`,
  };
}

function players(clubId) {
  const t = tac[clubId];
  const byId = new Map(sq[clubId].map((p) => [p.id, p]));
  return [...t.xi, ...t.bench].map((id) => byId.get(id)).filter(Boolean);
}

function runFav(pairs, n, z, toneMode, enabled = true) {
  const save = COMPLACENCY.z; const saveOn = COMPLACENCY.enabled;
  COMPLACENCY.z = z; COMPLACENCY.enabled = enabled;
  const pts = []; let luzN = 0;
  for (let i = 0; i < n; i++) {
    const pair = pairs[i % pairs.length];
    const ctx = briefCtx(pair, i);
    const pl = players(pair.h);
    const tone = toneMode === 'mix' ? TONE_KEYS[i % TONE_KEYS.length] : toneMode === 'asystent' ? assistantAdvice('pre', pl, ctx, newSpeechMemory()).tone : toneMode;
    const res = preMatchBriefing({ players: pl, tone, memory: newSpeechMemory(), ctx, seed: `pb${i}` });
    luzN += res.luz?.n ?? 0;
    const M = createMatch({
      seed: `fav${i}`,
      home: { club: clubById(pair.h), squad: sq[pair.h], tactics: tac[pair.h], ai: false, zStart: res.engine.zStart },
      away: { club: clubById(pair.a), squad: sq[pair.a], tactics: tac[pair.a], ai: false },
      ctx: {},
    });
    const r = runToEnd(M);
    pts.push(r.score[0] > r.score[1] ? 3 : r.score[0] === r.score[1] ? 1 : 0);
  }
  COMPLACENCY.z = save; COMPLACENCY.enabled = saveOn;
  return { pts, luzN };
}

const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
const sd = (xs) => { const m = mean(xs); return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)); };
const f3 = (v) => v.toFixed(3);

if (mode === 'sila') {
  const n = Number(process.argv[3] ?? 2000);
  const z = Number(process.argv[4] ?? COMPLACENCY.z);
  const toneMode = process.argv[5] ?? 'mix';
  const pairs = favouritePairs();
  const t0 = Date.now();
  const off = runFav(pairs, n, 0, toneMode);
  const on = runFav(pairs, n, z, toneMode);
  const diff = off.pts.map((p, i) => p - on.pts[i]);
  console.log(JSON.stringify({
    test: 1, mecze: n, pary: pairs.length, sredniePWin: f3(mean(pairs.map((p) => p.pWin))), z, ton: toneMode,
    pktBez: f3(mean(off.pts)), pktZ: f3(mean(on.pts)), spadek: f3(mean(diff)), blad: f3(sd(diff) / Math.sqrt(n)),
    zawodnikowNaLuzieNaMecz: f3(on.luzN / n), sekundy: Math.round((Date.now() - t0) / 1000),
  }));
} else if (mode === 'calosc') {
  // Test 4 (pomocniczy): cała zmiana B w obecnym ustawieniu (ton, porada asystenta, ewentualne rzuty) kontra
  // B wyłączone, gracz-faworyt z tonem zalecanym przez asystenta, te same ziarna
  const n = Number(process.argv[3] ?? 2000);
  const pairs = favouritePairs();
  const off = runFav(pairs, n, COMPLACENCY.z, 'asystent', false);
  const on = runFav(pairs, n, COMPLACENCY.z, 'asystent', true);
  const diff = off.pts.map((p, i) => p - on.pts[i]);
  console.log(JSON.stringify({ test: 4, mecze: n, z: COMPLACENCY.z, pktBezB: f3(mean(off.pts)), pktZB: f3(mean(on.pts)), spadek: f3(mean(diff)), blad: f3(sd(diff) / Math.sqrt(n)) }));
} else if (mode === 'czestosc') {
  // Ile meczów ligowych w sezonie spełnia warunek rozluźnienia: Ekstraklasa, mecz i rewanż każdej pary w losowej
  // kolejności, wynik z rozkładu meczów w tle, szansa na zwycięstwo z modelu (bez stawki, derbów i pucharów)
  const seasons = Number(process.argv[3] ?? 50);
  const probs = new Map();
  for (const h of EK) for (const a of EK) if (h.id !== a.id) {
    const m = quickMatch({ squad: sq[h.id] }, { squad: sq[a.id] }, {}, new Rng(`p:${h.id}:${a.id}`));
    probs.set(`${h.id}|${a.id}`, outcomeProbs(m.model.lH, m.model.lA));
  }
  const ids = EK.map((c) => c.id);
  let flagged = 0; let maxClub = 0;
  for (let s = 0; s < seasons; s++) {
    const rng = new Rng(`sezon${s}`);
    const games = [];
    for (const h of ids) for (const a of ids) if (h !== a) games.push([h, a]);
    for (let i = games.length - 1; i > 0; i--) { const j = rng.int(0, i); [games[i], games[j]] = [games[j], games[i]]; }
    const form = Object.fromEntries(ids.map((id) => [id, []]));
    const per = Object.fromEntries(ids.map((id) => [id, 0]));
    for (const [h, a] of games) {
      const p = probs.get(`${h}|${a}`);
      for (const [id, pw] of [[h, p.home], [a, p.away]]) if (complacencyFlag({ pWin: pw, last5: form[id].slice(-5), rank: 0 })) { flagged++; per[id]++; }
      const u = rng.next();
      const res = u < p.home ? ['W', 'P'] : u < p.home + p.draw ? ['R', 'R'] : ['P', 'W'];
      form[h].push(res[0]); form[a].push(res[1]);
    }
    maxClub += Math.max(...Object.values(per));
  }
  console.log(JSON.stringify({ test: 4, sezony: seasons, meczeZFlagaNaKlubNaSezon: f3(flagged / seasons / ids.length), najwiecejWKlubieNaSezon: f3(maxClub / seasons) }));
} else if (mode === 'qs') {
  const k = Number(process.argv[3] ?? 0);
  const pairs = favouritePairs();
  const pts = (lH, lA) => { const p = outcomeProbs(lH, lA); return 3 * p.home + p.draw; };
  const drop = mean(pairs.map((p) => pts(p.lH, p.lA) - pts(p.lH * (1 - k), p.lA)));
  console.log(JSON.stringify({ test: 2, k, pary: pairs.length, spadekQs: f3(drop) }));
} else if (mode === 'ai') {
  const n = Number(process.argv[3] ?? 1000);
  const rng = new Rng('ai-odprawy');
  let zAi = 0; let zPl = 0; let luzAi = 0; let luzPl = 0; let flagged = 0;
  for (let i = 0; i < n; i++) {
    const club = EK[i % EK.length].id;
    const pl = players(club);
    const xi = new Set(tac[club].xi.filter(Boolean));
    const pair = { h: club, pWin: 0.6 + 0.3 * rng.next() };
    const ctx = briefCtx(pair, i);
    if (complacencyFlag(ctx)) flagged++;
    // Gracz: ton zalecany przez asystenta, rzuty na zawodnika
    const adv = assistantAdvice('pre', pl, ctx, newSpeechMemory());
    const res = preMatchBriefing({ players: pl, tone: adv.tone, memory: newSpeechMemory(), ctx, seed: `pa${i}` });
    zPl += mean(pl.map((p) => res.engine.zStart[p.id] ?? 0));
    luzPl += (res.luz?.n ?? 0) * COMPLACENCY.z / pl.length;
    // AI: ta sama kadra, motywacja trenera od 0,5 do 1, styl losowy (jak w kickOff: luz tylko w jedenastce)
    const mix = {};
    for (const p of pl) mix[p.persona ?? 'Spokojny'] = (mix[p.persona ?? 'Spokojny'] ?? 0) + 1;
    const coach = ['O', 'S', 'P'][i % 3];
    const ai = aiBriefing({ coach, personaMix: mix, mot: 0.5 + 0.5 * rng.next() }, { phase: 'pre', pWin: ctx.pWin, rank: 0, last5: ctx.last5, boardExpectation: 'win', leaderInXI: ctx.leaderInXI }, `ai${i}`);
    const zOf = (p) => (ai.zByPersona[p.persona] ?? ai.teamZ) - (xi.has(p.id) ? 0 : ai.luzByPersona?.[p.persona] ?? 0);
    zAi += mean(pl.map(zOf));
    luzAi += mean(pl.map((p) => (xi.has(p.id) ? ai.luzByPersona?.[p.persona] ?? 0 : 0)));
  }
  console.log(JSON.stringify({
    test: 3, odprawy: n, zFlaga: flagged, zGracz: f3(zPl / n), zAI: f3(zAi / n), roznica: f3(Math.abs(zAi - zPl) / n),
    luzGracz: f3(luzPl / n), luzAI: f3(luzAi / n), roznicaLuz: f3(Math.abs(luzAi - luzPl) / n),
  }));
}
