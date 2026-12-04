// Bit w bit: kariera bez grywalnej IV ligi (Weszło Warszawa, III liga, ziarno 4) (etap 2, docs/iv-liga.md) dają ten sam stan gry co kod sprzed etapu 2
// (commit 98f5db4). Pełny sezon z rolloverem (1 lipca 2027), skrót stanu gry co miesiąc. Etap 2 zmienia tylko kariery
// z leagueState.l4play; każda różnica tutaj oznacza, że zmiana wyciekła do zwykłych karier.
// Złote skróty trzeba przeliczyć tylko po zamierzonej zmianie logiki gry, która dotyczy wszystkich karier:
//   BIT_PRINT=1 node --test tests/bitGolden.test.mjs   (wypisuje nowe skróty; wklej je do GOLDEN)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Rng } from '../src/core/rng.js';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason, playQuick, applyResult } from '../src/season/season.js';
import { primaryAction, processDay, continueUntilStop } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { applySeasonState } from '../src/season/rollover.js';
import { loadLevel6 } from '../src/data/level6.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { ensureTraining } from '../src/training/index.js';
import { ensureReferees } from '../src/career/referees.js';
import { runDecision } from '../src/core/decisions.js';
import '../src/season/dailySystems.js';

const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);

/** Kariera bez UI: mecze gracza z ziarna meczu, decyzje pierwszą odpowiedzią, skrót 1. dnia każdego miesiąca. */
function career(clubId, seed, until) {
  applySeasonState({});
  const g = { seed, clubId, date: '2026-07-01', season: '2026/27', inbox: [] };
  g.season = createSeason(seed, { playerClub: clubId, l4Seed: seed });
  g.fixtures = g.season.fixtures;
  g.world = generateWorld(seed);
  g.tactics = createTactics(squadOf(g.world, clubId), { benchSize: 9 });
  ensureTraining(g); ensureCareer(g); ensureReferees(g);
  processDay(g);
  const out = [`start ${hash(g)}`];
  let last = ''; let guard = 0;
  while (g.date < until && guard++ < 60000) {
    const a = primaryAction(g);
    if (a.kind === 'play') {
      const f = a.match;
      if (f.comp === 'friendly' || !f.away || !f.home) { f.played = true; f.result = { score: [1, 1] }; continue; }
      const rng = new Rng(`qa:${g.seed}:${f.id}`);
      applyResult(g, f, playQuick(g, f, rng), rng);
      continue;
    }
    if (a.kind === 'decide') {
      for (const m of g.inbox.filter((x) => !x.resolved && x.actions?.length && !x.optional)) {
        try { runDecision(g, m, m.actions[0].id); } catch { m.resolved = true; }
      }
      g.inbox = g.inbox.map((m) => (m.actions?.length && !m.optional ? { ...m, resolved: true } : m));
      continue;
    }
    const before = g.date;
    continueUntilStop(g, { maxDays: 1 });
    const m = g.date.slice(0, 7);
    if (g.date !== before && m !== last && g.date.endsWith('-01')) { last = m; out.push(`${g.date} ${hash(g)}`); }
  }
  out.push(`end ${g.date} ${hash(g)} players ${Object.keys(g.world.players).length}`);
  return out;
}

// Złote skróty z kodu 98f5db4 (przed etapem 2), Nov 28, 2026
// Dec 4, 2026: skróty od 2027-03 przeliczone po zmianie tekstów poczty (odsyłacz do widoku Trener zamiast zakładki Klub, Kariera); logika bez zmian.
// Dec 4, 2026: wszystkie skróty przeliczone po swobodnych przesunięciach między budżetami (src/career/budgetShift.js): kluby AI
// przesuwają część budżetu transferowego do płac przy zgodzie zawodnika, rezerwują pensje z transakcji w toku i wykupy z opcji,
// a ocena prośby liczy przesunięcia jako wydany budżet. Przy SHIFT.on = false wychodzą dawne skróty (sprawdzone).
const GOLDEN = {
  'weszlo-warszawa:4': [
    'start 754eb08d7ce0f763',
    '2026-08-01 df51ca96b07c420c',
    '2026-09-01 e47bafe473b7bb7d',
    '2026-10-01 6acb03dec2291a0d',
    '2026-11-01 a92bf5caaaa9df00',
    '2026-12-01 f28c6087c616a3ef',
    '2027-01-01 3c5ca3e02f138664',
    '2027-02-01 b07437f90daa487c',
    '2027-03-01 d047a97b526cdef3',
    '2027-04-01 9bc2607527ea449e',
    '2027-05-01 c826091a2a39ca8c',
    '2027-06-01 e4084e41fc06255b',
    '2027-07-01 58e7617d9302e228',
    'end 2027-07-03 37de74b02ea5556f players 4233',
  ],
};

for (const key of Object.keys(GOLDEN)) {
  test(`Bit w bit z 98f5db4: ${key} przez pełny sezon z rolloverem`, async () => {
    await loadLevel6();
    const [club, seed] = key.split(':');
    const got = career(club, Number(seed), '2027-07-03');
    if (process.env.BIT_PRINT) { console.log(`'${key}': ${JSON.stringify(got)},`); return; }
    assert.deepEqual(got, GOLDEN[key]);
  });
}
