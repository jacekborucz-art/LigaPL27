// Zapis złotych skrótów silnika (tests/enginePipeline.golden.json) po ŚWIADOMEJ zmianie liczb silnika
// (balans, nowy czynnik, scalenie zmian). Użycie: node tools/golden-save.mjs "opis zmiany" --matches
// Bez --matches zapis przerywa się, gdy zmieniłyby się mecze pełnego silnika (np. przez rynek AI albo finanse, a nie przez silnik).
// Opisz zmianę w docs/dziennik.md.
import fs from 'node:fs';
import { goldenMatch, matchDigest, ratingDigests, quickDigests, seasonDigest, h32, N_MATCHES } from '../tests/pipelineGolden.mjs';

const file = new URL('../tests/enginePipeline.golden.json', import.meta.url);
const old = JSON.parse(fs.readFileSync(file, 'utf8'));
const force = process.argv.includes('--matches');
const note = process.argv.slice(2).find((a) => !a.startsWith('--'));
const matches = [];
for (let i = 0; i < N_MATCHES; i++) { const d = matchDigest(goldenMatch(i)); matches.push(`${h32(d)} ${d.split('|')[2]}`); }
// Kolejność jak w tests/enginePipeline.test.mjs: mecze, siła i mecze w tle, na końcu sezon (sezon ustawia aktywną grę,
// która zmienia modyfikatory siły drużyn)
const ratings = h32(ratingDigests().join('|'));
const quick = h32(quickDigests().join('|'));
const s = seasonDigest();
const out = {
  note: note ?? old.note,
  matches, ratings, quick,
  season: { hash: h32(JSON.stringify(s)), played: s.played, date: s.date },
};
const changed = ['ratings', 'quick'].filter((k) => out[k] !== old[k]);
const nm = matches.filter((m, i) => m !== old.matches[i]).length;
if (nm && !force) {
  console.error(`Przerwano: ${nm}/${N_MATCHES} meczów pełnego silnika się zmieniło. Jeśli to zamierzona zmiana silnika, uruchom z --matches i opisz ją w dzienniku.`);
  process.exit(1);
}
fs.writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
console.log(`Zapisano. Zmienione mecze: ${nm}/${N_MATCHES}; ${changed.join(', ') || 'siła i mecze w tle bez zmian'}; sezon ${old.season.hash} -> ${out.season.hash}`);
