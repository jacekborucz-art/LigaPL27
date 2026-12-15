// Bit w bit: kariera bez grywalnej IV ligi (Weszło Warszawa, III liga, ziarno 4) (etap 2, docs/iv-liga.md) dają ten sam stan gry co kod sprzed etapu 2
// (commit 98f5db4). Pełny sezon z rolloverem (1 lipca 2027), skrót stanu gry co miesiąc. Etap 2 zmienia tylko kariery
// z leagueState.l4play; każda różnica tutaj oznacza, że zmiana wyciekła do zwykłych karier.
// Dec 15, 2026: skróty od 2027-07 przeliczone po zamierzonej zmianie budżetu transferowego (bez sufitu, src/career/finance.js
// transferBudgetOf): budżet liczy się na nowy sezon z salda, a nie z przychodów krajowych.
// Dec 15, 2026 (poprawka): budżet transferowy idzie za saldem w trakcie sezonu (finance.js bookOne, zmiana salda x udział);
// skróty przeliczone (start też, bo prawa TV 1. dnia miesiąca już zmieniają budżet).
// Złote skróty trzeba przeliczyć tylko po zamierzonej zmianie logiki gry, która dotyczy wszystkich karier:
//   BIT_PRINT=1 node --test tests/bitGolden.test.mjs   (wypisuje nowe skróty; wklej je do GOLDEN)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Rng } from '../src/core/rng.js';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason, playQuick, applyResult } from '../src/season/season.js';
import { primaryAction, processDay, continueUntilStop } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { applySeasonState } from '../src/season/rollover.js';
import { loadLevel6 } from '../src/data/level6.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { ensureTraining } from '../src/training/index.js';
import { ensureReferees } from '../src/career/referees.js';
import { runDecision } from '../src/core/decisions.js';
import '../src/season/dailySystems.js';

const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);

/** Kariera bez UI: mecze gracza z ziarna meczu, decyzje pierwszą odpowiedzią, skrót 1. dnia każdego miesiąca. */
function career(clubId, seed, until) {
  applySeasonState({});
  const g = { seed, clubId, date: '2026-07-01', season: '2026/27', inbox: [] };
  g.season = createSeason(seed, { playerClub: clubId, l4Seed: seed });
  g.fixtures = g.season.fixtures;
  g.world = generateWorld(seed);
  g.tactics = createTactics(squadOf(g.world, clubId), { benchSize: 9 });
  ensureTraining(g); ensureCareer(g); ensureReferees(g);
  processDay(g);
  const out = [`start ${hash(g)}`];
  let last = ''; let guard = 0;
  while (g.date < until && guard++ < 60000) {
    const a = primaryAction(g);
    if (a.kind === 'play') {
      const f = a.match;
      if (f.comp === 'friendly' || !f.away || !f.home) { f.played = true; f.result = { score: [1, 1] }; continue; }
      const rng = new Rng(`qa:${g.seed}:${f.id}`);
      applyResult(g, f, playQuick(g, f, rng), rng);
      continue;
    }
    if (a.kind === 'decide') {
      for (const m of g.inbox.filter((x) => !x.resolved && x.actions?.length && !x.optional)) {
        try { runDecision(g, m, m.actions[0].id); } catch { m.resolved = true; }
      }
      g.inbox = g.inbox.map((m) => (m.actions?.length && !m.optional ? { ...m, resolved: true } : m));
      continue;
    }
    const before = g.date;
    continueUntilStop(g, { maxDays: 1 });
    const m = g.date.slice(0, 7);
    if (g.date !== before && m !== last && g.date.endsWith('-01')) { last = m; out.push(`${g.date} ${hash(g)}`); }
  }
  out.push(`end ${g.date} ${hash(g)} players ${Object.keys(g.world.players).length}`);
  return out;
}

// Złote skróty z kodu 98f5db4 (przed etapem 2), Nov 28, 2026
// Dec 4, 2026: skróty od 2027-03 przeliczone po zmianie tekstów poczty (odsyłacz do widoku Trener zamiast zakładki Klub, Kariera); logika bez zmian.
// Dec 4, 2026: wszystkie skróty przeliczone po swobodnych przesunięciach między budżetami (src/career/budgetShift.js): kluby AI
// przesuwają część budżetu transferowego do płac przy zgodzie zawodnika, rezerwują pensje z transakcji w toku i wykupy z opcji,
// a ocena prośby liczy przesunięcia jako wydany budżet. Przy SHIFT.on = false wychodzą dawne skróty (sprawdzone).
// Dec 4, 2026 (paczka 1): wszystkie skróty przeliczone: przedłużenie kontraktu liczy lata od końca obecnej umowy
// (gracz i AI, buildContract extendFrom): kluby AI przedłużające umowy w trakcie sezonu dają o rok dłuższe kontrakty niż
// dawniej (już 1 lipca, więc zmienia się też skrót startowy). Sprawa kierownika po odmowie nie zmienia skrótów (sprawdzone).
// Dec 4, 2026 (paczka 1): skróty od 2027-03 przeliczone: umowa od 1 lipca przetrwa zimowe wypożyczenie (kluby AI wypożyczają
// takich zawodników tylko do końca sezonu, bez wykupu; 1 lipca przechodzą do klubu z umową).
// Dec 4, 2026 (paczka 1): skróty od 2027-01 przeliczone: propozycje prekontraktów klubów AI rozłożone na dni miesiąca
// (PRE.spreadDays), zawodnik rozpatruje ofertę najwcześniej po PRE.think dniach.
// Dec 4, 2026 (po paczce 1, decyzja B): wszystkie skróty przeliczone: zawodnik 33+ dostaje przedłużenie tylko w ostatnich
// 12 miesiącach umowy (także kontrakcje i przedłużenia AI), a przy przedłużeniu zawodnik ocenia okres przedłużenia
// (idealna długość umowy minus reszta obecnej), więc kluby AI przedłużają inaczej już od 1 lipca.
// Dec 5, 2026: skróty od 2027-07 przeliczone: zmiana trenera po sezonie (przegląd 2 czerwca) daje wakat z trenerem tymczasowym
// (coachMarket.js MARKET.vacancy), klub wybiera trenera kilka do kilkunastu dni później, więc baraże i lato prowadzą inni trenerzy.
// Przy MARKET.vacancy.on = false wychodzą dawne skróty (sprawdzone).
// Dec 5, 2026 (decyzje znawcy, docs/negocjacje.md rozdz. 18): skróty od 2026-08 przeliczone: w porównaniach ofert (bramka
// „czy chce rozmawiać”, propozycje, prekontrakty, zostać czy odejść) rola liczona z prawdziwej kadry także dla klubów AI
// (src/career/squadRole.js compareRole) i waga długiego kontraktu w bramce PM.stay.contractSR. Przy SQUAD_ROLE.on = false wychodzą dawne skróty (sprawdzone: 2026-08-01 6254faf6d3de12a4,
// koniec 36513c76675d18a2, players 4210).
// Dec 15, 2026: budżet płac z przychodów (nagrody i wynik na transferach z 3 sezonów, granica 80 % R), przegląd 1 stycznia, przesunięcie siły klubów zagranicznych (B1). Start zmienia się też przez nowe pole game.leagueS0 w hashowanym obiekcie gry.
// Dec 6, 2026: negocjacje (premia za podpis miękka poza gwiazdą i rekinem, prowizja jako nastrój agenta z ostrzeżeniem w 1. rundzie, próg obrazy wg dni bez klubu, notatki namysłu).
const GOLDEN = {
  'weszlo-warszawa:4': [
    'start cc1e6543a8ea4101',
    '2026-08-01 4e09714f9965743d',
    '2026-09-01 2a630a503beb347e',
    '2026-10-01 d8a79dba63ee6eb6',
    '2026-11-01 ccec02c50756e0e0',
    '2026-12-01 317946d9a6ff464a',
    '2027-01-01 ad12caee665db426',
    '2027-02-01 eab80d4c2f29b471',
    '2027-03-01 733772996601a948',
    '2027-04-01 da45a44203444235',
    '2027-05-01 6de4438cd1173d31',
    '2027-06-01 a5b5a1d77ba90ee3',
    '2027-07-01 e23596edf93d490f',
    'end 2027-07-03 d028be91e2a55891 players 4223',
  ],
};

for (const key of Object.keys(GOLDEN)) {
  test(`Bit w bit z 98f5db4: ${key} przez pełny sezon z rolloverem`, async () => {
    await loadLevel6();
    const [club, seed] = key.split(':');
    const got = career(club, Number(seed), '2027-07-03');
    if (process.env.BIT_PRINT) { console.log(`'${key}': ${JSON.stringify(got)},`); return; }
    assert.deepEqual(got, GOLDEN[key]);
  });
}
