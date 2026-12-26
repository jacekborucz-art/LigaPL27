// Bit w bit: kariera bez grywalnej IV ligi (Weszło Warszawa, III liga, ziarno 4) (etap 2, docs/iv-liga.md) dają ten sam stan gry co kod sprzed etapu 2
// (commit 98f5db4). Pełny sezon z rolloverem (1 lipca 2027), skrót stanu gry co miesiąc. Etap 2 zmienia tylko kariery
// z leagueState.l4play; każda różnica tutaj oznacza, że zmiana wyciekła do zwykłych karier.
// Dec 15, 2026: skróty od 2027-07 przeliczone po zamierzonej zmianie budżetu transferowego (bez sufitu, src/career/finance.js
// transferBudgetOf): budżet liczy się na nowy sezon z salda, a nie z przychodów krajowych.
// Dec 16, 2026: skróty przeliczone po zmianie wychowanka wracającego z wypożyczenia (pole p.loan.youth, zapisane od wypożyczenia;
// zachowanie bez zmian do pierwszego powrotu, po wyłączeniu zapisu pola skrót wraca do poprzedniego).
// Dec 15, 2026 (poprawka): budżet transferowy idzie za saldem w trakcie sezonu (finance.js bookOne, zmiana salda x udział);
// skróty przeliczone (start też, bo prawa TV 1. dnia miesiąca już zmieniają budżet).
// Dec 26, 2026: skróty przeliczone po zmianie sponsoringu (rozmowy z firmami, bandy, wpływ stadionu; docs/sponsoring.md).
// Z SPONSOR.on = false (src/career/sponsorTalks.js) wychodzą skróty sprzed zmiany (start 729abdd9e1408dca).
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
// Dec 17, 2026 (wywiady zawodników, docs/wywiady-zawodnikow.md): skróty przeliczone po zamierzonej zmianie (dwukrotnie: najpierw nowy moduł, potem usunięcie niewdrożonych kar z menu, bo zmienia treść wiadomości w Poczcie). Dzienny system playerInterview (kolejność 93) zapisuje game.playerInv i dodaje wywiady do Poczty, więc zmienia się stan od pierwszego dnia. Poza wywiadami logika bez zmian (HEAD przed zmianą dawał stare skróty).
// Dec 17, 2026 (dyscyplina UEFA i gwałtowne zachowanie, ekspert_sedzia.md A2): skróty od 2026-09 przeliczone. Pauza za gwałtowne zachowanie to 3 do 5 meczów (było stałe 3), więc zmienia się kariera z taką czerwoną kartką (losowanie z lokalnego strumienia, reszta gry bez zmian). Start i sierpień bez zmian.
// Dec 17, 2026 (wersja v1.28.4 Beta, ławka po wywiadzie)
// Dec 17, 2026 (wywiad z gazetą: przyciski to konkretne zdania, nie nazwy stylów)
// Dec 17, 2026 (nazwa redakcji „Plotka Boiskowa” zamiast „Sensacje Dnia”, na prośbę właściciela): skróty przeliczone, bo nazwa jest w treści wiadomości.: skróty przeliczone, bo treść przycisków w Poczcie zmienia stan wiadomości.: skróty od 2026-09 przeliczone, bo akcja „Ławka na mecz” zmienia treść wiadomości o złych odpowiedziach w Poczcie. Gra bez wywiadu ławki nie zmienia się.
// Dec 17, 2026 (kontuzje i bezpośrednie czerwone w meczach w tle -25%, na prośbę właściciela): skróty przeliczone, bo mecze w tle zmieniają sezon.
// Dec 16, 2026 (wywiady od gazet): start i skróty od 2026-08 przeliczone: dzienny system mediaInterview zapisuje game.mediaInv od pierwszego dnia; logika gry bez zmian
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
// Dec 16, 2026: terminarz UEFA (mecz ligowy po meczu w wt-czw przenoszony na niedzielę albo poniedziałek) zmienia kolejność losowań w całym świecie: skróty od września 2026, zawodników 4232 (było 4215).
// Dec 16, 2026: wiek w p.age rośnie w urodziny (syncAge, src/training/state.js) i wygasa program dla młodych po 21. roku. Start bez zmian; od 1 stycznia 2027 inne skróty, zawodników 4215 (było 4220).
// Dec 15, 2026: budżet płac z przychodów (nagrody i wynik na transferach z 3 sezonów, granica 80 % R), przegląd 1 stycznia, przesunięcie siły klubów zagranicznych (B1). Start zmienia się też przez nowe pole game.leagueS0 w hashowanym obiekcie gry.
// Dec 6, 2026: negocjacje (premia za podpis miękka poza gwiazdą i rekinem, prowizja jako nastrój agenta z ostrzeżeniem w 1. rundzie, próg obrazy wg dni bez klubu, notatki namysłu).
const GOLDEN = {
  'weszlo-warszawa:4': [
    "start a04837b6b5da18fc",
    "2026-08-01 5bbcba2d4f71c645",
    "2026-09-01 f709939400d5fd84",
    "2026-10-01 b01a618f2b0c702f",
    "2026-11-01 63de8460344aefb5",
    "2026-12-01 ba4a160d9deb19e5",
    "2027-01-01 ebb0d40ec9351564",
    "2027-02-01 683436fff25b0d7a",
    "2027-03-01 88106c8185f7e434",
    "2027-04-01 43cf0c6970d92181",
    "2027-05-01 83b79947f8fd7bd1",
    "2027-06-01 2056e973d085eb46",
    "2027-07-01 02e051172e00622d",
    "end 2027-07-03 4c56b0e525fa155b players 4229",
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
