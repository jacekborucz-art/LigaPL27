// Trener bez klubu (docs/kariera-trenera.md): karty klubów i zawodników, także ostatniego klubu, są dostępne
// jako podgląd; akcje wymagające klubu (oferta, rozmowy, wypożyczenie, obserwacja) są wyłączone z powodem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay, isUnemployed, userClubId } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { enterUnemployment } from '../src/career/jobMarket.js';
import { applySeasonState } from '../src/season/rollover.js';
import { playerMenu, flattenMenu, NO_CLUB_TEXT } from '../src/ui/playerMenus.js';
import { renderClubView, coachCardHtml } from '../src/ui/clubView.js';
import { renderPlayerProfile } from '../src/ui/squadView.js';
import { canWish } from '../src/career/wishlist.js';
import '../src/season/dailySystems.js';

function joblessGame() {
  applySeasonState({});
  const g = { seed: 21, clubId: 'korona', date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(21);
  g.season = createSeason(21, { playerClub: 'korona' });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, 'korona'), { benchSize: 12 });
  ensureCareer(g);
  processDay(g);
  enterUnemployment(g, g.date, 'zwolnienie');
  return g;
}

test('Bez klubu: zawodnik ostatniego klubu i innego klubu ma menu podglądu, akcje klubowe wyłączone z powodem', () => {
  const g = joblessGame();
  assert.ok(isUnemployed(g));
  assert.equal(userClubId(g), null);
  const former = squadOf(g.world, 'korona')[0];
  const other = squadOf(g.world, 'legia')[0];
  for (const p of [former, other]) {
    for (const view of ['dashboard', 'club']) {
      const m = playerMenu(g, p.id, { view, ui: {} });
      const flat = flattenMenu(m.items);
      const prof = flat.find((x) => x.label === 'Profil i statystyki');
      assert.ok(prof && !prof.disabled, `${view}: profil dostępny`);
      assert.deepEqual(prof.run.steps, [{ act: 'extplayer', id: p.id }]);
      // żadna aktywna opcja nie prowadzi do zamkniętych ekranów klubu (Kadra, Transfery, Trening)
      for (const x of flat.filter((y) => !y.disabled && y.run)) {
        for (const st of x.run.steps) assert.ok(!(st.act === 'tab' && ['kadra', 'transfery', 'trening', 'klub'].includes(st.tab)), `${x.label}: bez przekierowania`);
        assert.notEqual(x.label, 'Raport asystenta');
      }
      const offer = flat.find((x) => x.label === 'Złóż ofertę…');
      assert.equal(offer.disabled, NO_CLUB_TEXT);
      assert.ok(flat.find((x) => x.label === 'Raport obserwatora…').disabled);
      assert.ok(canWish(g, p), 'lista życzeń także dla zawodnika ostatniego klubu');
    }
  }
});

test('Bez klubu: karta ostatniego klubu i profil jego zawodnika renderują się jako podgląd', () => {
  const g = joblessGame();
  const html = renderClubView(g, 'korona');
  assert.match(html, /data-act="clubback"/);
  assert.doesNotMatch(coachCardHtml(g, 'korona'), /To ty prowadzisz/);
  assert.match(coachCardHtml(g, 'legia'), /Bez klubu nie masz analityka/);
  const p = squadOf(g.world, 'korona')[0];
  const prof = renderPlayerProfile(p, { clubName: 'Korona', date: g.date, game: g, foreign: true, back: { act: 'extback', label: 'Wróć' } });
  assert.match(prof, /data-act="extback"/);
  assert.match(prof, /Do listy życzeń/);
});
