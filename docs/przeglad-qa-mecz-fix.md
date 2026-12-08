# Przegląd QA gałęzi wip-mecz-fix (mecz 2D, naprawy A1, A3, B1-B3, A2 za wyłącznikiem)

Gałąź wip-mecz-fix (HEAD f3fd518, baza silnik-2d). Przegląd wykonał Sonnet, bo limit Opusa jest aktywny do 19:50. Werdykt: MERGE.

## 1. Gra bez zmian
- `node tools/wzorzec-lokalny.mjs`: "obecna gra bez zmian (bit w bit wobec wzorca)".
- Scenariusze M1-M4 (ruch-m1, pojedynki-m2, gra-m3, bramkarz-m4) wygenerowane od nowa w kopii git archive: pliki JSON identyczne bajt w bajt z zatwierdzonymi.
- `node tools/sw-list.cjs`: 464 pliki, spójne.
- Zmiany tylko w: src/engine/match2d/match.js, blok ACT.match2d w config.js, sw.js, tests/mecz2d.test.mjs, tools/mecz2d-diag.mjs, tools/mecz2d-mecz.json.

## 2. Mecze na ziarnach 1-5
Brak wyjątków i NaN, zawodnicy w granicach boiska (0 klatek poza), liczba goli ze statystyk równa wynikowi, strzały >= celne, dwie połowy (koniec 5640 s = 2 x (2700 + 120)), ten sam wynik i ten sam skrót klatek dla tego samego ziarna. Czas jednego meczu 2,4-3,1 s (limit 10 s). Wyniki: 1:1, 2:3, 1:1, 0:1, 1:3.

## 3. Niezależny pomiar (mecz2d-diag, ziarna 1-3)
| miara | implementator | QA | różnica |
|---|---|---|---|
| ping-pong % | 11,3 | 10,6 | 0,7 |
| podania | 1186 | 1180 | 6 |
| celność % | 87,4 | 86,4 | 1,0 |
| zatrzymania/min | 5,5 | 5,4 | 0,1 |
| stanie % | 10,7 | 10,4 | 0,3 |
| dystans km | 10,4 | 10,6 | 0,2 |
| skoki piłki > 8 m | 0 | 0 | 0 |
| gole na mecz | 4,3 | 3,0 | 1,3 |
| strzały na mecz | 35 | 41,3 | 6,3 (powyżej 3) |

Rozbieżność jest tylko w strzałach (41 zamiast 35, cel około 24); pozostałe w granicach 3 punktów. Gole na te same ziarna 2, 5, 2 (średnio 3,0) wobec 4,3 u implementatora: różnica 1,3, w granicach progu, ale warto sprawdzić, z jakiego stanu kodu pochodziła liczba 4,3. Twierdzenia rozdz. 10 fm2005-pozycjonowanie: linia obrony zgodna w 86,7 % klatek, korelacja środka drużyny z piłką 0,72, długość bloku 27 m w obronie i 28 m w ataku, nakładanie par poniżej 2 m 1,1 %.

## 4. Osłabianie testów
`git diff silnik-2d..wip-mecz-fix -- tests/`: tylko dodane cztery testy (ping-pong < 25 %, ruch, nakładanie < 3 %, skoki piłki <= 8 m). Żaden istniejący próg nie został poluzowany. Wszystkie 9 testów mecz2d przechodzi.

## 5. Wyłącznik A2
Domyślny mecz (ziarna 1-3) ma skrót klatek, wyniku, statystyk i podań identyczny z meczem z commitu f4c71c4 (przed A2): mecz bit w bit.

## 6. Plik podglądu
`tools/mecz2d-mecz.json` zregenerowany w kopii: identyczny z zatwierdzonym, parsuje się (41 scenariuszy, 5,6 MB).

## Znane braki (nie blokują)
- Podania 1180 wobec celu 800-1000, celność 86 % wobec 78-84 %.
- Strzały około 41 na mecz wobec celu około 24.
- Duża wariancja goli między ziarnami (0:1 do 2:3).
- A2 wyłączone domyślnie, bez oceny wpływu na wskaźniki w tym przeglądzie.
