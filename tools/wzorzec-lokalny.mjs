// Lokalny wzorzec „bit w bit” obecnego silnika (silnik 2D, docs/silnik-akcje.md, zasady nadrzędne punkt 4).
// Po co: złote skróty w tests/*.golden.json liczono w chmurze (Linux); na komputerze z Ghidrą (Windows, Node v24.13.1)
// część z nich wychodzi inaczej także dla kodu sprzed zmian (dziennik, Dec 1, 2026). Ten skrypt zapisuje te same
// skróty co testy złote, ale osobno dla każdego środowiska, i porównuje z nimi kod na gałęzi silnik-2d.
// Testów w tests/ nie zmienia; nie jest częścią npm test.
//
// Użycie:
//   node tools/wzorzec-lokalny.mjs --zapisz   zapis wzorca (uruchamiać na kodzie z main, bez zmian silnika)
//   node tools/wzorzec-lokalny.mjs            porównanie bieżącego kodu ze wzorcem tego środowiska
// Trzy układy wyłączników jak w testach złotych: obecny (tests/enginePipeline.test.mjs), krok 1 (ENGINE2 i TACTIX
// wyłączone, tests/engine2.test.mjs), krok 2 (TACTIX wyłączony, tests/tactix.test.mjs). Każdy układ liczy się w osobnym
// procesie, bo krótki sezon zostawia w pamięci aktywną grę, która zmienia kolejne wyniki (jak osobne pliki testów).
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CONFIGS = ['obecny', 'krok1', 'krok2'];
const dir = new URL('./wzorzec-lokalny/', import.meta.url);
const envId = `${process.platform}-${process.arch}-node${process.versions.node}`;
const file = new URL(`${envId}.json`, dir);

async function digestsFor(cfg) {
  const { ENGINE2_OFF, setEngine2 } = await import('../src/engine/engine2.js');
  const { TACTIX_OFF, setTactix } = await import('../src/engine/tactix.js');
  const { ACTIONS_OFF, setActions } = await import('../src/engine/actions/config.js');
  const G = await import('../tests/pipelineGolden.mjs');
  setActions(ACTIONS_OFF); // silnik akcji zawsze wyłączony: wzorzec to obecna gra
  if (cfg === 'krok1') { setEngine2({ ...ENGINE2_OFF }); setTactix(TACTIX_OFF); }
  if (cfg === 'krok2') setTactix(TACTIX_OFF);
  const matches = [];
  for (let i = 0; i < G.N_MATCHES; i++) matches.push(G.matchDigest(G.goldenMatch(i)));
  const ratings = G.ratingDigests();
  const quick = G.quickDigests();
  const s = G.seasonDigest();
  return { matches, ratings, quick, season: { hash: G.h32(JSON.stringify(s)), played: s.played, date: s.date } };
}

// Proces potomny: liczy jeden układ i wypisuje JSON
const child = process.argv.indexOf('--uklad');
if (child > 0) {
  process.stdout.write(JSON.stringify(await digestsFor(process.argv[child + 1])));
  process.exit(0);
}

const save = process.argv.includes('--zapisz');
const self = fileURLToPath(import.meta.url);
const now = {};
for (const cfg of CONFIGS) {
  const t0 = Date.now();
  now[cfg] = JSON.parse(execFileSync(process.execPath, [self, '--uklad', cfg], { maxBuffer: 64 << 20, encoding: 'utf8' }));
  console.log(`Układ ${cfg}: policzony (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

if (save) {
  fs.mkdirSync(dir, { recursive: true });
  const out = { env: envId, cpu: os.cpus()[0]?.model, date: new Date().toISOString().slice(0, 10), ...now };
  fs.writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
  console.log(`Zapisano wzorzec: tools/wzorzec-lokalny/${envId}.json`);
  process.exit(0);
}

let base;
try { base = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {
  console.log(`Brak wzorca dla środowiska ${envId}. Zapisz go na kodzie z main: node tools/wzorzec-lokalny.mjs --zapisz`);
  process.exit(2);
}
const PARTS = ['zdarzenia', 'stan losowania', 'wynik', 'raport meczu i oceny', 'sonda co minutę', 'stan zawodników'];
let bad = 0;
for (const cfg of CONFIGS) {
  const a = base[cfg]; const b = now[cfg]; const errs = [];
  b.matches.forEach((m, i) => {
    if (m === a.matches[i]) return;
    const pa = a.matches[i].split('|'); const pb = m.split('|');
    errs.push(`mecz ${i}: inne ${PARTS.filter((_, k) => pa[k] !== pb[k]).join(', ')} (wynik ${pa[2]} -> ${pb[2]})`);
  });
  const nr = b.ratings.filter((r, i) => r !== a.ratings[i]).length;
  if (nr) errs.push(`siła drużyn: ${nr} z ${b.ratings.length} kadr inna`);
  const nq = b.quick.filter((r, i) => r !== a.quick[i]).length;
  if (nq) errs.push(`mecze w tle: ${nq} z ${b.quick.length} inne`);
  if (JSON.stringify(b.season) !== JSON.stringify(a.season)) errs.push(`krótki sezon: ${a.season.hash} -> ${b.season.hash}`);
  bad += errs.length;
  console.log(`\n${cfg}: ${errs.length ? `RÓŻNICE (${errs.length})` : 'zgodny ze wzorcem'}`);
  for (const e of errs.slice(0, 15)) console.log(`  ${e}`);
}
console.log(bad ? '\nWynik: kod zmienia obecną grę (patrz wyżej).' : '\nWynik: obecna gra bez zmian (bit w bit wobec wzorca).');
process.exit(bad ? 1 : 0);
