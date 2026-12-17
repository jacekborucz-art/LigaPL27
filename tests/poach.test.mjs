// Odstępne za trenera (decyzja właściciela Dec 4, 2026; docs/kariera-trenera.md rozdz. 13, JOB.poach w src/career/jobMarket.js):
// aplikacja z klubem (zaufanie zarządu raz na aplikację), decyzja w Poczcie z trzema drogami (odstępne, sam rozwiązujesz
// umowę, zostajesz), nowy klub bez pieniędzy wycofuje ofertę, oferta wygasa, kluby AI podbierają trenerów za odstępne,
// wyłącznik (off = zachowanie sprzed zmiany), stary zapis, widok Rynek pracy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason, applyResult, playQuick } from '../src/season/season.js';
import { Rng } from '../src/core/rng.js';
import { processDay, addDays, isUnemployed } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { runDecision } from '../src/core/decisions.js';
import { fireCoach, hireCoach, coachPay } from '../src/career/coachMarket.js';
import { clubById } from '../src/data/clubs_pl.js';
import { CAREER } from '../src/career/coachCareer.js';
import { jobState, applyJob, withdrawApplication, jobMarketDay, enterUnemployment, poachFee, contractMonthsLeft, aiPoachOk, applyTrustCost, JOB } from '../src/career/jobMarket.js';
import { renderJobMarket } from '../src/ui/careerView.js';
import { applySeasonState } from '../src/season/rollover.js';
import '../src/season/dailySystems.js';

const step = (g) => {
  g.date = addDays(g.date, 1); processDay(g);
  for (const f of g.fixtures.filter((x) => x.date === g.date && !x.played && (x.home === g.clubId || x.away === g.clubId))) {
    if (!f.home || !f.away) { f.played = true; f.result = { score: [1, 0] }; continue; }
    const rng = new Rng(`gracz:${f.id}`); applyResult(g, f, playQuick(g, f, rng), rng);
  }
};
let base = null;
/** Widzew (ziarno 7) do 5 października 2026; każdy test dostaje kopię. */
function game() {
  if (!base) {
    applySeasonState({});
    const g = { seed: 7, clubId: 'widzew', date: '2026-07-01', season: '2026/27', inbox: [], manager: { profile: { firstName: 'Jan', lastName: 'Testowy' } } };
    g.world = generateWorld(7);
    g.season = createSeason(7, { playerClub: 'widzew' });
    g.fixtures = g.season.fixtures;
    g.tactics = createTactics(squadOf(g.world, 'widzew'), { benchSize: 12 });
    ensureCareer(g);
    processDay(g);
    while (g.date < '2026-10-05') step(g);
    base = structuredClone(g);
  }
  applySeasonState({});
  const g = structuredClone(base);
  g.manager.rep = 60;
  return g;
}
/** Wakat w Lechu, aplikacja, dni do oferty (decyzja 'poachOffer'). */
function toOffer(g, target = 'lech') {
  fireCoach(g, target, g.date, { why: 'wyniki' }); g.coaches[target].until = addDays(g.date, 10);
  const r = applyJob(g, target);
  assert.ok(r.ok, r.text);
  for (let i = 0; i < 14; i++) {
    step(g);
    const m = g.inbox.find((x) => x.refs?.kind === 'poachOffer' && !x.resolved);
    if (m) return m;
  }
  assert.fail('brak oferty z odstępnym');
}
const decide = (g, m, a) => { g.inbox = g.inbox.map((x) => (x.id === m.id ? { ...x, resolved: true, chosen: a } : x)); const out = runDecision(g, m, a); g.inbox = [...out, ...g.inbox]; return out; };
const ledger = (g, id) => g.finance.clubs[id].log.filter((x) => x.kind === 'coachFee');

test('Aplikacja z klubem: zaufanie zarządu spada raz na aplikację, wiadomość od zarządu, stan aplikacji', () => {
  const g = game();
  fireCoach(g, 'lech', g.date, { why: 'wyniki' }); g.coaches.lech.until = addDays(g.date, 10);
  const js = jobState(g);
  assert.equal(js.applyEmployed, true);
  assert.ok(js.poach.fee > 0 && js.poach.months >= JOB.poach.feeMin && js.poach.months <= JOB.poach.feeMax);
  const v = js.vacancies.find((x) => x.clubId === 'lech');
  assert.equal(v.trustCost, JOB.poach.applyTrust.same, 'Lech i Widzew w Ekstraklasie: -3');
  const t0 = g.board.trust;
  const r = applyJob(g, 'lech');
  assert.ok(r.ok && /zaufanie -3/.test(r.text), r.text);
  assert.equal(g.board.trust, t0 - 3);
  assert.ok(g.inbox.some((m) => m.from === 'Zarząd' && /aplikacji/.test(m.subject)));
  assert.equal(applyJob(g, 'lech').ok, false, 'ta sama aplikacja drugi raz nie przechodzi');
  assert.equal(g.board.trust, t0 - 3, 'zaufanie spada tylko raz na aplikację');
  assert.equal(jobState(g).apps[0].state, 'czeka');
  // Liga wyżej -2, liga niżej -4
  assert.equal(applyTrustCost(g, 'korona'), JOB.poach.applyTrust.same);
  const lower = Object.keys(g.world.clubs).find((id) => clubById(id)?.tier === 2 && !clubById(id).parent);
  assert.equal(applyTrustCost(g, lower), JOB.poach.applyTrust.down);
});

test('Odstępne: nowy klub płaci, obecny dostaje (finanse obu), gracz przechodzi, dawny klub ma trenera, decyzje zamknięte', () => {
  const g = game();
  const m = toOffer(g);
  assert.deepEqual(m.actions.map((a) => a.id), ['fee', 'break', 'stay']);
  assert.ok(/odstępne/.test(m.body) && !m.body.includes('—'));
  assert.equal(jobState(g).apps.find((a) => a.clubId === 'lech').state, 'oferta');
  // Decyzja dawnego klubu w poczcie
  g.inbox.unshift({ id: 'qa-dec', key: 'qa-dec', date: g.date, category: 'staff', from: 'Sztab', subject: 'Decyzja klubu', body: '', priority: 'important', actions: [{ id: 'a', label: 'Tak' }], read: false, resolved: false, refs: { kind: 'staffRenew' } });
  const fee = m.refs.fee;
  const rep0 = g.manager.rep;
  const out = decide(g, m, 'fee');
  assert.equal(g.clubId, 'lech');
  assert.equal(isUnemployed(g), false);
  assert.equal(g.coaches.lech, undefined, 'gracz jest trenerem Lecha');
  assert.ok(g.coaches.widzew?.caretaker && g.coaches.widzew.until > g.date, 'Widzew: trener tymczasowy, wakat (MARKET.vacancy)');
  assert.deepEqual(ledger(g, 'lech').map((x) => [x.dir, x.amount]), [['out', fee]]);
  assert.deepEqual(ledger(g, 'widzew').map((x) => [x.dir, x.amount]), [['in', fee]]);
  assert.equal(g.manager.rep, rep0, 'odstępne bez kary reputacji');
  assert.ok(g.inbox.find((x) => x.id === 'qa-dec').resolved, 'decyzja dawnego klubu zamknięta');
  assert.ok(out.some((x) => /Witamy/.test(x.subject) && /odstępne/.test(x.body)));
  assert.ok(g.manager.job.refused.widzew > g.date, 'po odstępnym rok bez powrotu do dawnego klubu (decyzja Dec 5, 2026)');
  assert.equal(g.manager.career.stints.at(-2).why, 'oferta');
});

test('Sam rozwiązujesz umowę: reputacja jak przy rezygnacji, rok bez powrotu, bez pieniędzy i bez kary finansowej', () => {
  const g = game();
  const m = toOffer(g);
  const rep0 = g.manager.rep;
  const bal = g.finance.clubs.widzew.balance;
  decide(g, m, 'break');
  assert.equal(g.clubId, 'lech');
  const exp = CAREER.pen.resign * (0.6 + rep0 / 100);
  assert.ok(Math.abs(rep0 - g.manager.rep - exp) < 0.6, `reputacja ${rep0} -> ${g.manager.rep}`);
  assert.equal(g.manager.job.refused.widzew, addDays(g.date, JOB.ownClubCooldown));
  assert.equal(ledger(g, 'lech').length + ledger(g, 'widzew').length, 0, 'bez odstępnego');
  assert.ok(g.finance.clubs.widzew.balance <= bal, 'Widzew nic nie dostaje');
  assert.ok(g.manager.career.scars.some((s) => /Rezygnacja/.test(s.text)));
  assert.equal(g.manager.career.stints.at(-2).why, 'rezygnacja');
});

test('Zostajesz: zaufanie spada, klub czeka już tylko dzień, aplikacja zamknięta', () => {
  const g = game();
  const m = toOffer(g);
  const t0 = g.board.trust;
  const out = decide(g, m, 'stay');
  assert.equal(g.clubId, 'widzew');
  assert.equal(g.board.trust, t0 - JOB.poach.stayTrust);
  assert.ok(out.some((x) => /Zostajesz/.test(x.subject)));
  assert.equal(g.manager.job.apps.find((a) => a.clubId === 'lech').state, 'odmowa');
  assert.ok(g.coaches.lech.until <= addDays(g.date, 1), 'Lech wybiera trenera AI');
  step(g); step(g);
  assert.ok(g.coaches.lech && !g.coaches.lech.caretaker);
});

test('Nowy klub bez pieniędzy wycofuje ofertę; oferta bez odpowiedzi wygasa jak droga „zostaję”', () => {
  const g = game();
  const m = toOffer(g);
  g.finance.clubs.lech.balance = Math.round(m.refs.fee * JOB.poach.afford) - 1;
  const t0 = g.board.trust;
  const out = decide(g, m, 'fee');
  assert.equal(g.clubId, 'widzew');
  assert.ok(out.some((x) => /wycofuje ofertę/.test(x.subject)));
  assert.equal(g.board.trust, t0, 'wycofanie bez dodatkowej kary');
  assert.equal(ledger(g, 'lech').length, 0);
  const a = jobState(g).apps.find((x) => x.clubId === 'lech');
  assert.ok(a.noMoney && a.state === 'odmowa');
  assert.ok(renderJobMarket(g).includes('brak pieniędzy na odstępne'));

  const h = game();
  const m2 = toOffer(h);
  const t1 = h.board.trust;
  for (let i = 0; i < JOB.offerDays + 1; i++) step(h);
  assert.equal(h.clubId, 'widzew');
  assert.ok(h.inbox.find((x) => x.id === m2.id).resolved, 'decyzja zamknięta');
  assert.equal(h.board.trust, t1 - JOB.poach.stayTrust, 'zaufanie spada jak przy drodze „zostaję”');
  assert.ok(h.inbox.some((x) => /wygasła/.test(x.body)));
});

test('Zwolnienie z aplikacją w toku: aplikacje zostają, oferta z odstępnym staje się zwykłą ofertą', () => {
  const g = game();
  const m = toOffer(g);
  const out = enterUnemployment(g, g.date, 'zwolnienie');
  assert.ok(isUnemployed(g));
  assert.ok(g.manager.job.apps.some((a) => a.clubId === 'lech' && a.state === 'oferta' && !a.fromClub));
  const offer = out.find((x) => x.refs?.kind === 'jobOffer');
  assert.ok(offer && offer.refs.jobClubs[0] === 'lech');
  g.inbox = [...out, ...g.inbox.map((x) => (x.id === m.id ? { ...x, resolved: true } : x))];
  decide(g, offer, 'lech');
  assert.equal(g.clubId, 'lech');
  assert.equal(ledger(g, 'lech').length, 0, 'bez pracy bez odstępnego');
});

test('Kluby AI: podebranie trenera innego klubu AI tylko za odstępne, z ograniczeniami; wyłącznik off jak dawniej', () => {
  const g = game();
  const date = g.date;
  const src = Object.keys(g.world.clubs).find((id) => clubById(id)?.tier === 2 && !clubById(id).parent && g.coaches[id] && !g.coaches[id].caretaker);
  const p = g.coaches[src];
  p.from = '2025-07-01';
  const fee = poachFee(g, src, p.from, date).fee;
  assert.ok(fee >= JOB.poach.feeMin * coachPay(g, src) - 1000 && fee <= JOB.poach.feeMax * coachPay(g, src) + 1000);
  const busy = g.fixtures.some((f) => !f.played && f.date >= date && f.date <= addDays(date, JOB.poach.ai.noMatchDays) && (f.home === src || f.away === src));
  assert.equal(aiPoachOk(g, 'lech', src, p, date), !busy, 'mecz w najbliższych dniach blokuje');
  const free = g.fixtures.filter((f) => !f.played && (f.home === src || f.away === src)).map((f) => f.date).sort()[0];
  const quiet = addDays(free, -(JOB.poach.ai.noMatchDays + 1)) > date ? addDays(free, -(JOB.poach.ai.noMatchDays + 1)) : null;
  if (quiet) {
    assert.equal(aiPoachOk(g, 'lech', src, p, quiet), true);
    assert.equal(aiPoachOk(g, 'lech', src, { ...p, from: addDays(quiet, -30) }, quiet), false, 'krótki staż blokuje');
    g.finance.clubs.lech.balance = 0;
    assert.equal(aiPoachOk(g, 'lech', src, p, quiet), false, 'klubu nie stać');
  }
  JOB.poach.on = false;
  try { assert.equal(aiPoachOk(g, 'lech', src, { ...p, from: date }, date), true, 'off: bez ograniczeń'); } finally { JOB.poach.on = true; }

  // Pełna ścieżka hireCoach: trenerzy 2 Ligi z wykonanym celem, klub 1 Ligi szuka trenera; szukamy losowania z podebraniem
  const run = (on) => {
    JOB.poach.on = on;
    try {
      for (let k = 0; k < 200; k++) {
        const h = game();
        const day = '2026-10-08';
        for (const [id, c] of Object.entries(h.coaches)) if (clubById(id)?.tier === 3 && !c.caretaker) { c.credit = true; c.from = '2025-07-01'; }
        for (const f of h.fixtures) if (!f.played && f.date >= day && f.date <= addDays(day, 3)) f.date = addDays(day, 20); // bez meczów w pobliżu
        const club = Object.keys(h.world.clubs).filter((id) => clubById(id)?.tier === 2 && !clubById(id).parent)[k % 18];
        h.finance.clubs[club].balance = 5e7;
        fireCoach(h, club, day, { why: 'wyniki' });
        const r = hireCoach(h, club, day, { rng: new Rng(`qa-podebranie:${k}`) });
        // podebranie = zapisane odstępne; samo lastClub z tiera 3 (wolny trener z rynku) to nie podebranie
        if (r?.from && clubById(r.from)?.tier === 3 && h.coaches[r.from]?.caretaker && ledger(h, club).length) return { h, club, from: r.from };
      }
      return null;
    } finally { JOB.poach.on = true; }
  };
  const on = run(true);
  assert.ok(on, 'w 200 losowaniach co najmniej jedno podebranie');
  const paid = ledger(on.h, on.club);
  assert.equal(paid.length, 1);
  assert.equal(paid[0].dir, 'out');
  assert.deepEqual(ledger(on.h, on.from).map((x) => [x.dir, x.amount]), [['in', paid[0].amount]]);
  const off = run(false);
  if (off) assert.equal(ledger(off.h, off.club).length, 0, 'off: podebranie bez odstępnego');
});

test('Wyłącznik off: z klubem bez aplikacji (jak przed zmianą), widok z dawnym przyciskiem', () => {
  const g = game();
  fireCoach(g, 'lech', g.date, { why: 'wyniki' }); g.coaches.lech.until = addDays(g.date, 10);
  JOB.poach.on = false;
  try {
    const t0 = g.board.trust;
    const r = applyJob(g, 'lech');
    assert.equal(r.ok, false);
    assert.equal(g.board.trust, t0);
    const js = jobState(g);
    assert.equal(js.applyEmployed, false);
    assert.equal(js.poach, undefined);
    assert.equal(js.vacancies.find((v) => v.clubId === 'lech').trustCost, undefined);
    const html = renderJobMarket(g);
    assert.ok(html.includes('Aplikacja po odejściu z klubu') && !html.includes('data-act="job-apply"'));
  } finally { JOB.poach.on = true; }
});

test('Widok Rynek pracy z klubem: Aplikuj, skutki przed kliknięciem, status oferty z odstępnym', () => {
  const g = game();
  fireCoach(g, 'lech', g.date, { why: 'wyniki' }); g.coaches.lech.until = addDays(g.date, 10);
  const html = renderJobMarket(g);
  assert.ok(html.includes('data-act="job-apply" data-id="lech"'));
  assert.ok(!html.includes('Aplikacja po odejściu z klubu'));
  assert.ok(/zaufanie twojego zarządu spadnie o 3 pkt/.test(html));
  assert.ok(/przejście za odstępne/.test(html) && /rok bez powrotu/.test(html));
  assert.ok(!html.includes('—'));
  const m = toOffer(g);
  const after = renderJobMarket(g);
  assert.ok(after.includes('zdecyduj w Poczcie') && after.includes('odstępne'), 'status oferty');
  assert.ok(m.actions.every((a) => !/[A-ZĄĆĘŁŃÓŚŹŻ]{4,}/.test(a.label)), 'bez etykiet wielkimi literami');
});

test('Stary zapis: stan pracy bez nowych pól, umowa bez daty, kontrakt umowny', () => {
  const g = game();
  delete g.manager.job;
  g.manager.career.stints = g.manager.career.stints.map((s) => ({ ...s, from: undefined }));
  const js = jobState(g);
  assert.equal(js.status, 'employed');
  assert.equal(js.applyEmployed, true);
  assert.ok(js.poach.fee > 0);
  assert.equal(contractMonthsLeft(null, '2026-10-05'), JOB.poach.contractMax / 2);
  assert.ok(Math.abs(contractMonthsLeft('2026-07-01', '2026-10-05') - 20.8) < 0.2, 'zatrudnienie w lipcu 2026: umowa do 30 czerwca 2028');
  assert.ok(contractMonthsLeft('2024-07-01', '2026-10-05') < 12, 'umowa przedłużana co rok');
});

test('Wycofanie aplikacji przy ofercie z odstępnym działa jak „zostaję”; widok kieruje do decyzji w Poczcie', () => {
  const g = game();
  const m = toOffer(g);
  const html = renderJobMarket(g);
  assert.ok(html.includes(`data-act="mail" data-id="${m.id}"`) && html.includes('Decyzja w Poczcie'));
  assert.ok(!html.includes('data-act="job-withdraw" data-id="lech"'), 'przy ofercie bez przycisku wycofania');
  const t0 = g.board.trust;
  const r = withdrawApplication(g, 'lech');
  assert.ok(r.ok && /zaufanie spada o 3/.test(r.text), r.text);
  assert.equal(g.board.trust, t0 - JOB.poach.stayTrust, 'ta sama kara co droga c)');
  assert.ok(g.inbox.find((x) => x.id === m.id).resolved, 'decyzja zamknięta');
  assert.equal(g.manager.job.apps.find((a) => a.clubId === 'lech').state, 'odmowa');
  assert.ok(g.coaches.lech.until <= addDays(g.date, 1), 'Lech wybiera trenera AI');
  for (let i = 0; i < JOB.offerDays + 1; i++) step(g);
  assert.equal(g.inbox.filter((x) => /Zostajesz/.test(x.subject)).length, 1, 'kara tylko raz, bez drugiej przy wygaśnięciu');
});

test('Oferta 29 czerwca, decyzja 2 lipca: rozwiązanie umowy bez kary reputacji, jak obiecał tekst oferty', () => {
  const g = game();
  fireCoach(g, 'lech', g.date, { why: 'wyniki' });
  assert.ok(applyJob(g, 'lech').ok);
  const a = g.manager.job.apps.find((x) => x.clubId === 'lech');
  // Ten sam los co w ofercie z października (ziarno: klub i data aplikacji); rozmowa już była
  Object.assign(a, { state: 'rozmowa', decideOn: '2027-06-29' });
  g.coaches.lech.until = '2027-07-20';
  g.date = '2027-06-29';
  const m = jobMarketDay(g, g.date).find((x) => x.refs?.kind === 'poachOffer');
  assert.ok(m, 'oferta 29 czerwca');
  assert.ok(/po sezonie reputacja bez zmian/.test(m.body), 'tekst: bez kary po sezonie');
  assert.equal(m.refs.inSeason, false);
  g.inbox.unshift(m);
  // Przełom sezonu: nowy rok sezonu, decyzja 2 lipca (bez zapisanego pola byłaby kara za rezygnację w trakcie sezonu)
  g.seasonYear = 2027; g.date = '2027-07-02';
  const rep0 = g.manager.rep;
  decide(g, m, 'break');
  assert.equal(g.clubId, 'lech');
  assert.equal(g.manager.rep, rep0, 'skutek zgodny z tekstem: reputacja bez zmian');
  assert.ok(g.manager.career.scars.some((s) => /po sezonie/.test(s.text)));
});
