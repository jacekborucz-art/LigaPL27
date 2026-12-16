# Mecz 2D: ustawienie przy rzucie wolnym blisko bramki (dokument decyzji)

Dec 16, 2026. Kod: `src/engine/match2d/freekick.js` (role i miejsca), haki w `src/engine/match2d/match.js`
(`fkSetup`, `fkUnready`, `fkLog`), liczby w `ACT.match2d.wo`, opcje w `ACT.match2d.tac` (fkBlock, fkLie, fkMark).
Testy: `tests/mecz2d-wolne.test.mjs`. Sprawdzenie na blokach ziaren: `node tools/mecz2d-wolne.mjs --ziarna 1-34`.
Źródła: wzory właściciela (rysunek z murem za daleko od piłki, wzór obrony, tarcza zegara, strefy), znawca piłki
(agent Opus, Dec 16, 2026), analiza FM2005 tylko jako pomysły (bez kodu i liczb). Liczby szacunkowe oznaczone [SZAC].

## 1. Kiedy działa

- Rzut wolny (także po spalonym) dla drużyny atakującej, piłka przed linią bramkową rywala i do 40 m od środka bramki [SZAC].
- Tylko przy przepływie decyzji (`ACT.match2d.flow`), włączone domyślnie (`ACT.match2d.wolne: true`). Przy wyłączonym
  przepływie mecz bez zmian (strażnik bit w bit). Karny, rożny, aut i rzut wolny daleko od bramki bez zmian.

## 2. Tarcza zegara (kąt między osią boiska a linią środek bramki - piłka)

| Godzina | Kąt |
|---|---|
| 12 | 0-15° [SZAC] |
| 1 / 11 | 15-35° [SZAC] |
| 2 / 10 | 35-60° [SZAC] (narożnik pola karnego ok. 51°) |
| 3 / 9 | 60-90° |

Tarcza zastępuje wcześniejsze progi „z boku / pod kątem” (wielkość muru, strefy, blokujący).

## 3. Liczba zawodników w murze (odległość piłki od środka bramki)

| Godzina | do 18 m | 18-23 | 23-28 | 28-35 | 35-40 |
|---|---|---|---|---|---|
| 12 | 5 | 5 | 4 | 3 | 2 |
| 1 / 11 | 5 | 4 | 4 | 3 | 1 |
| 2 / 10 | 4 | 3 | 2 | 1 | 0 |
| 3 / 9 | 2 | 2 | 1 | 1 | 0 |

Wszystko [SZAC]. Kąt ponad 80° i piłka bliżej niż 2 m od linii końcowej: bez muru.
Jeden zawodnik to nie mur, tylko zasłona dośrodkowania (rola `blk1`): stoi w miejscu kotwicy, ale nie liczy się w statystyce
murów (w piłce mur to co najmniej dwóch; test `mecz2d.test.mjs` też tak zakłada).

Mur: 9,15 m od piłki plus 0,25 m zapasu na dojście [SZAC], na prostej prostopadłej do linii piłka - środek bramki,
odstępy ok. 0,6 m. Kotwica (najwyżej skaczący) w jednej linii z bliższym słupkiem (0,3 m na zewnątrz), reszta w stronę
środka bramki. Bramkarz za murem przy dalszej części bramki (jak dotąd).

## 4. Obrona poza murem (10 z pola), tryb mieszany (domyślny)

| Godzina | Strefa 1 (przy słupkach) | Strefa 2 | Krycie indywidualne | Strefa 3 (skraj) | Kontra |
|---|---|---|---|---|---|
| 12 (mur 5) | 0 | 0 | reszta (ok. 3) | 1 | 1 |
| 1 / 11 (mur 4) | 1 (dalszy słupek) | 0 | reszta (ok. 3) | 1 | 1 |
| 2 / 10 (mur 3) | 2 (oba słupki) | 0 | reszta (ok. 3) | 1 | 1 |
| 3 / 9 (mur 2) | 2 | 0 | reszta (ok. 4) | 1 | 1 |
| 3 / 9 (zasłona 1) | 2 | 1 (dalszy narożnik) | reszta | 1 | 1 |

Strefa 4 (środek przed polem, 21 m) tylko przy ponad 5 wbiegających. Kryjący ponad liczbę wbiegających idą do wolnych
punktów stref. Punkty (d od linii bramkowej, b w bok od osi, + strona bliższego słupka) [SZAC]:
bliższy słupek (1,5; +4,5), dalszy słupek (4; -5), przed polem bramkowym (6; +1), strefa 2 (12; -13 i +13),
skraj (17,5; -6), strefa 4 (21; 0), kontra 51 m od bramki, 15 m w bok po dalszej stronie.

- Krycie: kryjący stoi ok. 1 m (0,8-1,5 m) od swojego napastnika, od strony bramki i lekko od strony piłki; najlepsi
  w powietrzu kryją najlepszych w powietrzu (poprawka wobec FM2005, który cech nie czytał).
- Wolna strefa bramkarza: d poniżej 4 m i |b| poniżej 3,66 m, żaden obrońca [SZAC].
- Linia kryjących równa (rozrzut do 2 m); wysokość linii obrony (m od bramki, z głębokości piłki) [SZAC]:

| Głębokość piłki | Z boku (2/10, 3/9) | Pod kątem i środek (12, 1/11) |
|---|---|---|
| do 12 m | 7 | 7 |
| 12-20 | 11 | 9 |
| 20-28 | 13 | 12 |
| 28-35 | 15 | 13,5 |
| dalej | 17 | 15 |

Przy 12 i 1/11 linia nie stoi przed murem (najwyżej na jego wysokości), najmniej 6 m od bramki.

Tryb strefowy (opcja): wszyscy poza murem, skrajem i kontrą na punktach stref i na linii obrony co ok. 4,5 m.
Tryb indywidualny (opcja): kryją wbiegających, potem zawodnika na skraju i blokujących; nadmiar przy słupkach.

## 5. Atak (10 z pola)

| Godzina | Wykonawcy | Blokujący (opcja, mur 3+) | Wbiegający | Skraj | Z tyłu |
|---|---|---|---|---|---|
| 12 | 2 | 2 | 3 | 1 | 2 |
| 1 / 11 | 2 | 2 | 3 | 1 | 2 |
| 2 / 10 | 2 | 1 | 4 | 1 | 2 |
| 3 / 9 | 2 | 0 | 5 | 1 | 2 |

- Drugi wykonawca 2,2 m w bok i 1 m za piłką [SZAC]; jedyny poza wykonawcą bliżej niż 4 m od piłki.
- Blokujący 1,2 m za ostatnim z muru, kolejny co 1,5 m, po stronie środka bramki (zasłania bramkarzowi). Wyłączeni idą do wbiegających.
- Wbiegający 0,5 m przed linią obrony (na pozycji dozwolonej), co 4 m w poprzek wokół b = -1, w granicach b od -12 do +10,
  co najmniej 10,5 m od piłki [SZAC]. Najlepszy w powietrzu najbliżej środka.
- Skraj pola: 20 m od bramki, 9 m w bok po dalszej stronie [SZAC]. Z tyłu: jeden 2,5 m za kontrującym rywalem, drugi
  w środku 57 m od bramki rywala (rywali z przodu + 1) [SZAC].

## 6. Leżący za murem (opcja, domyślnie wyłączona)

Godziny 12 i 1/11, 17-25 m, mur co najmniej 4, wykonawca ze stałymi fragmentami co najmniej 14 [SZAC]; leży 0,8 m za
środkiem muru i zatrzymuje strzał po ziemi (do 0,35 m wysokości, 0,6 m od niego) pod skaczącym murem. Kosztem zawodnika do
kontry. Z boku nigdy.

## 7. Przepisy i zakazy (sprawdzane w `fkCheck`)

- Obrońcy co najmniej 9,15 m od piłki; sędzia czeka z gwizdkiem najwyżej 6 s dłużej niż zwykle [SZAC], aż wszyscy stoją.
- Napastnicy co najmniej 1 m od muru 3+ (w planie 1,5 m, blokujący 1,2 m).
- Bez zawodnika obok muru bez zadania, bez zawodnika do 4 m od piłki poza wykonawcami, bez obrońcy między murem a piłką,
  bez napastnika na spalonym w chwili wykonania, nikt dalej niż 5 m od miejsca roli.
- Odstęp par co najmniej 1,5 m (właściciel; znawca proponował 1 m), poza murem z blokującymi (1 m z przepisu)
  i parą kryjący - kryty (0,5 m).
- Mur i napastnicy przy murze: zero naruszeń w każdym rzucie wolnym; pozostałe zakazy liczone w raporcie bramki.

## 8. Opcje taktyki drużyny

`teamFromSquad(..., tactics)` (teams2d.js) dopisuje domyślne: `fkBlock: 'on'` (blokujący), `fkLie: 'off'` (leżący),
`fkMark: 'mixed'` (krycie: `mixed`, `zone`, `man`). Opcje ataku z taktyki drużyny wykonującej, obrony z taktyki broniącej.
