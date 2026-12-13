// Narzędzie liga meczu 2D (tools/mecz2d-liga.mjs, faza 0 z docs/silnik-2d-braki.md): przebieg na 2 ziarnach zapisuje
// JSON ze wszystkimi miarami, plik celów ma pasmo i źródło dla każdej miary, strażnik (przepływ wyłączony, ziarna 1-5)
// zgadza się ze wzorcem tools/data/mecz2d-wzorzec.json na obecnym kodzie, porównanie dwóch przebiegów działa.
// Uruchamia narzędzie w procesie potomnym (wątki robocze), ok. 15-25 s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { METRIC_KEYS, GROUPS, ENV_ID, loadTargets, compareMd } from '../tools/mecz2d-liga.mjs';

const TOOL = fileURLToPath(new URL('../tools/mecz2d-liga.mjs', import.meta.url));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mecz2d-liga-'));

test('liga 2D: przebieg na 2 ziarnach zapisuje JSON i Markdown ze wszystkimi miarami', () => {
  const out = path.join(TMP, 'proba');
  execFileSync(process.execPath, [TOOL, '--ziarna', '1-2', '--grupy', 'f-4231-433,s-legia-sandecja', '--watki', '4',
    '--bez-straznika', '--wyjscie', out], { encoding: 'utf8' });
  const J = JSON.parse(fs.readFileSync(`${out}.json`, 'utf8'));
  assert.ok(fs.readFileSync(`${out}.md`, 'utf8').includes('## Cele'));
  assert.equal(J.mecze.length, 4);
  assert.deepEqual(J.meta.ziarna, [1, 2]);
  assert.equal(typeof J.meta.przeplyw, 'boolean');
  for (const k of METRIC_KEYS) assert.ok(k in J.ogolem, `brak miary ${k} w ogolem`);
  for (const id of ['f-4231-433', 's-legia-sandecja']) for (const k of METRIC_KEYS) assert.ok(k in J.grupy[id], `brak ${k} w ${id}`);
  for (const k of Object.keys(loadTargets().miary)) {
    assert.ok(k in J.cele, `brak celu ${k}`);
    assert.ok(Number.isFinite(J.ogolem[k]), `cel ${k} bez liczby w ogolem`);
  }
  for (const k of ['scores', 'totalGoals', 'goalMinutes']) assert.ok(J.ogolem[k] && typeof J.ogolem[k] === 'object', `brak ${k}`);
  const goals = J.mecze.reduce((u, r) => u + r.h + r.a, 0);
  assert.equal(J.mecze.reduce((u, r) => u + r.gm.length, 0), goals, 'minuty goli zgodne z wynikami');
  // Porównanie przebiegu z samym sobą: różnice zerowe.
  const md = compareMd(J, J, 'a', 'b');
  assert.ok(md.includes('## Cele') && md.includes('| goals |'));
});

test('liga 2D: plik celów ma dla każdej miary pasmo, źródło i rodzaj', () => {
  const T = loadTargets();
  const keys = Object.keys(T.miary);
  assert.ok(keys.length >= 23);
  for (const [k, c] of Object.entries(T.miary)) {
    assert.ok(METRIC_KEYS.includes(k), `cel ${k} nie jest miarą narzędzia`);
    assert.ok(Number.isFinite(c.min) || Number.isFinite(c.max), `cel ${k} bez pasma`);
    if (Number.isFinite(c.min) && Number.isFinite(c.max)) assert.ok(c.min <= c.max, `cel ${k}: min > max`);
    assert.ok(['[LIGA]', '[SZAC]', '[OCENA]'].includes(c.zrodlo), `cel ${k}: złe źródło ${c.zrodlo}`);
    if (c.zrodlo === '[LIGA]') assert.ok(typeof c.zrodloOpis === 'string' && c.zrodloOpis.length > 10, `cel ${k}: [LIGA] bez cytowanego źródła`);
    assert.ok(typeof c.rodzaj === 'string' && c.rodzaj.length, `cel ${k} bez rodzaju`);
    assert.ok(typeof c.nazwa === 'string' && c.nazwa.length, `cel ${k} bez nazwy`);
  }
  assert.equal(GROUPS.length, 29);
});

test('liga 2D: strażnik (przepływ wyłączony, ziarna 1-5) zgodny ze wzorcem', (t) => {
  const W = JSON.parse(fs.readFileSync(new URL('../tools/data/mecz2d-wzorzec.json', import.meta.url), 'utf8'));
  if (!W.wzorce[ENV_ID]) { t.skip(`brak wzorca dla środowiska ${ENV_ID}`); return; }
  const r = spawnSync(process.execPath, [TOOL, '--straznik', '--watki', '5'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(r.stdout.includes('zgodny'));
});
