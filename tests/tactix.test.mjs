// Walka taktyk, krok 3a (docs/walka-taktyk.md rozdz. 9, src/engine/tactix.js): wyłączniki TACTIX, wektor cech
// z danych ustawienia, reguły kontr wyśrodkowane w puli planów, strażnik balansu (szerokie granice, szybki).
// Pełny pomiar macierzy stylów: node tools/tactix-matrix.mjs --n 3000 (poza npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  TACTIX, TACTIX_OFF, setTactix, AXES, STYLES, RULES, tacticTraits, shapeOf, poolMean, forEachPoolPlan,
  compiledRules, ruleEffect, rulesFor, newRuleOut, quickSide, quickEdge, scaleOf, zeroOf, ZERO, QUICK, TYPES,
} from '../src/engine/tactix.js';
import { FORMATIONS, formationById } from '../src/data/formations.js';
import { INSTRUCTIONS } from '../src/data/instructions.js';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createTactics } from '../src/engine/lineup.js';
import { clubById } from '../src/data/clubs_pl.js';
import { createMatch, runToEnd } from '../src/engine/match/match.js';
import { quickMatch } from '../src/engine/quickSim.js';
import { teamRating } from '../src/engine/teamStrength.js';
import { evaluate } from '../src/engine/modifiers.js';
import { Rng } from '../src/core/rng.js';
import { goldenMatch, matchDigest, ratingDigests, quickDigests, seasonDigest, h32, N_MATCHES } from './pipelineGolden.mjs';

function withTactix(flags, fn) {
  const keep = { ...TACTIX };
  setTactix(flags);
  try { return fn(); } finally { setTactix(keep); }
}
const world = generateWorld(9);
const side = (club, plan, pre, extra = {}) => {
  const sq = squadOf(world, club).map((p) => ({ ...p, id: pre + p.id }));
  return { club: { ...clubById(club), id: pre + club }, squad: sq, tactics: createTactics(sq, { formation: plan.formation, instructions: plan.instr }), ai: false, ...extra };
};

test('Wyłączniki TACTIX false: złote skróty sprzed kroku 3a bit w bit (mecze, siła drużyn, mecze w tle, krótki sezon)', () => {
  const GOLD = JSON.parse(fs.readFileSync(new URL('./enginePipeline.step2.golden.json', import.meta.url), 'utf8'));
  withTactix(TACTIX_OFF, () => {
    const diff = [];
    for (let i = 0; i < N_MATCHES; i++) {
      const d = matchDigest(goldenMatch(i));
      if (`${h32(d)} ${d.split('|')[2]}` !== GOLD.matches[i]) diff.push(i);
    }
    assert.deepEqual(diff, [], `mecze różne od kroku 2: ${diff.slice(0, 10)}`);
    assert.equal(h32(ratingDigests().join('|')), GOLD.ratings);
    assert.equal(h32(quickDigests().join('|')), GOLD.quick);
    assert.equal(h32(JSON.stringify(seasonDigest())), GOLD.season.hash);
  });
});

test('Wektor cech: 9 osi w 0-1 dla każdej formacji i kombinacji instrukcji; plan domyślny w punkcie wyjścia', () => {
  assert.equal(AXES.length, 9);
  const rng = new Rng('cechy');
  for (let i = 0; i < 300; i++) {
    const f = FORMATIONS[i % FORMATIONS.length];
    const instructions = Object.fromEntries(INSTRUCTIONS.map((ins) => [ins.id, ins.options[rng.int(0, ins.options.length - 1)].id]));
    const v = tacticTraits({ formation: f.id, instructions });
    assert.equal(v.length, 9);
    for (const x of v) assert.ok(Number.isFinite(x) && x >= 0 && x <= 1);
  }
  const d = tacticTraits({ formation: '4231', instructions: {} });
  AXES.forEach((a, i) => assert.ok(Math.abs(d[i] - (a === 'KON' ? 0.7 : 0.5)) < 1e-9, `${a} ${d[i]}`));
  // Kierunki: wysoka linia, pressing, krótkie podania, szerokie ustawienie
  const t = (formation, instr) => tacticTraits({ formation, instructions: instr });
  const ix = Object.fromEntries(AXES.map((a, i) => [a, i]));
  assert.ok(t('4231', { line: 'high' })[ix.LIN] > t('4231', { line: 'low' })[ix.LIN]);
  assert.ok(t('4231', { pressing: 'high' })[ix.PRS] > t('4231', {})[ix.PRS]);
  assert.ok(t('4231', { passing: 'short' })[ix.TEK] > t('4231', { passing: 'long' })[ix.TEK]);
  assert.ok(t('343', {})[ix.SZR] > t('442d', {})[ix.SZR], 'szerokie 3-4-3 szersze niż romb');
  assert.ok(t('442def', {})[ix.ZAP] < t('442off', {})[ix.ZAP], 'niski blok mniej ludzi w ataku niż wysokie 4-4-2');
});

test('Wektor cech z danych ustawienia (sloty), nie z nazwy: własne, przesunięte i niesymetryczne ustawienia dają skończony wektor', () => {
  // Gotowa formacja jako własne sloty: ten sam wektor co formacja z listy
  const f = formationById('343');
  const same = tacticTraits({ formation: 'xyz', slots: f.slots.map((s) => ({ ...s })), instructions: {} });
  const ref = tacticTraits({ formation: '343', instructions: {} });
  ref.forEach((v, i) => assert.ok(Math.abs(v - same[i]) < 1e-12));
  // 3-4-3 przesunięte o 15 do przodu i asymetryczne (wszyscy na lewej stronie)
  const up = tacticTraits({ slots: f.slots.map((s) => (s.pos === 'BR' ? s : { ...s, y: Math.min(100, s.y + 15) })), instructions: {} });
  const ix = Object.fromEntries(AXES.map((a, i) => [a, i]));
  assert.ok(up[ix.ZAP] > ref[ix.ZAP] && up[ix.LIN] > ref[ix.LIN], 'wyżej ustawieni: więcej w ataku, wyższa linia');
  const left = tacticTraits({ slots: f.slots.map((s) => (s.pos === 'BR' ? s : { ...s, x: Math.min(40, s.x) })), instructions: {} });
  const rng = new Rng('sloty');
  const randoms = [up, left];
  for (let i = 0; i < 200; i++) {
    const n = rng.int(3, 10); // także niepełne ustawienia (osłabienie)
    const slots = [{ pos: 'BR', x: 50, y: 4 }, ...Array.from({ length: n }, () => ({ pos: 'ŚP', x: rng.int(0, 100), y: rng.int(0, 100) }))];
    randoms.push(tacticTraits({ slots, instructions: { passing: 'short' } }));
  }
  randoms.push(tacticTraits({ slots: [], instructions: {} }), tacticTraits({ slots: [{ pos: 'BR', x: 50, y: 4 }], instructions: {} }));
  for (const v of randoms) for (const x of v) assert.ok(Number.isFinite(x) && x >= 0 && x <= 1);
  assert.equal(shapeOf([{ pos: 'BR', x: 50, y: 4 }]), null);
  // Własne ustawienie nie ma kosztu stylu z tabeli gotowych formacji
  assert.equal(zeroOf({ formation: '4321', slots: formationById('4321').slots, instructions: {} }), 0);
  assert.ok(zeroOf({ formation: '4321', instructions: {} }) < 0);
});

test('Instrukcje indywidualne i strzałki przesuwają osie o ok. 1/10 instrukcji drużyny', () => {
  const ix = Object.fromEntries(AXES.map((a, i) => [a, i]));
  const base = tacticTraits({ formation: '4231', instructions: {} });
  const pi = tacticTraits({ formation: '4231', instructions: {}, playerInstr: { a: { press: 1 }, b: { press: 1, run: 1 }, c: { lat: 1 } } });
  assert.ok(Math.abs(pi[ix.PRS] - base[ix.PRS] - 0.07) < 1e-9);
  assert.ok(pi[ix.ZAP] > base[ix.ZAP] && pi[ix.SZR] > base[ix.SZR]);
  // Instrukcja zawodnika zgodna z instrukcją drużyny nic nie zmienia
  const same = tacticTraits({ formation: '4231', instructions: { pressing: 'high' }, playerInstr: { a: { press: 1 } } });
  const hi = tacticTraits({ formation: '4231', instructions: { pressing: 'high' } });
  assert.ok(Math.abs(same[ix.PRS] - hi[ix.PRS]) < 1e-12);
});

test('Reguły: dane z polami, wyśrodkowane w puli wszystkich planów (zerowy efekt główny każdej reguły)', () => {
  for (const r of RULES) {
    assert.ok(r.id && r.label && r.why && r.x && r.y && r.s > 0, r.id);
    assert.ok(r.brk || r.mix);
    for (const k of [...Object.keys(r.x), ...Object.keys(r.y)]) assert.ok(AXES.includes(k), `${r.id}: ${k}`);
  }
  // Średnia czynników reguły w puli = 0 (po słabszej stronie fNeg, gNeg), więc średnio po rywalach brak przewagi
  const RC = compiledRules();
  const sf = RC.map(() => 0); const sg = RC.map(() => 0); let n = 0;
  const sideF = (d, neg) => (d < 0 ? d * neg : d);
  const dot = (w, t) => w.reduce((s, x, i) => s + x * t[i], 0);
  forEachPoolPlan((t) => {
    RC.forEach((r, i) => { sf[i] += sideF(dot(r.wx, t) - r.fm, r.fNeg) - r.fOff; sg[i] += sideF(dot(r.wy, t) - r.gm, r.gNeg) - r.gOff; });
    n++;
  });
  assert.ok(n > 50000);
  RC.forEach((r, i) => { assert.ok(Math.abs(sf[i] / n) < 1e-9 && Math.abs(sg[i] / n) < 1e-9, r.id); });
  assert.ok(poolMean().every((v) => v > 0.4 && v < 0.65));
});

test('Wykonanie i skala techniki: lepsi wykonawcy wzmacniają plan, skala według ligi 1,0 / 1,0 / 0,9 / 0,85 / 0,8', () => {
  assert.equal(scaleOf(13), 1); assert.equal(scaleOf(11.2), 1);
  assert.ok(Math.abs(scaleOf(9.7) - 0.9) < 1e-12); assert.ok(Math.abs(scaleOf(8.7) - 0.85) < 1e-12); assert.equal(scaleOf(7), 0.8);
  const r = compiledRules().find((x) => x.id === 'pressBuild');
  const tx = (formation, instr) => tacticTraits({ formation, instructions: instr });
  const n = r.ex > r.ey ? r.ex + 1 : r.ey + 1;
  const mk = (t, v, q = 1) => ({ tx: t, q, am: new Float64Array(Math.max(n, 8)).fill(v) });
  const P = tx('433', { pressing: 'high' }); const S = tx('4231', { passing: 'short' });
  const e0 = ruleEffect(r, mk(P, 12), mk(S, 12));
  assert.ok(e0 > 0, 'pressing na krótkie rozegranie');
  const strong = { ...mk(P, 12) }; strong.am = new Float64Array(strong.am); strong.am[r.ex] = 14;
  assert.ok(ruleEffect(r, strong, mk(S, 12)) > e0, 'lepsi pressujący');
  assert.ok(Math.abs(ruleEffect(r, mk(P, 12, 0.8), mk(S, 12)) - 0.8 * e0) < 1e-12, 'skala techniki');
  // Długa piłka na wysoki pressing: korzyść grającego długo
  assert.ok(ruleEffect(r, mk(P, 12), mk(tx('442', { passing: 'long' }), 12)) < 0);
});

test('Strażnik balansu (reguły, analitycznie): losowe plany bez efektów głównych, style z najsilniejszą parą do 0,45 pkt/mecz', () => {
  const rng = new Rng('straznik');
  const randomPlans = Array.from({ length: 40 }, (_, i) => ({
    formation: FORMATIONS[i % FORMATIONS.length].id,
    instr: Object.fromEntries(INSTRUCTIONS.map((ins) => [ins.id, ins.options[rng.int(0, ins.options.length - 1)].id])),
  }));
  for (const club of ['widzew', 'arka', 'gks-tychy', 'weszlo-warszawa']) {
    const R = teamRating(squadOf(world, club));
    const o = newRuleOut();
    const val = (X, Y) => { rulesFor(X, Y, o); let e = 0; TYPES.forEach((t, i) => { e += QUICK.brk[t] * o.brk[i] + QUICK.mix[t] * o.mix[i]; }); return e; };
    const matrix = (plans) => {
      const sides = plans.map((p) => quickSide(R, { formation: p.formation, instructions: p.instr }));
      const rows = []; let mx = 0;
      sides.forEach((a, i) => {
        let row = 0;
        sides.forEach((b, j) => { if (i !== j) { const d = val(a, b) - val(b, a); row += d; mx = Math.max(mx, Math.abs(d)); } });
        rows.push(row / (sides.length - 1));
      });
      return { rows, mx };
    };
    const rp = matrix(randomPlans);
    for (const r of rp.rows) assert.ok(Math.abs(r) < 0.08, `${club}: efekt główny reguł w losowych planach ${r}`);
    const st = matrix(Object.values(STYLES));
    for (const r of st.rows) assert.ok(Math.abs(r) < 0.2, `${club}: efekt główny reguł w stylach ${r}`);
    assert.ok(st.mx <= 0.45 && st.mx > 0.08, `${club}: najsilniejsza para ${st.mx}`);
  }
});

test('Strażnik balansu (pełny silnik, szybki): pressing wygrywa z posiadaniem, długa piłka z pressingiem; mecz z dowolnym ustawieniem gra się do końca', () => {
  const dPts = (a, b, n) => {
    let d = 0;
    for (let i = 0; i < n; i++) {
      const A = side('widzew', STYLES[a], 'A'); const B = side('widzew', STYLES[b], 'B');
      const swap = i % 2 === 1;
      const s = runToEnd(createMatch({ seed: `straz:${a}:${b}:${i}`, home: swap ? B : A, away: swap ? A : B, ctx: { neutral: true } })).score;
      const [x, y] = swap ? [s[1], s[0]] : s;
      d += (x > y ? 3 : x === y ? 1 : 0) - (y > x ? 3 : x === y ? 1 : 0);
    }
    return d / n;
  };
  const pp = dPts('PRS', 'POS', 300);
  assert.ok(pp > -0.15 && pp < 0.8, `PRS-POS ${pp}`);
  const dp = dPts('DLU', 'PRS', 300);
  assert.ok(dp > -0.35 && dp < 0.7, `DLU-PRS ${dp}`);
  // Własne, niesymetryczne ustawienie (wszyscy na lewej połowie szerokości, przesunięci do przodu)
  const A = side('widzew', STYLES.BAZ, 'A'); const B = side('widzew', STYLES.PRS, 'B');
  A.tactics = { ...A.tactics, slots: formationById('4231').slots.map((s) => (s.pos === 'BR' ? s : { ...s, x: Math.min(45, s.x), y: Math.min(95, s.y + 10) })) };
  const M = createMatch({ seed: 'wlasne', home: A, away: B, ctx: { neutral: true } });
  const r = runToEnd(M);
  assert.ok(r.score.every((g) => Number.isInteger(g) && g >= 0 && g < 15));
});

test('Mecze w tle: reguły działają tylko przy obu taktykach i włączonym TACTIX.quick', () => {
  const sq = (pre) => squadOf(world, 'widzew').map((p) => ({ ...p, id: pre + p.id }));
  const H = sq('H'); const A = sq('A');
  const tH = createTactics(H, { formation: '433', instructions: { pressing: 'high', line: 'high', tempo: 'fast' } });
  const tA = createTactics(A, { formation: '433', instructions: { passing: 'short', tempo: 'slow', counter: 'no' } });
  const run = (h, a) => quickMatch(h, a, { neutral: true }, new Rng('tlo')).model;
  const plain = run({ squad: H }, { squad: A });
  const one = run({ squad: H, tactics: tH }, { squad: A });
  assert.equal(one.lH, plain.lH);
  const both = run({ squad: H, tactics: tH }, { squad: A, tactics: tA });
  assert.ok(both.lH > plain.lH && both.lA < plain.lA, 'pressing na posiadanie: więcej goli pressujących');
  withTactix({ quick: false }, () => assert.equal(run({ squad: H, tactics: tH }, { squad: A, tactics: tA }).lH, plain.lH));
  const [mH, mA] = quickEdge(quickSide(teamRating(H), tH), quickSide(teamRating(A), tA));
  assert.ok(mH > 1 && mA < 1 && mH < 1.4 && mA > 0.7);
});

test('Potok: etap plan pokazuje wektor cech i koszt stylu, etap matchup ma wpisy reguł', () => {
  const t = { formation: '4321', instructions: { passing: 'short' } };
  const ev = evaluate('plan', t, {});
  assert.equal(Object.keys(ev.ch).filter((k) => k.startsWith('tx.')).length, 9);
  if (TACTIX.zero) assert.ok(Math.abs(ev.ch.actSelf - (ZERO.formation[4321] + ZERO.instr['passing.short'])) < 1e-12);
  // Mecz z włączonymi regułami zapisuje wkład kontr w M.ledger
  const M = createMatch({ seed: 'ledger', home: side('widzew', STYLES.PRS, 'A'), away: side('widzew', STYLES.POS, 'B'), ctx: { neutral: true } });
  runToEnd(M);
  assert.ok(M.ledger.sides[0].brkN > 0);
});
