// Wskaźniki meczu 2D na 100 ziarnach zamiast losu jednego ziarna (decyzja znawcy, Dec 16, 2026, gałąź wip-wolne-2d).
// Dwa testy z tests/mecz2d.test.mjs sprawdzały wynik kilku ziaren: karne w ziarnach 7 i 9 (przy przepływie), szerokość
// taktyk na ziarnach 1-3. Rzut wolny blisko bramki (freekick.js) zmienił przebieg meczów, więc w tych ziarnach nie ma już
// karnego, a różnica szerokości z przodu spadła do 4,7 m (na 15 ziarnach 6,0 m); karnych na mecz w bloku ligi tyle samo co
// przed zmianą (0,44 i 0,42 wobec 0,45 i 0,41). Tu te same zasady na 100 ziarnach: przepis przy każdym karnym (wszyscy poza
// polem karnym i łukiem), karne w realnym zakresie liczby na mecz [SZAC], i wyraźna różnica szerokości dwóch taktyk
// (średnia ze 100 ziaren, te same progi co w starym teście). Mecze w wątkach (node:worker_threads), ok. 2-3 min [SZAC].
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { PITCH } from '../src/engine/actions/pitch.js';

const SEEDS = 100;
const URLS = {
  world: new URL('../src/world/worldGen.js', import.meta.url).href,
  teams: new URL('../src/engine/match2d/teams2d.js', import.meta.url).href,
  match: new URL('../src/engine/match2d/match.js', import.meta.url).href,
};

// Wątek: mecz Legia - Lech dla jednego zadania; zwraca tylko małe liczby (karne z położeniem zawodników, miary taktyki).
const WORKER = `
const { parentPort, workerData } = require('node:worker_threads');
(async () => {
  const { generateWorld, squadOf } = await import(workerData.world);
  const { teamFromSquad } = await import(workerData.teams);
  const { playMatch } = await import(workerData.match);
  const W = generateWorld(7);
  const squad = squadOf(W, 'legia');
  const T = {
    home: teamFromSquad('Legia', squad, '4231'),
    A: teamFromSquad('Legia', squad, '433', { line: 'high', pressing: 'high', tempo: 'normal', passing: 'short', width: 'wide' }),
    B: teamFromSquad('Legia', squad, '442', { line: 'low', pressing: 'low', tempo: 'fast', passing: 'long', width: 'narrow' }),
  };
  const AWAY = teamFromSquad('Lech', squadOf(W, 'lech'), '433');
  parentPort.on('message', ({ i, kind, seed }) => {
    try {
      if (kind === 'pen') {
        const r = playMatch({ home: T.home, away: AWAY, seed, record: false });
        const pens = r.setPieces.filter((q) => q.type === 'penalty').map((e) => ({ team: e.team, ball: e.ball, others: e.others }));
        parentPort.postMessage({ i, out: { pens, n: r.stats[0].penalties + r.stats[1].penalties } });
        return;
      }
      const r = playMatch({ home: T[kind], away: AWAY, seed });
      const { nf, nFrames } = r.meta;
      const outf = r.teams[0].players.map((p, j) => (p.pos === 'BR' ? -1 : j)).filter((j) => j >= 0);
      let nD = 0; let nA = 0; let wA = 0; let wD = 0;
      for (let f = 0; f < nFrames; f++) {
        if (!r.phase[f]) continue;
        let yMin = Infinity; let yMax = -Infinity;
        for (const j of outf) { const o = f * nf + 4 + j * 4; yMin = Math.min(yMin, r.rec[o + 1]); yMax = Math.max(yMax, r.rec[o + 1]); }
        if (r.phase[f] === 2) { nD++; wD += yMax - yMin; } else { nA++; wA += yMax - yMin; }
      }
      parentPort.postMessage({ i, out: { wAtt: wA / nA, wDef: wD / nD } });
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

const seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);

test('mecz 2D, 100 ziaren: przy każdym karnym wszyscy poza polem karnym i łukiem, karne 0,15-0,8 na mecz [SZAC]', async () => {
  const res = await runAll(seeds.map((seed) => ({ kind: 'pen', seed })));
  let n = 0; let nStat = 0;
  res.forEach((r, k) => {
    nStat += r.n;
    for (const e of r.pens) {
      n++;
      const lineX = e.team === 0 ? PITCH.length : 0;
      for (const p of e.others) {
        assert.ok(Math.abs(p[0] - lineX) >= 16.5 - 0.01, `zawodnik w polu karnym ${p} (ziarno ${seeds[k]})`);
        assert.ok(Math.hypot(p[0] - e.ball[0], p[1] - e.ball[1]) >= 9.15 - 0.01, `zawodnik w łuku ${p} (ziarno ${seeds[k]})`);
      }
    }
  });
  assert.equal(n, nStat, 'karne w zapisie zgodne ze statystyką');
  assert.ok(n / SEEDS >= 0.15 && n / SEEDS <= 0.8, `karnych na mecz ${(n / SEEDS).toFixed(2)}`);
});

test('mecz 2D, 100 ziaren: taktyka szeroka wyraźnie szersza niż wąska (z piłką o 5 m, bez piłki o 4 m)', async () => {
  const res = await runAll(seeds.flatMap((seed) => [{ kind: 'A', seed }, { kind: 'B', seed }]));
  const avg = (kind, k) => res.filter((_, i) => (i % 2 === 0) === (kind === 'A')).reduce((s, r) => s + r[k], 0) / SEEDS;
  const M = { A: { wAtt: avg('A', 'wAtt'), wDef: avg('A', 'wDef') }, B: { wAtt: avg('B', 'wAtt'), wDef: avg('B', 'wDef') } };
  const msg = JSON.stringify(M);
  assert.ok(M.A.wAtt > M.B.wAtt + 5 && M.A.wDef > M.B.wDef + 4, `szerokość ${msg}`);
});
