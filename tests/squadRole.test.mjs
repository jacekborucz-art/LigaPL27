// Oczekiwana rola z prawdziwej kadry klubu gracza (decyzja właściciela Dec 5, 2026, etap 1; src/career/squadRole.js,
// docs/negocjacje.md rozdz. „Oczekiwana rola z kadry klubu gracza”). Kluby AI bez zmian (dawne expectedRole).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rng } from '../src/core/rng.js';
import { TRAITS, personalityOf } from '../src/career/personality.js';
import { anyClub } from '../src/season/season.js';
import { openNegotiation, expectedRole, valueOffer, aiNegotiate, mindLockSpan, SIGN_MIN } from '../src/career/negotiation.js';
import { SQUAD_ROLE, squadRole, userRole, userRoleCtx, rolePenalty, freeDaysOf } from '../src/career/squadRole.js';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { startNegotiation } from '../src/ui/negotiationView.js';
import { talkGate } from '../src/career/playerMind.js';

SIGN_MIN.on = false; // premia za podpis: tests/signOn.test.mjs

const T10 = Object.fromEntries(TRAITS.map((k) => [k, 10]));
const club = { id: 'moj', name: 'Mój Klub', prestige: 5, tier: 1, L: 11.5 };
let n = 0;
const pl = (pos, ovr, extra = {}, traits = {}) => ({
  id: `p${++n}`, name: 'Jan Kowal', pos, ovr, age: 26, rep: 40, persona: 'Spokojny', morale: 12,
  hidden: { POT: ovr, PRF: 10, TMP: 10 }, contract: { wage: 9000, until: '2028-06-30' }, traits: { ...T10, ...traits }, agent: 'rozsadny', ...extra,
});
/** Gra z kadrą klubu gracza „moj” (lista [pozycja, OVR]); kandydat spoza kadry. */
function gameWith(list, date = '2026-08-10') {
  const squad = list.map(([pos, ovr, extra]) => pl(pos, ovr, { clubId: 'moj', ...(extra ?? {}) }));
  const players = Object.fromEntries(squad.map((p) => [p.id, p]));
  return { seed: 1, clubId: 'moj', date, fixtures: [], world: { clubs: { moj: { squad: squad.map((p) => p.id) } }, players } };
}
// Kadra wzorcowa: BR 11,5 i 10; ŚO 12, 11,8, 11; boczni 11,5, 11,2, 10,5; pomoc 12, 11,8, 11,5, 11, 10,5; atak 13, 12, 11,6
const BASE = [['BR', 11.5], ['BR', 10], ['ŚO', 12], ['ŚO', 11.8], ['ŚO', 11], ['BO', 11.5], ['BO', 11.2], ['WB', 10.5],
  ['DP', 12], ['ŚP', 11.8], ['OP', 11.5], ['BP', 11], ['ŚP', 10.5], ['NAP', 13], ['NAP', 12], ['SN', 11.6]];
const role = (game, p, opts = {}) => squadRole(game, p, { club, ...opts }).role;

test('Napastnik 11 przy 13, 12 (i skrzydłowym 11,6): rotacja, z ego 16 podstawowy', () => {
  const g = gameWith(BASE);
  assert.equal(role(g, pl('NAP', 11)), 'rotacja');
  assert.equal(role(g, pl('NAP', 11, {}, { ego: 16 })), 'podstawowy');
  // dawniej (poziom klubu L z danych): rola z OVR względem L, bez pozycji
  assert.equal(expectedRole(pl('NAP', 11), club, T10), 'rotacja');
  assert.equal(expectedRole(pl('NAP', 11), { ...club, L: 10 }, T10), 'podstawowy');
  assert.equal(squadRole(gameWith(BASE.map(([p, o]) => [p, o - 2])), pl('NAP', 11), { club }).role, 'kluczowy'); // słabsza kadra
});

test('Drugi bramkarz: 11,1 przy 11,5 rotacja, przy 12,0 rezerwowy; III i IV liga rotacja; trzeci rezerwowy', () => {
  assert.equal(role(gameWith(BASE), pl('BR', 11.1)), 'rotacja');
  const strong = gameWith(BASE.map(([p, o]) => (p === 'BR' && o === 11.5 ? [p, 12] : [p, o])));
  assert.equal(role(strong, pl('BR', 11.1)), 'rezerwowy');
  assert.equal(role(strong, pl('BR', 11.1), { club: { ...club, tier: 4 } }), 'rotacja');
  assert.equal(role(strong, pl('BR', 11.1, {}, { ego: 17 })), 'rezerwowy'); // ego nie podnosi spoza kadry
  assert.equal(role(gameWith([...BASE, ['BR', 11.3]]), pl('BR', 11.1)), 'rezerwowy'); // trzeci bramkarz
});

test('Gwiazda 13,4 w klubie ze średnią 11,8: kluczowy; ta sama w klubie z lepszym na pozycji: podstawowy', () => {
  const avg = gameWith([['BR', 11.8], ['BR', 10], ['ŚO', 11.8], ['ŚO', 11.8], ['ŚO', 10.5], ['BO', 11.8], ['BO', 11.8], ['BO', 10.5],
    ['DP', 11.8], ['ŚP', 11.8], ['OP', 11.8], ['ŚP', 10.5], ['NAP', 11.8], ['SN', 11.8], ['NAP', 10.5]]);
  const r = squadRole(avg, pl('OP', 13.4), { club });
  assert.equal(r.role, 'kluczowy');
  assert.ok(Math.abs(r.level - 11.65) < 0.01, `poziom kadry ${r.level}`);
  const better = gameWith([...BASE.filter(([p]) => p !== 'DP'), ['DP', 13.8]]);
  assert.equal(role(better, pl('OP', 13.4)), 'podstawowy');
  // drugi środkowy obrońca może być kluczowy (dwóch najlepszych)
  assert.equal(role(avg, pl('ŚO', 13)), 'kluczowy');
});

test('20-latek zmiennik: perspektywiczny; 20-latek w pierwszej 11: podstawowy', () => {
  const g = gameWith(BASE);
  assert.equal(role(g, pl('NAP', 11, { age: 20 })), 'perspektywiczny');
  assert.equal(role(g, pl('NAP', 9, { age: 20 })), 'perspektywiczny');
  assert.equal(role(g, pl('NAP', 12.5, { age: 20 })), 'podstawowy');
});

test('Wolny 8 miesięcy bez klubu, czwarty w pomocy: rezerwowy (bez przerwy w grze: rotacja)', () => {
  const g = gameWith(BASE, '2027-03-01');
  const fresh = pl('ŚP', 11.2, { age: 31, clubId: null, free: true, contract: null, freeSince: '2027-02-20' });
  assert.equal(role(g, fresh), 'rotacja');
  assert.equal(role(g, { ...fresh, freeSince: '2026-12-05' }), 'rotacja'); // 86 dni: jeszcze bez zmiany
  assert.equal(role(g, { ...fresh, freeSince: '2026-11-25' }), 'rezerwowy'); // 96 dni: -1
  assert.equal(role(g, { ...fresh, freeSince: '2026-07-01' }), 'rezerwowy'); // 8 miesięcy: -2
});

test('Wolny bez daty odejścia (od startu gry): dni liczone od startu kariery 1 lipca 2026', () => {
  assert.equal(freeDaysOf({ clubId: null, free: true }, '2026-09-29'), 90);
  assert.equal(freeDaysOf({ clubId: null, free: true, freeSince: '2026-09-01' }, '2026-09-29'), 28);
  assert.equal(freeDaysOf({ clubId: 'moj' }, '2027-01-01'), 0);
  assert.equal(freeDaysOf({ clubId: null, abroad: { club: 'X' }, contract: { wage: 1 }, foreignPool: true }, '2027-01-01'), 0); // pula z kontraktem
  const g = gameWith(BASE, '2027-01-10');
  assert.equal(role(g, pl('ŚP', 11.2, { age: 31, clubId: null, free: true, contract: null })), 'rezerwowy'); // 193 dni: -2
  // wyjątek „wolny po 180 dniach” w rozmowach: rola o 3 stopnie niżej bez zerwania
  const s = openNegotiation({ kind: 'sign', player: pl('ŚP', 12, { clubId: null, free: true, contract: null }, { ego: 16 }), club, fromClub: null, date: '2027-01-10',
    rng: new Rng('wolny-start'), mode: 'player', ctx: { expectedRole: 'kluczowy', squadRole: true } }).session;
  assert.equal(s.d.sr.free, 193);
  assert.notEqual(s.propose({ wage: s.d.hidden.target * 2, years: 3, role: 'rezerwowy', agentFee: 50000 }).type, 'breakoff');
});

test('Ego: rola nie maleje, gdy ego rośnie (także spoza kadry i dla drugiego bramkarza)', () => {
  const rk = { rezerwowy: 0, perspektywiczny: 0, rotacja: 1, podstawowy: 2, kluczowy: 3 };
  const g = gameWith(BASE);
  const strongGk = gameWith(BASE.map(([p, o]) => (p === 'BR' && o === 11.5 ? [p, 12] : [p, o])));
  const cases = [];
  for (const [pos, list] of [['NAP', [9, 10.5, 11, 11.4, 11.7, 12.2, 13.5]], ['ŚP', [10, 10.8, 11.2, 11.6, 12.5]], ['ŚO', [10.6, 11.1, 11.7, 12.4]], ['BR', [9.5, 10.2, 11.1, 11.4]]]) {
    for (const ovr of list) cases.push(pl(pos, ovr));
  }
  for (const game of [g, strongGk]) {
    for (const p of cases) {
      let prev = -1;
      for (let ego = 1; ego <= 20; ego++) {
        const r = rk[role(game, { ...p, traits: { ...p.traits, ego } })];
        assert.ok(r >= prev, `${p.pos} ${p.ovr} ego ${ego}: ${r} < ${prev}`);
        prev = r;
      }
    }
  }
  // spoza kadry: ego 15+ bez dodatkowego stopnia (zostaje miejsce z samooceną)
  assert.equal(role(g, pl('ŚP', 10, {}, { ego: 18 })), 'rezerwowy');
});

test('Zepsuty OVR: dawny wzór (null)', () => {
  const g = gameWith(BASE);
  assert.equal(squadRole(g, pl('NAP', NaN), { club }), null);
  assert.equal(userRole(g, pl('NAP', NaN), 'moj', { club }), null);
  const bad = gameWith([...BASE, ['ŚP', NaN]]);
  assert.equal(squadRole(bad, pl('NAP', 11), { club }), null);
});

test('Weteran 33+: stopień niżej, z pierwszej 11 nie niżej niż rotacja', () => {
  const g = gameWith(BASE);
  assert.equal(role(g, pl('ŚP', 11.9)), 'podstawowy');
  assert.equal(role(g, pl('ŚP', 11.9, { age: 34 })), 'rotacja');
  assert.equal(role(g, pl('ŚP', 14, { age: 34 })), 'podstawowy'); // kluczowy -> podstawowy
  assert.equal(role(g, pl('ŚP', 9, { age: 34 })), 'rezerwowy');
});

test('Przedłużenie: rola nie niższa niż faktyczna, chyba że przyszedł ktoś lepszy na jego pozycji', () => {
  const g = gameWith([...BASE, ['NAP', 11.1]]);
  const p = g.world.players[g.world.clubs.moj.squad.at(-1)];
  assert.equal(role(g, p, { kind: 'renew' }), 'rotacja'); // czwarty w ataku
  assert.equal(role(g, p, { kind: 'renew', minutesShare: 0.8 }), 'podstawowy'); // gra 80 % minut
  assert.equal(role(g, p, { kind: 'renew', minutesShare: 0.2 }), 'rotacja');
  const top = g.world.players[g.world.clubs.moj.squad.find((id) => g.world.players[id].ovr === 12 && g.world.players[id].pos === 'NAP')];
  top.lastMove = '2026-07-15'; // nowy, lepszy napastnik
  assert.equal(role(g, p, { kind: 'renew', minutesShare: 0.8 }), 'rotacja');
});

test('Zawodnik uniwersalny: najlepsze miejsce w grupie, w której traci najwyżej 0,5 OVR', () => {
  const g = gameWith(BASE);
  const attr = Object.fromEntries(Object.keys(squadOf(generateWorld('uni'), 'legia')[0].attr).map((k) => [k, 12]));
  const p = pl('ŚP', 11.2, { attr, alt: { ŚO: 90 } });
  const r = squadRole(g, p, { club });
  assert.ok(['MID', 'CB'].includes(r.group));
  const solo = squadRole(g, { ...p, attr: undefined }, { club });
  assert.ok(r.idx <= solo.idx, 'uniwersalny nie traci na drugiej pozycji');
});

test('Kluby AI bez zmian: userRole tylko dla klubu gracza, sesja AI z dawną rolą i karą', () => {
  const g = gameWith(BASE);
  const p = pl('NAP', 11);
  assert.equal(userRole(g, p, 'inny', { club }), null);
  assert.deepEqual(userRoleCtx({ ...g, clubId: 'inny' }, p, { club }), {});
  const r = openNegotiation({ kind: 'sign', player: p, club: { ...club, id: 'inny' }, fromClub: null, date: g.date, rng: new Rng('ai'), mode: 'ai' });
  assert.equal(r.session.d.roleExp, expectedRole(p, club, p.traits));
  assert.equal(r.session.d.sr, null);
  // ta sama ścieżka co dawniej: aiNegotiate bez kontekstu roli
  const a = aiNegotiate({ kind: 'sign', player: pl('NAP', 11), club: { ...club, id: 'inny' }, date: g.date, rng: new Rng('ai2') });
  assert.ok(['signed', 'failed', 'refused'].includes(a.result));
});

test('Wyłącznik SQUAD_ROLE.on: false daje dawne expectedRole w rozmowach z klubem gracza', () => {
  const game = { seed: 'rola', clubId: 'widzew', date: '2026-08-10', world: generateWorld('rola'), fixtures: [] };
  const cand = squadOf(game.world, 'legia').filter((p) => (p.age ?? 25) > 21);
  let differ = 0; let checked = 0;
  for (const p of cand) {
    const on = startNegotiation(game, { kind: 'sign', playerId: p.id, fromClub: 'legia', limits: { maxWage: 1e9, maxSignOn: 1e9 } });
    if (!on.ok) continue;
    const want = squadRole(game, p, { kind: 'sign', club: { tier: 1 } }).role;
    assert.equal(on.ng.session.d.roleExp, want);
    assert.ok(on.ng.session.d.sr);
    assert.equal(on.ng.draft.role, want, 'formularz podpowiada nową oczekiwaną rolę');
    SQUAD_ROLE.on = false;
    try {
      const off = startNegotiation(game, { kind: 'sign', playerId: p.id, fromClub: 'legia', limits: { maxWage: 1e9, maxSignOn: 1e9 } });
      assert.equal(off.ng.session.d.sr, null);
      assert.equal(off.ng.session.d.roleExp, expectedRole(p, anyClub('widzew'), personalityOf(p).traits)); // dawny wzór
      if (off.ng.session.d.roleExp !== want) differ++;
    } finally { SQUAD_ROLE.on = true; }
    if (++checked >= 8) break;
  }
  assert.ok(checked >= 5, `sprawdzono ${checked}`);
  assert.ok(differ >= 1, 'po zmianie role różnią się od dawnych');
  SQUAD_ROLE.on = false;
  try { assert.equal(userRole(game, cand[0], 'widzew'), null); } finally { SQUAD_ROLE.on = true; }
});

test('Bramka „czy chce rozmawiać” z klubem gracza liczy rolę z kadry, z klubem AI jak dawniej', () => {
  const game = { seed: 'bramka', clubId: 'widzew', date: '2026-08-10', world: generateWorld('bramka'), fixtures: [] };
  const p = squadOf(game.world, 'legia').find((x) => (x.age ?? 25) > 21);
  const a = talkGate(game, p, 'widzew');
  SQUAD_ROLE.on = false;
  let b;
  try { b = talkGate(game, p, 'widzew'); } finally { SQUAD_ROLE.on = true; }
  assert.ok(Number.isFinite(a.S) && Number.isFinite(b.S));
  const ai1 = talkGate(game, p, 'lech');
  SQUAD_ROLE.on = false;
  let ai2;
  try { ai2 = talkGate(game, p, 'lech'); } finally { SQUAD_ROLE.on = true; }
  assert.deepEqual(ai1, ai2); // klub AI: bez zmian
});

/** Rozmowy z klubem gracza z zadaną oczekiwaną rolą. */
const userSession = (p, roleExp, date = '2026-08-10') => openNegotiation({
  kind: 'sign', player: p, club, fromClub: null, date, rng: new Rng('rola-sesja'), mode: 'player', ctx: { expectedRole: roleExp, squadRole: true },
}).session;

test('Kara za rolę niższą: 1 stopień ok. 8 %, 2 stopnie ok. 20 % (x waga roli); bez roli z kadry dawne 7 % za stopień', () => {
  assert.equal(rolePenalty(0), 0);
  assert.equal(rolePenalty(1), 0.08);
  assert.equal(rolePenalty(2), 0.2);
  assert.ok(Math.abs(rolePenalty(1.5) - 0.14) < 1e-9);
  const p = pl('ŚP', 12, { clubId: null, free: true, contract: null });
  const s = userSession(p, 'kluczowy');
  const T = s.d.hidden.target;
  const base = { wage: 10000, years: 3, signOn: 0, bonus: { goal: 0, assist: 0, cleanSheet: 0, app: 0 }, raise: 0, clause: null, relegationCut: 0, agentFee: 0 };
  const rw = s.d.prefs.roleW;
  assert.ok(Math.abs(valueOffer({ ...base, role: 'podstawowy' }, s.d).pen.role - T * 0.08 * rw) < 1e-6);
  assert.ok(Math.abs(valueOffer({ ...base, role: 'rotacja' }, s.d).pen.role - T * 0.2 * rw) < 1e-6);
  const old = openNegotiation({ kind: 'sign', player: p, club, fromClub: null, date: '2026-08-10', rng: new Rng('rola-sesja'), mode: 'player', ctx: { expectedRole: 'kluczowy' } }).session;
  assert.equal(old.d.sr, null);
  assert.ok(Math.abs(valueOffer({ ...base, role: 'rotacja' }, old.d).pen.role - old.d.hidden.target * 0.14 * old.d.prefs.roleW) < 1e-6);
});

test('Rola niższa o 2 stopnie: ego 14+ żąda roli, ego < 14 i wolny po 90 dniach się zgadzają (morale -1)', () => {
  const offerAt = (s, r) => ({ wage: s.d.hidden.target * 2, years: 3, role: r, agentFee: 50000 });
  const proud = userSession(pl('ŚP', 12, { clubId: null, free: true, contract: null }, { ego: 15 }), 'kluczowy');
  const r1 = proud.propose(offerAt(proud, 'rotacja'));
  assert.equal(r1.type, 'demand');
  assert.equal(r1.demand.element, 'role');
  assert.equal(r1.counter.role, 'kluczowy');
  const calm = userSession(pl('ŚP', 12, { clubId: null, free: true, contract: null }, { ego: 12 }), 'kluczowy');
  const r2 = calm.propose(offerAt(calm, 'rotacja'));
  assert.equal(r2.type, 'accept');
  assert.equal(calm.outcome().moraleDelta, 2 + SQUAD_ROLE.gap2.morale);
  const longFree = userSession(pl('ŚP', 12, { clubId: null, free: true, contract: null, freeSince: '2026-04-01' }, { ego: 16 }), 'kluczowy');
  assert.equal(longFree.propose(offerAt(longFree, 'rotacja')).type, 'accept');
  // o 1 stopień: zgoda bez kary nastroju
  const one = userSession(pl('ŚP', 12, { clubId: null, free: true, contract: null }, { ego: 16 }), 'kluczowy');
  assert.equal(one.propose(offerAt(one, 'podstawowy')).type, 'accept');
  assert.equal(one.outcome().moraleDelta, 2);
});

test('Rola niższa o 3 stopnie: odmowa rozmów; wyjątek wolny po 180 dniach albo 33+', () => {
  const offerAt = (s) => ({ wage: s.d.hidden.target * 2, years: 3, role: 'rezerwowy', agentFee: 50000 });
  const s = userSession(pl('ŚP', 12, { clubId: null, free: true, contract: null }), 'kluczowy');
  const r = s.propose(offerAt(s));
  assert.equal(r.type, 'breakoff');
  assert.equal(r.reason, 'role');
  assert.ok(r.text.length > 0);
  // rozmowy o transferze (werdykt bramki): stała blokada, niezależna od wyniku poprzedniej rundy
  const d0 = { date: '2026-08-10', traits: T10, agentType: 'rekin', mind: { r: 0.99 } };
  const a = mindLockSpan(d0, 'role', new Rng('a'));
  const b = mindLockSpan({ ...d0, agentType: 'brak', mind: { r: 0.5 } }, 'role', new Rng('b'));
  assert.deepEqual(a, b);
  assert.equal(a.months, SQUAD_ROLE.gap3.lockMonths);
  const m = openNegotiation({ kind: 'sign', player: pl('ŚP', 12, { clubId: null, free: true, contract: null }), club, fromClub: null, date: '2026-08-10',
    rng: new Rng('rola-mind'), mode: 'player', ctx: { expectedRole: 'kluczowy', squadRole: true, mind: { verdict: 'open', timing: 0 } } }).session;
  const rm = m.propose({ wage: m.d.hidden.target * 2, years: 3, role: 'rezerwowy', agentFee: 50000 });
  assert.equal(rm.reason, 'role');
  assert.equal(rm.lock.until, a.until);
  const vet = userSession(pl('ŚP', 12, { clubId: null, free: true, contract: null, age: 34 }), 'kluczowy');
  assert.notEqual(vet.propose(offerAt(vet)).type, 'breakoff');
  const free = userSession(pl('ŚP', 12, { clubId: null, free: true, contract: null, freeSince: '2026-01-10' }, { ego: 16 }), 'kluczowy');
  assert.equal(free.propose(offerAt(free)).type, 'accept');
});
