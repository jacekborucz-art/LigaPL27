# Przegląd QA: wip-mecz-stale (mur, rzuty karne, taktyka w meczu 2D), Dec 8, 2026

Gałąź `wip-mecz-stale` od `silnik-2d` cf93035, commity 9c35c79 (mur i karne), 94604a7 (taktyka), f3a8662 (dziennik).
Plan i decyzje: `docs/plan-mecz-mur-karne-taktyki.md`; spec `docs/zespol-ai-2d.md` rozdz. 2, 3, 6, 7 (plik na gałęzi
`wip-mecz-2`, commit 160c63a). Przegląd tylko do odczytu, pomiary w kopiach `git archive` poza repozytorium.

**Werdykt: MERGE.** Gra bez zmian, mecz stabilny, mur i karne działają z fizyki toru piłki i keeper.js, taktyka
wyraźnie zmienia przebieg, opcja średnia bit w bit. Braki niżej (W1-W3) nie psują niczego; idą do następnej rundy.

## 1. Gra bez zmian

- `node tools/wzorzec-lokalny.mjs`: „obecna gra bez zmian (bit w bit wobec wzorca)”.
- Zmiany w `src/` tylko: `src/engine/match2d/` (match.js, setpieces.js nowy, teams2d.js, viewer.js) i blok `ACT.match2d`
  w `src/engine/actions/config.js` (hunki od linii 723; CRLF zachowane, `git ls-files --eol`: i/crlf w/crlf).
  `fkEdge` usunięte i nigdzie nieużywane.
- Scenariusze M1-M4 (`ruch-m1`, `pojedynki-m2`, `gra-m3`, `bramkarz-m4`) wygenerowane od nowa w kopii git archive:
  identyczne bajt w bajt (`cmp`). `node tools/sw-list.cjs` w kopii: `sw.js` identyczny (v0.3-9612baac53, 465 plików).
- Pełny `node --test tests/*.test.mjs`: 1361/1367. Cztery złote testy (engine2, enginePipeline x2, tactix) padają tak
  samo na `silnik-2d` (sprawdzone w kopii: znany problem złotych testów z chmury, `decyzje-zawodnika.md` rozdz. 9).
  Dwa testy czasu (matchEngine 10 ms, uefa 15 s) padły tylko przy równoległym obciążeniu; uefa osobno przechodzi.
- `tests/mecz2d.test.mjs`: 15/15.

## 2. Mecz, ziarna 1-5 (Legia 4231 - Lech 433)

| Ziarno | Wynik | Czas (s) | Gole = zdarzenia = statystyki | NaN | Poza boiskiem | Deterministyczny |
|---|---|---|---|---|---|---|
| 1 | 0:0 | 3,5 | tak | 0 | 0 | tak |
| 2 | 1:1 | 3,1 | tak | 0 | 0 | tak |
| 3 | 0:3 | 2,8 | tak | 0 | 0 | tak |
| 4 | 2:3 | 3,2 | tak | 0 | 0 | tak |
| 5 | 0:0 | 3,3 | tak | 0 | 0 | tak |

Bez wyjątków; skrót klatek, zdarzeń i wyniku (sha1) taki sam przy drugim liczeniu. Pod pełnym obciążeniem do 11 s
(pierwszy mecz z rozgrzewką), bez obciążenia 2,8-3,5 s.

## 3. Mur

- Liczba (`setpieces.js` wallSize, `config.js` wallN): 36 m 0, 35 m 2, 30 m 2, 28 m 3, 25 m 3, 22 m 4, 20 m 4,
  16 m 5, 15 m 5, 10 m 5 (zgodnie ze spec 6.4; granice 28, 22, 16 m przypisane do większego muru). Przy kącie
  poniżej 12 st. najwyżej 2 (odstępstwo opisane w Decyzjach).
- Odległość: 4000 ustawień 18-28 m: zawodnicy muru 9,150-9,379 m od piłki (prosta prostopadła 9,15 m, skrajni
  minimalnie dalej). W meczach (`res.setPieces`, test 11) w chwili wykonania na miejscach, co najmniej 9,1 m.
- Bramkarz: w 4000 ustawieniach zawsze na linii piłka - środek bramki, 1 m od linii (odstępstwo od „bliższego słupka”
  ze spec 6.4, decyzja architekta).
- Blok z toru, bez teleportu: `wallBlock` liczy położenie piłki na torze (`pathAt`) w chwili mijania zawodnika
  i sprawdza odległość od jego rzeczywistego położenia `q.st` (setpieces.js:71-88); w meczu piłka leci torem strzału
  do chwili bloku (match.js:986-997, `flight.shot.block`, `tEv = wb.tb`). W meczach (ziarna 2-4) w chwili zdarzenia
  „Mur: ... blokuje” piłka 0,45-0,69 m od najbliższego zawodnika (klatki co 0,2 s).
- Mur w złym miejscu nie blokuje: ten sam zestaw 4000 strzałów, mur na miejscu 10,1 % bloków; mur przesunięty o 6 m
  od bliższego słupka 0,2 %; mur za piłką 0,0 %. Zawodnicy muru wyłączeni z losowego bloku (`q.wall`, match.js:1004).
- Strzał nad murem możliwy: strzał górą, mur stojący blokuje 8,3 %, skaczący 30,5 %; gol nad murem 2,3-2,9 %
  (`node tools/mecz2d-stale.mjs 4000 1` i `4000 7`: mur 19,7 / 20,0 %, gol 4,5 / 4,3 %).
- **W1 (do następnej rundy): strzał dołem nigdy nie przechodzi pod skaczącym murem.** Piłka strzału „dołem”
  (fkLowZ 0,2-1,0 m na linii bramkowej) jest na wysokości muru (9,15 m) na 0,54-2,34 m (mediana 1,58 m), a skok muru
  to 0,38-0,52 m. Z 222 strzałów dołem zablokowanych przez stojący mur 0 przechodzi pod skaczącym; skaczący mur
  blokuje strzały dołem częściej (14,7 %) niż stojący (12,3 %). Mechanizm w `wallBlock` jest poprawny (test 13
  na strzale po ziemi), ale w meczu nieosiągalny, a mylny skok muru nie ma kosztu. Poprawka: cel wysokości strzału
  dołem liczony na wysokości muru (albo niski tor z małym vz), potem pomiar „pod murem”.

## 4. Rzuty karne

- Punkt 11 m na środku, bramkarz 0,2 m przed linią na środku, reszta poza polem karnym (17,5 m) i łukiem 9,15 m;
  sędzia czeka (match.js:1370, najdłużej deadMax). Test 12 sprawdza ustawienie w chwili wykonania.
- Rozstrzygnięcie: `penaltyPlan` (setpieces.js:109-127) losuje tylko decyzje (strona, róg albo środek, wysokość,
  prędkość, bramkarz zostaje albo rzuca się); brak procentu gola. Strzał przez `scatterShot`, wynik z
  `resolveShot` (keeper.js) i goal.js (match.js:1027); bramkarz w chwili strzału sunie 3,5 m/s w wybraną stronę
  (match.js:983). Zasada właściciela spełniona: wynik z fizyki strzału i decyzji bramkarza.
- Dowód, że decyzja bramkarza działa przez fizykę: bramkarz w dobrą stronę gol 53,8 %, w złą 87,1 %, zostaje 63,4 %.
- Jeden karny = jedno wywołanie `shoot` (match.js:1393-1400), bez pętli; dobitka po obronie to zwykła gra.
- Zdarzenia i statystyki: `karny` = `karny-wynik` = penalties, strzały `pen` = penalties (test 10). Przykład ziarno 2:
  karny 72', strzał 12 s później, gol, penGoals 1, spGoals 1.
- Pomiar: 4000 karnych 69,3 % (ziarno 1) i 70,3 % (ziarno 7) goli wobec 75-78 % ze spec 6.5 (otwarte, W3).

## 5. Taktyka

- Opcja średnia bit w bit: ziarna 1-3, skrót meczu taki sam w 9c35c79 (przed taktyką), 94604a7 i na gałęzi
  z `{ line: mid, pressing: mid, tempo: normal, passing: mixed, width: normal }` (3878db7d3214, 8c291382ec2d,
  10430c2e57ec). Nazwy opcji zgodne z `src/data/instructions.js`.
- Zakresy wobec spec: linia wysoka 38-50 / 30-42, niska 18-28 / 16-24 (tabela 2.1, dokładnie); LP 30 i 35 w zakresie
  30-55; czas z piłką 0,6 i 1,0 s w zakresie 0,6-1,0 (rozdz. 7); niski blok 1 naciskający (3.1). Odstępstwa opisane
  w Decyzjach: górna granica strefy nacisku LPmax 95 m przy wysokim pressingu (spec: do 75 m), wysoki pressing ma LP 35
  niżej niż średni 40. Szeroko bez piłki 47,3 m (spec dla średniej 38-46 m), wąsko z piłką 46,6 m (spec 54-62 m):
  zakresy spec dotyczą opcji średniej, więc to nie błąd.
- `node tools/mecz2d-taktyki.mjs 1-3` (A 433 wysoko, krótko, szeroko; B 442 nisko, szybko, długo, wąsko): naciski
  609,3 / 257,7, posiadanie 47,7 / 34,4 %, podania 522,7 / 444,7, długie 60,3 / 82,3, odbiory 55,0 / 26,7, linia
  36,0 / 23,2 m, szerokość z piłką 55,6 / 46,6 m, bez piłki 47,3 / 39,1 m, podania rywala 632 / 800, strzały
  25,3 / 25,0. Liczby programisty potwierdzone co do dziesiątej części.

## 6. Testy

- `git diff silnik-2d..wip-mecz-stale -- tests/`: 153 linie dodane, 0 usuniętych; żaden próg nie poluzowany.
- Nowe testy w `tests/mecz2d.test.mjs`: mur i karne w zdarzeniach zgodne ze statystykami; mur ustawiony w chwili
  wykonania; ustawienie przy karnym; geometria muru (liczba, 9,15 m, skok i stanie); karne 60-85 % z keeper.js
  (3000 strzałów); dwie taktyki dają różny przebieg.
- Mutacje (kopia, `tests/mecz2d.test.mjs`):

| Mutacja | Wynik |
|---|---|
| A: bez bloku muru w meczu (`const wb = null`, match.js:986) | **przeżyła** (15/15) |
| B: bez muru (`buildWall` zawsze `return`) | zabita (testy 10, 11, 15) |
| C: bramkarz przy karnym bez ruchu w wybraną stronę (`gk.st.vy = 0`, match.js:983) | **przeżyła** (15/15) |
| D: karny zawsze gol (bez keeper.js) | zabita tylko przypadkiem (test 4, gole 0-8) |
| E: linia obrony bez taktyki (`C.lineDef` zamiast `K.lineDef`, match.js:285-286) | zabita (test 15) |
| F: mur 6 m zamiast 9,15 m | zabita (testy 11, 13, 15) |

- **W2 (do następnej rundy):** brak testu meczowego na blok muru (np. 20 meczów: wallBlocked > 0 i każdy blok muru
  z piłką przy zawodniku muru) i na decyzję bramkarza przy karnym (seria z `guess` = strona i = przeciwna: różnica
  goli co najmniej 20 p.p.; obecny test 14 przechodzi także bez ruchu bramkarza). Test „karny zawsze gol” wymaga
  sprawdzenia, że w 20 meczach są karne obronione albo niewykorzystane (albo serii z `playMatch`).

## 7. Sprawy otwarte (nie blokują)

- W3: karne 69-70 % goli wobec 75-78 % (bramkarz M4 sięga rogu ze środka za często; poprawka w keeper.js, kalibracja).
- Skrajne zestawienie taktyk: 39 strzałów i 6,3 gola gospodarzy na mecz (kalibracja razem z liczbą strzałów).
- Rożne ok. 1,4 na mecz (cel ok. 9), ziarna 1-5: 2, 1, 2, 2, 0 łącznie; następna runda.
- Nastawienie, krycie, agresja w odbiorze oraz kontratak (`counter` w instructions.js) bez wpływu w meczu 2D.
- W1 (strzał pod skaczącym murem 0 %) i W2 (dwie przeżyte mutacje) jak wyżej.
- Drobne: etykieta „Mury (rywala)” w `tools/mecz2d.mjs` liczy mury ustawione przez drużynę w tej kolumnie.
- Nic z tego nie psuje meczu ani gry; scalenie bez warunków.

## 8. Podgląd

`node tools/mecz2d.mjs` w kopii: `tools/mecz2d-mecz.json` identyczny z zatwierdzonym, parsuje się (version, pitch, dt,
scenarios: 41 scenariuszy, 5,4 MB).

## Polecenia

```
node tools/wzorzec-lokalny.mjs
git archive wip-mecz-stale | tar -x -C <kopia>; cd <kopia>; node tools/ruch-m1.mjs; node tools/pojedynki-m2.mjs;
  node tools/gra-m3.mjs; node tools/bramkarz-m4.mjs; node tools/sw-list.cjs; node tools/mecz2d.mjs; cmp ...
node --test tests/mecz2d.test.mjs
node tools/mecz2d-stale.mjs 4000 1
node tools/mecz2d-taktyki.mjs 1-3
```
