// Grywalna grupa IV ligi (etap 2, docs/iv-liga.md rozdz. „Etap 2: grywalna grupa IV ligi”).
// Wyłącznik IV2.on: false = nowe kariery jak w etapie 1 (menu bez zakładki IV liga, newGame bez l4play). Kariera, która
// już ma grywalną grupę (zapis z leagueState.l4play), gra dalej według decyzji E1 i E2 (awans albo spadek klubu gracza
// kończy grywalną IV ligę). Pełne cofnięcie: docs/iv-liga.md. Liczby poziomu 5 w jednym miejscu, wszystkie [SZAC].
// Moduł bez importów (wczytywany przez dane, finanse, rynek i widoki bez ryzyka zależności cyklicznych).
// Rozgrywki 'liga4' (src/config/competitions.js), stan gry: game.leagueState.l4play (województwo grupy).

export const IV2 = { on: true };

/**
 * Hojny sponsor (decyzja E8, Nov 28, 2026): rzadki lokalny sponsor klubu IV ligi z kadrą (grywalna grupa), ta sama zasada
 * dla gracza i AI, losowanie z ziarna gry (src/career/sponsor5.js). Na start każdego sezonu klub bez umowy losuje
 * z szansą chance; umowa mnoży przychody komercyjne (sponsorzy i pozostała komercja) przez mul na seasons sezonów,
 * a co sezon sponsor może wycofać się wcześniej (quit). Umowa kończy się, gdy klub opuści grupę. on: false = brak
 * sponsorów (zapis bez zmian). Wszystko [SZAC].
 */
export const SPONSOR5 = { on: true, chance: 0.04, mul: [3, 5], seasons: [2, 4], quit: 0.15 };

/** Poziom 5 (IV liga) w mapach „liga -> wartość”. Kolejność jak w plikach, które z nich korzystają. [SZAC] */
export const L5 = {
  // Klub po awansie z grywalnej grupy do III ligi (decyzja E5): L z danych + squadOff, wygasa w lOffSeasons sezonów albo
  // szybciej, gdy średnia 14 najlepszych zawodników rośnie (src/season/leagues.js, liftOffset)
  lOffSeasons: 2,
  // Siła kadr: L klubu z IV ligi w grywalnej grupie = L z danych (6,15-7,15) + squadOff (decyzja E4: najlepsza kadra
  // IV ligi słabsza od średniej III ligi; pomiar: średnia 14 najlepszych III ligi 7,37, najlepsza IV ligi 6,9-7,3)
  squadOff: -0.6,
  // Średnia siła ligi (L) do ocen, emerytur i pewności z tabeli (III liga 7,5-7,7)
  leagueL: 6.1,
  // Zawodnicy: pensja rynkowa względem Ekstraklasy (III liga 0,2), wartość rynkowa (III liga 0,2), premia obcokrajowca
  wage: 0.12, value: 0.12, foreignBonus: 0.1, minWage: 250, // pensja minimalna w IV lidze 250 zł tygodniowo (ligi 1-4: 500)
  // Wolni zawodnicy poziomu IV ligi (L) i ich udział w puli wolnych, gdy gra ma grywalną grupę
  freeL: 6.1, freeShare: 0.12,
  // Zakupy klubów AI IV ligi: szansa na tydzień (III liga 0,2, wyższe ligi 0,4)
  aiBuy: 0.15,
  // Finanse klubu IV ligi (mln zł na sezon, waga klubu w 1-5): komercja, płace, frekwencja, przychód z widza, dopłata
  fin: { kom: [0.12, 0.06], place: [0.24, 0.07], att: [120, 70], perFan: [5, 1], owner: [0.12, 0.05], cap: 1000, pay: [0.85, 0.04] },
  // Zmiana ligi względem danych klubu (finance.js K_*), koszty klubu, płacowość (III liga 0,15 / 0,4 / 0,4 / 0,08)
  K_KOM: 0.08, K_ATT: 0.28, K_PRICE: 0.3, K_WAGE: 0.04, otherCosts: 0.25,
  // Sztab (mnożnik pensji dyrektora, limit osób 3-4, osoby w rolach, jakość), trenerzy AI (jakość, asystent, próg
  // zwolnienia, najniższa pensja, reputacja startowa)
  staffLeague: 0.28, staffMin: 3, staffMax: 4, staffB: 2.2, staffR0: 8, staffD0: 5e5,
  staffRoles: { asystent: 1, fizyczny: 1, bramkarze: 1, analityk: 0, mlodziez: 1, kierownik: 1, fizjoterapeuta: 1, skaut: 0 },
  staffTierBonus: -3, coachBring: 0.05,
  coachGen: 0.4, assistant: 2.3, coachThr: -0.3, coachPayMin: 2500, aiStartRep: -6,
  // Kariera trenera: mistrz grupy IV ligi (punkty reputacji)
  title: 0.6,
  // Właściciel: mnożnik dopłat i szansa wycofania miasta
  ownerTierMul: 1, cityWithdraw: 0.05, cityFloor: 0.1,
  ownerTypical: { miliarder: 0.35, prywatny: 0.18, spolka: 0.18, miasto: 0.2 }, // dopłata nowego właściciela (mln zł)
  // Media: próg „dużego” transferu i salda zagrożenia licencji
  newsFee: 5e4, newsDebt: -1.5e5,
  // Obozy (koszt względem Ekstraklasy), skauting (budżet startowy, poziom ligi)
  camps: 0.2, scoutMoney: [30000, 1500], scoutL: 6.4,
  // Kary dyscyplinarne (kibice, konferencje) jak w III lidze i 2 Lidze; sędziowie z listy III ligi; bez licencji PZPN
};
