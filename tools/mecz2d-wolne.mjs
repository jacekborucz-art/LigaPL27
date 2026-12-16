// Rzut wolny blisko bramki w meczu 2D (src/engine/match2d/freekick.js, docs/mecz2d-wolne.md): sprawdzenie ustawienia
// w chwili wykonania na tych samych grupach meczów co tools/mecz2d-liga.mjs (29 grup, świat 7). Liczy rzuty wolne na mecz,
// rzuty w strefie ustawienia, rozkład godzin tarczy i wielkości muru oraz naruszenia zasad (freekick.js fkCheck):
// mur i napastnicy przy murze muszą mieć 0. Narzędzie tylko mierzy.
//
// Użycie: node tools/mecz2d-wolne.mjs --ziarna 1-34 [--watki N] [--opcje fkLie=on,fkMark=zone] [--wyjscie plik.json]
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const SELF = fileURLToPath(import.meta.url);

async function workerMain() {
  const { generateWorld, squadOf } = await import('../src/world/worldGen.js');
  const { clubById } = await import('../src/data/clubs_pl.js');
  const { teamFromSquad } = await import('../src/engine/match2d/teams2d.js');
  const { playMatch } = await import('../src/engine/match2d/match.js');
  const { fkCheck } = await import('../src/engine/match2d/freekick.js');
  const W = generateWorld(7);
  const opts = workerData?.opts ?? {};
  const teams = new Map();
  const team = (id, f) => {
    const k = `${id}|${f}`;
    if (!teams.has(k)) teams.set(k, teamFromSquad(clubById(id)?.name ?? id, squadOf(W, id), f, opts));
    return teams.get(k);
  };
  parentPort.on('message', ({ i, task }) => {
    try {
      const g = task.g;
      const r = playMatch({ home: team(g.home, g.hF), away: team(g.away, g.aF), seed: task.seed, record: false });
      const fks = r.setPieces.filter((e) => e.fk).map((e) => ({ hour: e.fk.hour, n: e.fk.n, lie: e.fk.lie, v: fkCheck(e.fk) }));
      const st = (k) => r.stats[0][k] + r.stats[1][k];
      parentPort.postMessage({ i, out: { freeKicks: st('freeKicks'), spGoals: st('spGoals'), goals: st('goals'), fkShots: st('fkShots'), walls: st('walls'), fks } });
    } catch (e) {
      parentPort.postMessage({ i, err: String(e?.stack ?? e) });
    }
  });
  parentPort.postMessage({ ready: true });
}

function runTasks(tasks, nThreads, opts) {
  return new Promise((resolve, reject) => {
    const out = new Array(tasks.length); let next = 0; let done = 0;
    const workers = [];
    const feed = (w) => { if (next < tasks.length) { const i = next++; w.postMessage({ i, task: tasks[i] }); } };
    for (let k = 0; k < Math.max(1, Math.min(nThreads, tasks.length)); k++) {
      const w = new Worker(SELF, { workerData: { opts } });
      workers.push(w);
      w.on('message', (msg) => {
        if (msg.ready) { feed(w); return; }
        if (msg.err) { workers.forEach((x) => x.terminate()); reject(new Error(msg.err)); return; }
        out[msg.i] = msg.out; done++;
        if (done === tasks.length) { workers.forEach((x) => x.terminate()); resolve(out); } else feed(w);
      });
      w.on('error', reject);
    }
  });
}

async function main() {
  const argv = process.argv.slice(2);
  const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
  const [s0, s1r] = (opt('--ziarna') ?? '1-2').split('-').map(Number); const s1 = Number.isFinite(s1r) ? s1r : s0;
  const nThreads = Number(opt('--watki')) || Math.max(1, Math.min(8, os.availableParallelism?.() ?? os.cpus().length));
  const opts = Object.fromEntries((opt('--opcje') ?? '').split(',').filter(Boolean).map((kv) => kv.split('=')));
  const { GROUPS } = await import('./mecz2d-liga.mjs');
  const tasks = [];
  for (const g of GROUPS) for (let s = s0; s <= s1; s++) tasks.push({ g, seed: s });
  const t0 = Date.now();
  const rows = await runTasks(tasks, nThreads, opts);
  const N = rows.length; const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const fks = rows.flatMap((r) => r.fks);
  const viol = {}; const hours = {}; const walls = {};
  for (const f of fks) {
    for (const [k, x] of Object.entries(f.v)) viol[k] = (viol[k] ?? 0) + x;
    hours[f.hour] = (hours[f.hour] ?? 0) + 1; walls[`${f.hour}:${f.n}`] = (walls[`${f.hour}:${f.n}`] ?? 0) + 1;
  }
  const J = { ziarna: [s0, s1], mecze: N, opcje: opts, czasS: Math.round((Date.now() - t0) / 1000),
    naMecz: { freeKicks: sum('freeKicks') / N, wStrefie: fks.length / N, fkShots: sum('fkShots') / N, walls: sum('walls') / N, spGoals: sum('spGoals') / N, goals: sum('goals') / N },
    lezacy: fks.filter((f) => f.lie).length, godziny: hours, mur: walls, naruszenia: viol };
  console.log(JSON.stringify(J, null, 1));
  if (opt('--wyjscie')) fs.writeFileSync(opt('--wyjscie'), JSON.stringify(J, null, 1));
  return viol.wallDist || viol.attWall ? 1 : 0;
}

if (!isMainThread) workerMain();
else process.exitCode = await main();
