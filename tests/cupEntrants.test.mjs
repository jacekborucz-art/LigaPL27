// Puchar Polski: każdy klub wchodzi do jednej rundy. Klub z pucharów UEFA nie może być jednocześnie w puli 1/32 (R64)
// i w 1/16 (R32), bo grałby dwa mecze tej samej rundy (Dec 19, 2026: Ruch dwa razy w 1/16, dwa dni po sobie).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCup } from '../src/season/cup.js';
import { CLUBS_PL } from '../src/data/clubs_pl.js';
import { CLUBS_L4 } from '../src/data/clubs_l4.js';
import { POLISH_EUROPE_2026 } from '../src/config/calendar2026.js';
import { Rng } from '../src/core/rng.js';

test('Puchar Polski: kluby z pucharów UEFA nie są w puli 1/32 ani w rundzie wstępnej (zero duplikatów między rundami)', () => {
  // Klub z 1 Ligi spoza Ekstraklasy, który w danym sezonie zakwalifikował się do Europy (lista POLISH_EUROPE_2026 zmienia się co sezon)
  const tier2 = CLUBS_PL.find((c) => c.tier === 2 && !c.parent);
  const added = { club: tier2.id, comp: 'LK', entry: 'Q2' };
  POLISH_EUROPE_2026.push(added);
  try {
    checkCup();
  } finally {
    POLISH_EUROPE_2026.splice(POLISH_EUROPE_2026.indexOf(added), 1);
  }
});

function checkCup() {
  for (let k = 0; k < 20; k++) {
    const seed = `cup-${k}`;
    const pl = CLUBS_PL.filter((c) => c.tier <= 3);
    const l3 = CLUBS_PL.filter((c) => c.tier === 4);
    const cup = createCup(pl, l3, CLUBS_L4.filter((c) => c.tier === 5), new Rng(seed));
    const r64 = new Set(cup.entrants.R64);
    const r32 = new Set(cup.entrants.R32);
    const pre = new Set(cup.entrants.PRE);
    assert.equal(cup.entrants.R64.length, r64.size, 'klub w puli 1/32 tylko raz');
    assert.equal(cup.entrants.PRE.length, pre.size, 'klub w rundzie wstępnej tylko raz');
    assert.deepEqual(cup.entrants.R64.filter((id) => r32.has(id)), [], 'klub z UEFA nie jest też w puli 1/32');
    assert.deepEqual(cup.entrants.PRE.filter((id) => r64.has(id) || r32.has(id)), [], 'runda wstępna nie dubluje innych rund');
    assert.ok(r32.has(tierId()), 'klub z Europy wchodzi od 1/16');
  }
}
const tierId = () => CLUBS_PL.find((c) => c.tier === 2 && !c.parent).id;
