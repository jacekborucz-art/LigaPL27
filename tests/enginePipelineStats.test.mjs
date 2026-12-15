// Test statystyczny silnika meczowego na 210 meczach z tests/pipelineGolden.mjs (uzupełnia test złoty).
// Złoty skrót sprawdza tylko, czy wynik się nie zmienił. Ten test pilnuje, czy wyniki są wciąż realistyczne.
// Przedziały [SZAC] wokół wartości z obecnego silnika: poza nimi coś mocno przesunęło balans, zobacz docs/dziennik.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { goldenMatch, matchDigest, N_MATCHES } from './pipelineGolden.mjs';

const scores = [];
for (let i = 0; i < N_MATCHES; i++) {
  const [a, b] = matchDigest(goldenMatch(i)).split('|')[2].split(':').map(Number);
  scores.push([a, b]);
}
const n = scores.length;
const goals = scores.reduce((s, [a, b]) => s + a + b, 0) / n;
const homeWins = scores.filter(([a, b]) => a > b).length / n;
const draws = scores.filter(([a, b]) => a === b).length / n;

test('Silnik: liczba meczów zgodna z testem złotym', () => {
  assert.equal(n, N_MATCHES);
  assert.ok(n >= 200);
});
test('Silnik: średnio 2,2-3,4 gola na mecz [SZAC]', () => {
  assert.ok(goals >= 2.2 && goals <= 3.4, `średnio ${goals.toFixed(2)} gola`);
});
test('Silnik: wygrane gospodarzy 35-55 % [SZAC]', () => {
  assert.ok(homeWins >= 0.35 && homeWins <= 0.55, `gospodarze wygrali ${(homeWins * 100).toFixed(1)} %`);
});
// Obecny silnik daje ok. 17,6 % remisów, a typowa liga ok. 25 % [SZAC]. Dolna granica 15 % to tymczasowy próg:
// balans remisów to decyzja właściciela (zgłoszone w dzienniku), nie do cichej zmiany w teście.
test('Silnik: remisy 15-32 % [SZAC]', () => {
  assert.ok(draws >= 0.15 && draws <= 0.32, `remisy ${(draws * 100).toFixed(1)} %`);
});
