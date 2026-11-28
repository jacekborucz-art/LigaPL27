// Grywalna grupa IV ligi (etap 2, docs/iv-liga.md): kadry wybranej grupy, terminarz z kadrami, Puchar Polski (E3),
// siła kadr (E4), koniec sezonu: awans (E2), spadek (E1), utrzymanie, wyłącznik i stare zapisy bez zmian.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rng } from '../src/core/rng.js';
import { generateWorld, generateClubSquad, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { CLUBS_PL, clubById, playVoiv, squadTierMax, inPlayGroup } from '../src/data/clubs_pl.js';
import { applyLeagueState, knownClub, fourthLeagueMembers, voivOfClub } from '../src/season/leagues.js';
import { applySeasonState, rolloverSeason } from '../src/season/rollover.js';
import { compOfClub, compClubIds } from '../src/season/leagueComps.js';
import { l4Rows, syncL4Result, playFourthLeagueUntil } from '../src/season/fourthLeague.js';
import { loadLevel6 } from '../src/data/level6.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { createTactics } from '../src/engine/lineup.js';
import { VOIVODESHIPS } from '../src/data/voivodeships.js';
import { IV2, L5, SPONSOR5 } from '../src/config/fourthLeaguePlay.js';
import { clubPlan } from '../src/career/finance.js';
import { renderCareer } from '../src/ui/menuView.js';
import '../src/season/dailySystems.js';

const CLUB = 'mks-piaseczno'; // IV liga, grupa mazowiecka

/** Nowa kariera z grywalną IV ligą (jak newGame w src/app.js). */
function newGameIV(seed, clubId = CLUB) {
  applySeasonState({});
  const g = { seed, clubId, date: '2026-07-01', season: '2026/27', inbox: [] };
  g.leagueState = { year: 2026, tiers: {}, groups: {}, l4play: knownClub(clubId).voiv };
  applyLeagueState(g);
  g.season = createSeason(seed, { playerClub: clubId, l4Seed: seed });
  g.fixtures = g.season.fixtures;
  g.world = generateWorld(seed);
  g.tactics = createTactics(squadOf(g.world, clubId), { benchSize: 9 });
  ensureCareer(g);
  return g;
}

test('Nowa gra w IV lidze: grupa wojewódzka z kadrami, finansami i terminarzem z kadrami, pozostałe grupy bez kadr', () => {
  const g = newGameIV(21);
  assert.equal(playVoiv(), 'mazowiecka');
  assert.equal(squadTierMax(), 5);
  const group = fourthLeagueMembers().mazowiecka;
  assert.equal(group.length, 18);
  for (const id of group) {
    assert.ok(clubById(id), id);
    assert.ok(g.world.clubs[id]?.squad.length >= 22, id);
    assert.ok(Number.isFinite(g.finance.clubs[id]?.balance), id);
  }
  assert.equal(CLUBS_PL.filter((c) => c.tier === 5).length, 18); // inne grupy IV ligi bez kadr
  assert.equal(compOfClub(clubById(CLUB)), 'liga4');
  assert.deepEqual(compClubIds('liga4').sort(), [...group].sort());
  const fx = g.fixtures.filter((f) => f.comp === 'liga4');
  assert.equal(fx.length, 18 * 17);
  const G = g.season.l4.groups.find((x) => x.play);
  assert.equal(G.voiv, 'mazowiecka');
  // Pozostałe grupy grają modelem (wyniki w res), grywalna tylko meczami z kadrami
  playFourthLeagueUntil(g, '2026-09-30');
  assert.ok(!G.res.replace(/-/g, '').length);
  assert.ok(g.season.l4.groups.filter((x) => !x.play).some((x) => x.res.replace(/-/g, '').length));
  // Wynik meczu grupy trafia do tabeli modelu (baraże, archiwum)
  const f = fx[0]; f.played = true; f.result = { score: [3, 1] }; syncL4Result(g, f);
  const row = l4Rows(g.season.l4, 'mazowiecka').find((r) => r.id === f.home);
  assert.equal(row.points, 3); assert.equal(row.gf, 3);
  // Finanse IV ligi: kilkaset tysięcy zł na sezon, płace poniżej III ligi
  const plan = clubPlan(clubById(CLUB));
  assert.equal(plan.tier, 5);
  assert.ok(plan.wages > 150000 && plan.wages < 700000, `płace ${plan.wages}`);
  // Zawodnicy IV ligi: Polacy (prawie wszyscy), pensje od L5.minWage
  const ps = squadOf(g.world, CLUB);
  assert.ok(ps.filter((p) => p.nat === 'POL').length >= 20);
  assert.ok(ps.every((p) => p.contract.wage >= L5.minWage && p.contract.wage < 2000));
  applySeasonState({});
});

test('Puchar Polski (E3): klub gracza z IV ligi zawsze w rundzie wstępnej zamiast drużyny IV ligi', () => {
  for (const [seed, id] of [[1, CLUB], [2, 'ursus-warszawa'], [3, 'pogon-mogilno'], [4, 'iskra-ksieginice']]) {
    const g = newGameIV(seed, id);
    const pre = g.season.cup.entrants.PRE;
    assert.equal(pre.length, 14, `${seed}`);
    assert.ok(pre.includes(id), `${id} w rundzie wstępnej`);
    assert.equal(new Set(pre).size, 14);
  }
  applySeasonState({});
});

test('Siła kadr (E4): najlepsza drużyna IV ligi słabsza od średniej III ligi (każda grupa wojewódzka)', () => {
  const top = (xs) => { const s = [...xs].sort((a, b) => b.ovr - a.ovr).slice(0, 14); return s.reduce((a, p) => a + p.ovr, 0) / s.length; };
  for (const seed of [4, 9]) {
    applySeasonState({});
    const w = generateWorld(seed);
    const l3 = CLUBS_PL.filter((c) => c.tier === 4).map((c) => top(squadOf(w, c.id)));
    const avg3 = l3.reduce((a, b) => a + b, 0) / l3.length;
    let best = 0; let bestId = '';
    for (const v of VOIVODESHIPS) {
      applyLeagueState({ leagueState: { tiers: {}, groups: {}, l4play: v.key } });
      for (const id of fourthLeagueMembers()[v.key]) {
        const t = top(generateClubSquad(clubById(id), new Rng(seed), '2026-07-01').players);
        if (t > best) { best = t; bestId = id; }
      }
    }
    assert.ok(best < avg3, `ziarno ${seed}: IV liga ${best.toFixed(2)} (${bestId}) vs III liga ${avg3.toFixed(2)}`);
  }
  applySeasonState({});
});

/** Koniec sezonu bez rozgrywania dni: wyniki na sztywno (gracz wygrywa, przegrywa albo remisuje), potem rolloverSeason. */
async function quickSeason(mode, seed = 3, { userClub = null } = {}) {
  await loadLevel6();
  const g = newGameIV(seed);
  if (userClub) g.clubId = userClub; // trener prowadzi inny klub (zmiana pracy w trakcie sezonu)
  const U = g.clubId;
  for (const f of g.fixtures) {
    if (!f.home || !f.away || f.comp === 'pp') continue;
    const me = f.home === U ? 0 : f.away === U ? 1 : -1;
    const sc = me < 0 || mode === 'mid' ? [1, 1] : (mode === 'win') === (me === 0) ? [2, 0] : [0, 2];
    f.played = true; f.result = { score: sc };
    if (f.l4k != null) syncL4Result(g, f);
  }
  playFourthLeagueUntil(g, '2027-06-30');
  g.date = '2027-07-01';
  const group = new Set(fourthLeagueMembers().mazowiecka);
  const players = Object.keys(g.world.players).length;
  const r = rolloverSeason(g);
  return { g, r, group, players };
}

test('Koniec sezonu, awans gracza (E2): IV liga znów bez kadr, klub gracza z kadrą w III lidze, zapis maleje', async () => {
  const { g, r, group, players } = await quickSeason('win');
  assert.deepEqual(r.errors, []);
  assert.equal(clubById(CLUB).tier, 4);
  assert.ok(!g.leagueState.l4play);
  assert.equal(squadTierMax(), 4);
  assert.ok(g.world.clubs[CLUB]);
  for (const id of group) if (id !== CLUB && knownClub(id).tier >= 5) assert.ok(!g.world.clubs[id], `${id} bez kadry`);
  assert.ok(Object.keys(g.world.players).length < players - 400, 'zawodnicy grupy usunięci albo wolni');
  assert.equal(g.fixtures.filter((f) => f.comp === 'liga4').length, 0);
  assert.equal(g.manager.job?.status ?? 'employed', 'employed');
  // E5: klub po awansie z grupy liczony jako słabszy (obniżona L w zapisie), wygasa najpóźniej po 2 sezonach
  assert.equal(g.leagueState.lOff[CLUB].o, L5.squadOff);
  assert.equal(clubById(CLUB).L, Math.round((clubById(CLUB).Lup + L5.squadOff) * 100) / 100);
  applySeasonState({});
});

test('Spadek z III ligi do IV ligi tego samego województwa (E1, także po zmianie pracy z grupy): zwolnienie, grupa bez kadr', async () => {
  applySeasonState({});
  const l3 = CLUBS_PL.find((c) => c.tier === 4 && !c.parent && voivOfClub(c) === 'mazowiecka');
  const { g, r } = await quickSeason('lose', 3, { userClub: l3.id });
  assert.deepEqual(r.errors, []);
  assert.equal(knownClub(l3.id).tier, 5);
  assert.ok(!g.leagueState.l4play, 'grupa wraca do modelu');
  assert.equal(g.manager.job.status, 'unemployed');
  applySeasonState({});
});

test('Hojny sponsor (E8): losowanie z ziarna gry dla klubów grupy, przychody komercyjne w planie x mnożnik', () => {
  const was = SPONSOR5.chance;
  SPONSOR5.chance = 1;
  try {
    const g = newGameIV(21);
    const group = fourthLeagueMembers().mazowiecka;
    assert.deepEqual(Object.keys(g.sponsor5).sort(), [...group].sort());
    const d = g.sponsor5[CLUB];
    assert.ok(d.mul >= SPONSOR5.mul[0] && d.mul <= SPONSOR5.mul[1] && d.to - d.from + 1 >= SPONSOR5.seasons[0] && d.to - d.from + 1 <= SPONSOR5.seasons[1]);
    const P = g.finance.clubs[CLUB].plan; const base = clubPlan(clubById(CLUB));
    assert.equal(P.comMul, d.mul);
    assert.ok(Math.abs(P.sponsor - base.sponsor * d.mul) <= 1000);
    assert.ok(g.inbox.some((m) => m.subject === 'Hojny sponsor wspiera klub'));
    SPONSOR5.chance = 0;
    assert.ok(!newGameIV(21).sponsor5, 'szansa 0: bez sponsorów');
  } finally { SPONSOR5.chance = was; applySeasonState({}); }
});

test('Koniec sezonu, spadek gracza na poziom 6 (E1): zwolnienie, IV liga bez kadr, klub gracza do zmiany pracy', async () => {
  const { g, r } = await quickSeason('lose');
  assert.deepEqual(r.errors, []);
  assert.equal(knownClub(CLUB).tier, 6);
  assert.ok(!g.leagueState.l4play);
  assert.deepEqual(g.leagueState.keep, [CLUB]);
  assert.equal(g.manager.job.status, 'unemployed');
  assert.equal(CLUBS_PL.filter((c) => c.tier === 5).length, 0);
  applySeasonState({});
});

test('Koniec sezonu, gracz zostaje w IV lidze: grupa dalej z kadrami, beniaminkowie z poziomu 6 dostają kadry', async () => {
  const { g, r, group } = await quickSeason('mid');
  assert.deepEqual(r.errors, []);
  assert.equal(clubById(CLUB).tier, 5);
  assert.equal(g.leagueState.l4play, 'mazowiecka');
  const now = fourthLeagueMembers().mazowiecka;
  assert.equal(now.length, 18);
  for (const id of now) { assert.ok(inPlayGroup(id), id); assert.ok(g.world.clubs[id]?.squad.length >= 18, id); }
  assert.ok(now.some((id) => !group.has(id)), 'nowe kluby w grupie');
  assert.equal(g.fixtures.filter((f) => f.comp === 'liga4').length, now.length * (now.length - 1));
  assert.ok(g.season.cup.entrants.PRE.includes(CLUB), 'Puchar Polski w kolejnym sezonie (E3)');
  applySeasonState({});
});

test('Wyłącznik IV2.on (menu nowej kariery bez IV ligi) i stare zapisy: bez l4play gra jak w etapie 1', () => {
  applySeasonState({});
  assert.equal(squadTierMax(), 4);
  assert.equal(CLUBS_PL.filter((c) => c.tier === 5).length, 0);
  const nc = { step: 2, slot: 1, first: 'Jan', last: 'Test', nat: 'POL', age: 40, tier: 1, clubId: null, errors: {}, msg: '' };
  assert.ok(renderCareer(nc).includes('data-tier="5"'));
  assert.ok(renderCareer({ ...nc, tier: 5, voiv: 'opolska' }).includes('id="nc-voiv"'));
  IV2.on = false;
  try {
    assert.ok(!renderCareer(nc).includes('data-tier="5"'));
  } finally { IV2.on = true; }
  const s = createSeason(5, { playerClub: 'widzew', l4Seed: 5 });
  assert.ok(!s.l4.groups.some((x) => x.play));
  assert.equal(s.fixtures.filter((f) => f.comp === 'liga4').length, 0);
});
