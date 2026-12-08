# Analiza publicznych projektów piłkarskich (MIT) i co z nich wziąć

Stan Dec 8, 2026. Przeczytane: `GallagherAiden/footballSimulationEngine` (JavaScript, MIT, 186 gwiazdek, 2026-11-30)
oraz `eozgit/footballsim` (TypeScript, MIT, nowsza przeróbka poprzedniego). Pozostałe z listy: metadane (licencja,
opis, aktywność). Kodu nie kopiowano do repozytorium. Zasada: można czerpać pomysły, a kod MIT wolno użyć tylko po
zachowaniu informacji o licencji i autorze (plik `THIRD_PARTY.md`) i po zgodzie właściciela.

## 1. Licencje (co wolno)

| Projekt | Licencja | Wolno użyć kodu? | Uwagi |
|---|---|---|---|
| GallagherAiden/footballSimulationEngine | MIT | tak, z informacją o licencji | JavaScript, zgodny z naszym stylem |
| eozgit/footballsim | MIT | tak, z informacją o licencji | TypeScript: przy przenoszeniu trzeba zamienić na nasz JS |
| eozgit/footballsim-demo | MIT | tak | wizualizator, nie potrzebujemy |
| tbleckert/football-simulator | MIT | tak | TypeScript, symulator meczu, nie czytany |
| haeretici/soccer-js | MIT | tak | już omówiony wcześniej |
| crystal-cpp/CFM-1 | MIT | tak | C++, wczesny etap, nie czytany |
| RoboCup rcssserver | LGPL-3.0 | tylko z uwagą (LGPL wymaga udostępnienia zmian biblioteki) | C++, serwer robotów, tylko pomysły |
| FlavioMili/Player12 | GPL-3.0 | nie kopiować (GPL przenosi się na całą grę) | tylko pomysły |
| brenosss/touchlines | AGPL-3.0 | nie kopiować (AGPL najostrzejsza) | tylko pomysły |
| openai/skills | brak licencji | nie (brak zgody autora) | katalog umiejętności Codexa, nie silnik |
| bindaksu/gamedev-skills | MIT | tak | 41 umiejętności dla agentów, może pomóc w procesie testów |
| PixiJS | MIT | tak | nie potrzebujemy: grafika już działa dobrze |

## 2. GallagherAiden/footballSimulationEngine (MIT)

Model: dyskretny, co iterację. Piłka i zawodnicy poruszają się w ośmiu kierunkach świata (północ, północny wschód
itd.), a wybór kierunku kopnięcia to losowanie z tablicy. Zawodnicy mają wzrost i skok, ruch piłki zależy od siły
kopnięcia, jest zagrywka ręką i informacja, którą częścią ciała odbito piłkę.

Co mamy lepiej: nasz model jest ciągły (piłka w locie z wysokością i odbiciami, zawodnicy z bezwładnością i skrętem
łukiem, czasy dotarcia z trajektorii). Ich losowanie kierunku z tablicy jest znacznie grubsze.

Co warto wziąć jako pomysł (w naszych słowach):
- **Jeden zawodnik wykonuje akcję z piłką w jednym kroku.** Ich zasada: ruch piłki jest blokowany, gdy piłka jest w locie,
  a w jednym kroku tylko jedna akcja z piłką. U nas to jest po części w `play2v2.js`. Warto sprawdzić, czy nie ma
  przypadku dwóch zawodników dotykających piłki w tym samym kroku (test do dodania).
- **Część ciała, którą odbito piłkę** (głowa, pierś, noga, ręka): przy zagraniu ręką w polu karnym to ważne, dla
  kroku D i zdarzenia „ręka” (już na liście).
- **Wzrost i skok zawodnika** (wysokość zasięgu przy główce i interwencji bramkarza): u nas bramkarz ma zasięg rąk
  (`ACT.keeper`), ale zawodnik z pola nie ma wzrostu. Do rozważenia przy M5 (główki) i M6 (rożne).

## 3. eozgit/footballsim (MIT, TypeScript)

Przeróbka poprzedniego projektu, z podziałem na moduły: wybór akcji, ruch, rozstrzyganie piłki, bramkarz, stałe
fragmenty (`restarts.ts`, `penalties.ts`, `setFreekicks.ts`), przechwyty wzdłuż toru piłki (`collisions.ts`),
granice boiska (`boundaryHandler.ts`), sprawdzanie zależności między modułami (`.dependency-cruiser.cjs`).

Co mamy podobnie: podział na etapy (wybór akcji, ruch, rozstrzygnięcie), przechwyt wzdłuż toru piłki (`pass.js`),
bramkarz zanim uzna się gola (u nas: `goal.js` i `keeper.js`).

Co warto wziąć jako pomysł:
- **Kolejność sprawdzeń przy golu:** najpierw interwencja bramkarza, potem gol (u nas już tak działa).
- **Osobne moduły stałych fragmentów** (rzut wolny, karny, rożny, wznowienie od bramki) zamiast jednej funkcji:
  to uporządkuje M6 i krok D. Warto przeczytać `penalties.ts` i `restarts.ts` przed M6.
- **Sprawdzanie zależności między modułami** (`dependency-cruiser`): u nas odpowiada za to test „gra bez zmian”,
  ale automatyczna kontrola zależności (kto importuje kogo) mogłaby wykryć przypadkowe połączenie silnika z grą.

## 4. Czego nie robimy

- Nie przenosimy kodu TypeScript do JavaScript bez zgody właściciela. Przy zgodzie: osobny plik z komentarzem o źródle
  i licencji, zapisany w `THIRD_PARTY.md`.
- Nie przepisujemy modelu dyskretnego (ośmiu kierunków). Nasz model ciągły jest dokładniejszy i to jest przewaga.
- Nie kopiujemy stałych balansu z tych projektów: nasze liczby pochodzą z kalibracji na naszych danych [SZAC].

## 5. Propozycja dalszych kroków (do zgody)

1. Przeczytać przed M5: obsługę jednej akcji z piłką na krok (eozgit `ballActionHandler.ts`) i sprawdzić w naszym kodzie.
2. Przed M6: `penalties.ts`, `restarts.ts`, `setFreekicks.ts` z eozgit jako wzór organizacji stałych fragmentów.
3. Opcjonalnie: `bindaksu/gamedev-skills` do procesu testów (osobna decyzja, bo to narzędzia dla agentów, nie silnik).
4. Ustalić, czy chcemy kod MIT w projekcie (np. konkretne funkcje), czy tylko pomysły. Ta decyzja należy do właściciela.

## 6. Wynik porównania: obsługa akcji z piłką (eozgit `ballActionHandler.ts` kontra nasz `play2v2.js`), Dec 8, 2026

Czytałem: eozgit `src/lib/ballActionHandler.ts` (rejestr akcji `ACTION_STRATEGIES`, `syncBallToPlayer`,
`executeActiveBallAction`, `shotMade`) oraz nasz `src/engine/actions/play2v2.js` (zmienna `ctl`, `launch`,
`gainControl`, `newTouch`, `deflect`, `clearance`, `contacts`). Kodu nie kopiowano.

Wynik: **nic nie trzeba przenosić.** Nasz projekt rozwiązuje ten sam problem prościej i lepiej:
- U nich piłkę „trzyma” zawodnik przez synchronizację stanu i rejestr akcji; zabezpieczeniem jest to, że akcja
  wykonuje się tylko dla jednego zawodnika na krok. U nas jedna zmienna `ctl` pokazuje, kto ma piłkę, a w locie
  `ctl = null`. Dwóch właścicieli naraz jest niemożliwe z konstrukcji.
- U nich trafienie w celu strzału zależy od stałych (`checkShotAccuracy`). U nas celność wynika z umiejętności,
  presji i rozrzutu (`pass.js`, `keeper.js`).
- Wspólne sprawdzenie „ostatni dotykający” (u nich `updateLastTouchAndLog`) mamy w `newTouch` i `launch`
  z wykluczeniem krótkiego okna (`PS.touchExcl`), co chroni przed podwójnym liczeniem tego samego dotknięcia.

Co zostaje do zrobienia (małe, bez kopiowania):
- test: w jednym kroku najwyżej jeden zawodnik dotyka piłki (już jest w `m3.test.mjs` przy kontakcie luźnej
  piłki; warto rozszerzyć na przypadki z wybiciem, główką i odbiciem od obrońcy). Dodać przed krokiem M5.
- test: wykluczone okno dotknięcia po zagraniu nie liczy tego samego zawodnika dwa razy (przed M5).

Wniosek dla kroku M5: nie przepisujemy architektury z eozgit. Dopisujemy testy z powyższych dwóch punktów.

## 7. Ciekawe rozwiązania do wzięcia jako pomysły (Dec 8, 2026)

Czytałem (bez kopiowania): eozgit `penalties.ts` (wybór stałego fragmentu), GallagherAiden `actions.js` (wybór akcji
z tabel wag), eozgit `ballActionHandler.ts`, `tbleckert/football-simulator` (tylko nagłówek i strukturę plików).

**A. Stałe fragmenty z kontekstu, nie z jednej funkcji (eozgit).** Najpierw sprawdzane jest, czy piłka jest w polu
karnym i w którą stronę gra drużyna, dopiero potem wybierany jest wariant (karny, wolny bezpośredni, wolny pośredni,
wznowienie). Dla nas: M6 i krok D powinny mieć taki sam podział (kontekst → wariant → ustawienie obu drużyn). Wymaga
kroku decyzyjnego z jawnym wynikiem (np. „rzut wolny z pola, pozycja 22 m, na bramkę”), co ułatwia test każdego wariantu osobno.

**B. Dziennik decyzji zawodnika (inspiracja: `iterationLog` w obu projektach).** Każda decyzja z piłką zapisuje
listę rozważonych opcji z wynikiem (np. „podanie do X: 0,31; dryblink: 0,12; strzał: 0,05, wybrano podanie”).
Dla nas to bardzo przydatne przy kalibracji i przy podglądzie: właściciel widzi, dlaczego zawodnik podał, a nie strzelił.
Koszt: tylko przy nagrywaniu (`record`), bez wpływu na wynik. Dodać po M5 jako dodatek do podglądu.

**C. Przestroga: twarde progi (GallagherAiden).** Ich wybór strzału zmienia się przy progach typu „strzelanie
powyżej 85” lub „blisko linii”. To nieciągłość. U nas robimy to płynnie (sigmoid, testy płynności), więc tego nie
przenosimy. Ta przestroga potwierdza naszą zasadę z testami płynności.

**D. Kontrola zależności między modułami (eozgit, `dependency-cruiser`).** Przy kilku nowych modułach (M5, M6)
warto wykrywać przypadkowe importy między silnikiem akcji a grą (już mamy test „gra bez zmian”, ale nie pilnuje
kierunku zależności). Dodać osobny test importów przed M5.

**Czego nie bierzemy:** tabel wag decyzji z progami (C), dyskretnych kierunków piłki (A z porównania wcześniej),
sztywnej celności strzału (`checkShotAccuracy`). Nasze rozwiązania są dokładniejsze.

**Propozycja do zgody:** przed M5 dopisać do planu: punkt B (dziennik decyzji) i punkt D (test zależności). Punkt A
wejdzie w plan M6 (stałe fragmenty).
