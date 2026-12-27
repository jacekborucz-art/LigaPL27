// Kalibracja sponsorów (docs/sponsoring.md): node tools/sponsorzy-kalibracja.mjs [liczba rozmów na próbę, domyślnie 20000]
// 1. Rozmowy z trzema firmami: ile wartości miejsca (V = 1) uzyskuje dyrektor z Negocjacjami 1-20 i gracz prostymi
//    strategiami.
// 1b. Wielkość firm: kto stara się o umowę danej wartości, jaki ma limit i ile z tego mają dyrektor i gracz.
// 1c. Przedłużenie umowy: szansa propozycji, kwota i odejścia firmy przy różnym zadowoleniu. Cel dla dyrektora: ok. 1,00 (RENEW.K).
// 2. Prawdziwe kluby na starcie gry: średnia kwota umów z rozmów wobec wartości miejsca, z atrybutem dyrektora klubu,
//    rodzajem umowy według celu i długością. Cel: razem 1,00 (SPONSOR.K).
// 3. Bandy: średni przychód w sezonie wobec wartości miejsca, bez inwestycji i po podniesieniu stadionu.
import { Rng } from '../src/core/rng.js';
import { SPONSOR, makeBids, askRenewal, directorRenewal, renewChance, askMore, directorTalks, activeBids, sizeFit, sizeFactor, boardFill, boardSpots, sellChance } from '../src/career/sponsorTalks.js';
import { SP, ensureSponsors, makeOffer, signOffer, aiVariant, FIRMS as GAME_FIRMS, firmSize } from '../src/career/sponsors.js';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { clubById } from '../src/data/clubs_pl.js';
import { clubNegotiation } from '../src/career/clubNegotiation.js';
import { stadiumMul } from '../src/career/infrastructure.js';

const N = Number(process.argv[2] ?? 20000);
const FIRMS = [['a', ''], ['b', ''], ['c', '']];
const pc = (x) => `${(x * 100).toFixed(1)} %`;
function trial(fn) {
  let s = 0; let s2 = 0; let empty = 0;
  for (let i = 0; i < N; i++) {
    const rng = new Rng(`kal:${i}`); const bids = makeBids(rng, 1e6, FIRMS, [2, 5]);
    const v = (fn(bids, rng) ?? 0) / 1e6;
    if (!v) empty += 1;
    s += v; s2 += v * v;
  }
  const m = s / N;
  return `${m.toFixed(3)} (odch. ${Math.sqrt(s2 / N - m * m).toFixed(3)}, bez umowy ${pc(empty / N)})`;
}
const best = (bids) => Math.max(0, ...activeBids({ bids }).map((b) => b.price));
const push = (b, step, stop = true) => { while (b.talks > 0 && !b.out && !(stop && b.said === 'counter')) askMore(b, step); };

console.log('1. Rozmowy z trzema firmami, uzyskana część wartości miejsca');
for (const neg of [1, 5, 8, 10, 12, 15, 20]) console.log(`  dyrektor, Negocjacje ${neg}: ${trial((b, r) => directorTalks(b, neg, r)?.price)}`);
console.log(`  gracz podpisuje od razu najwyższą pierwszą ofertę: ${trial(best)}`);
console.log(`  gracz, +3 % u każdej firmy do pierwszej kontry: ${trial((bids) => { bids.forEach((b) => push(b, 0.03)); return best(bids); })}`);
console.log(`  gracz, +3 % u każdej, ale lidera na końcu nie rusza: ${trial((bids) => { const s = [...bids].sort((a, b) => a.price - b.price); s.forEach((b, i) => { if (i < 2 || s.some((x) => x !== b && !x.out && x.price >= b.price * 0.98)) push(b, 0.03); }); return best(bids); })}`);
console.log(`  gracz, raz +6 %, potem +3 % do kontry: ${trial((bids) => { bids.forEach((b) => { askMore(b, 0.06); push(b, 0.03); }); return best(bids); })}`);
console.log(`  gracz, zawsze +10 %: ${trial((bids) => { bids.forEach((b) => push(b, 0.1, false)); return best(bids); })}`);
console.log(`  górna granica (najwyższy limit): ${trial((bids) => Math.max(...bids.map((b) => b.max)))}`);

console.log('1b. Wielkość firm: udział w ofertach i limit wobec średniej (bez losu), potem uzyskana część wartości');
const sized = Object.values(GAME_FIRMS).flat().map((n) => [n, firmSize(n)]);
const counts = {}; for (const [, z] of sized) counts[z] = (counts[z] ?? 0) + 1;
for (const V of [30000, 200000, 700000, 2500000, 7000000]) {
  const w = Object.fromEntries(Object.keys(counts).map((k) => [k, counts[k] * sizeFit(k, V)])); const sum = Object.values(w).reduce((a, b) => a + b, 0);
  const pick = (rng, used) => { for (;;) { let r = rng.next() * sum; for (const [n, z] of sized) { r -= sizeFit(z, V); if (r < 0) { if (used.has(n)) break; used.add(n); return [n, '', z, sizeFactor(z, V, counts)]; } } } };
  const run = (fn) => { let s = 0; for (let i = 0; i < N; i++) { const rng = new Rng(`wielkosc:${i}`); const used = new Set(); const bids = makeBids(rng, 1e6, [pick(rng, used), pick(rng, used), pick(rng, used)], [2, 5]); s += fn(bids, rng) ?? 0; } return (s / N / 1e6).toFixed(3); };
  console.log(`  ${V / 1000} tys. zł: ${Object.keys(w).map((k) => `${SPONSOR.SIZES[k].label} ${pc(w[k] / sum)} x${sizeFactor(k, V, counts).toFixed(2)}`).join(', ')}; dyrektor 10: ${run((b, r) => directorTalks(b, 10, r)?.price)}, gracz +3 % do kontry: ${run((bids) => { bids.forEach((b) => push(b, 0.03)); return best(bids); })}`);
}

console.log('1c. Przedłużenie: szansa propozycji; uzyskana część wartości i odejścia firmy (bez umowy)');
const renew = (sat, fn) => {
  let s = 0; let left = 0;
  for (let i = 0; i < N; i++) { const rng = new Rng(`przedluzenie:${i}`); const [b] = makeBids(rng, 1e6, [['a', '']], [2, 5], true); fn(b, rng, sat); if (b.out) left += 1; else s += b.price / 1e6; }
  return `${(s / (N - left)).toFixed(3)} i ${pc(left / N)}`;
};
const asks = (step) => (b, rng, sat) => { while (b.talks > 0 && !b.out) askRenewal(b, step, sat, rng); };
for (const sat of [15, 30, 50, 70, 90]) {
  console.log(`  zadowolenie ${sat}: propozycja ${pc(renewChance(sat))}; dyrektor 10: ${renew(sat, (b, rng) => directorRenewal(b, 10, sat, rng, () => rng))}; bez żądań: ${renew(sat, () => {})}; gracz 3 x +3 %: ${renew(sat, asks(0.03))}; 3 x +6 %: ${renew(sat, asks(0.06))}; 3 x +10 %: ${renew(sat, asks(0.1))}`);
}

const g = { seed: 5, clubId: 'widzew', date: '2026-07-01', season: '2026/27', inbox: [] };
g.world = generateWorld(5); g.season = createSeason(5, { playerClub: 'widzew' }); g.fixtures = g.season.fixtures;
g.tactics = createTactics(squadOf(g.world, 'widzew'), { benchSize: 12 }); ensureCareer(g); ensureSponsors(g);
const acc = {};
for (const [id, S] of Object.entries(g.sponsors.clubs)) {
  const club = clubById(id); const v = aiVariant(club);
  if (!(g.finance.clubs[id].plan.sponsor > 0)) continue;
  for (const slot of ['main', 'sleeve', 'kit', 'extra']) {
    for (let i = 0; i < 40; i++) {
      const keep = [...S.contracts];
      const o = makeOffer(g, id, slot, g.date, 'Test.', new Rng(`kal:${id}:${slot}:${i}`));
      if (!o.bids) continue;
      const V = o.value * SP.VARIANTS[v].base; // wartość z losem udziału partnera dodatkowego
      S.offers.push(o); const c = signOffer(g, id, o.id, v, g.date, 'zarząd'); S.contracts = keep;
      if (c && V > 20000) for (const k of [`liga ${club.tier}`, `rodzaj ${v}`, `miejsce ${slot}`, 'razem']) { const a = (acc[k] ??= [0, 0, 0]); a[0] += c.annual / V; a[1] += 1; a[2] += clubNegotiation(g, id); }
    }
  }
}
console.log('2. Kluby na starcie gry: kwota umowy wobec wartości miejsca (Negocjacje średnio)');
for (const k of Object.keys(acc).sort()) console.log(`  ${k}: ${(acc[k][0] / acc[k][1]).toFixed(3)} (${(acc[k][2] / acc[k][1]).toFixed(1)}), umów ${acc[k][1]}`);

console.log(`3. Bandy: średnie zapełnienie ${pc(boardFill())}`);
function boards(L0, L, years = 4000) {
  const rng = new Rng(`bandy:${L0}:${L}`); const n0 = boardSpots(L0); const n = boardSpots(L); const p = sellChance(n, n0);
  let k = Math.round(n0 * boardFill()); let inc = 0; const first = []; const rate = stadiumMul(L) / stadiumMul(L0) / (boardFill() * n0);
  for (let y = 0; y < years; y++) {
    let kept = 0; for (let i = 0; i < k; i++) if (rng.chance(SPONSOR.BOARDS.renew)) kept += 1;
    k = kept; let s = 0;
    for (let m = 0; m < 12; m++) { if (m > 0 && m < 11) for (let i = k, e = n; i < e; i++) if (rng.chance(p)) k += 1; s += k; }
    inc += (s / 12) * rate; first.push(s / 12 / n);
  }
  return `${n} miejsc, zapełnienie ${pc(first.reduce((a, b) => a + b, 0) / years)}, przychód x${(inc / years).toFixed(3)}`;
}
for (const [a, b] of [[2, 2], [4, 4], [6, 6], [7, 7], [4, 5], [6, 7], [7, 8], [8, 9]]) console.log(`  stadion ${a} -> ${b}: ${boards(a, b)}`);
