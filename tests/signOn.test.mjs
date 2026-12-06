// Premia za podpis jako osobny warunek (src/career/negotiation.js SIGN_MIN, signOnMin; Nov 25, 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rng } from '../src/core/rng.js';
import { TRAITS } from '../src/career/personality.js';
import { openNegotiation, aiNegotiate, signOnMin, SIGN_MIN } from '../src/career/negotiation.js';

const radomiak = { id: 'radomiak', name: 'Radomiak Radom', prestige: 5, tier: 1, L: 11.3 };
const drugaLiga = { id: 'olimpia-elblag', name: 'Klub 2 Ligi', prestige: 2, tier: 3, L: 8.5 };
const czwarta = { id: 'klub-iv', name: 'Klub IV ligi', prestige: 1, tier: 5, L: 6 };
const MID = Object.fromEntries(TRAITS.map((k) => [k, 10]));

function pl(id, extra = {}, traits = {}, agent = 'brak') {
  return {
    id, name: 'Jan Kowal', age: 26, ovr: 12, pos: 'ŚP', rep: 42, persona: 'Spokojny',
    hidden: { POT: 12.3, PRF: 10, TMP: 10 }, contract: { wage: 9000, until: '2027-06-30' }, morale: 12,
    traits: { ...MID, ...traits }, agent, ...extra,
  };
}
const renew = (player, club = radomiak) => openNegotiation({ kind: 'renew', player, club, date: '2026-11-10', rng: new Rng('podpis'), ctx: {} });
const minOf = (p, opts = {}) => signOnMin({ player: p, club: opts.club ?? radomiak, kind: opts.kind ?? 'renew', fromClub: opts.from ?? null, traits: p.traits, agent: p.agent, mindset: opts.mindset ?? 'kariera', target: 10000, rival: opts.rival ?? null, date: '2026-11-10' });

test('Kto wymaga premii za podpis: agent, chciwy, gwiazda, młody talent chciwy; młody bez talentu nie', () => {
  assert.ok(minOf(pl('agent', {}, {}, 'rekin')) >= 10 * 10000 * 0.99, 'z agentem w Ekstraklasie: mocny powód, 10 tygodni');
  assert.ok(minOf(pl('chciwy', {}, { greed: 16 })) > 0);
  assert.ok(minOf(pl('gwiazda', { rep: 60 })) > 0);
  const talent = pl('talent', { age: 19, ovr: 9, hidden: { POT: 15, PRF: 10, TMP: 10 } }, { greed: 15 });
  assert.ok(minOf(talent) > 0, 'młody utalentowany i chciwy żąda premii');
  const kid = pl('mlody', { age: 19, ovr: 9, hidden: { POT: 10, PRF: 10, TMP: 10 } });
  assert.equal(minOf(kid), 0, 'młody bez talentu i bez chciwości: zgoda na 0');
  assert.equal(minOf(pl('agent4', {}, {}, 'rekin'), { club: czwarta }), 0, 'IV liga: bez wymogu');
  assert.ok(minOf(pl('agent2', {}, {}, 'rekin'), { club: drugaLiga }) < minOf(pl('agent1', {}, {}, 'rekin')), 'niższa liga: mniej');
  const loyal = minOf(pl('lojalny', {}, { loyalty: 16 }, 'rekin'));
  assert.ok(loyal > 0 && loyal < minOf(pl('agent3', {}, {}, 'rekin')), 'lojalny: połowa');
});

test('Przedłużenie z 0 za podpis u wymagającego: kontroferta z premią, spadek nastroju, po dwóch razach zerwanie', () => {
  const p = pl('wymaga', {}, { greed: 16 }, 'rekin');
  const r = renew(p);
  assert.ok(r.ok);
  const s = r.session; const need = s.d.hidden.signMin;
  assert.ok(need > 0);
  const big = { wage: Math.round(s.d.hidden.target * 1.15 / 100) * 100, years: 3, role: 'podstawowy', agentFee: 60000, signOn: 0 };
  const mood0 = s.d.st.mood;
  const a = s.propose(big);
  assert.notEqual(a.type, 'accept', 'bez premii nie przyjmuje mimo dobrej pensji');
  assert.ok(s.d.st.mood < mood0);
  assert.ok((a.counter?.signOn ?? 0) > 0, 'kontroferta zawiera premię za podpis');
  const b = s.propose(big);
  assert.equal(s.status, 'failed', 'po drugiej ofercie bez premii zrywa rozmowy');
  assert.equal(b.type, 'breakoff');
});

test('Przedłużenie: z premią na poziomie minimum zgoda; zawodnik bez wymogu przyjmuje 0', () => {
  const p = pl('wymaga2', {}, { greed: 16 }, 'rekin');
  const s = renew(p).session;
  const ok = s.propose({ wage: Math.round(s.d.hidden.target * 1.2 / 100) * 100, years: 3, role: 'podstawowy', agentFee: Math.round(0.12 * s.d.hidden.target * 52), signOn: s.d.hidden.signMin });
  assert.equal(ok.type, 'accept');
  const q = pl('bezwymogu', { age: 19, ovr: 9, hidden: { POT: 10, PRF: 10, TMP: 10 } });
  const s2 = renew(q).session;
  assert.equal(s2.d.hidden.signMin, 0);
  assert.equal(s2.propose({ wage: Math.round(s2.d.hidden.target * 1.2 / 100) * 100, years: s2.d.prefs.idealYears, role: s2.d.roleExp, signOn: 0 }).type, 'accept');
});

test('Klub AI dokłada premię za podpis, gdy zawodnik jej wymaga', () => {
  const p = pl('ai', { contract: { wage: 9000, until: '2026-12-31' } }, { greed: 16 }, 'rekin');
  const r = aiNegotiate({ kind: 'renew', player: p, club: radomiak, date: '2026-11-10', rng: new Rng('ai-podpis'), budget: { wage: 50000 } });
  if (r.result === 'signed') assert.ok((r.contract.signOn ?? 0) > 0, 'kontrakt AI z premią');
  assert.ok(SIGN_MIN.on);
});

// Dec 6, 2026 (znawca rynku agentów): twardy wymóg tylko gwiazda i rekin; wymóg maleje z dniami bez klubu.
test('Wolny zawodnik nie jest już powodem premii; wymóg maleje z dniami bez klubu', () => {
  const free = (id, days, agent = 'brak', extra = {}) => signOnMin({ player: pl(id, { clubId: null, contract: null, ...extra }, { greed: 16 }, agent), club: radomiak, kind: 'sign', fromClub: null, traits: { ...MID, greed: 16 }, agent, mindset: 'kariera', target: 10000, rival: null, date: '2026-11-10', freeDays: days });
  const d0 = free('w0', 0); const d60 = free('w0', 60); const d100 = free('w0', 100);
  assert.ok(d0 > 0 && d0 < 10 * 10000, 'chciwy wolny: zwykły wymóg (nie 10 tygodni)');
  assert.equal(d60, Math.round(d0 * 0.5 / 1000) * 1000, '30-90 dni: połowa');
  assert.equal(d100, 0, 'po 90 dniach bez klubu: bez wymogu');
  const h0 = free('h0', 0, 'rekin'); const h200 = free('h0', 200, 'rekin');
  assert.ok(h200 > 0 && h200 < h0, 'rekin: wymóg łagodnieje, ale nie znika');
});

test('Miękki wymóg: dobra pensja bez premii przechodzi, rekin dalej blokuje', async () => {
  const { valueOffer } = await import('../src/career/negotiation.js');
  const p = pl('miekki', {}, { greed: 16 }, 'rozsadny');
  const s = renew(p).session;
  assert.ok(s.d.hidden.signMin > 0 && !s.d.hidden.signHard);
  const o = { wage: Math.round(s.d.hidden.target * 1.3 / 100) * 100, years: s.d.prefs.idealYears, role: s.d.roleExp, agentFee: 200000, signOn: 0 };
  const r = s.propose(o);
  assert.notEqual(r.type, 'breakoff');
  const pen = valueOffer({ ...o, bonus: { goal: 0, assist: 0, cleanSheet: 0, app: 0 }, raise: 0, relegationCut: 0, clause: null }, s.d).pen.signOn;
  assert.ok(pen > 0, 'niedobór premii to kara w wycenie');
});

test('Próg obrazy i nastrój agenta z prowizji', async () => {
  const { insultDrop, feeMood } = await import('../src/career/negotiation.js');
  assert.equal(insultDrop(0, 26), 0);
  assert.ok(Math.abs(insultDrop(6 * 30.44, 26) - 0.10) < 0.005, '6 miesięcy: 10 pp');
  assert.ok(insultDrop(6 * 30.44, 35) > insultDrop(6 * 30.44, 20), 'starszy bardziej elastyczny');
  assert.ok(insultDrop(5000, 36) <= 0.14);
  const d = (agentType) => ({ agentType, hidden: { target: 10000 } });
  const exp = (t) => ({ rekin: 0.12, rozsadny: 0.07, rodzinny: 0.04 }[t] * 10000 * 52);
  assert.equal(feeMood(exp('rozsadny'), d('rozsadny')), 0);
  assert.ok(Math.abs(feeMood(exp('rozsadny') * 0.5, d('rozsadny')) + 11) < 0.01, 'po ostrzeżeniu: 50 % to -11');
  assert.ok(Math.abs(feeMood(exp('rozsadny') * 0.5, d('rozsadny'), false) + 5) < 0.01, 'ostrzeżenie: 50 % to -5');
  assert.ok(Math.abs(feeMood(0, d('rekin')) + 42) < 0.01, 'rekin x1,5');
  assert.ok(feeMood(exp('rozsadny') * 2, d('rozsadny')) === 6, 'hojnie: najwyżej +6');
  assert.equal(feeMood(0, d('brak')), 0, 'bez agenta bez wpływu');
});

test('QA Dec 6, 2026: bez prowizji agent nie przyjmuje warunków; stary zapis bez signHard; żądanie premii nieujemne', async () => {
  const { NegotiationSession } = await import('../src/career/negotiation.js');
  const p = pl('prowizja', {}, {}, 'rozsadny');
  const s = renew(p).session;
  const o = { wage: Math.round(s.d.hidden.target * 1.4 / 100) * 100, years: s.d.prefs.idealYears, role: s.d.roleExp, agentFee: 0, signOn: s.d.hidden.signMin };
  const r = s.propose(o);
  assert.equal(r.type, 'demand', 'warunki dobre, ale agent żąda prowizji');
  assert.ok(r.counter.agentFee > 0);
  assert.equal(s.propose(r.counter).type, 'accept', 'z prowizją zgoda');
  // stary zapis: brak signHard -> rekin twardy
  const s2 = renew(pl('stary', {}, {}, 'rekin')).session;
  const j = JSON.parse(JSON.stringify(s2.toJSON ? s2.toJSON() : s2));
  if (j.hidden) { delete j.hidden.signHard; assert.equal(NegotiationSession.fromJSON(j).d.hidden.signHard, true); }
});

test('Eksperci Dec 6, 2026: niska prowizja w 1. rundzie to ostrzeżenie, upór kończy się zerwaniem (bez pętli)', () => {
  const s = renew(pl('upor', {}, {}, 'rozsadny')).session;
  const o = { wage: Math.round(s.d.hidden.target * 1.05 / 100) * 100, years: s.d.prefs.idealYears, role: s.d.roleExp, agentFee: 0, signOn: s.d.hidden.signMin };
  const mood0 = s.d.st.mood;
  const r1 = s.propose(o);
  assert.notEqual(r1.type, 'ultimatum', 'pierwsza runda: bez ultimatum');
  assert.ok(mood0 - s.d.st.mood <= 13, 'ostrzeżenie: najwyżej ok. -12');
  let k = 1;
  while (s.status === 'open' && k < 15) { s.propose(o); k++; }
  assert.equal(s.status, 'failed', 'uparte 0 zł prowizji kończy rozmowy');
  assert.ok(k <= s.d.hidden.maxRounds + 1, `bez pętli (${k} rund)`);
});
