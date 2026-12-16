// Radość po golu w meczu 2D (cieszynki, ACT.match2d.cieszynki, docs/decyzje-zawodnika.md, dziennik Dec 16, 2026):
// pięć miejsc strzelca, rodzaj radości z sytuacji (zwycięski gol w końcówce wielka, prowadzenie faworyta i pogrom ciche),
// wznowienie nie wcześniej niż dobiegnięcie ostatniego świętującego, wszyscy na własnej połowie przy rozpoczęciu,
// kartka za koszulkę, strażnik wyłącznika (wyłączony: mecz bit w bit jak bez radości). Mecze liczone raz, ok. 2 s na mecz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { teamFromSquad } from '../src/engine/match2d/teams2d.js';
import { playMatch, celebrationKind, celebrationSpots } from '../src/engine/match2d/match.js';
import { PITCH } from '../src/engine/actions/pitch.js';
import { ACT } from '../src/engine/actions/config.js';

const W = generateWorld(7);
const LEGIA = teamFromSquad('Legia', squadOf(W, 'legia'), '4231');
const LECH = teamFromSquad('Lech', squadOf(W, 'lech'), '433');
const SANDECJA = teamFromSquad('Sandecja', squadOf(W, 'sandecja'), '4231');
const GX = PITCH.length; const GW = PITCH.width; const GY = GW / 2;
const CE = ACT.match2d.ce;

/** Mecz z włączoną radością (wyłącznik przywracany). */
function withCel(fn, on = true) {
  const old = ACT.match2d.cieszynki;
  ACT.match2d.cieszynki = on;
  try { return fn(); } finally { ACT.match2d.cieszynki = old; }
}
const REC = [1, 2, 3, 4, 5, 6].map((seed) => withCel(() => playMatch({ home: LEGIA, away: LECH, seed })));
const FAV = [1, 2, 3, 4, 5, 6].map((seed) => withCel(() => playMatch({ home: LEGIA, away: SANDECJA, seed, record: false })));
const ALLC = [...REC, ...FAV].flatMap((r) => r.celebrations);
const FULL = new Set(['wielka', 'pierwsza', 'pelna']);
/** Indeks pierwszej klatki zapisu o czasie co najmniej tm. */
function frameAt(r, tm) {
  const { nf, nFrames } = r.meta;
  let lo = 0; let hi = nFrames - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (r.rec[mid * nf] < tm - 1e-3) lo = mid + 1; else hi = mid; }
  return lo;
}

test('radość po golu: pięć miejsc strzelca (dwa narożniki, trzy pod trybuną przy linii końcowej obok bramki)', () => {
  for (const sN of [1, -1]) {
    const S = celebrationSpots(sN, CE);
    assert.equal(S.length, 5);
    assert.equal(CE.spotW.length, 5);
    assert.ok(Math.abs(CE.spotW.reduce((u, x) => u + x, 0) - 1) < 1e-9, 'wagi miejsc sumują się do 1');
    // Narożniki: przy chorągiewkach atakowanej bramki, pierwszy po stronie strzelca.
    for (const i of [0, 1]) { assert.ok(S[i][0] > GX - 2 && S[i][0] < GX); assert.ok(S[i][1] < 2 || S[i][1] > GW - 2); }
    assert.equal(Math.sign(S[0][1] - GY), sN);
    assert.equal(Math.sign(S[1][1] - GY), -sN);
    // Trzy miejsca tuż przed linią końcową, obok bramki (poza światłem bramki, w obrębie pola karnego).
    for (const i of [2, 3, 4]) {
      assert.ok(S[i][0] > GX - 2 && S[i][0] < GX);
      const off = Math.abs(S[i][1] - GY);
      assert.ok(off > PITCH.goalWidth / 2 && off < 20.16, `miejsce ${i} ${off} m od środka bramki`);
    }
    assert.equal(new Set(S.map((s) => s.join(','))).size, 5, 'miejsca różne');
  }
  // W meczu: strzelec przy wielkiej, pierwszej i pełnej radości biegnie do jednego z pięciu miejsc i do niego dobiega.
  let n = 0; const seen = new Set();
  for (const r of REC) {
    const { nf, ids } = r.meta;
    for (const c of r.celebrations) {
      if (!FULL.has(c.kind) || c.own) continue;
      n++;
      const fx = (x) => (c.side === 0 ? x : GX - x); const fy = (y) => (c.side === 0 ? y : GW - y);
      const cand = [1, -1].map((sN) => celebrationSpots(sN, CE)[c.spot]).map(([x, y]) => [fx(x), fy(y)]);
      assert.ok(cand.some(([x, y]) => Math.hypot(x - c.to[0], y - c.to[1]) < 0.05), `cel ${JSON.stringify(c)} poza pięcioma miejscami`);
      seen.add(c.spot);
      const j = ids.indexOf(c.scorer); const f = frameAt(r, c.t + c.lastAt);
      const d = Math.hypot(r.rec[f * nf + 4 + j * 4] - c.to[0], r.rec[f * nf + 5 + j * 4] - c.to[1]);
      assert.ok(d <= CE.arriveR + 0.5, `strzelec ${d.toFixed(1)} m od celu (${JSON.stringify(c)})`);
    }
  }
  assert.ok(n >= 6, `za mało pełnych radości: ${n}`);
  assert.ok(seen.size >= 2, `tylko jedno miejsce: ${[...seen]}`);
});

test('radość po golu: siła z sytuacji (zwycięski gol w końcówce wielka, prowadzenie faworyta i pogrom ciche)', () => {
  const k = (s) => celebrationKind({ own: false, diff: 1, minute: 30, goals: 1, first: false, fav: false, derby: false, ...s }, CE);
  assert.equal(k({ diff: 1, minute: 88 }), 'wielka'); // zwycięski gol w końcówce
  assert.equal(k({ diff: 0, minute: 80 }), 'wielka'); // wyrównanie w końcówce
  assert.equal(k({ diff: 1, minute: 50 }), 'pelna');
  assert.equal(k({ diff: 1, minute: 20, first: true }), 'pierwsza'); // pierwszy gol meczu: cała drużyna
  assert.equal(k({ diff: 1, minute: 20, first: true, fav: true }), 'pierwsza');
  assert.equal(k({ diff: 1, minute: 65, first: true }), 'wielka'); // pierwszy gol późno
  assert.equal(k({ diff: 2, minute: 50, fav: true }), 'cicha'); // wielki faworyt prowadzi 2:0
  assert.equal(k({ diff: 2, minute: 50 }), 'pelna');
  assert.equal(k({ diff: 4, minute: 70 }), 'cicha'); // pogrom
  assert.equal(k({ diff: 4, minute: 70, goals: 3 }), 'wielka'); // hat-trick mimo pogromu
  assert.equal(k({ diff: 0, minute: 30, derby: true }), 'wielka'); // derby: wyrównanie w każdej minucie
  assert.equal(k({ diff: -1, minute: 70 }), 'pospiech'); // dalej przegrywają w końcówce: piłka z siatki na środek
  assert.equal(k({ diff: -2, minute: 80 }), 'pospiech');
  assert.equal(k({ diff: -2, minute: 89 }), 'brak');
  assert.equal(k({ diff: -3, minute: 20 }), 'brak'); // gol honorowy
  assert.equal(k({ diff: -1, minute: 30 }), 'pelna');
  assert.equal(k({ own: true, diff: 1, minute: 88 }), 'pelna'); // gol samobójczy o stopień niżej
  assert.equal(k({ own: true, diff: 3, minute: 50 }), 'brak');
  // W meczu rodzaj zgadza się z sytuacją zapisaną przy golu, a wielki faworyt (Legia z Sandecją) prowadzący 2+ bramkami
  // nie świętuje pełną radością (chyba że hat-trick).
  for (const c of ALLC) assert.equal(c.kind, celebrationKind(c, CE), JSON.stringify(c));
  const favC = FAV.flatMap((r) => r.celebrations).filter((c) => c.side === 0);
  assert.ok(favC.every((c) => c.fav), 'Legia to wielki faworyt z Sandecją');
  const quiet = favC.filter((c) => c.diff >= CE.favLead && c.goals !== 3);
  assert.ok(quiet.length >= 3, `za mało goli faworyta przy prowadzeniu: ${quiet.length}`);
  for (const c of quiet) assert.equal(c.kind, 'cicha', JSON.stringify(c));
  assert.ok(REC.flatMap((r) => r.celebrations).every((c) => !c.fav), 'Legia - Lech bez wielkiego faworyta');
});

test('radość po golu: wznowienie nie wcześniej niż dobiegnięcie ostatniego świętującego, wszyscy na własnej połowie', () => {
  let n = 0;
  for (const c of ALLC) {
    if (c.kickT === null) continue; // koniec połowy po radości, bez rozpoczęcia
    n++;
    assert.ok(c.lastAt !== null && c.kickT >= c.lastAt, `wznowienie przed dobiegnięciem: ${JSON.stringify(c)}`);
    assert.ok(c.kickT >= c.celT && c.kickT >= CE.varMin - 1e-9, JSON.stringify(c));
  }
  assert.ok(n >= 20, `za mało wznowień: ${n}`);
  // Zapis klatek: w chwili wznowienia każdy zawodnik na własnej połowie (przepis 8).
  for (const r of REC) {
    const { nf, ids } = r.meta;
    for (const c of r.celebrations) {
      if (c.kickT === null) continue;
      const f = frameAt(r, c.t + c.kickT);
      for (let j = 0; j < ids.length; j++) {
        if (r.teams[j < 11 ? 0 : 1].players[j % 11].off) continue;
        const x = r.rec[f * nf + 4 + j * 4];
        const left = j < 11; // w symulacji gospodarze zawsze bronią lewej bramki (odbicie tylko w podglądzie)
        assert.ok(left ? x <= GX / 2 + 0.5 : x >= GX / 2 - 0.5, `${ids[j]} poza swoją połową przy rozpoczęciu (${x.toFixed(1)} m, ${JSON.stringify(c)})`);
      }
    }
  }
  // Średni czas od gola do rozpoczęcia w paśmie 15-45 s [SZAC], pośpiech krócej niż wielka radość.
  const kt = ALLC.filter((c) => c.kickT !== null);
  const avg = kt.reduce((u, c) => u + c.kickT, 0) / kt.length;
  assert.ok(avg >= 15 && avg <= 45, `średnio ${avg.toFixed(1)} s od gola do rozpoczęcia`);
  const half1 = [...REC, ...FAV].flatMap((r) => r.events.filter((e) => e[1] === 'przerwa').map((e) => [r, e[0]]));
  for (const [r, tb] of half1) for (const c of r.celebrations) assert.ok(!(tb > c.t && tb < c.t + c.celT), 'przerwa w trakcie radości');
});

test('radość po golu: zdjęcie koszulki to żółta kartka strzelca (pewna szansa w próbie)', () => {
  const old = CE.shirt;
  CE.shirt = { wielka: 1, pierwsza: 1, pelna: 1 };
  let r;
  try { r = withCel(() => playMatch({ home: LEGIA, away: LECH, seed: 1, record: false })); } finally { CE.shirt = old; }
  const shirts = r.celebrations.filter((c) => c.shirt);
  const ev = r.events.filter((e) => e[1] === 'zolta' && e[2].includes('zdjęcie koszulki'));
  assert.ok(shirts.length >= 1, 'brak kartki za koszulkę');
  assert.equal(ev.length, shirts.length);
  for (const c of shirts) assert.ok(FULL.has(c.kind) && !c.own, `kartka za koszulkę bez pełnej radości: ${JSON.stringify(c)}`);
  assert.ok(r.celebrations.filter((c) => !FULL.has(c.kind) || c.own).every((c) => !c.shirt));
});

test('radość po golu: wyłącznik wyłączony daje mecz bit w bit bez radości (liczby ce bez wpływu)', () => {
  const dig = (r) => {
    const h = crypto.createHash('sha1');
    h.update(JSON.stringify([r.score, r.stats, r.events, r.cards ?? null, r.shots, r.passes]));
    h.update(Buffer.from(r.rec.buffer, r.rec.byteOffset, r.rec.byteLength));
    return h.digest('hex');
  };
  const a = withCel(() => playMatch({ home: LEGIA, away: LECH, seed: 2 }), false);
  assert.equal(a.celebrations, undefined);
  assert.ok(!a.events.some((e) => e[1] === 'radosc'));
  const saved = JSON.stringify(CE);
  try {
    Object.assign(CE, { varMin: 999, maxT: 1, hug: {}, ready: {}, spotW: [1, 0, 0, 0, 0], vOpp: 0.01, vBack: [0.01, 0.01, 0.01] });
    const b = withCel(() => playMatch({ home: LEGIA, away: LECH, seed: 2 }), false);
    assert.equal(dig(b), dig(a));
  } finally { Object.assign(CE, JSON.parse(saved)); }
  // Bez przepływu decyzji radości nie ma nawet przy włączonym wyłączniku.
  const oldF = ACT.match2d.flow; ACT.match2d.flow = false;
  try {
    const c = withCel(() => playMatch({ home: LEGIA, away: LECH, seed: 2, record: false }));
    assert.equal(c.celebrations, undefined);
  } finally { ACT.match2d.flow = oldF; }
  // Włączony: radość jest w relacji meczu.
  assert.ok(REC.some((r) => r.events.some((e) => e[1] === 'radosc')));
});
