// Decyzje 2D (właściciel Dec 22, 2026; wyłącznik ACT.match2d.decyzje, liczby ACT.match2d.dc): trzy zachowania na 100
// ziarnach (Legia 4-2-3-1 - Lech 4-3-3, świat 7) z diagnozy meczu (ctx.diag: wznowienia, posiadania, wybicia):
//   1. aut, rzut od bramki i bramkarz z piłką w rękach: wykonanie kilka sekund po gotowości piłki i wykonawcy (dłużej tylko
//      gra na czas drużyny prowadzącej);
//   2. zawodnik z pola nie stoi z piłką: brak stania ponad 6 s, przyjęcie i stanie co najmniej 2 s rzadko;
//   3. we własnym polu karnym wybicie daleko tylko z rywalem tuż przy sobie albo bez lepszej opcji (pewne podanie, wolna droga).
// Przy wyłączonym przełączniku te same miary pokazują stare zachowanie (kontrola, że test coś mierzy). Mecze w wątkach
// (node:worker_threads), ok. 2-4 min [SZAC].
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { Worker } from 'node:worker_threads';

const SEEDS = 100;
const URLS = {
  world: new URL('../src/world/worldGen.js', import.meta.url).href,
  teams: new URL('../src/engine/match2d/teams2d.js', import.meta.url).href,
  match: new URL('../src/engine/match2d/match.js', import.meta.url).href,
  config: new URL('../src/engine/actions/config.js', import.meta.url).href,
};

// Wątek: jeden mecz na zadanie; zwraca tylko liczniki z diagnozy.
const WORKER = `
const { parentPort, workerData } = require('node:worker_threads');
(async () => {
  const { generateWorld, squadOf } = await import(workerData.world);
  const { teamFromSquad } = await import(workerData.teams);
  const { playMatch } = await import(workerData.match);
  const { ACT } = await import(workerData.config);
  const W = generateWorld(7);
  const H = teamFromSquad('Legia', squadOf(W, 'legia'), '4231');
  const A = teamFromSquad('Lech', squadOf(W, 'lech'), '433');
  const on = ACT.match2d.decyzje; const dc = ACT.match2d.dc;
  parentPort.on('message', ({ i, seed, off }) => {
    try {
      ACT.match2d.decyzje = off ? false : on;
      const diag = {};
      playMatch({ home: H, away: A, seed, record: false, ctx: { diag } });
      ACT.match2d.decyzje = on;
      const o = { restarts: 0, quick: 0, waits: [], holds: 0, still6: 0, still2: 0, box: 0, boxBad: 0 };
      for (const q of diag.restarts) {
        if (q.type !== 'throw' && q.type !== 'goalKick' && q.type !== 'gk') continue;
        o.restarts++; const w = q.kick - q.ready; o.waits.push(Math.round(w * 10) / 10);
        if (w <= dc.ready[q.type] + 0.5) o.quick++;
      }
      for (const h of diag.holds) {
        if (h.gk) continue;
        o.holds++; if (h.still > 6) o.still6++; if (h.still >= 2) o.still2++;
      }
      for (const c of diag.clears) {
        if (c.src !== 'flow' || !(c.ax < 16.5 && Math.abs(c.ay - 34) < 20.16)) continue;
        o.box++;
        let best = 0; for (const x of c.opts) if (x.pOk !== null && x.pOk > best) best = x.pOk;
        // Zapis zaokrąglony do 0,01: margines 0,005 przy progach.
        if (c.nd >= dc.boxClearR + 0.005 && (best >= dc.boxPassOk + 0.005 || c.free >= dc.boxFree + 0.005)) o.boxBad++;
      }
      parentPort.postMessage({ i, out: o });
    } catch (e) {
      parentPort.postMessage({ i, err: String(e && e.stack || e) });
    }
  });
  parentPort.postMessage({ ready: true });
})();
`;

/** Zadania w wątkach (liczba rdzeni - 1); wynik w kolejności zadań. */
function runAll(tasks) {
  const n = Math.max(1, Math.min(tasks.length, os.cpus().length - 1));
  const out = new Array(tasks.length);
  let next = 0; let done = 0;
  return new Promise((resolve, reject) => {
    const ws = [];
    const feed = (w) => { if (next < tasks.length) { const i = next++; w.postMessage({ i, ...tasks[i] }); } };
    for (let k = 0; k < n; k++) {
      const w = new Worker(WORKER, { eval: true, workerData: URLS });
      ws.push(w);
      w.on('error', reject);
      w.on('message', (m) => {
        if (m.ready) { feed(w); return; }
        if (m.err) { ws.forEach((x) => x.terminate()); reject(new Error(m.err)); return; }
        out[m.i] = m.out; done++;
        if (done === tasks.length) { ws.forEach((x) => x.terminate()); resolve(out); } else feed(w);
      });
    }
  });
}

const sum = (res, k) => res.reduce((s, r) => s + r[k], 0);
const median = (v) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
let ON = null;
const onRuns = () => (ON ??= runAll(Array.from({ length: SEEDS }, (_, i) => ({ seed: i + 1, off: false }))));

test('mecz 2D, 100 ziaren: aut, od bramki i bramkarz z rąk wykonane kilka sekund po gotowości', async () => {
  const res = await onRuns();
  const n = sum(res, 'restarts'); const q = sum(res, 'quick'); const w = res.flatMap((r) => r.waits);
  assert.ok(n >= 50 * SEEDS, `wznowień ${n}`);
  // Dłużej tylko gra na czas drużyny prowadzącej w końcówce (od CD.wasteMin minuty).
  assert.ok(q / n >= 0.85, `w porę ${(100 * q / n).toFixed(1)} % (${q} z ${n})`);
  assert.ok(median(w) <= 6, `mediana od gotowości ${median(w)} s`);
});

test('mecz 2D, 100 ziaren: zawodnik z pola nie stoi z piłką (bez stania ponad 6 s, stanie od 2 s najwyżej 2 % posiadań)', async () => {
  const res = await onRuns();
  const n = sum(res, 'holds');
  assert.equal(sum(res, 'still6'), 0, 'stanie z piłką ponad 6 s');
  assert.ok(sum(res, 'still2') / n <= 0.02, `stanie od 2 s ${(100 * sum(res, 'still2') / n).toFixed(1)} % z ${n}`);
});

test('mecz 2D, 100 ziaren: wybicie z własnego pola karnego tylko pod naciskiem albo bez lepszej opcji', async () => {
  const res = await onRuns();
  const n = sum(res, 'box'); const bad = sum(res, 'boxBad');
  assert.ok(n > 0, 'brak wybić z pola karnego (pomiar nic nie widzi)');
  assert.equal(bad, 0, `wybicia przy lepszej opcji ${bad} z ${n}`);
});

test('mecz 2D, 20 ziaren, przełącznik wyłączony: miary widzą stare zachowanie (kontrola testu)', async () => {
  const res = await runAll(Array.from({ length: 20 }, (_, i) => ({ seed: i + 1, off: true })));
  const n = sum(res, 'restarts'); const hn = sum(res, 'holds');
  assert.ok(sum(res, 'quick') / n < 0.2, 'bez przełącznika wznowienia też szybkie');
  assert.ok(sum(res, 'still2') / hn > 0.05, 'bez przełącznika nikt nie stoi z piłką');
  assert.ok(sum(res, 'boxBad') > 0, 'bez przełącznika brak wybić przy lepszej opcji');
});
