// Silnik akcji, krok A.1 (docs/plan-krok-a1.md): cień ataku pozycyjnego. Z włączonym cieniem (ACTIONS.on,
// ACTIONS.shadowPoz i ctx.actions) mecz ma być bit w bit taki sam jak bez niego (zdarzenia, wynik, stan M.rng,
// stan zawodników), cień powtarzalny z tego samego ziarna i niezależny od tego, czy mecz liczy się minuta po minucie,
// czy od razu do końca (silnik nie zna wyniku, zasada 9). Niezmienniki zapisu: 2-6 akcji, xG w (0, 1),
// zawodnicy z właściwej drużyny na boisku.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, ACT, setActions } from '../src/engine/actions/config.js';
import { createMatch, step, resume, startShootout, runToEnd, result } from '../src/engine/match/match.js';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createTactics } from '../src/engine/lineup.js';
import { clubById } from '../src/data/clubs_pl.js';
import { FORMATIONS } from '../src/data/formations.js';
import { hashString } from '../src/core/rng.js';

const world = generateWorld(11);
const PAIRS = [['lech', 'legia'], ['legia', 'rakow'], ['jagiellonia', 'pogon-szczecin'], ['gornik-zabrze', 'lech']];

function side(id, pre, i, ai) {
  const sq = squadOf(world, id).map((p) => ({ ...p, id: pre + p.id }));
  const formation = FORMATIONS[(i * 5 + pre.length) % FORMATIONS.length].id;
  const instructions = { line: ['low', 'mid', 'high'][i % 3], pressing: ['high', 'mid', 'low'][i % 3], passing: ['short', 'mixed', 'long'][i % 3] };
  return { club: { ...clubById(id), id: pre + id }, squad: sq, tactics: createTactics(sq, { formation, instructions }), ai };
}

function makeMatch(i, actions) {
  const [h, a] = PAIRS[i % PAIRS.length];
  return createMatch({
    seed: `akcje-a1:${i}`, home: side(h, 'h', i, i % 2 === 0), away: side(a, 'a', i, true),
    ctx: { refStrict: 1, attendance: 0.6, knockout: i % 4 === 3 ? 'single' : false, actions },
  });
}

/** Minuta po minucie (jak na żywo: step, przerwy, seria karnych). */
function playSteps(M) {
  let guard = 0;
  while (!M.ended && guard++ < 400) {
    if (M.phase === 'break') resume(M);
    else if (M.phase === 'shootoutPrep') startShootout(M);
    else step(M);
  }
  return M;
}

const h32 = (s) => hashString(s).toString(16);
/** Skrót meczu: dziennik, stan M.rng, wynik, oceny i pełny stan zawodników (także liczniki i etapy potoku). */
function digest(M) {
  const players = M.teams.map((T) => T.players.concat(T.bench).map((x) => [
    x.id, x.base, x.cond, x.Z, x.ev, x.g, x.ast, x.sh, x.sot, x.kp, x.tk, x.saves, x.fouls, x.offs, x.yc,
    x.on, x.sentOff, x.subbedOff, x.minOn, x.minOff, x.mxPos, x.mxErr, x.liveN, x.live.slice(0, x.liveN), x.slot?.pos ?? null,
  ]));
  const teams = M.teams.map((T) => [T.zones, T.threat, T.S, T.subsUsed, T.tactics.formation, T.tactics.instructions]);
  return [
    h32(JSON.stringify(M.events)), String(M.rng.state), `${M.score[0]}:${M.score[1]}`, h32(JSON.stringify(result(M))),
    h32(JSON.stringify(players)), h32(JSON.stringify(teams)), M.tick, M.minute,
  ].join('|');
}

function withShadow(fn) {
  const keep = { ...ACTIONS };
  try {
    setActions({ on: true, shadowPoz: true });
    return fn();
  } finally { setActions(keep); }
}

test('ACTIONS.shadowPoz domyślnie wyłączony; bez niego M.shadow nie powstaje', () => {
  assert.equal(ACTIONS.shadowPoz, false);
  const M = runToEndM(makeMatch(0, true));
  assert.equal(M.shadow, undefined, 'przy wyłączonym cieniu (ctx.actions = true, shadowPoz = false) brak M.shadow');
});

function runToEndM(M) { runToEnd(M); return M; }

test('Cień włączony: mecz bit w bit taki sam jak bez cienia (zdarzenia, wynik, M.rng, zawodnicy)', () => {
  let chains = 0;
  for (let i = 0; i < 8; i++) {
    const off = digest(runToEndM(makeMatch(i, false)));
    const offCtx = digest(runToEndM(makeMatch(i, true)));
    const on = withShadow(() => {
      const M = runToEndM(makeMatch(i, true));
      chains += M.shadow?.poz.length ?? 0;
      return digest(M);
    });
    // Minuta po minucie porównujemy z tym samym sposobem liczenia bez cienia (runToEnd woła też result(M),
    // co samo w sobie zmienia stan M.rng w dzisiejszym kodzie, więc oba sposoby nie dają tego samego skrótu)
    const offSteps = digest(playSteps(makeMatch(i, false)));
    const onSteps = withShadow(() => digest(playSteps(makeMatch(i, true))));
    assert.equal(offCtx, off, `mecz ${i}: ctx.actions bez cienia zmienia mecz`);
    assert.equal(on, off, `mecz ${i}: cień zmienia mecz`);
    assert.equal(onSteps, offSteps, `mecz ${i}: cień przy liczeniu minuta po minucie zmienia mecz`);
  }
  assert.ok(chains > 50, `cień liczy ciągi ataku pozycyjnego (${chains} w 8 meczach)`);
});

test('Cień powtarzalny: to samo ziarno daje ten sam zapis M.shadow', () => {
  withShadow(() => {
    for (let i = 0; i < 4; i++) {
      const a = runToEndM(makeMatch(i, true)).shadow;
      const b = runToEndM(makeMatch(i, true)).shadow;
      assert.ok(a && a.poz.length > 0);
      assert.deepEqual(b, a, `mecz ${i}`);
    }
  });
});

test('Silnik nie zna wyniku: cień minuta po minucie = cień liczony od razu do końca', () => {
  withShadow(() => {
    for (let i = 0; i < 4; i++) {
      const steps = playSteps(makeMatch(i, true));
      const full = runToEndM(makeMatch(i, true));
      assert.deepEqual(steps.shadow, full.shadow, `mecz ${i}`);
      // Każdy zapis powstał w swojej minucie: ciąg z minuty t jest taki sam, gdy mecz zatrzymać tuż po niej
      const cut = makeMatch(i, true);
      const half = full.shadow.poz.filter((r) => r.t <= 30);
      while (cut.tick < 30 && !cut.ended) { if (cut.phase === 'break') resume(cut); else step(cut); }
      assert.deepEqual(cut.shadow?.poz ?? [], half, `mecz ${i}: pierwsze 30 minut`);
    }
  });
});

test('Niezmienniki zapisu: 2-6 akcji, xG w (0, 1), zawodnicy właściwej drużyny na boisku w chwili ciągu', () => {
  withShadow(() => {
    const ends = {};
    for (let i = 0; i < 6; i++) {
      const M = makeMatch(i, true);
      let seen = 0;
      let guard = 0;
      while (!M.ended && guard++ < 400) {
        if (M.phase === 'break') { resume(M); continue; }
        if (M.phase === 'shootoutPrep') { startShootout(M); continue; }
        step(M);
        const recs = M.shadow?.poz ?? [];
        for (; seen < recs.length; seen++) {
          const r = recs[seen];
          ends[r.end] = (ends[r.end] ?? 0) + 1;
          const A = M.teams[r.side]; const D = M.teams[1 - r.side];
          // Na boisku w tej minucie: wszedł nie później i nie zszedł przed nią
          const onAt = (T, id) => T.players.concat(T.bench).some((x) => x.id === id && x.minOn !== null && x.minOn <= r.min && (x.minOff === null || x.minOff >= r.min));
          assert.ok(r.n >= ACT.chainLen[0] && r.n <= ACT.chainLen[1], `długość ${r.n}`);
          assert.equal(r.seq.length, r.n);
          assert.ok(Number.isFinite(r.delta));
          assert.ok(Number.isFinite(r.ch), 'kanały taktyczne przełamania (rozdz. 3.4) policzone');
          assert.ok(['shot', 'loss', 'corner', 'offside', 'penaltyClaim'].includes(r.end), r.end);
          if (r.end === 'shot') {
            assert.ok(r.xg > 0 && r.xg < 1, `xG ${r.xg}`);
            assert.ok(['foot', 'through', 'header', 'cutback'].includes(r.kind), r.kind);
            // Główka tylko po dośrodkowaniu, strzał po wycofaniu tylko po wycofaniu (przedostatnia akcja ciągu)
            if (r.kind === 'header') assert.equal(r.seq.slice(-2), 'XH');
            if (r.kind === 'cutback') assert.equal(r.seq.slice(-2), 'WT');
            assert.ok(onAt(A, r.shooter), 'strzelec z drużyny atakującej na boisku');
            if (r.assist !== null) { assert.ok(onAt(A, r.assist), 'asystent z drużyny atakującej'); assert.notEqual(r.assist, r.shooter); }
          }
          if (r.end === 'loss') {
            assert.ok(['tackle', 'interception', 'clearance'].includes(r.kind));
            assert.ok(r.def !== null && onAt(D, r.def), 'odbierający z drużyny broniącej na boisku');
          }
          if (r.end === 'offside') assert.ok(onAt(A, r.offside));
          if (r.end === 'penaltyClaim') { assert.ok(onAt(D, r.def)); assert.ok(onAt(A, r.fouled)); }
        }
      }
    }
    assert.ok(ends.shot > 0 && ends.loss > 0, `są strzały i straty: ${JSON.stringify(ends)}`);
  });
});

test('Kanały taktyczne w cieniu: kontry taktyczne czytane z aktualnej pamięci matchup (bez przeliczania)', () => {
  withShadow(() => {
    // Ten sam mecz: wartość kanału zależy tylko od stanu drużyn w danej minucie, więc dwa przebiegi dają te same liczby
    const a = runToEndM(makeMatch(2, true)).shadow.poz.map((r) => r.ch);
    const b = runToEndM(makeMatch(2, true)).shadow.poz.map((r) => r.ch);
    assert.deepEqual(b, a);
    assert.ok(a.some((v) => v !== 0), 'instrukcje, kontry taktyczne albo murawa przesuwają rozstrzygnięcia ciągu');
  });
});

test('Wyłączniki przywrócone po testach', () => {
  assert.equal(ACTIONS.on, false);
  assert.equal(ACTIONS.shadowPoz, false);
});
