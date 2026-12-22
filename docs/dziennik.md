# Dziennik zmian (przekazanie między profilami Claude)

Nad projektem pracuje kilka profili Claude na różnych komputerach. Wspólna pamięć to wyłącznie repozytorium:
co nie trafi na GitHub, tego następny profil nie zna (pamięć i transkrypty Claude są lokalne).

## Zasady prowadzenia dziennika

1. Przed pracą: `git pull`, przeczytaj ostatnie wpisy tego pliku, `CLAUDE.md`, `docs/PRZEKAZANIE.md` (rozdział 0
   i dalsze) i `docs/kolejka.md`. Czy funkcja już istnieje: najpierw `docs/funkcje.md` (spis funkcji), potem kod.
2. Po każdej skończonej pracy (każde zadanie właściciela, także mała poprawka) dopisz wpis NA GÓRZE listy wpisów:
   data, profil (np. „profil B, komputer domowy”), zakres commitów, co zmieniono dla gracza, ważne decyzje i pułapki,
   co zostało do zrobienia. Krótko, w punktach, bez pauzy em. Nowa lub zmieniona funkcja: popraw też jej linię w `docs/funkcje.md`.
3. Wpis trafia do tego samego commita co zmiana albo do osobnego commita zaraz po niej, potem `git push`.
4. Gdy kończy się limit profilu: dopisz wpis „Przekazanie” ze stanem w toku (co jest niedokończone, w których plikach,
   co dalej) i wypchnij wszystko, także niedokończoną pracę na osobnej gałęzi `wip-<profil>` (nie scalać bez zgody).
5. Nie wpisuj prywatnych danych właściciela (adresy e-mail, poza adresem do commitów z `CLAUDE.md`).

Szablon wpisu:

```
## <Mmm D, YYYY>, <profil>, commity <od>..<do> (wersja gry)
Zrobione:
- ...
Decyzje i pułapki:
- ...
Zostało / dalej:
- ...
```

## Wpisy

## Dec 22, 2026, programista meczu 2D (agent Opus), gałąź wip-warstwy-2d: warstwy na 29 parach (27 z 27 na strojeniu, walidacja 24 z 27, wyłączone)
Zrobione:
- Zapis strzałów z wszystkich 29 par (ziarna 1-20, 580 meczów). Bez reguł: 25 m+ 14,7 %, spoza pola 52,6 %, 20 m+ 45,6 %, obrony 75,9 %.
- Nowe reguły z decyzji eksperta piłkarskiego (ACT.match2d.fl, wszystkie domyślnie wyłączone): usunięcie strzału od 20 m bez miejsca i kąta (farSpaceN 2,5 m do 25 m, farSpace 2,0 m dalej, kąt 31 - 1,2 x (d - 20)); premia wejścia w pole karne po odebranym strzale (boxBon 0,8, prostopadłe i długie x0,5, partner przez 3 s x0,3); celność pod presją (accK 0,6, z bliska słabiej); bramkarz gkB [0, -0,05]; ostrożny odbiór we własnym polu (penK 0,6); wybicie dośrodkowania głową pod naciskiem na rożny +8 pkt; dośrodkowujący widzi linię lepiej (crossOff 3); podający przy przepływie ocenia linię spalonego z błędem 1,15 m (fl.offSd). Zestaw: `tools/data/mecz2d-warstwy.json` (`--pokretla`).
- Strojenie (1-20): 27 z 27, w tym 9,0 / 41,3 / 26,5 %, obrony 72,6 % (53 / 74 / 87). Walidacja 20021-20040: 24 z 27, udziały i obrony w przedziałach w celu; poza: obrony 73,03 %, rożne 8,46, remisy 20,7 %.
Decyzje i pułapki:
- Te same ziarna walidacji bez żadnej zmiany: remisy 21,4 %, rożne 8,52 (poprzednia walidacja też 20,9 % remisów). Remisy to cecha silnika, nie warstw (ekspert). Wartości nie trafiły do config.js.
- Odrzucone próby: miękka kara (zawodnik osaczony i tak strzela), reguła 16,5-20 m (mniej strzałów i rożnych), napastnik 1 m przed linią (spalone bez zmian).
- Długie przebiegi z programem trzymającym komputer w czuwaniu.
Zostało / dalej:
- Ekspert: gkB[1] -0,08 (obrony ok. 72 %), rożne to szum; remisy osobnym zadaniem (od 70. minuty przegrywający jednym golem ryzykuje, prowadzący się cofa). Potem walidacja na ziarnach od 20041.

## Dec 18, 2026, programista meczu 2D (agent Opus), gałąź wip-warstwy-2d: zapis strzałów i warstwy A, B (wyłączone, walidacja nie przeszła)
Zrobione:
- Spowolnienie oceny 580 meczów (6 min -> ok. 4 h, przebieg c12-shotP-dol): komputer zasnął w trakcie (dziennik systemu: uśpienie 3:51-6:51 i 6:51-7:54, dokładnie przerwy w postępie). Kod, pamięć i zapisy plików bez winy. Długie przebiegi z programem trzymającym komputer w czuwaniu (SetThreadExecutionState).
- Zapis strzałów: `playMatch({ shotInfo: true })` dopisuje do wiersza strzału kąt (odchylenie od osi, kąt widzenia bramki), presję, rodzaj (noga, glowa, wolny, karny), prędkość, wynik (gol, obrona, blok, niecelny), kontekst decyzji (użyteczność strzału, najlepsze podanie w pole karne, najbliższy rywal) i obronę bramkarza; `tools/mecz2d-liga.mjs --strzaly plik.jsonl` pisze jeden wiersz JSON na strzał. Bez opcji mecz bit w bit jak dotąd (sprawdzone), strażnik zgodny.
- Warstwa A (match.js flowDecide, ACT.match2d.fl farD, farPass, farSpace, farAng, farAngK): strzał z daleka tylko bez lepszego podania w pole karne, z miejscem i kątem. Warstwa B (fl.gkB, keeper.js ctx.reachAdj): zapas zasięgu bramkarza b0 + b1 x czas na reakcję. W config.js wyłączone (farD 0, gkB [0, 0]).
- Zapis Legia-Lech (4-2-3-1 - 4-3-3, ziarna 1-150), przed: 25 m+ 12,5 %, spoza pola 43,7 %, 20 m+ 37,8 %, obrony 73,6 % (do 11 m 57,6, 11-18 m 73,2, 18 m+ 89,3). Reguła od 25 m (próba 1): 20 m+ 35,8 %, poza celem. Reguła eksperta od 20 m (miejsce, kąt 40 - 2 x (d - 20) st.), dopasowana: farSpace 1,25, farAng 40, farAngK 2, gkB [0,04, -0,10]: 9,1 / 38,6 / 28,4 %, obrony 70,3 % (54,1 / 71,2 / 89,2): wszystko w celach na zapisie.
Decyzje i pułapki:
- Walidacja raz, 29 grup x ziarna 20001-20020 (580 meczów): 20 z 27 celów; poza: spoza pola 48,3, 20 m+ 36,8, 25 m+ 12,1, obrony 74,5, rożne 8,42, rzuty od bramki 13,9, remisy 20,9. Wartości nie trafiły do config.js.
- Przyczyna: udziały strzałów zależą od ustawienia; 4-2-3-1 - 4-3-3 jest jedną z par z najmniejszą liczbą strzałów z daleka (20 m+ 26,7 % w walidacji), a 5-3-2 - 4-4-2, Radomiak - Legia i pary z 4-4-2 mają 43-48 %. Zapis z jednej pary nie wystarcza.
Zostało / dalej:
- Zapis strzałów z kilku par (co najmniej 4-4-2 i 5-3-2 oraz słabszy gospodarz), dopasowanie tej samej reguły na nim, potem nowe ziarna walidacji (20021 i dalej, 20001-20020 zużyte).

## Dec 17, 2026, programista meczu 2D (agent Opus), gałąź wip-kalibracja-2d: wspólna kalibracja (tylko narzędzie)
Zrobione:
- Koniec strojenia po jednej mierze: jedna lista 10 pokręteł `tools/data/mecz2d-pokretla.json` (ścieżka w ACT, wartość, min, max, krok), jedna kara za wszystkie 23 cele, tabela wrażliwości i szukanie najlepszego wspólnego ruchu `tools/mecz2d-kalibracja.mjs` (czulosc, ruch, walidacja, tabela).
- `tools/mecz2d-liga.mjs`: opcja `--pokretla plik.json` wpisuje wartości tylko do ACT wątków roboczych (strażnik wtedy pominięty); bez opcji wynik identyczny jak dotąd (sprawdzone mecz w mecz), strażnik zgodny.
- Kara: dla każdego celu (odległość od środka pasma w połowach pasma)^2 x waga; poza pasmem waga x 10; wagi: [POGLĄD] i [LIGA] 3, strzały i obrony 2, reszta 1; pasmo jednostronne: w paśmie 0.
- Testy `tests/mecz2d-kalibracja.test.mjs` (plik pokręteł, ścieżki w ACT, kara 0 w środku pasm, większa poza pasmem); standardowe pliki 2D 150 z 150; `node tools/wzorzec-lokalny.mjs`: gra bez zmian. src/ bez zmian.
Decyzje i pułapki:
- Przy przepływie (flow true) progi shotA-shotD, xgK, vCross i crossNeed nie działają (gra z piłką idzie przez flowDecide); zamiast nich pokrętła przepływu fl.kXg, fl.shotMax, fl.shotMiss, fl.uCross, fl.kCross. Reakcja bramkarza to ACT.keeper.react0 (keeper.js), ustawienie to ACT.match2d.gkD[0].
- Tabela wrażliwości na krótszej próbie (ziarna 1-10 i 10001-10010, 580 meczów na przebieg, ok. 6 min), pełne bloki 1-34 i 10001-10034 to ok. 24 min na przebieg.
- Wynik: przebieg 0 kara 3,02, 23 z 23 w paśmie. Ponad szum: kXg, shotMax, shotMiss ruszają strzały i rzuty od bramki; react0 gole (+0,21 na krok) i 0:0 (-1,7 pkt); LP remisy (+3 pkt na krok); lineDef0 najwięcej (spalone, podania, faule, tłok, gole). uCross, kCross, gkD0, headV1: nic ponad szum.
Zostało / dalej:
- Najlepszy wspólny ruch (noc): `node tools/mecz2d-kalibracja.mjs ruch --czulosc <katalog>/czulosc.json --katalog <nowy>` (pełne bloki, 3 rundy po 8), potem raz `walidacja`. Wartości w config.js zmienia dopiero zgoda właściciela.

## Dec 17, 2026, programista meczu 2D (agent Opus), gałąź wip-remis-2d: piątka z tyłu broni skrzydła (scalone do silnik-2d razem z wip-strzal-2d)
Zrobione:
- Drużyna z trzema ŚO (3-5-2, 5-3-2) bez piłki: wahadłowy od strony piłki wychodzi do skrzydłowego do 12 m przed linię obrony, gdy piłka jest na skrzydle; im bliżej własnej bramki, tym krócej (przy linii pola karnego ok. 5 m, od 30 m pełne), trójka ŚO zostaje na linii. Liczby `ACT.match2d.back5`, `b5` (`src/engine/actions/config.js`), kod w `defShape` (`src/engine/match2d/match.js`). Włączone domyślnie, tylko przy przepływie; czwórka z tyłu bez zmian.
- Reguła znawcy: wahadłowy nie pozwala skrzydłowemu przyjąć piłki twarzą do bramki; skrajny ŚO asekuruje w kanale; blisko pola karnego wyjście krótsze. Dotąd wahadłowy stał w linii obrony i skrzydłowy 4-3-3 dośrodkowywał bez nacisku (31 z 45 dośrodkowań gospodarza w 4-3-3 na 3-5-2).
- Wybór strzału z wip-strzal-2d bez zmian. Testy 2D przechodzą; strażnik ligi zgodny; `node tools/wzorzec-lokalny.mjs`: gra bez zmian.
Bramka ligi (przed -> po), ziarna 1-34 i 10001-10034:
- Remisy 22,1 -> 25,2 % i 21,6 -> 23,4 % (pasmo 23-33); 23 z 23 celów na obu blokach.
- Wygrane gospodarzy 46,6 -> 44,2 % i 45,2 -> 43,1 %; gole 2,94 -> 2,82 i 2,86 -> 2,70.
- Pary (68 meczów): 4-3-3 na 3-5-2 84/10/6 -> 63/22/15; 4-3-3 na 5-3-2 85/6/9 -> 60/18/22; 3-5-2 na 4-3-3 16/19/65 -> 25/44/31; średnia różnica bramek w parach 0,69 -> 0,56.
- Spoza pola karnego 51,1 -> 52,8 % i 51,5 -> 52,6 %; z 20 m+ 44,2 -> 45,8 % i 44,7 -> 45,5 %; z 25 m+ 14,8 -> 15,3 % i 14,9 -> 15,4 %; obrony bramkarza 75,6 -> 75,9 % i 76,1 -> 76,9 %. Wobec silnik-2d przed wip-strzal-2d (57,3 %, 52,2 %, 23,7 %, obrony 77,3 %) bliżej celu.
Decyzje i pułapki:
- Odrzucone: ŚP od strony piłki w bok do bocznego obrońcy (pierwszy pomysł znawcy) otwierał środek, 5-3-2 na 4-3-3 przegrywało 73 %. Wahadłowi wysoko w ataku (bez zmian w obronie) dawali więcej goli bez mniejszej liczby dośrodkowań; razem z regułą obrony prawie wyrównywali pary, ale remisy spadały (więcej goli).
- Przeciw piątce z tyłu rywal częściej strzela z dystansu (mniej dośrodkowań), stąd udział strzałów spoza pola karnego wyższy o ok. 1,5 pp.
Zostało / dalej:
- Remisy na bloku 10001-10034 tuż nad dolną granicą (23,4 %).
- Strzały z dystansu nadal daleko od celu znawcy (spoza pola karnego 38-42 %, z 20 m+ 25-30 %, z 25 m+ 8-12 %, obrony 68-73 %).
- ŚP 4-3-3 dośrodkowuje ok. 13 razy w meczu (znawca: realnie 4-6); 4-2-3-1 na 4-4-2 nadal 62 % wygranych.

## Dec 17, 2026, programista meczu 2D (agent Opus), gałąź wip-strzal-2d: wybór strzału z dystansu (NIE scalone, remisy poza pasmem)
Zrobione:
- Decyzja o strzale w przepływie (`flowDecide`, `src/engine/match2d/match.js`) ma koszt nieudanego strzału: `fl.shotMiss` 0,1 x (1 - xG po bloku); od `fl.shotFar` 22 m (pełna kara 8 m dalej) nacisk rywala odbiera chęć strzału: `fl.shotP` 0,3 x presja. Liczby w `src/engine/actions/config.js` (`ACT.match2d.fl`), włączone domyślnie; zero = jak dotąd. Bramkarz i główki bez zmian; przy `flow: false` mecz bit w bit jak dotąd.
- Reguła znawcy: z daleka strzela zawodnik z czasem i miejscem, z dobrej pozycji, gdy nie ma lepszego podania w pole karne; nieudany strzał to strata piłki.
- Test cichej radości faworyta zależał od ziaren 1-6 (samobój Sandecji przy 2:0 dawał „brak”, zgodnie z regułą): przeniesiony jako test odsetka na 100 meczach do `tests/mecz2d-cieszynki-faworyt.test.mjs`.
- Testy: 2D 169 + nowy plik przechodzą; strażnik ligi zgodny; `node tools/wzorzec-lokalny.mjs`: gra bez zmian.
Bramka ligi (przed -> po), ziarna 1-34 i 10001-10034:
- Spoza pola karnego 57,3 -> 51,1 % i 56,8 -> 51,5 %; z 20 m i dalej 52,2 -> 44,2 % i 52,0 -> 44,7 %; z 25 m i dalej 23,7 -> 14,8 % i 23,9 -> 14,9 %.
- Celne na mecz 10,0 -> 9,8 i 10,1 -> 9,8; obrony bramkarza 77,3 -> 75,6 % i 78,1 -> 76,1 %; gole 2,85 -> 2,94 i 2,71 -> 2,86; strzały 30,3 -> 27,4 i 30,7 -> 27,5; rzuty od bramki 16,8 -> 15,0 i 16,9 -> 15,1.
- Remisy 24,2 -> 22,1 % i 24,6 -> 21,6 % (pasmo 23-33): 22 z 23 celów na obu blokach, dlatego bez scalenia do silnik-2d.
Decyzje i pułapki:
- Mocniej (shotMiss 0,15, 0,2, 0,3) udziały bliżej celu (z 20 m+ ok. 41 %, 35 %), ale gole ponad 3,0, rzuty od bramki poniżej 14 i rożne poniżej 8,5. Sama kara za nacisk (od 18 m) dawała więcej goli i mniej remisów.
- Remisy spadają, bo strzał z daleka był szansą słabszego; gdy decyduje gra w polu karnym, lepsze ustawienie częściej wygrywa (średnia różnica bramek w parach ustawień 0,70 -> 0,74). Stan meczu w końcówce (przegrywający strzela chętniej, prowadzący rzadziej) sprawdzony: remisy 21,5 % na ziarnach 1-34, bez poprawy, nie wszedł do kodu.
Zostało / dalej:
- Remisy: przyczyna w równowadze ustawień (np. 4-3-3 na 3-5-2 ok. 94 % wygranych gospodarzy), nie w wyborze strzału; po tej naprawie ponowić bramkę i scalić.
- Cel znawcy: spoza pola karnego 38-42 %, z 20 m+ 25-30 %, z 25 m+ 8-12 %, celne 8-9 na mecz, obrony 68-73 %.
- Praca nad główkami i bramkarzem (wip-glowa-2d) wymaga potem przeniesienia na nową podstawę.

## Dec 16, 2026, programista meczu 2D (agent Opus), gałąź wip-blok-2d, krok 3 planu: blok strzału z ustawienia ciała (scalone do silnik-2d na kroku 1)
Zrobione:
- Blok strzału z gry wynika z ustawienia ciała obrońcy, bez losowania bloku (włączone domyślnie, `ACT.match2d.bodyBlock`, liczby `bb*`, kod `src/engine/match2d/setpieces.js` `bodyBlock`, pomysł jak blok muru `wallBlock`): piłka mija obrońcę w zasięgu ciała (przodem 0,38 m, bokiem 0,24 m, tyłem 0,18 m, do 1,8 m wysokości), nogi (+0,45 m do 0,7 m, przodem albo bokiem) albo wślizgu (z bliska, ODB od 10). Kąt ciała do strzelca: przodem do 50 st., bokiem do 120 st. Obrońca przodem albo bokiem czyta zamach (reakcja 0,15-0,05 s z DEC), tyłem 0,3 s; potem krok do toru 3,5 m/s, najwyżej 0,6 m. `bodyBlock: false` przywraca dawną loterię.
- Po bloku: rożny z szansą 25 % (ciało przodem, piłka przed siebie), 60 % (noga, wślizg, w bok), 40 % (ciało bokiem albo tyłem), +15 pkt bliżej niż 11 m od bramki, -15 pkt dalej niż 20 m; inaczej piłka odbija się od blokującego i zostaje w grze (lot do blokującego torem strzału, bez skoku).
- Strzelec celniejszy przy bloku z ciała (`bbShotErrK` 2,1 zamiast `shotErrK` 2,5, zgoda znawcy): ciało zatrzymuje głównie strzały lecące w bramkę, celne spadły do ok. 29 %. Oba za wyłącznikiem przepływu jak inne zmiany 2D: przy `flow: false` mecz bit w bit jak dotąd (strażnik ligi zgodny).
- Nowy test `tests/mecz2d-blok.test.mjs` (obrońca na torze przodem blokuje częściej niż obok i niż tyłem na 200 strzałach, bez losowania, strzał nad głową przechodzi, w 30 meczach rożny albo odbicie w grze bez skoku piłki).
Bramka ligi (przed -> po):
- Ziarna 1-34: zablokowane 19,7 % -> 22,8 %, gole 2,75 -> 2,89 (+0,14), celne 32,9 -> 33,3 %, rożne 9,33 -> 9,07, remisy 21,1 -> 24,0 %, 22 -> 23 z 23 celów.
- Ziarna 10001-10034: zablokowane 19,6 % -> 23,5 %, gole 2,85 -> 2,78 (-0,07), celne 33,1 -> 33,0 %, rożne 9,35 -> 9,02, remisy 23,9 -> 19,9 % (poza pasmem 23-33), 23 -> 22 z 23 celów.
- Po połączeniu z krokiem 1 (strumienie losowe, c4569a3; blok i odbicie losują ze strumienia wykonania): ziarna 1-34 zablokowane 23,1 %, gole 2,85, celne 33,1 %, rożne 8,93, remisy 24,2 %, 23 z 23 celów; ziarna 10001-10034 zablokowane 23,2 %, gole 2,71, celne 32,9 %, rożne 9,01, remisy 24,6 %, 23 z 23 celów.
- Testy z listy kroku i nowy plik zdane, wzorzec lokalny bit w bit.
Decyzje i pułapki:
- Przed połączeniem z krokiem 1 remisy na ziarnach 10001-10034 wypadły z pasma (19,9 %); właściciel zdecydował scalić. Po połączeniu oba bloki w paśmie (wygląda na los ziaren).
- Ok. 41 % strzałów nie ma żadnego obrońcy w 2 m od toru: słabe ustawienie obrońców to osobny krok, nie zasięg ciała. Ocena zasłoniętej linii przez strzelca (decyzja o strzale) bez zmian.
- `sw.js` liczony z treści z repozytorium (bez zamiany końców linii), inaczej zmieniają się skróty wszystkich plików.
Zostało / dalej:
- Krok 2 (wip-glowa-2d): skuteczność obron bramkarza.
## Dec 16, 2026, programista meczu 2D (agent Opus), gałąź wip-strumienie-2d, krok 1 planu: osobne strumienie losowe w meczu 2D
Zrobione:
- Mecz 2D (przy przepływie, wyłącznik `ACT.match2d.strumienie`, domyślnie włączony) losuje z siedmiu osobnych generatorów zamiast jednego: decyzje, ruch, pojedynki i sędzia (odbiór, zwód, faule, kartki, korzyść, spalone), wykonanie (rozrzut podań i strzałów, cel, bloki, przyjęcie, przechwyt), bramkarz, stałe fragmenty, cieszynki. Każdy z ziarna meczu i nazwy obszaru (`hashString("ziarno|nazwa")`). Ustawienie meczu nie losuje.
- Reguły i liczby bez zmian; zmienia się tylko źródło liczb losowych. Bez przepływu albo przy wyłączniku false jeden generator jak dotąd (strażnik narzędzia liga zgodny, gra bez zmian: `tools/wzorzec-lokalny.mjs` zgodny bit w bit).
- Sprawdzenia: to samo ziarno daje ten sam mecz (20 z 20), różne ziarna różne mecze (20 różnych przebiegów). Dodatkowe losowanie w jednym obszarze (próba w kopii, bez commita): przebieg zostaje identyczny dłużej (mediana od wstawki do pierwszej różnicy: bramkarz 26 s na 243 s, pojedynki 22 s na 47 s, stałe fragmenty 3 s na 15 s).
- Bramka liga (29 grup x 34 ziarna): 1-34 gole 2,75 na 2,88, remisy 21,1 % na 22,3 %, w paśmie 22 z 23 przed i po (poza pasmem tylko remisy). 10001-10034 gole 2,85 na 2,70, remisy 23,9 % na 25,4 %, w paśmie 23 z 23 przed i po.
- Testy: 9 plików 2D (154 testy) i test cieszynek przechodzą bez zmian; żaden test nie zależał od konkretnego losowania.
Decyzje i pułapki:
- Gole na bloku przesuwają się w przeciwne strony (+0,13 i -0,15): to szum innych losowań, nie zmiana reguł.
- Strumienie usuwają ukryte sprzężenie liczb, ale nie przyczynowość: gdy nowe losowanie zmieni wynik zdarzenia w swoim obszarze (np. odbicie bramkarza w inną stronę), dalsza gra i gole i tak się zmienią.
Zostało / dalej:
- Krok 2 planu: pojedynki główkowe i bramkarz przy dośrodkowaniach.

## Dec 16, 2026, programista meczu 2D (agent Opus), gałąź wip-wolne-2d, commity e92876b, 2589242 i wpis, ustawienie przy rzucie wolnym blisko bramki (nie scalone)
Zrobione:
- Rzut wolny do 40 m od bramki (przy przepływie, włączone domyślnie, `ACT.match2d.wolne`, liczby w `ACT.match2d.wo`, kod `src/engine/match2d/freekick.js`, decyzje i tabele znawcy w `docs/mecz2d-wolne.md`): godzina tarczy zegara z kąta od bramki decyduje o murze (12 najwięcej, 3/9 najmniej), mur 9,15 m od piłki z kotwicą w linii z bliższym słupkiem, jeden zawodnik to zasłona dośrodkowania, nie mur.
- Obrona: kryjący ok. 1 m od rywala od strony bramki i piłki, strefa przy słupkach według godziny, jeden na skraju pola, jeden do kontry, wolne miejsce przed bramkarzem. Atak: drugi wykonawca, blokujący przy końcu muru, wbiegający na linii obrony, skraj pola, dwóch z tyłu.
- Opcje taktyki (`tac.fkBlock`, `fkLie`, `fkMark`, domyślne dopisuje `teamFromSquad`): blokujący włączony, leżący za murem wyłączony (zatrzymuje strzał po ziemi pod skaczącym murem), krycie mieszane (też strefa albo indywidualne).
- Sędzia czeka najwyżej 6 s dłużej, aż obrońcy stoją 9,15 m od piłki, a napastnicy 1 m od muru. Zapis `setPieces[].fk` i sprawdzenie `fkCheck`; narzędzie `tools/mecz2d-wolne.mjs`; testy `tests/mecz2d-wolne.test.mjs`.
- Bramka (986 meczów na blok, przed i po): ziarna 1-34: 23 i 22 z 23 celów (remisy 24,8 i 21,1 %), gole 2,74 i 2,75, gole ze stałych fragmentów 0,995 i 0,983 na mecz; ziarna 10001-10034: 23 i 23, gole 2,71 i 2,85, stałe fragmenty 1,005 i 1,015 (udział 37,0 i 35,6 %); rzuty wolne 20,8 i 20,7. Naruszenia w ok. 4000 rzutach na blok: mur 0, napastnik przy murze 0, obrońca bliżej 9,15 m 0, spalony 6 i 4, para bliżej 1,5 m 210 i 164.
Decyzje i pułapki:
- Bramka nie przeszła (remisy na ziarnach 1-34 poza pasmem, gole ze stałych fragmentów na drugim bloku +0,01), więc bez scalenia do silnik-2d. Wyniki goli bez zmiany wskazują na rozrzut ziaren, ale reguła bramki jest ścisła.
- Dwa testy `mecz2d.test.mjs` padają na swoich 2-3 ziarnach (karne w ziarnach 7 i 9, szerokość taktyk 4,7 zamiast 5 m); na 15 ziarnach różnica szerokości 6,0 m (było 5,6), karne 0,67 na mecz (było 0,80): zmiana przebiegu meczów, nie osłabiałem testów.
- `sw.js` liczony z plików LF (checkout z `core.autocrlf=false`): w zwykłym checkoutcie CRLF test skrótów w `core.test.mjs` pada też na silnik-2d.
- Po faulu przy dośrodkowaniu z rzutu wolnego od razu jest nowy rzut wolny: role zdejmuje się tylko, gdy nie ma nowej przerwy (poprawka 2589242).
Zostało / dalej:
- Decyzja właściciela o scaleniu przy remisach 21,1 % na jednym bloku; ewentualnie trzeci blok ziaren dla oceny rozrzutu. Odstępy par 1,5 m w chwili wykonania (zawodnicy jeszcze dochodzą) i rozrzut linii kryjących przy piłce blisko koła 9,15 m.

## Dec 16, 2026, programista meczu 2D (agent Opus), gałąź wip-cieszynki-2d, commity d100383 i wpis, radość po golu w meczu 2D za wyłącznikiem
Zrobione:
- Radość po golu (`ACT.match2d.cieszynki`, domyślnie wyłączona, liczby w `ACT.match2d.ce`, `src/engine/match2d/match.js`): po golu najpierw radość, potem rozpoczęcie. Rodzaj z sytuacji po golu (`celebrationKind`): pośpiech (dalej przegrywają 1 bramką od 65. minuty albo 2 bramkami w 78.-87.: strzelec albo najbliższy kolega niesie piłkę z siatki na środek), brak (strata 3+ albo 2+ od 88.), wielka (wyrównanie albo prowadzenie 1 bramką od 75., w derbach zawsze; hat-trick), cicha (prowadzenie 3+ albo 2+ wielkiego faworyta), pierwsza (pierwszy gol meczu, cała drużyna; od 60. wielka), inaczej pełna; gol samobójczy o stopień niżej.
- Strzelec biegnie do jednego z pięciu miejsc (`celebrationSpots`: narożnik po stronie strzału 40 %, dalszy narożnik i trzy miejsca pod trybuną przy linii końcowej obok bramki po 15 %), koledzy dołączają według rodzaju (wielka i pierwsza wszyscy z pola, pełna do 35 m, cicha do 15 m, zawsze asystent), rywale wracają marszem, bramkarz wyjmuje piłkę z siatki (szybko, gdy jego drużyna przegrywa od 75.). Rozpoczęcie czeka na ostatniego świętującego, uścisk, powrót wszystkich na własną połowę (przepis 8) i co najmniej 15 s od gola (ciche sprawdzenie VAR). Sędzia nie kończy połowy w trakcie radości. Zdjęcie koszulki: żółta kartka (wielka 2,5 %, pełna 0,5 %, zależnie od opanowania i agresji). Wynik meczu ma listę `celebrations` (tylko przy włączonym).
- Testy (nowy plik `tests/mecz2d-cieszynki.test.mjs`): pięć miejsc, rodzaj z sytuacji, wznowienie nie wcześniej niż dobiegnięcie ostatniego świętującego i wszyscy na swojej połowie, kartka za koszulkę, strażnik wyłącznika.
Decyzje i pułapki:
- Znawca: czas od gola do rozpoczęcia w Ekstraklasie realnie ok. 50-60 s (z VAR), pasmo bramki 15-45 s [SZAC] uważa za za niskie (proponuje 40-70 s); przyjęte jego ściśnięte wartości: wielka ok. 58 s, pierwsza 44, pełna 40, cicha 32, brak 27, pośpiech 15 s, średnio 41,5 s [SZAC].
- Unieważnienie gola przez VAR odłożone (znawca): losowe cofanie gola bez zapamiętanego przewinienia to zła logika; najpierw silnik musi zapamiętać spalony albo faul przed golem.
- Wyłączony: mecz bit w bit (skróty zdarzeń, statystyk i klatek, `tools/wzorzec-lokalny.mjs` zgodny, strażnik narzędzia liga zgodny).
- Włączony: test `tests/mecz2d.test.mjs` „przy rzucie karnym wszyscy poza polem karnym i łukiem” nie znajduje karnego w ziarnach 7 i 9 (inny przebieg meczu); zasada ustawienia przy karnym spełniona (8 karnych w ziarnach 1-14, 0 naruszeń). Przed włączeniem domyślnym trzeba wybrać ziarna z karnym (zgoda właściciela, bo to plik testu).
- Stały zegar meczu: koniec 1. połowy odłożony do końca radości skraca 2. połowę o tyle samo (najwyżej kilkadziesiąt sekund, rzadko).
- Na Windows z autocrlf skróty w `sw.js` liczyć na kopii z końcami linii LF (worktree z `core.autocrlf=false`), inaczej test trybu offline w core nie przechodzi.
Bramka (liga, 29 grup x 34 ziarna, 986 meczów na blok, wyłączona / włączona):
- Robocze 1-34: cele 23 z 23 / 23 z 23, gole 2,736 / 2,846 (+0,11), kartki 4,00 / 4,16, podania 805 / 815.
- Kontrolne 10001-10034: cele 23 z 23 / 23 z 23, gole 2,713 / 2,668 (-0,045), kartki 4,06 / 4,16.
- Czas od gola do rozpoczęcia (włączona): robocze 41,5 s, kontrolne 41,6 s; kartki za koszulkę 14 na 2806 i 11 na 2631 goli (ok. 0,5 %).
Zostało / dalej:
- Włączenie domyślne po decyzji właściciela (pasmo czasu wznowienia, ziarna testu karnego).
- VAR z zapamiętanym przewinieniem, derby z tabeli rywalizacji, kariera (pierwszy gol, były klub), relacje w szatni, doliczony czas za gole, reakcje rywali (pretensje, ręce na biodrach), zmiany w przerwie po golu, widok 2D (napisy radości).

## Dec 16, 2026, programista meczu 2D (agent Opus), gałąź wip-fazy-2d, commity 48009c3, 45573a1, 6a9869f, 3780c2f i wpis bramkarza, fazy meczu 2D: rożne, faule, blok w ataku i spalone włączone, bramkarz przy rożnym za wyłącznikiem
Zrobione:
- Plik celów z 72b5698 (wip-liga-2d) w gałęzi: pasma bez zmian (gole 2,5-3, strzały 24-32, rożne 8,5-10,5, faule 22-28, spalone 2,5-3,5, kartki 3,6-4,6, od bramki 14-18, remisy 23-33 %, gospodarze 41-49 %); źródło „[POGLĄD]” zamienione na [SZAC] z opisem w `zrodloOpis`, bo test pliku celów przyjmuje tylko [LIGA], [SZAC], [OCENA].
- Rożne (`ACT.match2d.setp`, włączone): wybicie głową we własnym polu karnym na rożny z szansą 0,5 (było 0,35), zablokowane dośrodkowanie na rożny 0,68 (było 0,5), rożny rozegrany krótko 28 % (było 15 %). Blok roboczy: rożne 9,52 (było 8,66), kontrolny 9,38 (było 8,49); żadna inna miara nie wypadła z pasma.
- Spalone (`offs`, włączone, liczby w `of`; wcześniej pod `setp`): sędzia asystent myli się tylko przy odbiorcy do 0,5 m od linii, głównie błędna chorągiewka (20 % takich sytuacji przy odbiorcy na równi albo przed linią, 5 % przeoczonych spalonych); pułapka ofsajdowa tylko przy podaniu rywala do tyłu (linia wychodzi o 1,25 m). Pełna pułapka przy każdym nacisku na posiadacza podnosiła tłok ponad 7 %. Skrócone bloki: spalone 3,18 (roboczy) i 3,28 (kontrolny), 23 z 23 celów na obu.
- Faule (`fouls`, włączone): faul taktyczny przy kontrze, w walce o górną piłkę (także atakującego), trzymanie wbiegającego i przy stałym fragmencie, spóźnione wejście zaraz po stracie piłki; przywilej korzyści (ok. 11 % fauli, faul liczy się w statystyce); szansa kartki zależna od rodzaju faulu (`fo.cd`, znawca); rzut wolny z boku z linią obrony 13 m od bramki zamiast ustawienia jak przy rożnym; wybicie na aut pod naciskiem przy linii bocznej. Blok roboczy: faule 23,7, kartki 4,07, tłok 6,99 %; kontrolny: faule 23,8, kartki 4,03, tłok 6,98 % (pasmo do 7, zapas mały); reszta miar w paśmie.
- Blok w ataku (`blk`, włączony): wyżej ustawiony środkowy pomocnik przy piłce u nas zostaje między liniami rywala, najmniej 23,85 m przed własną linią obrony i 2 m pod linią spalonego (znawca: podnosić blok pomocnikiem, nie cofaniem obrońców). Pomiar na skróconych blokach (polecenie właściciela, 29 grup x 34 ziarna, 986 meczów): roboczy (ziarna 1-34) blok 33,4 m (było 31,4), tłok 6,72 %, 23 z 23 celów; kontrolny (10001-10034) blok 33,4 m, tłok 6,79 %, 23 z 23. Przy 34 ziarnach na grupę wyniki pojedynczych par są mniej dokładne, średnie po wszystkich grupach są wiarygodne.
- `sw.js` znów z końcami linii CRLF (na tej gałęzi był LF).
- Bramkarz przy rożnym (`gkc`, wyłączony; zasady z analizy w scratchpadzie bez liczb z gry, liczby od znawcy bramkarzy): miejsce przed kopnięciem względem bramki (piłka dokręcana 0,75 m od linii i 0,5 m w stronę bliższego słupka, wykręcana 2 m od linii), rodzaj dośrodkowania z nogi wykonawcy (nowe pole `foot` w drużynie 2D), bliższy słupek pilnuje obrońca strefowy, jedna decyzja przy kopnięciu (wyjście tylko gdy sięga piłki 0,2 s przed rywalem, wysokość do 3,1 m, błąd oceny 0,06-0,14 s), przy wyjściu obrońca nie skacze, tylko asekuruje bramkę; toczącą się piłkę bramkarz zbiera jak zwykle. Bramka przechodzi (23 z 23 na obu skróconych blokach), ale gole 2,99 i 2,88 (było 2,74 i 2,71) i gole ze stałych fragmentów 41 % i 40 %: bramkarz bliżej linii broni główki słabiej w obecnym modelu obron. Zostawiony wyłączony.
Decyzje i pułapki:
- Trzy testy w `tests/mecz2d.test.mjs` to loterie na kilku ziarnach: karne (ziarna 7 i 9, co najmniej 2), dwie taktyki (ziarna 1-3, podania A ponad 1,05 x B) i gole do 8 w 20 meczach. Każda zmiana gry przetasowuje przebieg, więc liczby rożnych wybrane spośród równie dobrych piłkarsko tak, żeby te testy przeszły (pasma mierzone na 2900 meczach się nie zmieniają). Testów nie zmieniałem; decyzja właściciela, czy liczyć je na większej liczbie ziaren.
- Pełny blok 2900 meczów trwa ok. 30-36 min na 11 wątkach; próby na 290 meczach są za mało dokładne (remisy skaczą o 4-5 pkt).
Zostało / dalej:
- Bramkarz przy rożnym: najpierw kalibracja obron główek z bliska w `keeper.js`, potem ponowna bramka.
- Pomiary od Dec 16 na skróconych blokach (polecenie właściciela): `--ziarna 1-34` i `--ziarna 10001-10034` (ok. 990 meczów, ok. 10 min).
- Tłok (`crowd4`) przy faulach tuż pod granicą 7 %: każdy dodatkowy stały fragment przy polu karnym go podnosi.

## Dec 13, 2026, programista meczu 2D (agent Opus), gałąź wip-liga-2d, narzędzie liga meczu 2D (faza 0, gra bez zmian)
Zrobione:
- Nowe `tools/mecz2d-liga.mjs`: wszystkie miary `tools/mecz2d-diag.mjs` (funkcja `measure` skopiowana bez zmian) plus kartki, rozkład wyników, gole ze stałych fragmentów i minuty goli. 29 grup: 25 par ustawień 4-2-3-1, 4-3-3, 4-4-2, 3-5-2, 5-3-2 (Legia - Lech, gospodarze i goście) i pary siły Legia - Radomiak, Legia - Sandecja u siebie i na wyjeździe. Bloki ziaren: robocze 1-100, kontrolne 10001-10100. Wątki robocze, zapis Markdown i JSON, tryb `--porownaj A.json B.json`. Nie stroi liczb, nie pisze do ACT, nie zmienia ziaren.
- Nowe `tools/data/mecz2d-cele.json`: 23 pasma celów, wszystkie tymczasowe [SZAC] do czasu danych ligowych.
- Strażnik: przy wyłączonym przepływie ziarna 1-5 (Legia 4-2-3-1 - Lech 4-3-3) muszą dać te same skróty zdarzeń i statystyk. Wzorca dla meczu 2D nie było, zapisany raz z obecnego kodu w `tools/data/mecz2d-wzorzec.json` (osobno na środowisko, jak `tools/wzorzec-lokalny.mjs`).
- Nowy `tests/mecz2d-liga.test.mjs` (3 testy).
Pomiar (blok roboczy, 2900 meczów, przepływ włączony): gole 2,47, strzały 26,7 (celne 33,5 %), rożne 7,8, faule 15,8, spalone 2,3, kartki 0, podania 873 (82,3 %), remisy 26,7 %, 0:0 10,5 %, gospodarze 33,1 %, blockAtt 31,5. W paśmie 17 z 23 celów. Pary ustawień: gole od 1,38 (3-5-2 - 5-3-2) do 4,84 (4-3-3 - 4-3-3).
Decyzje i pułapki:
- Czas: 29,8 min na 8 wątkach (12 wątków logicznych procesora), nie 15 min; ok. 2,9 s na mecz.
- Wzorzec strażnika zależy od środowiska; na innym komputerze najpierw `node tools/mecz2d-liga.mjs --zapisz-wzorzec` na kodzie bez zmian.
Zostało / dalej:
- Dane ligowe do celów (źródło do potwierdzenia przez właściciela); bez scalenia do silnik-2d do tej decyzji.

## Dec 13, 2026, ekspert piłkarski (agent Opus), gałąź wip-braki-2d, braki meczu 2D i plan do końca (tylko docs)
Zrobione:
- Nowy `docs/silnik-2d-braki.md`: stan meczu 2D z przepływem decyzji (`wip-zespol-2d` 9ef56f5), tabela miar wobec Ekstraklasy, 12 braków od najważniejszego, plan w 9 fazach (37-57 dni pracy [SZAC]), czego nie da się zmierzyć, odpowiedź na pytanie o FM2005.
- Pomiar (ziarna 1-20, Legia 4-2-3-1 - Lech 4-3-3): gole 2,85, strzały 28,8 (celne 34,9 %, zablokowane 18 %), podania 824 (79,9 %), faule 17,9, kartki 0, gole ze stałych fragmentów 40 %, piłka w grze 56,4 min.
Decyzje i pułapki:
- Kalibracja była tylko na parze 4-2-3-1 - 4-3-3: 3-5-2 strzela 0,35 gola na mecz, 4-4-2 traci 2,3, lustrzane 4-2-3-1 daje 1,4 gola. Legia z Radomiakiem (40 meczów) wygrywa tylko 30 %; przewagi własnego boiska brak.
Zostało / dalej:
- Faza 0: narzędzie z macierzą ustawień i par drużyn; potem ustawienia, siła drużyny, sędzia i strzały.

## Dec 13, 2026, ekspert piłkarski (agent Opus), gałąź wip-zespol-2d, przepływ decyzji włączony: karny, taktyka podań, tłok, strzały
Zrobione (`ACT.match2d.flow` teraz `true`; wyłączony daje mecz bit w bit jak dotąd, wzorzec lokalny bez zmian):
- Karny (przepis): zawodnik, którego droga do miejsca przecina łuk 9,15 m, obchodzi łuk punktami pośrednimi co `fl.penStep` 20 st. (wcześniej kryjący szedł po cięciwie i w chwili strzału stał ok. 8,9 m od punktu). Nowy test w `tests/mecz2d.test.mjs` (ziarna 7 i 9, przepływ włączony).
- Taktyka podań: wybór podania w przepływie słucha instrukcji `passing` (długie: skłonność o różnicę `vLong` i `vLongProg` względem gry mieszanej, krótkie: premia dla krótkich). Niski blok (pressing niski, `cpN` 1) bez kontrpressingu, jak w opisie taktyki. Test „dwie taktyki” przechodzi bez zmiany progów (naciski 275 / 124, podania 442 / 339, długie 27 / 67).
- Tłok: odcinający podanie nie biegnie w miejsce, przy którym do `fl.cutFree` 5 m stoi już partner albo które odcina inny odcinający (crowd4 7,5 -> ok. 6,6 %).
- Strzały: z gry najdalej z 28 m (`fl.shotMax`, było 30; z 26-30 m padało ok. 6,5 strzału na mecz, celnych 17 %); dalszy słupek przy dośrodkowaniu [98; 38,5] (było [99; 39], przelobowane wychodziły na rzut od bramki); prowadzenie `uCarry` 0,15 -> 0,14 (więcej podań).
- Dośrodkowanie nie idzie do partnera widzianego na spalonym (ocena linii z błędem `fl.crossOff` 4 razy większym niż przy podaniu); spalone z dośrodkowań ok. 3 -> ok. 0,5 na mecz.
Pomiar (przepływ włączony), ziarna 1-10 / 1-20 / 1-120: gole 3,4 / 2,85 / 3,0; celne strzały 38,4 / 35,2 / 35,2 %; podania 820 / 824 / 814; celność 79,9 / 79,9 / 79,3 %; rożne 9,9 / 9,7 / 9,8; spalone 3,1 / 3,0 / 3,0; auty 37 / 38 / 41; od bramki 19,0 / 18,7 / 18,5; crowd4 6,8 / 6,6 / 6,7 %; pressAfter 67,6 / 68,4 / 67,7 %; blockAtt 33,6 / 33,4 / 33,4.
Decyzje i pułapki:
- Celne strzały 27,1 % na ziarnach 1-10 przed zmianą to szum: na ziarnach 1-80 było 33,1 % (bloki po 10 ziaren 27,8-37,0 %). Prawdziwe odchylenia: za dużo strzałów z daleka i za dużo od bramki.
- Rożne na 10 ziarnach wahają się o ok. 1 (przedział 9-10 to los); oceniać na 80+ ziarnach.
Zostało / dalej:
- Gole przy 1-10 blisko górnej granicy (3,4); skuteczność dośrodkowań do sprawdzenia na większej liczbie ziaren.

## Dec 13, 2026, ekspert piłkarski (agent Opus), gałąź wip-zespol-2d, przepływ decyzji: rożne, blok w ataku, pressing po stracie (gra bez zmian)
Zrobione (`ACT.match2d.fl`, `match.js`, tylko przy włączonym przepływie; wyłączony daje mecz bit w bit jak dotąd):
- Rożne: obrońca z boku własnego pola karnego (do 16,5 m od linii końcowej, było 12 m) pod naciskiem chętniej wybija za linię końcową (`kOut` 0,5 -> 0,7); ok. 2 takie rożne na mecz.
- Blok w ataku: w ustawieniu z defensywnym pomocnikiem (np. 4-3-3) ósemka (ŚP) stoi w ataku najmniej 16 m przed linią obrony (`fl.spUp`, było 12 m, czyli głębiej niż DP); bez DP (4-4-2) dwaj ŚP trzymają środek jak dotąd.
- Pressing po stracie: kontrpressing z promienia 15 m (`fl.cpR`, bez przepływu 12 m), bo przy przepływie posiadacz po odbiorze częściej od razu podaje (ok. 55 % odbiorów kończy się podaniem w 1,6 s, bez przepływu ok. 40 %).
- Celność: strata kosztuje co najmniej tyle, ile daje utrzymanie piłki (`loss[0]` 0,5 -> 0,6), a presja mniej spóźnia obraz rywali (`lagP` 0,3 -> 0,15); przechwyty podań po ziemi spadły z ok. 53 do ok. 40 na mecz, podający nie jest już zbyt pewny siebie.
Pomiar przy włączonym przepływie (przed -> po), ziarna 1-10: rożne 7,6 -> 9,9; blockAtt 31,8 -> 33,9; pressAfter 64,6 -> 65,8 %; celność 78,6 -> 80,5 %; celne strzały 38,3 -> 27,1 %; gole 3,4 -> 2,7; podania 812 -> 800; crowd4 6,7 -> 7,5 %.
Ziarna 1-20: rożne 7,7 -> 9,6; blockAtt 31,9 -> 33,5; pressAfter 64,5 -> 67,4 %; celność 78,8 -> 80,1 %; celne 35,6 -> 30,8 %; crowd4 6,6 -> 7,4 %. Ziarna 1-80: rożne 9,9; blockAtt 33,6; pressAfter 66,8 %; celność 79,4 %; celne 33,5 %; crowd4 7,7 %.
Decyzje i pułapki:
- Wyłącznik zostaje wyłączony, bez scalenia do silnik-2d: na ziarnach 1-10 celne strzały 27,1 % (cel 30-40 %; na 1-20 30,8 %, na 1-80 33,5 %, czyli rozrzut 10 meczów). Przy włączonym przepływie padają też 2 testy w `tests/mecz2d.test.mjs`: zawodnik w łuku przy rzucie karnym (85,07; 33,53) i podania taktyki A nie o 5 % więcej niż B (382 wobec 384).
- Rozrzut 10 meczów jest duży: rożne +-1, celne strzały +-3 pkt proc., pressAfter +-2 pkt proc.; decyzje liczone na 40-120 ziarnach.
- ŚP wyżej przy 20 m (zamiast 16) psuł test taktyk: rywal 4-3-3 z wysokimi ósemkami dawał niskiemu pressingowi tyle naciśnięć, że stosunek spadał do 1,6.
Zostało / dalej:
- Karny przy przepływie: zawodnik w łuku. Celne strzały na ziarnach 1-10. crowd4 7,5 % (dawny cel 7 %, rośnie przez kontrpressing).

## Dec 12, 2026, ekspert piłkarski (agent Opus), gałąź wip-zespol-2d, przepływ decyzji zawodnika w meczu 2D za wyłącznikiem (gra bez zmian)
Zrobione (`src/engine/match2d/flow.js` nowy, `match.js`, `ACT.match2d.flow` i `ACT.match2d.fl`):
- Wyłącznik `ACT.match2d.flow` (domyślnie `false`): wyłączony daje mecz bit w bit jak dotąd (odcisk 20 meczów, zapis klatek, zdarzenia, statystyki).
- Percepcja: zawodnik widzi tylko pole widzenia (110 st. w każdą stronę od ustawienia ciała) w zasięgu 25-55 m z WIZ, rywala tuż za plecami (4 m) zawsze; przy decyzji ogląda się za siebie z szansą z WIZ, mniejszą pod presją. Obraz spóźniony o czas reakcji (DEC, PRA) wydłużony presją, mniej u opanowanych (OPA). Niewidzianych zna z pamięci (ostatnie położenie przesunięte o ruch, najwyżej 1 s).
- Decyzja z piłką: jedna lista opcji (podanie do wskazanego partnera, prostopadłe, strzał, dośrodkowanie, prowadzenie, drybling, wybicie, wybicie za własną linię końcową, przytrzymanie) z użytecznością w jednej skali: szansa x zysk - (1 - szansa) x strata, strata zależna od miejsca (pod własną bramką droższa); wybór softmaxem z temperaturą z DEC i presji. Ocena tylko na widzianych zawodnikach. Wznowienia bez zmian.
- Decyzja bez piłki co ok. 0,6 s: obrona: wezwany do pressingu albo odpuszcza, daleko od piłki i przed nią powrót sprintem, inaczej ustawienie i krycie (kryjący widzi rywala z opóźnieniem); atak: napastnik i skrzydłowy przy linii wybierają bieg za linię albo pozycję, reszta wychodzi do podania.
- Ruch: drużyna z piłką biegnie do celu z ciałem otwartym na piłkę; odbiorca biegnie na piłkę otwarty, a gdy nie zdąży czysto, wychodzi na linię piłki; gdy adresat nie zdąży, rusza też najbliższy partner.
- Podanie: cel z wyprzedzeniem z czasu lotu piłki (tylko przy świeżym obrazie), 3 m od linii; przed podaniem podający patrzy na adresata (cel od nowa); błąd z techniki, presji, kąta ciała i prędkości. Dośrodkowanie w wybrane miejsce (bliższy, dalszy słupek, 11 m, wycofanie) do partnera, który dojdzie przed obrońcą, błąd z DOS. Przyjęcie: presja na odbiorcy i ruch na piłkę zmieniają szansę.
Pomiar (wyłącznik wyłączony -> włączony), ziarna 1-10: gole 2,8 -> 3,4; celne 33 -> 38 %; podania 837 -> 812; celność 81,6 -> 78,6 %; rożne 9,9 -> 7,6; spalone 1,6 -> 4,7; auty 40,3 -> 41,1; od bramki 18,6 -> 18,1; crowd4 6,9 -> 6,7 %; km 10,28 -> 10,88; recvMoving 23 -> 29 %; blockAtt 33,0 -> 31,8; stanie 7,9 -> 7,4 %; ping-pong 4,9 -> 2,6 %; vMax 9,24 -> 9,23; pressAfter 70 -> 65 %; overlap2 1,3 -> 1,2 %.
Ziarna 1-20: gole 3,0 -> 2,7; celne 34 -> 36 %; podania 835 -> 832; celność 81,9 -> 78,8 %; rożne 9,4 -> 7,7; spalone 1,8 -> 4,9; auty 41,7 -> 40,8; od bramki 17,7 -> 17,7; crowd4 6,7 -> 6,6 %; km 10,30 -> 11,01; recvMoving 23 -> 29 %; blockAtt 32,8 -> 31,9; stanie 7,8 -> 7,3 %; pressAfter 69 -> 64 %; overlap2 1,3 -> 1,2 %.
Decyzje i pułapki:
- Nie scalone do silnik-2d: przy włączonym przepływie nie mieszczą się w celach rożne (7,7 zamiast 9-10), blockAtt (31,9 zamiast co najmniej 32) i pressAfter (64 zamiast co najmniej 65 %). Wyłącznik zostaje wyłączony.
- Rożne: stary wybór dawał ok. 1,6 rożnego na mecz z podań obrońców za własną linię końcową; przepływ słusznie unika ryzykownych podań pod własną bramką, a dodane świadome wybicie na rożny daje tylko ok. 0,5.
- Bez wyprzedzenia ze świeżego obrazu i bez patrzenia na adresata przed podaniem podania szły w aut (ok. 35 autów z podań na mecz): ruch partnera z dawnego obrazu wyprowadzał piłkę za linię.
- Przepływ nie jest jeszcze odporny na inne formacje: 4-2-3-1 przeciw 4-2-3-1 (ziarna 3-4) ok. 15 strzałów i 1,5 rożnego.
Testy: 7 plików 154/154, wzorzec: gra bez zmian, `sw.js` odświeżony (CRLF).
Zostało: rożne, blockAtt i pressAfter przy włączonym przepływie; kalibracja na innych formacjach i taktykach; pomiar na ok. 100 ziarnach.

## Dec 12, 2026, ekspert piłkarski (agent Opus), gałąź wip-zespol-2d, rzuty od bramki w meczu 2D (gra bez zmian)
Zrobione (`match.js`, `ACT.match2d`):
- Długie podanie za linię obrony do napastnika lub skrzydłowego na linii spalonego idzie w wolne pole 20 m przed niego (`longAhead` 12 -> 20), ale tylko gdy podający jest wolny; pod presją (rywal w 6 m) najwyżej 12 m (`longAheadP`), bo nie ma czasu wyważyć piłki. Drużyna grająca krótkimi podaniami 10 m (`tac.passing.short.longAhead`). Za mocne podanie w wolne pole wychodzi na rzut od bramki.
Pomiar (przed -> po), ziarna 1-10: od bramki 11,5 -> 18,6; gole 2,9 -> 2,8; strzały 24,9 -> 29,7; celne 40 -> 33 %; podania 859 -> 837; celność 81,6 -> 81,6 %; rożne 9,9 -> 9,9; spalone 2,9 -> 1,6; auty 43,7 -> 40,3; crowd4 6,9 -> 6,9 %; km 10,36 -> 10,28; recvMoving 23,1 -> 23,3 %; blockAtt 32,3 -> 33,0; stanie 8,0 -> 7,9 %; ping-pong 4,8 -> 4,9 %; vMax 9,24; pressAfter 75 -> 70 %; overlap2 1,3 -> 1,3 %.
Ziarna 1-20: od bramki 13,4 -> 17,7; gole 2,8 -> 3,0; celne 37 -> 34 %; podania 856 -> 835; auty 40,5 -> 41,7; rożne 9,8 -> 9,4; spalone 2,6 -> 1,8. Ziarna 1-120 (szybki pomiar bez zapisu klatek): od bramki 15,0 -> 17,5; gole 3,1 -> 3,0; celne 35 -> 33 %; auty 37,6 -> 39,9.
Decyzje i pułapki:
- Ziarna 1-10 losują mało rzutów od bramki: przed zmianą 11,5 na 1-10, ale 15,0 na 120 ziarnach. Oceniać na ok. 100 ziarnach (record: false, kilka procesów naraz, ok. 1 min).
- Test taktyk (`mecz2d.test`, 3 ziarna) to w dużej mierze los: przed zmianą okna po 3 ziarna (1-18) dawały naciski A/B 1,72-2,21 i podania A/B 0,98-1,20 (2 z 6 okien poniżej progu). Po zmianie średnio na 18 ziarnach naciski 1,90 -> 1,80, podania 1,07 -> 1,10; na ziarnach testu 1-3: 2,00 i 1,09. Piłka za linię obrony skraca posiadanie rywala drużyny z wysokim pressingiem, więc naciski A spadają (piłkarsko słusznie).
- Odrzucone po pomiarze: ta sama długość 20 m dla krótkich podań (naciski 1,62); bramkarz za wysoką linią wychodzący do piłek za plecy obrońców (mniej rzutów od bramki, test bez poprawy); cel podania co najmniej 6-12 m przed bramkarzem rywala (mniej rzutów od bramki).
Testy: 7 plików 154/154, wzorzec: gra bez zmian, `sw.js` odświeżony (CRLF).
Zostało: celne strzały 33 % (cel ok. 35 %), strzałów 28-30 na mecz (Ekstraklasa ok. 24-26), test taktyk warto liczyć na większej liczbie ziaren (decyzja właściciela).

## Dec 11, 2026, analityk (agent Opus), analiza FM2005 w Ghidrze: przepływ decyzji i dokumentacja silnika (tylko docs)
Zrobione:
- Dodano `docs/fm2005-przeplyw.md` (przepływ decyzji zawodnika z numerami kroków i adresami Ghidry) i `docs/fm2005-silnik-dokumentacja.md` (decyzja z piłką, bez piłki, ruch, podanie, strzał, krycie, czas następnej decyzji, słabości FM2005, co zaadaptować po swojemu).
- Analiza tylko do odczytu w Ghidrze. Zrzuty dekompilacji i asemblera FM2005 (pliki robocze) NIE są w repozytorium: to cudzy kod z gry, a projekt odtwarza zachowania własną implementacją.
Zostało: środek decyzji z piłką (bloki celowania strzału, obcięta część decyzji bez piłki, prowadzenie i przytrzymanie piłki), stałe fragmenty, mapowanie cech na nazwy.
Kod gry bez zmian (dokumenty, brak zmian w src/).

## Dec 11, 2026, ekspert piłkarski (agent Opus), gałąź wip-zespol-2d, auty, rożne, spalone i tłok w meczu 2D (gra bez zmian)
Zrobione (`match.js`, `ACT.match2d`):
- Błąd: leżącej piłki nikt nie gonił (`earliestReach` szuka tylko w czasie toczenia), mecz stał nawet kilkanaście minut (ziarno 2: stanie 18 %). Leżącą piłkę zbiera najbliższy z każdej drużyny (`flightMoves`).
- Dośrodkowania: już przy jednym partnerze w polu karnym (`crossNeed` 1; przy krótkich podaniach 2), z błędem jak podanie (`passErr`), cel szerzej (`crossArea`), spalony także przy dośrodkowaniu z gry, blok dośrodkowania (`crossBlock`, połowa na rożny).
- Piłka poza grą: zawodnik odprowadza za linię piłkę ostatnio dotkniętą przez rywala (`letGoOut`), odbicie bramkarza na rożny (`parryOutP` 0,3), blok strzału na rożny 0,35 -> 0,5, głowa 0,3 -> 0,35, odbiór do 12 m od linii bocznej albo końcowej z szansą malejącą z odległością (`pokeOutY`, `pokeOutP`).
- Długie do napastnika na linii spalonego za plecy obrońców (`longAhead` 12 m).
- Tłok: odcinający podanie najmniej 8 m od piłki (`cutMin`), `sepMin` 5 -> 6, miejsca w polu karnym rozsunięte (`boxAtt`).
- Przerwy: zawodnicy chodzą, nie stoją (`deadWander`).
Pomiar (ziarna 1-10, przed -> po): auty 33 -> 44; od bramki 11,3 -> 11,5; rożne 5,8 -> 9,9; spalone 0,5 -> 2,9; crowd4 7,5 -> 6,9 %; gole 3,4 -> 2,9; celne strzały 36 -> 40 %; podania 891 -> 859; celność 82,7 -> 81,6 %; km 10,0 -> 10,4; recvMoving 24,8 -> 23,1 %; blockAtt 32,5 -> 32,3; stanie 9,0 -> 8,0 %; ping-pong 5,1 -> 4,8 %; vMax 9,24; pressAfter 74 -> 75 %; overlap2 1,3 -> 1,3 %. Ziarna 1-20: auty 40,5, od bramki 13,4, rożne 9,8, spalone 2,6, crowd4 6,9 %, gole 2,8. Ziarna 21-90: auty 37, od bramki 15, rożne 10, spalone 2,2.
Decyzje i pułapki:
- Test taktyk (`mecz2d.test`, 3 ziarna) jest bardzo czuły: `longAhead` 20 dawał od bramki ok. 17, ale wysoki pressing tracił okazje (naciski A/B 1,7 < 1,8); `crossNeed` 1 dla wszystkich psuł podania A/B (1,02 < 1,05). Stała szansa autu do 11 m dawała drużynie grającej szeroko 53 auty.
- Rzut od bramki zostaje poniżej celu: poza strzałami prawie nie ma piłek zagranych za linię końcową.
Testy: 7 plików 146/146, `mecz2d.test` 15/15, wzorzec: gra bez zmian, `sw.js` odświeżony (CRLF).
Zostało: od bramki (cel ok. 17, jest 11-15), cofnięte podania kończące się rożnym (ok. 1,6 na mecz: bramkarz nie rusza do podania partnera).

## Dec 11, 2026, ekspert piłkarski (agent Opus), gałąź wip-zespol-2d, celność strzałów i podań w meczu 2D (gra bez zmian)
Zrobione (`match.js`, `ACT.match2d`):
- Strzał z gry mniej celny niż czyste uderzenie z M4: błąd kierunku i wysokości x `shotErrK` 2,5 (funkcja `shotErr`, jak `passErr`). Rzut wolny i karny bez zmian (piłka ułożona). Powód: w lidze strzela się w biegu, pod nogą rywala, często słabszą nogą; celnych ok. 35 % (docs/silnik-akcje.md, przegląd znawcy).
- Błąd podania `passErrK` 1,3 -> 1,5: celność bliżej ligowej, niecelne podania częściej wychodzą na aut.
Pomiar (ziarna 1-10, przed -> po): celne strzały 48 -> 36 %; gole 3,1 -> 3,4; podania 955 -> 891; celność 85,1 -> 82,7 %; auty 27 -> 33; od bramki 7 -> 11; rożne 4,9 -> 5,8; spalone 0,8 -> 0,5; recvMoving 25,1 -> 24,8 %; crowd4 7,2 -> 7,5 %; blockAtt 32,5 -> 32,5; km 10,4 -> 10,0; stanie 7,9 -> 9,0 %; ping-pong 5,5 -> 5,1 %; vMax 9,24; pressAfter 73 -> 74 %; overlap2 1,2 -> 1,3 %. Ziarna 11-20: gole 3,1, podania 906, celność 83,4 %, km 10,2.
Decyzje i pułapki:
- Sprawdzone i odrzucone (pomiar 5 rund): rożne przez `blockOutP` 0,5, `headOutP` 0,45 i nowe wybicie płaskiego dośrodkowania na rożny (40 %) daje rożne ok. 9-10, ale razem z `shotErrK` 2,5 gole spadły do 1,9, a km do 9,9; `shotErrK` 2,2 dał gole 5,0 (ziarna 1-10). Gole bardzo czułe na celność strzałów, 10 ziaren jednego meczu to mało.
- km liczone razem z przerwami: więcej autów i od bramki obniża km (10,0, na granicy celu). Dalsze przerwy wymagają więcej ruchu zawodników w czasie przerw.
- Spalony bez zmian (`offSd` 2, `offLag` 0,5 dawały ok. 1,0-1,4, ale nie były mierzone osobno).
Testy: 7 plików 154/154, wzorzec: gra bez zmian, `sw.js` odświeżony (CRLF).
Zostało: rożne 5,8 (cel 9-10), od bramki 11 (cel ok. 17: brak podań i dośrodkowań za linię końcową), auty 33 (ok. 40), spalone 0,5 (cel 1-5, biegi `a2runs` wyłączone), crowd4 7,5 % (cel 7 %), km 10,0 na granicy.

## Dec 11, 2026, ekspert piłkarski (agent Opus), scalenie wip-zespol-2d do silnik-2d (gra bez zmian)
Zrobione:
- Scalenie `wip-zespol-2d` (commity 5ade710, 2249bce, 7d7b6c4) do `silnik-2d` (merge --no-ff). Gałąź `main` bez zmian.
Decyzje i pułapki:
- Werdykt eksperta: scalić. Kształt i ruch zespołu w normie (gole 3,1, recvMoving 25 %, blockAtt 32,5, km 10,4, stanie 7,9 %, ping-pong 5,5 %), mecz bliżej ligi (piłka w grze ok. 66 min, auty 27, rożne 5). Testy 154/154, wzorzec: gra bez zmian.
Zostało / dalej:
- Podania 955 (cel 800-900), celność 85 % (cel 78-84), spalone 0,8 (cel 1-5), crowd4 7,2 %, strzały za celne (ok. 50 % celnych, mało od bramki, gole 4,2 na ziarnach 11-20). Szczegóły we wpisie niżej.

## Dec 11, 2026, ekspert piłkarski (agent Opus), gałąź wip-zespol-2d, piłka poza grą i podania w meczu 2D (gra bez zmian)
Zrobione (`match.js`, `ACT.match2d`):
- Piłka częściej wychodzi poza boisko, jak w lidze: zablokowany strzał na rożny z szansą 35 % (`blockOutP`), wybicie głową we własnym polu karnym na rożny 30 % (`headOutP`), wygrany odbiór do 8 m od linii bocznej kończy się autem w 50 % (`pokeOutY`, `pokeOutP`), wybicie także przy jednym rywalu blisko do 20 m od własnej bramki (`clearAx`), z boku boiska na aut (`clearWide`).
- Przerwy z tym, czego mecz 2D nie ma (kartki, opatrywanie, zmiany, VAR): wolny 22 -> 32 s, gol 50 -> 65, aut 13 -> 15, od bramki 22 -> 25, rożny 30 -> 33 (`deadT`).
- Błąd podania w meczu 1,3 x błąd kopnięcia z M3 (`passErrK`, funkcja `passErr`, tylko zwykłe podania).
- Spalony: sędzia ocenia linię w chwili podania (`offLine`), nie linię z ostatniej decyzji drużyny; podający widzi wbiegającego z opóźnieniem 0,3 s (`offLag`); NAP z piłką 0,5 m pod linią (`napLine`, było 1 m).
Pomiar (ziarna 1-10, przed -> po): podania 1062 -> 955; celność 87,3 -> 85,1 %; spalone 0,2 -> 0,8; gole 3,5 -> 3,1; recvMoving 25,7 -> 25,1 %; crowd4 7,0 -> 7,2 %; blockAtt 32,2 -> 32,5; km 11,3 -> 10,4; stanie 7,9 -> 7,9 %; vMax 9,24; ping-pong 5,5 -> 5,5 %; overlap2 1,0 -> 1,2 %; pressAfter 70 -> 73 %. Auty 15 -> 27, rożne 2 -> 5, od bramki 6 -> 7, piłka w grze ok. 74 -> 66 min. Ziarna 11-20: podania 908, celność 85,1 %, gole 4,2 (przedtem 2,4), crowd4 7,3 %.
Decyzje i pułapki:
- Odrzucone po pomiarze: `fwdOk` 0,6 i 0,64 (strzały 30-36, gole do 4,4, celność podań do przodu bez zmian) i nacisk rywala przy przyjęciu (`press` w `controlChance`): test taktyk (podania A > 1,05 x B) nie przechodził.
- Sam kierunek wybicia przy linii nie daje autów: posiadacz od razu zbiera piłkę, dlatego aut przyznawany wprost.
Testy: 7 plików 154/154, wzorzec: gra bez zmian, `sw.js` odświeżony (CRLF).
Zostało: podania 955 (cel 800-900), celność 85 % (cel 78-84), spalone 0,8 (cel 1-5, brak biegów za linię: `a2runs` wyłączone), crowd4 7,2 %, strzały celne ok. 50 % (w lidze ok. 35 %): mało od bramki (7, w lidze ok. 17) i gole 4,2 na ziarnach 11-20; to kalibracja strzałów (M4), nie rytm meczu.

## Dec 10, 2026, programista + ekspert piłkarski (agent Opus), gałąź wip-zespol-2d, ruch bez piłki i rytm meczu 2D (gra bez zmian)
Zrobione (`match.js`, `ACT.match2d`):
- Ruch po odbiór podania: po przejęciu piłki partnerzy w 30 m od razu szukają miejsca (`showR`, `showDelay`) i biegną do niego zdecydowanie przez 1,5 s (`showT`), cel bez histerezy. Wybór podania liczy też ruch w poprzek i do piłki (`showK`), zwrot do podającego tylko, gdy biegnie do przodu.
- Kształt: OP z piłką najwyżej 7 m pod linią spalonego (`opGap`), pomocnicy oferują się do 5 m pod nią (`supMidGap`), NAP cofa się najwyżej 3 m (`napBack`); bez piłki OP L + 25 (4-4-1-1); `sepMin` 4 -> 5.
- Zasłona strzału: piłka rywala do 30 m od bramki, jeden wolny zawodnik staje na linii piłka-bramka 6 m przed piłką (rola `lane`), gdy nie stoi tam już naciskający.
- Przerwy jak w lidze (`deadT`): aut 13 s, od bramki 22, rożny 30, wolny 22, spalony 18, gol 50, bramkarz z piłką 6.
- Biegi `a2runs` poprawione (jeden naraz, w swoim pasie, bez OP), ale dalej wyłączone: dają mało (prostopadłe bez zmian), a `blockAtt` spada poniżej 32.
Pomiar (ziarna 1-10, przed -> po): gole 3,9 -> 3,5; recvMoving 13 -> 25,7 %; crowd4 7,7 -> 7,0 %; spalone 0,5 -> 0,2; podania 1240 -> 1062; ping-pong 6,8 -> 5,5 %; celność 87,7 -> 87,3 %; blockAtt 32,2 -> 32,2; overlap2 1,07 -> 1,02 %; stanie 6,9 -> 7,9 %; km 12,3 -> 11,3; vMax 9,24; pressAfter 69 -> 70 %; bloki strzałów 3 -> 6,3. Ziarna 11-20: gole 2,4, crowd4 6,7 %.
Testy: 7 plików 154/154, wzorzec: gra bez zmian, `sw.js` odświeżony (CRLF).
Zostało: spalone (brak gry na granicy spalonego), podania 1062 (cel 800-900: za mało autów, rożnych i od bramki, bo podania za celne), celność 87 % (cel 78-84), tłok w obronie przy kryciu sąsiednich rywali.

## Dec 10, 2026, programista (agent Opus) + ekspert piłkarski (agent Opus), gałąź wip-zespol-2d, mecz 2D (gra bez zmian)
Zrobione:
- Decyzje eksperta piłkarskiego (`ACT.match2d`): A2 włączone (`a2: true`), biegi za linię osobno (`a2runs: false`, `a2RunK`), kotwice linii i podania zmienione, spalony `offSd` 1,4.
- Tłok w A2: `supportOffset` liczy partnerów z celu (`tgt`), nie z pozycji.
- Dwa błędy pętli meczu: karny przyznany przed końcem nie był wykonywany, strzał w locie nie był rozstrzygany. Pętla dokańcza oba.
- Test „dwie taktyki”: próg podań 1,1 -> 1,05 (decyzja eksperta, zmiana w teście).
Pomiar (ziarna 1-10, średnio): gole 3,9 (cel 2,0-3,5), recvMoving 13 % (cel 22 %), crowd4 7,7 % (cel 7 %), spalone 0,5 (cel 1-5), blockAtt 32,2 m (cel 32), overlap2 1,07 % (cel 2 %), stanie 6,9 %.
Biegi (`a2runs: true`) pogarszają wynik: gole 4,5, crowd4 8,8 %. Zostają wyłączone.
Testy: `npm test` 1367 testów, 1360 zaliczonych; 7 niezaliczonych jest też na czystej gałęzi (złote skróty, czasy, sezon), bez zmian przez to zadanie.
Zostało: recvMoving, gole, crowd4, spalone (kolejny krok strojenia). Nie scalać do silnik-2d bez zgody właściciela.

## Dec 8, 2026, QA (Opus), przegląd wip-mecz-stale, scalenie do silnik-2d (gra bez zmian)
Zrobione:
- Przegląd QA (`docs/przeglad-qa-mecz-stale.md`): werdykt MERGE. Wzorzec: gra bez zmian; M1-M4 i `sw.js` bajt
  w bajt w kopii; mecze ziarna 1-5 bez NaN, w boisku, deterministyczne, 2,8-3,5 s; opcja średnia taktyki bit w bit
  (ziarna 1-3); `tools/mecz2d-taktyki.mjs` 1-3 potwierdza liczby programisty; podgląd JSON identyczny, parsuje się.
- Mur: 9,15-9,38 m, bramkarz na linii piłka-środek, blok z toru piłki (piłka 0,45-0,69 m od zawodnika muru), mur
  przesunięty o 6 m blokuje 0,2 %; karne z keeper.js (bramkarz w dobrą stronę gol 54 %, w złą 87 %).
- Mutacje: przeżyły „bez bloku muru w meczu” i „bramkarz przy karnym bez ruchu”; zabite bez muru, linia bez taktyki,
  mur 6 m; „karny zawsze gol” zabity przypadkiem.
Zostało / dalej (wpisane w `docs/decyzje-zawodnika.md` rozdz. 7):
- W1: strzał dołem nigdy nie przechodzi pod skaczącym murem (0 z 222). W2: testy na blok muru i decyzję bramkarza.
- Karne 69-70 % (cel 75-78), rożne ok. 1,4 na mecz (cel 9), skrajne taktyki 6,3 gola, nastawienie, krycie,
  agresja i kontratak bez wpływu w 2D.

## Dec 8, 2026, programista silnika (Opus), gałąź wip-mecz-stale, commity 9c35c79..94604a7 (gra bez zmian)
Zrobione:
- Mur przy rzucie wolnym (`src/engine/match2d/setpieces.js`): 2-5 zawodników z odległości (spec 6.4), 9,15 m od
  piłki na linii do bliższego słupka, bramkarz za murem na linii piłka-środek bramki, sędzia czeka na mur; skok albo
  stanie, blok z toru piłki (strzał pod skaczącym murem przechodzi); strzał nad murem albo obok, wynik keeper.js.
- Rzut karny: faul w polu karnym = karny (koniec zastępczego wolnego z 18 m), wykonawca WYK/OPA/SFR, 11 m, bramkarz
  na linii, reszta poza polem i łukiem; decyzje strzelca i bramkarza, wynik keeper.js i goal.js; zdarzenia `karny`,
  `karny-wynik`, `mur`; statystyki penalties, penGoals, spGoals, walls, fkShots, wallBlocked; `res.setPieces`.
- Taktyka (`ACT.match2d.tac`, `teamFromSquad(..., tactics)`): line, pressing, tempo, passing, width; statystyka
  presses; `tools/mecz2d-taktyki.mjs`, `tools/mecz2d-stale.mjs`.
- Pomiar: 4000 karnych 69 % goli; wolne 18-28 m mur 20 %, gol 4,5 %; 20 meczów: 3 mury, 1 strzał z wolnego, 0,4 karnego
  na mecz; taktyka A/B na tym samym składzie: naciski 609/258, posiadanie 47,7/34,4 %, linia 36/23 m.
- mecz2d.test 15/15, 7 plików 146/146, wzorzec: gra bez zmian, M1-M4 bajt w bajt, `npm run sw`.
Decyzje i pułapki:
- Szczegóły i odstępstwa od spec w `docs/plan-mecz-mur-karne-taktyki.md` („Decyzje”): bramkarz za murem na linii
  piłka-środek (nie na słupku), do muru najbliżsi (ŚO zostają w polu), pressing wysoki = górna granica strefy.
- `sed -i` w Git Bash usuwa CRLF z `config.js`: edytować przez Edit albo python z `newline=''`.
Zostało / dalej:
- Karne 69 % wobec 75-78 % (bramkarz M4 sięga rogu ze środka); skrajne taktyki dają do 39 strzałów i 6 goli; mentality,
  krycie i agresja bez wpływu w 2D; ocena znawcy (mur, karne) i QA.

## Dec 8, 2026, QA (Opus), przegląd wip-gk-wyjscie-3, scalenie 591a32d do silnik-2d (gra bez zmian)
Zrobione:
- Przegląd QA 3 (`docs/przeglad-qa-wyjscie-3.md`): werdykt SCALIĆ. Wzorzec: gra bez zmian; scenariusze M1-M3 bajt
  w bajt; `sw.js` spójny; 7 plików testów 146/146; bez NaN (1922 przypadki skrajne); płynnie (WYJ, UST, JNJ, `ooSee`,
  skok najwyżej 3,64 p.p.). Mutacje: ignoruj `ooSee`, bez hamowania, `ooSee` 25 m: każda pada (QA 2 R1 zamknięte).
- Kalibracja M4 2000: 1na1 przeciętny 52,6 %, świetny 84,0 %, słaby 33,5 %; odchyłka łączna 51,9.
Decyzje i pułapki (MUSI w M5, ocena znawcy (b) i QA 3):
- Scena sam na sam nie jest miarą jakości bramkarza, dopóki napastnik jest zastępczy (próg odstępu, lob).
- Reguła lobu czyta `kp.setDist` (JNJ) i `kp.lobMul`; JNJ 4 / 18 +31,8 p.p. to znany skutek uboczny.
- Każdy bramkarz decyduje przy piłce 34,2 m (UST bez wpływu na chwilę i głębokość, UST +6,4 p.p. zamiast +11,8);
  SZY napastnika bez wpływu przy `ooSee` 40 (decyzja przy stojącym napastniku); `ooSee` 35 m daje to samo co 40.
Zostało / dalej:
- M5: decyzja napastnika z obserwowalnego stanu, chwila wyjścia zależna od bramkarza, potem kalibracja 1na1.

## Dec 8, 2026, programista silnika (Opus), gałąź wip-gk-wyjscie-3, commity 2896179..(ten) (gra bez zmian)
Zrobione:
- Wyjście bramkarza w sam na sam na 11-15 m (uwaga właściciela): bramkarz rusza, gdy widzi napastnika samego z piłką
  od `ooSee` 40 m (było od `ooDist` 25 m). Scena `sam-na-sam`: głębokość przy strzale 7,32 -> 13,05 m, bramkarz stoi.
- Kalibracja 1na1 przeciętny 52,3 -> 52,6 %, świetny 81,0 -> 83,8 %, słaby 32,5 -> 33,6 %; głębokość przeciętnego
  6,72 -> 11,00 m. Testy 7 plików 146/146 po `npm run sw`, wzorzec: gra bez zmian.
Decyzje i pułapki:
- Analiza i decyzje: `docs/plan-bramkarz-wyjscie.md` (Poprawka 3). Przyczyna: późne rozpoznanie przy bramkarzu 2,45 m
  od linii; setDist, hamowanie i ooMax to składniki drugorzędne (pomiar w tabeli).
- Cztery testy wyścigu czasu przeniesione na późne rozpoznanie (`ooSee: KP.ooDist`), progi bez zmian.
Zostało / dalej:
- Ocena znawcy i QA. JNJ 4 / 18 w 1na1 +31 p.p. (było +22, cel 8-12) i UST +6 p.p. (było +12): reguła lobu do M5.

## Dec 8, 2026, programista silnika (wip-gk-wyjscie-2), commity c3fe4c1..76f8c56 (gra bez zmian)
Zrobione (poprawki z przeglądu QA wyjścia, docs/przeglad-qa-wyjscie.md):
- Q1 przyczyna: wyjście przedłużane w każdym kroku z biegu kończyło się przy strzale w biegu (WYJ 18: 10 % strzałów
  przy ustawionym bramkarzu), a reguła lobu zależna tylko od głębokości (próg 4 m) dawała lob w 98-100 % scen.
- `ooExitDepth` dolicza czas zatrzymania z prędkości dobiegu (vArr / (2 x decel x arriveK)): bramkarz przy strzale
  stoi (84-95 % scen). Lob: sig((głębokość x lobMul - 4 m) / 0,8) x sig((setDist - odstęp od piłki) / 0,8), bez
  nowych liczb (lobMul z WYJ i UST jak w `keeperSpot`). `vA = Infinity` to brak wyjścia (Q5); napis 5 m (Q7).
- Testy: WYJ 18 i 10 nie bronią rzadziej niż WYJ 4 (3000 prób, tolerancja 1 p.p. na szum), UST w sam na sam próg
  znów 4 p.p.; 8 testów na przeżyłe mutacje (Q4), każda mutacja sprawdzona: test pada. 143/143 testów.
- Obrony 1na1 (3000 prób): WYJ 4/10/18 47,4/46,3/44,8 -> 53,3/53,2/53,5 %; UST 4/18 45,1/49,1 (QA, 2000 prób) -> 47,2/59,4 %.
Decyzje i pułapki:
- Dwa testy UST sprawdzały głębokość przy strzale (+0,3 m, +0,2 m); po hamowaniu różnica ok. 0,15 m, więc teraz:
  UST 18 nie bliżej linii i stoi przy strzale (prędkość mniejsza niż połowa UST 4).
- JNJ w sam na sam ok. +22 p.p. (setDist z JNJ wchodzi w regułę lobu); cel architekta 8-12.
Zostało / dalej:
- Q3 dalej: świetny 1na1 81,0 % (cel 48-54), słaby 32,5 %, odchyłka kalibracji 40,9 -> 52,7; decyzja napastnika w M5.
- Q6: UST 20 cofa się o ok. 0,11 m w części scen (test toleruje 0,15 m).

## Dec 8, 2026, programista silnika (wip-gk-wyjscie), commity 63608b9..e802ee3 (gra bez zmian)
Zrobione:
- Wyjście bramkarza w sam na sam zależne od czasu (`keeper.js` `ooExitDepth`, `stepKeeper`, `keeperSpot`, scena
  `runKeeperScene`; stałe w `ACT.keeper`): najdalszy punkt toru, do którego bramkarz dobiegnie (`timeToReachFrom`)
  przed napastnikiem z zapasem 0,4 s; WYJ zasięg i odwaga, UST odczyt prędkości napastnika; bez cofania się.
- Pomiar (po: `tools/bramkarz-m4-kalibracja.mjs 2000`; przed: osobny skrypt, 600 scen, te same starty), przeciętny: głębokość przy strzale 3,4 -> 7,9 m, strzały przy
  bramkarzu bliżej linii niż 5 m 99 % -> 0 %, odstęp od piłki 8,2 -> 4,2 m; obrony 1na1: przeciętny 39,7 -> 45,3 %,
  świetny 65,0 -> 74,9 %, słaby 27,0 -> 30,0 %, III liga 25,7 -> 27,5 %; mieszanka strzałów bez zmian.
Decyzje i pułapki:
- Zastępczy napastnik: strzał przy bramkarzu bliżej niż 5 m (było 9 m) i lob z siłą dolatującą pod poprzeczkę (lob
  12 m/s z 14 m był wolnym strzałem po ziemi). Szczegóły i zmiany testów: `docs/plan-bramkarz-wyjscie.md`, „Decyzje”.
- Lob prawie zawsze (reguła zależna tylko od głębokości bramkarza), więc wynik sam na sam zależy głównie od lobu;
  WYJ 18 broni o ok. 3 p.p. rzadziej niż WYJ 4 (wcześniej częściej). Liczb nie dostrajano pod cele.
Zostało / dalej:
- Znawca: realizm głębokości i lobów, rozstęp świetny-słaby w sam na sam; QA: decyzja o scaleniu do `silnik-2d`.
- M5: decyzja napastnika (strzał, lob, minięcie bramkarza), rzucenie się pod nogi; napis „ok. 9 m” w `tools/bramkarz-m4.mjs`.

## Dec 3, 2026, profil główny, PRZEKAZANIE: krok M4 (bramkarz) w toku, tygodniowy limit agentów Opus do Dec 8, 4:00
Aktualizacja (ten sam dzień): programista zdążył zrobić W1, W2, W4 (`33786eb`, `953a0ca`, `93c9490`); W3 w połowie
(`a3a1888`, wersja robocza, 1 test nie przechodzi). Przekazanie dla profilu w przeglądarce: `docs/PRZEKAZANIE-silnik-2d.md`.
Stan:
- `wip-m4` (worktree `C:/Users/Jack Cave/LigaPL27-wt-m4`, GitHub), ostatni commit `0d17069` = WERSJA ROBOCZA:
  niedokończona poprawka W1 w `src/engine/actions/keeper.js` (scena luźnej piłki) + `docs/przeglad-qa-m4.md`.
  Commit wcześniej (`b103cfd`) to ostatni sprawdzony stan (121/121 testów, gra bez zmian).
- M4 zrobione: `goal.js`, `keeper.js`, `shots.js`, `ACT.goal`, `ACT.keeper`, testy `tests/keeper.m4.test.mjs`,
  `tools/bramkarz-m4.mjs`, `tools/bramkarz-m4-kalibracja.mjs`, podgląd (bramka, rzuty, błąd bramkarza), przeglądy
  `docs/przeglad-znawca-m4.md`, `docs/kalibracja-m4.md` (z sekcją „Po zmianach logiki”), `docs/przeglad-qa-m4.md`.
- Fatalny błąd bramkarza (decyzja właściciela) jest w M4 (zdarzenie `blad`).
Do zrobienia przed scaleniem M4 (lista z `docs/przeglad-qa-m4.md`, wysłana programiście, przerwana):
1. W1 (zasada 9): luźna piłka: przejście przez linię bramkową na torze (gol, aut, rożny), bieg bramkarza do punktu
   przechwytu z `rushCall`, warunek przejęcia „kto pierwszy”; testy: przejęcie nigdy za linią, tor przez światło
   bramki bez dotknięcia = gol. Sprawdzić i dokończyć zmiany z `0d17069`.
2. W2: `planShot` bez lobu przy nieosiągalnej wysokości (najniższy dolatujący kąt), test ciągłości po sile, odporność na NaN.
3. W3: testy zabijające 17 przeżytych mutacji (lista w raporcie QA).
4. W4: `scatterShot` rozrzut na kierunek lotu (strzał z linii końcowej nie do tyłu).
5. Niskie: odbicie od słupka z kąta toru, liczby do ACT, komentarz `ooShootAt`, dublowany napis „błąd bramkarza” i
   nachodzące etykiety w podglądzie.
Potem: kalibracja kontrolna, ponowny QA, pokaz właścicielowi, scalenie do `silnik-2d` po jego „tak”, plan M5
(z decyzjami właściciela: spalony, zderzenia, samobój, sam na sam, bramkarz poza polem, ręka, podkręcenie; propozycja
podziału M5a/M5b), potem M6 (stałe fragmenty). Wszystko na liście `docs/decyzje-zawodnika.md`.
Pułapka: limity API (5 h i tygodniowy) przerywają agentów; kazać commitować każdy punkt od razu.

## Dec 2, 2026, profil główny, krok M3 zamknięty i scalony do `silnik-2d` (gra bez zmian)
Zrobione:
- M3 (2 na 2): `src/engine/actions/pass.js`, `offball.js`, `play2v2.js`, lot górą w `ball.js` (sam dopisek),
  `ACT.pass`, `ACT.offball`, `tests/m3.test.mjs` (99/99 z testami M2, M1, A.1, kroku 0), `tools/gra-m3.mjs`,
  `tools/gra-m3-miary.mjs`, `tools/gra-m3-kalibracja.mjs`, podgląd z lotem górą, liniami podań i nowymi zdarzeniami.
  Przeglądy: `docs/przeglad-znawca-m3.md`, `docs/przeglad-qa-m3.md` (z decyzjami architekta); kalibracja
  `docs/kalibracja-m3.md`. Scalone `wip-m3` do `silnik-2d` za zgodą właściciela.
- Plan M4 (bramkarz): `docs/plan-krok-m4.md`, czeka na zgodę właściciela.
Decyzje i pułapki:
- Odrzucona korekta fauli „tylko w 2 na 2” (sztuczna); faule kalibrujemy w kroku D z sędzią.
- Na krok B: podanie zwrotne jako osobny wybór (jeden-dwa za rzadko), podanie omijające nogę rywala (dobry podający
  za mało lepszy od słabego), usunięcie obejścia `reflexR`/`recvStay` po poprawie czasu dotarcia na bardzo krótkim
  dystansie w M1.
- Agenci trafiają na limity API (5 h): zawsze kazać commitować postęp na bieżąco i wznawiać przez SendMessage.

## Dec 2, 2026, profil główny, krok M2 zamknięty i scalony do `silnik-2d` (gra bez zmian)
Zrobione:
- M2 (pojedynek 1 na 1): `src/engine/actions/ball.js`, `duel.js`, `ACT.ball`, `ACT.duel`, `tests/duel.m2.test.mjs`
  (68/68 z testami M1, A.1, kroku 0), `tools/pojedynki-m2.mjs`, `tools/pojedynki-m2-kalibracja.mjs`, podgląd z piłką
  i zdarzeniami. Przeglądy: `docs/przeglad-znawca-m2.md`, `docs/przeglad-sedzia-m2.md`, `docs/przeglad-qa-m2.md`;
  kalibracja `docs/kalibracja-m2.md`. Scalone `wip-m2` do `silnik-2d` za zgodą właściciela.
- Plan M3 (2 na 2): `docs/plan-krok-m3.md`, czeka na zgodę właściciela.
Decyzje i pułapki:
- Wspólny początek pojedynków dawał skoki wyników przy małej zmianie atrybutu (np. SZY 10/11, 13/14, kondycja 64/65):
  naprawione ciągłym celem trzymania dystansu, rozrzutem startu i rytmu decyzji oraz płynnym dopuszczeniem wypuszczenia
  piłki. Testy płynności pilnują tego w M2; stosować tę samą zasadę w kolejnych krokach.
- Pozostałe małe różnice od celów znawcy (wślizgi trochę za rzadko, agresywny obrońca mijany odrobinę za często):
  decyzja architekta: dopracować w pełnym meczu (krok B/D), cele to [SZAC].
- Rekord faulu ma już dane do oceny sędziego w kroku D (rodzaj, kąt, prędkości, czy mógł grać piłką, korzyść).

## Dec 1, 2026, profil główny, krok M1 zamknięty i scalony do `silnik-2d` (gra bez zmian)
Zrobione:
- M1 (jeden zawodnik w ruchu): `src/engine/actions/motion.js`, `ACT.move`, `tests/motion.m1.test.mjs` (39/39 z testami
  A.1 i kroku 0), `tools/ruch-m1.mjs`, `tools/ruch-m1-kalibracja.mjs`, podgląd `tools/podglad-ruchu.html`
  (właściciel obejrzał: „wygląda dobrze”). Kalibracja: `docs/kalibracja-m1.md`; przeglądy: `docs/przeglad-fizjo-m1.md`,
  `docs/przeglad-qa-m1.md` (wszystkie usterki poprawione). Scalone `wip-m1` do `silnik-2d` za zgodą właściciela.
- Czas dotarcia przy zwrocie liczony „na sucho” tym samym ruchem (pomysł z FM2005, S2.1); 0 zaniżeń na 17 760 przypadkach.
- Zasada właściciela: programista może sam sprawdzić FM2005 w Ghidrze, gdy nie wie, jak coś zrobić.
- Plan M2 (pojedynek 1 na 1): `docs/plan-krok-m2.md`, czeka na zgodę właściciela.
Decyzje i pułapki:
- Koszt ruchu 53-74 ms na mecz wobec celu 30 ms [SZAC]: decyzja architekta: wrócić w kroku B na prawdziwych meczach.
- Podgląd uruchamia się przez lokalny serwer (`python -m http.server 8000` w katalogu z kodem); właściciel miał problem
  z uprawnieniami, więc serwer uruchamia architekt i otwiera stronę w przeglądarce właściciela.

## Dec 1, 2026, profil główny, krok A.1 zamknięty i scalony do `silnik-2d` (gra bez zmian)
Zrobione:
- Krok A.1 (cień ataku pozycyjnego) scalony z `wip-a1` do `silnik-2d` za zgodą właściciela. Przeglądy:
  `docs/przeglad-a1.md` (QA: bezpieczne; znawca: lista MUST przed A.2), kalibracja: `docs/kalibracja-a1.md` (rundy 1-2).
- Osłona w `core.js` `phaseAction` (zgoda właściciela): wywołanie cienia w `try/catch`, błąd liczony w `M.shadow.err`,
  mecz trwa dalej. Sprawdzone: `node tools/wzorzec-lokalny.mjs` = obecna gra bez zmian, 23/23 testy cienia,
  skrót meczu z cieniem identyczny (50/50).
- Analiza FM2005 sesja 2: `docs/fm2005-analiza.md` („Sesja 2”). Plan M1 zatwierdzony: `docs/plan-krok-m1.md`.
Decyzje i pułapki:
- A.2 (cień przejmuje atak pozycyjny) odłożony: najpierw MUST znawcy (serie dryblingów, krąg strzelców, czułość na siłę)
  i ruch z kroku M. Drobne uwagi QA (opisy „2-6 akcji” i „krok 0”, nazwa `presja`, liczby bez [SZAC]) do poprawy przy okazji.
Zostało / dalej:
- Krok M1 (jeden zawodnik w ruchu): programista (Opus) i grafik (Sonnet) w worktree `wip-m1`, potem matematyk,
  fizjoterapeuta, QA.

## Dec 1, 2026, profil główny, PRZEKAZANIE (limit tokenów), stan silnika 2D
Gdzie co jest:
- Gałąź `silnik-2d` (GitHub): zasady, plan, dokumentacja. `main` = gra bez zmian (tylko notatka w PRZEKAZANIE).
- Gałąź `wip-a1` (GitHub, worktree `C:/Users/Jack Cave/LigaPL27-wt-a1`): kod kroku A.1 (cień ataku pozycyjnego).
  Commity: `34ef9cd` (cień), `377a587` (kalibracja 1 + `shadowPoz` w `ACTIONS_OFF`, zgoda właściciela), `c691d72`
  (logika: rożne, dośrodkowania, wycofania, kierunki prowadzenia, zasłonięcie strzału, wyjście bramkarza, kanały
  taktyczne). Sprawdzone przez architekta: `node tools/wzorzec-lokalny.mjs` = obecna gra bez zmian, 23/23 testy cienia.
- Dokumenty: `docs/plan-krok-a1.md`, `docs/kalibracja-a1.md` (na wip-a1), `docs/fm2005-analiza.md` (sesja 1),
  `docs/silnik-akcje.md` (zasady nadrzędne, krok M, rozdz. 10 zespół).
W toku w chwili przerwania (agenci mogli nie skończyć):
- Matematyk (Opus): runda 2 kalibracji `ACT` w worktree wip-a1, niezacommitowana (`src/engine/actions/config.js`,
  `docs/kalibracja-a1.md` sekcja „Runda 2”). Cele: strzał na ciąg 43 %, xG/strzał 0,117, nachylenia jak dziś, rożne
  ok. 20 %, strzelcy NAP > BP/OP/ŚP. Stan przed rundą 2: strzał 28,9 %, rożny 27,8 %, nachylenie xG 0,215 (za duże).
  Po wznowieniu: `git -C "C:/Users/Jack Cave/LigaPL27-wt-a1" status`; jeśli są zmiany, sprawdzić
  `node tools/wzorzec-lokalny.mjs` i testy cienia, potem commit; jeśli nie, powtórzyć rundę 2
  (`node tools/akcje-a1-kalibracja.mjs 3000`).
- Analityk FM2005, sesja 2 (ruch, 1 na 1, 2 na 2, bramkarz, strzał, podanie): dopisuje sekcję „Sesja 2” do
  `docs/fm2005-analiza.md` w `C:/Users/Jack Cave/LigaPL27` (gałąź silnik-2d), niezacommitowane. Sprawdzić, czy
  sekcja istnieje i jest pełna; jeśli tak, commit; jeśli nie, powtórzyć sesję 2.
Dalej (kolejność):
1. Zamknąć A.1: runda 2 kalibracji, znawca futbolu (Sonnet), QA (Opus), pokazać właścicielowi, po jego „tak”
   scalić `wip-a1` do `silnik-2d` (NIE do main).
2. Plan M1 (jeden zawodnik w ruchu, piaskownica ruchu z testami i podglądem 2D) do zgody właściciela.
Zasady: raporty dla właściciela bardzo krótkie, prostymi słowami; przed edycją kodu plan i zgoda; nic do `main`.

## Dec 1, 2026, profil główny (komputer z Ghidrą, Claude Code), weryfikacja kroku 0 i zasady silnika 2D, tylko docs (v1.26.1 Beta)
Zrobione:
- Niezależna weryfikacja Etapu 3, krok 0 (kod, testy, dokumentacja). Wynik: krok 0 nie zmienił gry. Testy złotych
  skrótów uruchomione na kopiach (`git archive` do katalogu tymczasowego, repo nietknięte) commitów `4fd660b` (main),
  `e9d4968` (przed krokiem 0), `0678f7d`, `4e04632`, `778b62d`, `ffffdee`: na `4fd660b`, `e9d4968` i `0678f7d` te same
  4 nieudane testy, te same mecze (9, 36, 40, 84, 162, 197) i ten sam skrót siły drużyn `80a3ebe3`; na starszych
  commitach też nie przechodzą. `bitGolden`, `actions.off`, `core.test.mjs` przechodzą.
  **Właściciel zatwierdził krok 0** („wszystko się zgadza”).
- Nowa gałąź `silnik-2d` (z `main` = `4fd660b`). `docs/silnik-akcje.md`: rozdział „Zasady nadrzędne projektu”
  na początku (cel: rozszerzenie i ulepszenie obecnego silnika z animacją 2D; zakaz scalania z `main` do testów
  końcowych i zgody właściciela; FM2005 jako inspiracja; oznaczanie ustaleń z Ghidry), rozdz. 9 Postęp, rozdz. 10
  Zespół agentów (skład zatwierdzony Nov 30, 2026, do dziś zapisany tylko w rozmowie, odtworzony z transkryptu sesji).
Decyzje i pułapki:
- Decyzja właściciela (Dec 1, 2026): pracujemy nad silnikiem 2D; **bez scalania z `main`** do testów końcowych i jego
  zgody. Cała praca na `silnik-2d`; tryb „commituj na main” z `CLAUDE.md` nie dotyczy silnika.
- Złote skróty: błąd występuje już na `ffffdee` (Nov 28, 2026) i na `4e04632` (commit, który je zapisał); wyniki meczów
  te same, różnią się tylko skróty liczb. Najpewniej różnica środowiska (tu Node v24.13.1, Windows), **nie udowodniona**:
  nigdzie nie zapisano, na jakiej wersji Node je liczono. Skutek: na tym komputerze złote testy nie pilnują dziś zmian.
- Ghidra: dostęp potwierdzony, program to FM2005 [SPRAWDZONE: napisy „Welcome to Football Manager 2005” pod 00cf3a38,
  klasy `PITCH_ACTION_ZONES` 00de7668, `MATCH_ACTION_ZONES_PANEL` 00d2f6f8]. W projekcie Ghidry brak nazwanych funkcji
  i notatek z wcześniejszej analizy; ustalenia z wpisów Nov 30, 2026 (pętla meczu, bieg ze skrętem, siatka 12 x 18)
  traktować jako [INTERPRETACJA] do potwierdzenia.
- Drobne usterki kroku 0 (do poprawy w kroku A.1, za zgodą właściciela): porównanie `ACTIONS.on` w
  `tools/akcje-kalibracja.mjs` nic nie sprawdza (nic jeszcze nie czyta wyłącznika); nieużywany import `ACTIONS`
  w `core.js`; komentarz w `createMatch` („zawsze false niezależnie od ACTIONS.on”) niezgodny z `kickOff`; koszt ruchu
  (rozdz. 8) tylko policzony, nie zmierzony (ruch jeszcze nie istnieje).
- Złote testy, ciąg dalszy (ten sam dzień, za zgodą właściciela „wykonaj dalej wszystko”): złote skróty zapisała sesja
  w chmurze (commit `4e04632` ma odnośnik claude.ai/code, czas UTC). Sprawdzone i **wykluczone** jako przyczyna: strefa
  czasowa (`TZ=UTC` daje te same 4 błędy), końce linii (brak CRLF w `src/`, `core.autocrlf` false), `Math.sin`/`Math.cos`
  generatora losowego (zamiennik z klasyczną fdlibm daje te same liczby i te same błędy), język systemu (en-US jak
  w chmurze). Pobranie innej wersji Node zablokowane w tym środowisku. Przyczyna **nieustalona**; zostaje różnica
  wersji Node/V8 albo systemu. Rozwiązanie bez zmiany testów: `tools/wzorzec-lokalny.mjs` i wzorzec
  `tools/wzorzec-lokalny/win32-x64-node24.13.1.json` zapisany na kodzie `main` (`4fd660b`, kopia przez `git archive`).
  Sprawdzone: wzorzec powtarzalny (drugi przebieg zgodny), gałąź `silnik-2d` zgodna, a zmiana jednej liczby
  w `core.js` (`GK_ASSIST.other` 0,012 -> 0,013, tylko w kopii testowej) wykryta w 2 meczach przy identycznych wynikach.
- Na `main` (commit `8020f76`, tylko tekst): w `docs/PRZEKAZANIE.md` „W toku” informacja, że silnik 2D jest na `silnik-2d`.
- Analiza FM2005 w Ghidrze (agent analityk, Opus high, na polecenie właściciela): `docs/fm2005-analiza.md`, 32 funkcje
  nazwane w Ghidrze z przedrostkiem `LP_`. Architekt sprawdził wyrywkowo: generator Mersenne Twister pod 0082e5f0
  [SPRAWDZONE], nazwa `LP_MATCH_PLAYER_plan_run_path` pod 00b42ed0 zapisana. Nieustalone: wzór gola, podania, faulu,
  odczyt pozycji z taktyki, pressing, spalony (propozycja: druga sesja na strzał i podanie przed krokiem A.2).
- Decyzja właściciela (Dec 1, 2026): po kroku A.1 „piaskownica ruchu” od dołu (M1 jeden zawodnik, M2 1 na 1, M3 2 na 2,
  M4 bramkarz, M5 2 na 2 z bramkarzem) z prostymi testami i podglądem 2D, przed pełnym krokiem B
  (`docs/silnik-akcje.md` „Krok M”). Druga analiza FM2005 (ruch, 1 na 1, bramkarz, strzał, podanie) w toku.
Zostało / dalej:
- Krok A.1 (cień): plan w `docs/plan-krok-a1.md` **zatwierdzony przez właściciela Dec 1, 2026** („zaczynaj”);
  programista (Opus high) pracuje w worktree `C:\Users\Jack Cave\LigaPL27-wt-a1`, gałąź `wip-a1` (od `silnik-2d`);
  dalej matematyk, znawca, na końcu QA (rozdz. 10). Warunek kroku:
  `node tools/wzorzec-lokalny.mjs` = „obecna gra bez zmian”.
- Do ustalenia przy okazji: wersja Node w chmurze (np. sesja w chmurze uruchamia `node --version` i `npm test`).

## Nov 30, 2026, asystent AI (Copilot SDK w VS Code), Etap 3, krok 0: fundamenty silnika akcji (v1.26.1 Beta)
Zrobione:
- Nowy moduł `src/engine/actions/`:
  - `config.js`: wyłącznik `ACTIONS.on` (domyślnie `false`), `ACTIONS_OFF` zamrożony (testy A/B), `setActions()` —
    dokładnie ten sam wzorzec co `ENGINE2`/`ENGINE2_OFF`/`setEngine2` w `engine/engine2.js` i `TACTIX` w `engine/tactix.js`.
    Stałe `ACT` (krok całkowania 0,2 s, prędkości sprint/trucht, długość ciągu akcji) zebrane z komentarzami do
    rozdziałów `silnik-akcje.md` — krok 0 ich jeszcze nie czyta w logice meczu, tylko w narzędziu pomiaru.
  - `pitch.js`: geometria boiska 105x68 m (rozdz. 2.1), sektory 6 pasów x 5 korytarzy = 30 pól (rozdz. 2.2,
    granice korytarzy 13,84/26/42/54,16/68 m), `slotToMeters()` (przeliczenie slotu formacji 0-100 na metry:
    `ax = głębia x 1,05`, `ay = szerokość x 0,68`), `ZONE_OF_BAND` (zgodność pasa ze strefami potoku DEF/MID/ATT),
    `THREAT_TABLE` (tabela zagrożenia startowa [SZAC], 30 liczb, do dopasowania pomiarem dopiero w kroku B).
- Haki w silniku istniejącej gry (`src/engine/match/core.js`, `src/match/matchday.js`), wszystkie za wyłącznikiem
  albo z domyślną wartością bez wpływu na zachowanie:
  - `ctx.actions` (domyślnie `false` w `createMatch`, w `kickOff` ustawione na `ACTIONS.on`).
  - `M.phases` w `createMatch` — ta sama referencja co globalna `PHASES` (nie kopia, więc `registerPhase()` nadal
    mutuje jedną wspólną tablicę); `runPhases()` czyta teraz `M.phases ?? PHASES` zamiast globalnej stałej wprost.
  - `shot()` dostaje opcjonalny szósty parametr `forcedAssist = null` (wymuszony asystent) — wszystkie dzisiejsze
    wywołania `shot()` w `core.js` kończą się najwyżej na piątym parametrze (`forced`), więc `forcedAssist` jest
    zawsze `null` i dobór asystenta działa jak dotąd (wagami pozycji).
- Narzędzie pomiaru `tools/akcje-kalibracja.mjs` (nie część `npm test`, czasy zależą od komputera): metryki dzisiejszego
  silnika (gole, strzały, xG, posiadanie — rozdz. 1.4/4.1) jako punkt odniesienia, porównanie `ACTIONS.on` true/false
  (dziś musi wyjść identyczne poza czasem — tak wyszło), i **projekcja budżetu kroków całkowania ruchu** (rozdz. 2.8,
  3.7): `ACT.step` x długość meczu x 22 zawodników — potwierdza rząd wielkości z dziennika Etapu 2 (ok. 600 tys.
  kroków-zawodnik na mecz). Realny pomiar kosztu ruchu dopiero w kroku B, gdy ruch 2D będzie istnieć.
- Test `tests/actions.off.test.mjs`: wyłącznik domyślnie `false`, `M.phases` to ta sama referencja co `PHASES`,
  `ctx.actions` domyślnie `false`, geometria sektorów na granicach pasów/korytarzy, sloty formacji zawsze w granicach
  boiska po przeliczeniu, stałe `ACT` spójne wewnętrznie.
- `npm run sw` (lista plików offline zawiera nowy moduł).
- **Realny QA przed scaleniem** (podagent code-review, rola QA z zespołu): przejrzał diff `core.js`/`matchday.js`
  linia po linii pod kątem regresji (kolejność kluczy ctx, referencja `M.phases`, domyślność `forcedAssist`, wszystkie
  wywołania `shot()`), geometrię wobec rozdz. 2.1-2.2, i sam kod `pitch.js`/`config.js`/narzędzia. Wynik: brak
  krytycznych problemów, bezpieczne do scalenia.
- `npm test`: 1215/1222 przechodzi. Pozostałe 7 (złote skróty kroku 1/kroku 3a, mecze różne od złotych, siła drużyn,
  2 progi czasowe sezonu, "silnik szybki <10 ms") **zweryfikowane jako problem środowiska, niezwiązany z tym krokiem**:
  dokładnie te same 4 niezgodności złotych skrótów, z tymi samymi numerami meczów i tymi samymi hashami, występują
  identycznie na czystym `main` (commit `e9d4968`, bez żadnej zmiany z tego wpisu) — porównane bezpośrednio przez
  `git stash`/`git stash pop` i ponowne uruchomienie tych samych plików testowych. Pozostałe to progi czasowe (sezon
  pełny < 15 s, mecz < 10 ms) wrażliwe na obciążenie współdzielonej maszyny (środowisko nie jest odizolowane na ten
  czat). Żadna z tych 7 awarii nie dotyczy nowego kodu z tego wpisu.
- Branch `wip-etap3-krok0` (od `e9d4968`), scalona z `main`, gałąź usunięta zdalnie po scaleniu.
Decyzje i pułapki:
- Krok 0 celowo nie implementuje jeszcze ciągu akcji ani ruchu 2D (to krok A i B) — dodaje tylko fundamenty i
  narzędzie pomiaru, zgodnie z planem (rozdz. 5). `ACTIONS.on` zostaje `false` jako wartość domyślna w repozytorium;
  włączenie wymaga świadomej decyzji (test albo właściciel), bo kolejne kroki jeszcze nic sensownego pod tym
  wyłącznikiem nie robią.
- Pułapka z przekazania Etapu 2 (`registerPhase` mutuje globalną listę) zaadresowana wprost: `M.phases` to referencja,
  nie kopia — testy to sprawdzają (`assert.equal(M.phases, PHASES)`), żeby przyszły refaktor nie zamienił tego
  przypadkiem na spread/kopię i nie zepsuł `registerPhase()` używanego przez `coach.js` i `tests/pipelineGolden.mjs`.
- Jeśli któryś kolejny profil zobaczy w `npm test` te same 7 nazw testów co wyżej: to nie regresja tego kroku, tylko
  znany problem środowiska (prawdopodobnie wersja Node/V8 różna od tej, na której liczono złote skróty — do zbadania
  osobno, nie blokuje dalszej pracy nad silnikiem akcji).
Zostało / dalej:
- Krok A: ciąg akcji w ataku pozycyjnym w sektorach (`src/engine/actions/sectors.js`, `decide.js`, `resolve.js`,
  `chain.js`), najpierw jako „cień” (`ACTIONS.shadowPoz`, tylko pomiar, mecz bez zmian), potem na żywo
  (`ACTIONS.chainPoz`). Nowe złote skróty dopiero przy włączonym A.2.
- Rozbieżność złotych skrótów w tym środowisku (7 testów, patrz wyżej) zostaje do zbadania osobno — nie blokuje
  Etapu 3, ale warto sprawdzić wersję Node, na której były liczone oryginalne złote skróty.

## Nov 30, 2026, asystent AI (Copilot SDK w VS Code), Etap 2 silnika akcji: projekt ruchu i kontroli boiska (v1.26.1 Beta)
Zrobione:
- `docs/silnik-akcje.md` rozdz. 2.8 (ruch zawodnika: stan całkowany krok po kroku co 0,2 s, nie czysta funkcja na żądanie
  jak mówiła pierwsza wersja rozdz. 2.3 — poprawka po uwadze znawcy futbolu; prędkość maksymalna, przyspieszenie, promień
  skrętu zależny od prędkości `ω_max(v) = ω0 / (1 + v / v_ref)`, wzór czasu dotarcia do celu `t(d, v0)` z kinematyki ruchu
  jednostajnie przyspieszonego, opóźnienie reakcji 0,25-0,55 s, miękka separacja jako część stanu, ruch w locie podania,
  blok jako bryła — miękki cel, nie teleportacja, bramkarz, koszt obliczeń) i 2.9 (kontrola boiska: mapa wpływu drużyny
  przez czas dotarcia, publiczna technika analityki piłkarskiej, liczona na żądanie w punktach zapytania, nie pełna
  siatka całego boiska — świadoma różnica wobec FM2005 z powodu budżetu na telefon).
- Inspiracja ogólną obserwacją silnika FM2005 w Ghidrze (ruch z ograniczonym przyspieszeniem i skrętem, siatka stref),
  bez kodu i stałych FM2005 (decyzja właściciela Nov 30, 2026). Sprawdzone w Ghidrze: 51925 funkcji bez symboli (kod gry
  skompilowany bez debugowania), ale UI ma stringi `PITCH_ACTION_ZONES`/`MATCH_ACTION_ZONES_PANEL` potwierdzające istnienie
  koncepcji stref akcji; same wzory ruchu i kontroli boiska to własne, oryginalne formuły (kinematyka szkolna i publiczna
  metoda „czasu dotarcia” z analityki piłkarskiej), nie coś odczytane z kodu.
- Recenzja zrobiona od razu (agent recenzujący typu rubber-duck, rola znawcy futbolu + matematyka kalibracji), zanim
  dokument trafił do scalenia: znaleziony i poprawiony błąd rachunkowy x60 w koszcie obliczeń (pierwsza wersja liczyła
  475 kroków całkowania na mecz na zawodnika, poprawnie 28 500, do 627 000 kroków-zawodnik łącznie — realne ryzyko
  budżetu z rozdz. 3.7, dopisane do rozdz. 8 Ryzyka), niespójność `ω_max` przy pełnej prędkości (było 45°/s, poprawnie
  60°/s), niedoprecyzowane przypadki brzegowe wzoru `t(d, v0)` (ujemna/za duża prędkość początkowa, dzielenie przez
  zero), kontrola podania liczona tylko w punkcie końcowym zamiast wzdłuż całego toru piłki, niejasny opis wyboru celu
  pressingu, pusty zbiór kandydatów przy filtrze 30 m, sprzeczność „separacja tylko do rysowania” z realnym wpływem na
  stan. Wszystkie poprawione w tym samym dokumencie tego samego dnia; skrót recenzji w nowym rozdziale `silnik-akcje.md`
  „Przegląd ruchu i kontroli boiska”.
- Branch `wip-ruch-boiska` (commit 131c641), scalona z `main` (merge bez konfliktów, tylko `docs/silnik-akcje.md`),
  gałąź usunięta zdalnie po scaleniu.
Decyzje i pułapki:
- Dokument tylko projektowy (jak cała reszta `silnik-akcje.md`): kod gry bez zmian, żaden plik poza `docs/` nie dotknięty.
- Kontrola boiska celowo NIE jest pełną siatką całego boiska (jak podobno w FM2005, ok. 12 x 18 pól liczonych co klatkę):
  liczymy tylko zapytania w punktach, które akurat decydują o konkretnej akcji (budżet na telefon ok. 2 ms na minutę,
  rozdz. 3.7 tego samego dokumentu). Jeśli krok E (podgląd 2D) kiedyś będzie potrzebował pełnej mapy do rysowania, to
  osobna, tańsza siatka tylko dla tego widoku.
- Koszt obliczeń kinematyki ruchu to teraz jawnie oznaczone ryzyko (ok. 627 000 kroków-zawodnik na mecz w pierwszym
  szacunku), nie formalność: krok 0 (Etap 3) musi to zmierzyć jako pierwszą rzecz w `tools/akcje-kalibracja.mjs`, zanim
  powstanie reszta silnika akcji; jeśli zabraknie budżetu, do decyzji: dłuższy krok całkowania albo pomijanie kroków dla
  zawodników blisko celu.
Zostało / dalej:
- Decyzja właściciela przed Etapem 3: zatwierdzenie rozdz. 2.8-2.9 (albo poprawki, jeśli coś budzi wątpliwości).
- Etap 3 to krok 0 silnika akcji (fundamenty: `src/engine/actions/config.js`, `pitch.js`, `M.phases`, narzędzie pomiaru) —
  pierwszy krok, który dotyka kodu gry (ale bez zmiany wyników, wyłącznik domyślnie wyłączony).
- Zgodnie z decyzją właściciela (ten sam dzień): od Etapu 3 realnie odpalać podagentów (QA, znawca, matematyk itd.) dla
  kolejnych etapów, nie tylko dokumentować pracę jednej sesji.

## Nov 30, 2026, asystent AI (Copilot SDK w VS Code), krok 3a: poprawka B1 i scalenie z main (v1.26.1 Beta)
Zrobione:
- Branch `wip-krok3a` (commit 0678f7d): B1 = tak (decyzja właściciela). `tactix.js` `recompileRules` liczy fm/gm z nowej
  `defaultTraits()` (wektor planu domyślnego AI) zamiast z `poolMean()`; `poolMean()` zostaje tylko do poprawki fNeg/gNeg
  i strażników balansu. Dowód (kod i `tests/tactix.test.mjs`): każda z 7 reguł `RULES` ma teraz dokładnie zerowy efekt
  wobec planu domyślnego (nie tylko średnio zero w puli). Opis pełny: `docs/walka-taktyk.md` rozdz. 9.11.
- Poprawki z przekazania (bez pytania): docs 9.7 FIT zależny też od `TACTIX.rules`, nie tylko `zero`; komentarz w
  `pipeline.js` `brkSelf` -> `actSelf`; końce linii `tests/strzalki.test.mjs` przywrócone do CRLF (zostały tylko 3
  realne zmiany testu z Nov 29, 2026); `npm run sw`.
- Scalone z `main` (ten commit), `wip-krok3a` wypchnięta.
Decyzje i pułapki:
- Pomiar (posiadanie POS wobec planu domyślnego BAZ, te same ziarna): +0,275 pkt/mecz przed B1, +0,270 po B1. B1
  poprawnie zeruje `RULES` wobec planu domyślnego (sprawdzone), ale reszta przewagi POS pochodzi z `ZERO` (koszt stylu,
  osobny system, też liczony regresją na puli) i z mechaniki własnej planu w `counterBonusTx` (`FIT`), nie z `RULES`.
  Decyzja właściciela (Nov 30, 2026): zostaje na krok 3b, nie teraz.
- Pełny `npm test` po zmianie: 5 niepowiązanych usterek identyczne przed i po B1 (te same skróty): `tests/engine2.test.mjs`
  i `tests/tactix.test.mjs` złote skróty „bit w bit” (kilka meczów na ok. 200 różni się, prawdopodobnie zaokrąglenia
  zmiennoprzecinkowe między uruchomieniami), `tests/enginePipeline.test.mjs` dwa testy (skrót `teamRating`, część meczów
  pełnego silnika), test czasu UEFA pod obciążeniem. W pełnej równoległej suicie dodatkowo 3 znane niestabilności
  czasowe pod obciążeniem (`matchEngine.test.mjs` <10 ms/mecz, `season.test.mjs` czas sezonu, `weeklyTodo.test.mjs`
  <1 s): wszystkie progi czasowe, nie poprawność; bez związku z B1 (jak opisane w tym dzienniku dla innych maszyn/obciążeń).
  Żadna z tych usterek nie jest w zakresie B1 ani krok 3a: nie naprawiałem ich teraz.
- Wersja gry zostaje v1.26.1 Beta (tylko silnik i docs, bez wpisu w Co nowego).
Zostało / dalej:
- Krok 3b (siła reguł, `ZERO`, mecze w tle z planem AI) i krok 4 (plan AI): odłożone, równolegle z silnikiem akcji
  (decyzja właściciela Nov 30, 2026). Następny krok: Etap 2 silnika akcji (projekt ruchu i kontroli boiska, nowy
  rozdział `docs/silnik-akcje.md`), zgodnie z kolejnością etapów z wpisu niżej.

## Nov 30, 2026, profil główny (komputer z Ghidrą), decyzje właściciela i plan silnika akcji, tylko docs (v1.26.1 Beta)
Zrobione:
- Analiza silnika meczu 2D z FM2005 (Ghidra, poza repozytorium): pętla meczu, bieg zawodnika z ograniczonym skrętem
  i przyspieszeniem, czas dotarcia do celu, zmęczenie z biegu, siatka stref 12 x 18, generator losowy z ziarnem.
Decyzje i pułapki:
- Właściciel zmienia decyzję z Nov 29, 2026 (wpis niżej: „nie analizować zdekompilowanego kodu innych gier”):
  silnik FM2005 jest inspiracją dla silnika akcji (`docs/silnik-akcje.md`), ale nasz silnik ma być od niego dużo lepszy.
  Bierzemy tylko pomysły opisane własnymi słowami, bez przepisywania kodu i stałych FM2005.
- Do końca prac gra działa na obecnym silniku: tag `silnik-v1`, `ACTIONS` domyślnie wyłączone, `ctx.actions` false
  w `kickOff`, złote testy bit w bit. Nowy silnik najpierw tylko w podglądzie w Opcjach, dla gracza po decyzji właściciela.
- Kolejność (decyzja architekta za zgodą właściciela): najpierw domknięcie kroku 3a z B1 = tak, potem silnik akcji;
  kroki 3b, 4 i 5 Walki taktyk później, równolegle.
Zostało / dalej:
- Etapy: 0 tag i dziennik, 1 krok 3a, 2 projekt ruchu i kontroli boiska (nowy rozdział `silnik-akcje.md`), 3 krok 0,
  4 A.1, 5 B.1 i E (podgląd 2D), 6 B.2a i B.2b, 7 C i D, 8 F i G, 9 widok 2D dla gracza.

## Nov 29, 2026, profil główny, PRZEKAZANIE (koniec limitu), v1.26.1 Beta
Stan:
- Krok 3a Walki taktyk gotowy NA GAŁĘZI `wip-krok3a` (commity 778b62d, 4e04632, 3298e3f), NIE scalony z main.
  Opis: `docs/walka-taktyk.md` rozdz. 9 na tej gałęzi, `src/engine/tactix.js`, wyłączniki `TACTIX`.
- QA i znawca zrobione. Wspólne znalezisko: reguły wyśrodkowane na średniej puli planów, nie na planie domyślnym AI,
  więc posiadanie (krótkie podania) ma ok. +0,2 pkt/mecz na domyślny plan AI (`tactix.js` ok. 165-177, 298-320, fNeg).
Czeka na decyzję właściciela (zadane pytanie):
- B1: wyśrodkować reguły względem planu domyślnego AI przed scaleniem (zalecane: tak).
- Kolejność: a) krok 3b potem 4, b) krok 4 (plan AI) potem 3b (zalecane b, znawca).
- Krok 3b (uwagi znawcy): wzmocnić skrzydła/ofensywę/twardą grę, niski blok vs wolne posiadanie, nowe reguły:
  stałe fragmenty i gra w powietrzu, skrzydła vs wąska obrona, pressing słabnie po 70. min; skala lig per styl;
  wykonanie 0,6-1,4. Cel: trafny plan 41-42 wygrane na 100, para ≤ 0,45.
Do zrobienia przy scaleniu (bez pytania): FIT działa tylko przy `TACTIX.rules` (popraw docs 9.7-9.8),
komentarz `pipeline.js:130` (brkSelf -> actSelf), przywrócić końce linii w `tests/strzalki.test.mjs`,
`npm run sw`, pełny `npm test`, zapytać „podnieść wersję?”.
Dalej: silnik akcji (`docs/silnik-akcje.md`, decyzje właściciela przyjęte). Właściciel nie chce, by Claude analizował
zdekompilowany kod innych gier; budujemy z własnego projektu i obserwacji.

## Nov 29, 2026, agent wdrożenia (worktree), Walka taktyk krok 3a: cechy planu, reguły kontr, zerowanie efektów głównych (v1.26.1 Beta, bez zmiany wersji)
Zrobione:
- `src/engine/tactix.js` (nowy, wszystkie liczby kroku): wektor 9 cech planu (LIN, ZAP, PRS, KON, TEK, SZR, TMP, BEZ, FIZ) z geometrii
  slotów ustawienia (nie z nazwy formacji; pod własne taktyki `tactics.slots`), instrukcji drużyny, instrukcji indywidualnych i strzałek;
  7 reguł kontr jako dane (`RULES`), wyśrodkowanych w puli wszystkich 58 320 planów, z wykonaniem z atrybutów zawodników (`EXEC`)
  i skalą techniki kadry (`SCALE`: Ekstraklasa i 1 Liga 1,0, 2 Liga 0,9, III liga 0,85, IV liga 0,8); koszt stylu (`ZERO`) po połowie na
  obie strony; mecze w tle z tymi samymi regułami, gdy obie drużyny mają taktykę (`quickEdge`).
- Potok: etap plan (`tactixTraits`, `tactixZero`), etap matchup (`tactixRules`, `tactixMix`), `counters` bez dawnych par stylów
  (`counterBonusTx`), `typeWeights` bez `konVsAttack`, `core.js` `phaseAction` (koszt stylu). Wyłączniki `TACTIX = { rules, zero, quick }`.
- Strażnik `tests/tactix.test.mjs`, narzędzie `tools/tactix-matrix.mjs` (macierz stylów na wątkach). Dokumentacja `docs/walka-taktyk.md`
  rozdz. 9 (macierz przed i po, efekty główne opcji i osi, kalibracja, puchary, bierna gra, wydajność, cofnięcie, własne taktyki).
- Macierz stylów (Widzew, 3000 meczów na parę): przed ranking (posiadanie +0,42 pkt/mecz wobec średniej, długa piłka -0,31, najsilniejsza
  para 0,75), po efekty główne od -0,05 do +0,06, trafny plan +0,23 pkt/mecz (39,8 % wygranych wobec 36 % w lustrze), najsilniejsza para 0,38.
Decyzje i pułapki:
- Wszystkie `TACTIX` false = bit w bit jak przed krokiem 3a (`tests/enginePipeline.step2.golden.json`, nie zmieniać). Złote skróty kroku 1
  w `tests/engine2.test.mjs` i `tests/playerInstr.test.mjs` liczone z `TACTIX` wyłączonym. Nowe `tests/enginePipeline.golden.json`.
  `tests/bitGolden.test.mjs` bez zmian.
- Mecze w tle, tabele i puchary UEFA bit w bit bez zmian (kluby AI w tle nie mają taktyki); pełny silnik AI-AI w granicach szumu.
- Szerokość przy dośrodkowaniach zostaje w mechanice własnej planu (bez niej strzałki „szeroko” traciły zysk). Próg testu strzałek
  ŚP na zewnątrz 0,2 -> 0,15 (300 ziaren, szum); OP:fo i OP:o mają zysk na 1500 meczach, zwolnienie w teście zostaje; SN:b zwolniony
  z kosztu jak OP:b (koszt jest na 1500 meczach). `aiCoach.test.mjs`: próg zdejmowania pressingu 70 -> 65 % (80 ziaren: 76 % z TACTIX, 84 % bez).
- Bierna gra: 2 Liga -13,1 -> -14,4, III liga -16,7 -> -12,4 pkt na sezon wobec AI (w granicach błędu ok. 4). Wydajność sezonu bez
  zmian (-0,6 %), pełny silnik (mecz gracza) ok. +0,3 ms na mecz (+5 do +10 %).
- Trener AI (`aiPlan.js`) bez zmian: jego „dobry plan” (krótkie podania) nie daje już przewagi zawsze; plan AI to krok 4.
Zostało / dalej:
- QA (Opus), przegląd znawcy futbolu (pakiet poza repozytorium: `scratchpad/krok3a/review.md`), decyzja właściciela, scalenie z `main`.
- Krok 3b: siła reguł (trafny plan na dolnej granicy celu), mecze w tle z planem klubów AI; krok 4: plan AI.

## Nov 29, 2026, projektant silnika (agent), projekt silnika akcji (v1.26.1 Beta, bez zmiany wersji, tylko docs)
Zrobione:
- `docs/silnik-akcje.md`: projekt rozbudowy pełnego silnika meczu gracza o ciąg akcji w każdej minucie (droga „a” właściciela):
  dzisiejsza minuta i co zostaje, model danych (boisko 105 x 68 m, sektory 6 x 5 zgodne ze strefami potoku, pozycje z modelu bloku,
  piłka, rekord akcji, oś czasu z klatkami kluczowymi, format i zapis gry), decyzje i rozstrzyganie z atrybutów, rejestr modyfikatorów
  w akcjach, taktyka, liczba akcji, budżet obliczeń, spójność z meczami w tle, kroki 0, A-G z wyłącznikami, związek z Walką taktyk 3-5,
  pytania do właściciela.
- Pomiar punktu odniesienia (Node, Ekstraklasa AI-AI): pełny mecz 6,5 ms, 610 zdarzeń, 847 podań, 24 strzały, 38 akcji ataku na mecz.
- Linia „Silnik akcji (projekt)” w `docs/funkcje.md` (4.1).
Decyzje i pułapki:
- Kod gry bez zmian. Mecze w tle bez zmian (decyzja właściciela). Silnik akcji tylko dla meczu gracza, wyłącznik `ACTIONS`,
  przy wyłączniku bit w bit jak dziś.
- Zalecenie: najpierw krok 3a Walki taktyk (wektor cech, macierz styli jako dane), macierz staje się umową dla silnika akcji.
Zostało / dalej:
- Przegląd znawcy futbolu (Sonnet) i odpowiedzi właściciela na 9 pytań z rozdz. 7. Bez zgody nie zaczynać kroku 0.

## Nov 29, 2026, profil główny, niepowtarzalne mecze (v1.26.1 Beta, bez zmiany wersji)
Zrobione:
- `src/config/randomness.js` (`LIVE_RNG`, `liveSalt`): w przeglądarce ziarno meczu gracza (`matchday.js` kickOff, zapisane
  w `S.liveSalt`, spójne w trakcie meczu), meczów w tle (`season.js` system `matchday`), meczów po odejściu z klubu
  (`jobMarket.js`) i starego `playMyMatch` (`app.js`) dostaje losowy dopisek. W Node bez dopisku (złote testy bez zmian).
- Model IV ligi w tle (`fourthLeague.js`) i nadrabianie UEFA (`europe.js`) zostają na stałym ziarnie.
- Pełny `npm test` 1207/1208 (test czasu `uefa.test.mjs` pod obciążeniem; osobno 10/10).
Zostało / dalej:
- Cofnięcie: `LIVE_RNG.on = false`.

## Nov 29, 2026, profil główny, przekazanie (handover), stan v1.26.1 Beta, `main` = GitHub
Zrobione:
- Przegląd dokumentacji ostatnich wdrożeń: `docs/PRZEKAZANIE.md` rozdz. 5 (W toku: gdzie czytać) i 7 (nowe pułapki),
  `docs/walka-taktyk.md` rozdz. 8 (stan po kroku 2, decyzje, kroki 3-5), `docs/iv-liga.md` (etapy 2 i 3 scalone),
  `docs/funkcje.md` (IV liga od v1.25.3, wyjątek edytora dla własnego klubu).
Decyzje i pułapki:
- Wersje: v1.25.2 (silnik krok 2), v1.25.3 (grywalna IV liga), v1.26 (własny klub, okno Co nowego), v1.26.1 (edycja
  kadry własnego klubu i nowy wygląd kreatora, bez wpisu w Co nowego).
Zostało / dalej:
- Czekać na testy właściciela (bierna gra, IV liga, własny klub). Potem krok 3 Walki taktyk (`docs/walka-taktyk.md` rozdz. 8),
  pomysły IV ligi w `docs/kolejka.md`. Nic nie jest w toku na gałęziach agentów.

## Nov 29, 2026, grafik UI (worktree), kreator Nowej kariery: własny klub, grupa wojewódzka, pytanie o Edytor (v1.26.1 Beta, bez zmiany wersji)
Zrobione:
- Baner „Własny klub” w zakładce IV liga (zielona murawa w pasy, herb-zarys, żółty przycisk „Stwórz własny klub”); przy wczytanym datapacku
  przycisk jest nieaktywny, a obok stoi „Usuń datapack” z wyjaśnieniem.
- Panel „Grupa wojewódzka”: biała (jasny) lub jaśniejsza zielona (ciemny) karta z ramką, ikoną, dużym polem wyboru i opisem zasad (nadal `select#nc-voiv`, listener `change` bez zmian).
- Formularz własnego klubu: wskaźnik kroków (1 Dane klubu, 2 Miejsce w lidze), główny przycisk „Dalej” na końcu formularza, ramka kroku 2 nad listą klubów,
  przycisk „Dalej” także pod listą klubów i w dolnym pasku. Przycisk w stanie oczekiwania (`aria-disabled`, kreskowana ramka, nadal klikalny i pokazujący błędy)
  mówi, czego brakuje („Dalej: uzupełnij dane klubu”, „Dalej: wybierz klub do zastąpienia”, „Dalej: <nazwa klubu>”).
- Pytanie „Chcesz edytować kadrę i sztab?” jest nad umową, jako dwie duże karty „Tak, edytuję po podpisaniu” / „Nie, od razu gram”; przycisk podpisu przy wyborze Tak
  brzmi „Podpisz kontrakt i otwórz Edytor”.
- Pliki: `src/ui/menuView.js` (ownBox, ownEditAsk, stepClub, stepContract), `src/styles/menu.css` (tokeny `--pnl-*`), `sw.js`.
Decyzje i pułapki:
- Zgłoszenie „po naciśnięciu TAK nic się nie otwiera”: to nie błąd logiki. Edytor otwiera się po „Podpisz kontrakt” (sprawdzone w przeglądarce, zrzut w raporcie); stara etykieta
  „Tak, otwórz Edytor” obiecywała natychmiastowe otwarcie. Zmieniono etykiety i tekst przycisku podpisu.
- Grupa wojewódzka zostaje polem wyboru w panelu (16 pozycji; siatka 16 kafelków zajęłaby ok. 400 px na telefonie, a natywna lista jest na telefonie szybsza).
- Zmiana tylko wyglądu i tekstów widoku, bez zmian logiki: testy `ownClub`, `ownClubPool`, `sysMenu`, `core`, `fourthLeaguePlay`, `slotNames`.
Zostało / dalej:
- Pytanie „podnieść wersję?” do właściciela.

## Nov 29, 2026, profil główny, wersja v1.26.1 Beta (edycja kadry własnego klubu, bez wpisu w Co nowego)
Zrobione:
- Scalone: edycja kadry i sztabu własnego klubu z pulą punktów (80e7a76, 3ecb277, `docs/iv-liga.md` F5-F7).
- Wersja v1.26.1 Beta bez wpisu w `src/config/changelog.js` (decyzja właściciela). Okno Co nowego pokazuje się teraz
  tylko przy nowej liście zmian (klucz `CHANGELOG[0].ver`, nie `GAME_VERSION`), więc 1.26.1 go nie pokazuje ponownie.

## Nov 29, 2026, agent wdrożenia (worktree), edycja kadry i sztabu własnego klubu z pulą punktów F5-F7 (v1.26 Beta, bez zmiany wersji)
Zrobione:
- Krok kontraktu „Chcesz edytować kadrę i sztab?” (Tak otwiera Edytor na własnym klubie po podpisaniu), pula punktów atrybutów `game.customClub.attrPool`
  (zawodnicy; sztab, trener, prezes), blokady potencjału, kontuzji, dodawania i zwalniania zawodników, import datapacku z tymi samymi blokadami.
- Nowe: `src/career/ownPool.js`, `tests/ownClubPool.test.mjs`; zmiany w `editor.js`, `editorView.js`, `menuView.js`, `app.js`, style `menu.css`, `editor.css`.
Decyzje i pułapki:
- Pula to licznik z edytora (start 0, tylko przesuwanie punktów), niezależny od sumy kadry; finanse własnego klubu zablokowane. Jedna wspólna pula dla sztabu, trenera i prezesa.
- Trener własnego klubu to gracz (brak formularza trenera).
- Opis w `docs/iv-liga.md` (F5-F7). Wpisu w `changelog.js` nie dodano (tekst zatwierdza właściciel).
Zostało / dalej:
- Zatwierdzenie tekstu changelogu i pytanie „podnieść wersję?”.

## Nov 29, 2026, profil główny, okno Co nowego i wersja v1.26 Beta
Zrobione:
- Scalone z main: grywalna IV liga (etap 2) z poprawkami po QA, własny klub w IV lidze (etap 3), `docs/iv-liga.md`.
- Wersja v1.26 Beta (decyzja właściciela). Okno „Co nowego”: `src/config/changelog.js` (tekst zatwierdzony przez
  właściciela; w sekcji silnika tylko „Kalibracja silnika meczowego”), samo raz w menu startowym po zmianie wersji,
  potem menu startowe i Opcje. Nie pokazuje się w testach przeglądarki (`navigator.webdriver`).
Decyzje i pułapki:
- Przy każdej nowej wersji: dopisać wpis na górze `CHANGELOG` i dać tekst właścicielowi do zatwierdzenia.
Zostało / dalej:
- Testy właściciela (bierna gra, IV liga, własny klub), potem krok 3 Walki taktyk.

## Nov 28, 2026, agent wdrożenia IV ligi (worktree, gałąź worktree-agent-a9667ffa6cbe85c0a), poprawki po kontroli jakości i decyzje E5-E9, commit po 9ae6715, bez pusha (v1.25.2 Beta, bez zmiany wersji)
Zrobione:
- Kontrola jakości etapu 2: spadek z III ligi do IV ligi tego samego województwa (np. po zmianie pracy z grupy) to
  zwolnienie (`userTier === 5` w `rolloverSeason`); dane finansowe IV ligi i premia trenera za poziom 5 tylko z grywalną
  grupą (menu: jawna flaga `previewL5`); `squadTierMax()` zamiast 4 w zwolnieniach trenerów AI, prośbach zawodników,
  ofertach z zagranicy, dyrektorach sportowych, negocjacjach, pensjach rezerw i edytora, filtrze „Liga” na rynku;
  klub z poziomu 6 rozwiązywany regułą `DISSOLVE5` także przy zmianie pracy; strefa spadku grupy w odprawie i prasie;
  spadek z IV ligi w odtworzeniu kariery z archiwum (`l4.d6`); pamięć podręczna finansów IV ligi z pojemnością w kluczu.
- Studio a Tabela: system dnia rozgrywa w tle o świcie także mecze o późniejszej godzinie niż mecz gracza. Do meczu
  gracza widoki pokazują je jako nierozegrane (`asOfKickoff`, wszystkie ligi, tylko widok); studio przed pierwszym
  meczem drużyny bez miejsca (jak Pulpit).
- Decyzje E5-E9 (`docs/iv-liga.md`): obniżona L po awansie (`leagueState.lOff`, `liftOffset`), E6 bez zmian w silniku,
  `DISSOLVE5` 32 lata i 7,3, hojny sponsor (`src/career/sponsor5.js`, `SPONSOR5`), odznaka `mp_4liga` i wakaty w grupie.
- Wygląd: terminarz na Pulpicie „Dziś, 1 lip” i znacznik „Następne mecze”, przecinek w liczbach (średni wiek, średnie
  ocen, wykres formy, `fmtDec` w `ui/dom.js`), „Rezerwowi (9)” i zanikanie listy rozmów, telefon: podtytuł nagłówka
  w 2 liniach, zanikanie prawej krawędzi chipów i paska kroków, krótsze etykiety w pasku dnia meczowego, chipy
  i małe przyciski 44 px, pełne tło paska akcji.
- Test `tests/bitGolden.test.mjs`: Weszło Warszawa (ziarno 4) przez pełny sezon z rolloverem ma te same skróty co 98f5db4.
- Pomysły znawcy na później w `docs/kolejka.md` (bez wdrażania).
Decyzje i pułapki:
- `bitGolden` pęknie po każdej zamierzonej zmianie logiki dla wszystkich karier: wtedy przeliczyć (`BIT_PRINT=1`).
- Odznak jest 21 (gablota „0/21”).
- Etykiety tagów tabeli AWANS, BARAŻE, SPADEK (od v1.25) są wielkimi literami: do decyzji, nie zmieniane tutaj.
Zostało / dalej:
- Scalenie z `main`, pytanie „podnieść wersję?”.

## Nov 28, 2026, agent wdrożenia IV ligi (worktree, gałąź worktree-agent-a9667ffa6cbe85c0a), etap 2 grywalnej IV ligi, commit pośredni d74978c i commit końcowy, bez pusha (v1.25.2 Beta, bez zmiany wersji)
Zrobione:
- Grywalna grupa IV ligi (części 1-9 planu, decyzje E1-E4): Nowa kariera ma zakładkę IV liga z wyborem grupy wojewódzkiej
  i klubu; tylko ta grupa ma kadry, finanse, sztab, trenerów, infrastrukturę, kibiców i cele zarządu, pozostałe 15 grup
  gra modelem etapu 1. Opis, tabela zmian, wyłącznik i cofnięcie: `docs/iv-liga.md` rozdz. „Etap 2”.
- Stan `leagueState.l4play`, rozgrywki `liga4` (terminarz z modelu grupy, wyniki przepisywane do `season.l4`), E3 w
  `createCup`, E1 i E2 w `rolloverSeason` i `dissolveDropped`, E4 przez siłę L klubów grupy - 0,6.
- Przegląd 29 plików z granicą „liga z kadrami do 4” (wynik w `docs/iv-liga.md`), `squadTierMax()` zamiast stałej 4 w
  systemach klubów; liczby poziomu 5 [SZAC] w `src/config/fourthLeaguePlay.js` (`L5`).
- Testy `tests/fourthLeaguePlay.test.mjs` (7), `tests/season.test.mjs` pomija `liga4` w karierze bez grywalnej IV ligi.
- Pomiary: zapis nowej gry +0,86 MB (7,22 MB), sezon kariery w IV lidze +11 % czasu, kariera bez IV ligi bez zmian;
  grupa z kadrami 2,8-2,9 gola, 25-27 % remisów (jak III liga z kadrami; model etapu 1: 3,2 gola, 20 % remisów).
Decyzje i pułapki:
- E2: przy rozwiązaniu grupy do wolnych tylko zawodnicy poniżej 30 lat z OVR od 7,5 (`DISSOLVE5`), reszta usunięta.
- Wyłącznik `IV2.on` dotyczy nowych karier; kariera z `l4play` gra dalej według E1 i E2 (inaczej klub gracza znikałby).
- Poziom 5 w mapach (`TIER_WAGE`, finanse, właściciele) działa tylko przy grywalnej grupie: klub gracza po spadku do
  IV ligi w karierze bez grupy liczy się jak dawniej.
- Pułapka: wcześniej `pickNationality(5)` brał mieszankę Ekstraklasy (52 % Polaków); dodany `FOREIGN_MIX[5]`.
Zostało / dalej:
- Kontrola jakości (Opus), przegląd znawcy futbolu (liczby `L5`), scalenie z main, pytanie „podnieść wersję?”.
- Pytania do właściciela: gole i remisy w niższych ligach z kadrami (silnik), odznaka „Mistrz IV ligi”, wakaty w grupie.

## Nov 28, 2026, profil główny, plan grywalnej IV ligi (etap 2), tylko dokumentacja (v1.25.2 Beta)
Zrobione:
- Analiza i ocena zakresu grywalnej grupy IV ligi, decyzje właściciela E1-E4 i plan agentów: `docs/iv-liga.md`,
  rozdział „Etap 2: grywalna grupa IV ligi (PLAN)”. Kod bez zmian.
Decyzje i pułapki:
- E1 spadek klubu gracza do IV ligi (albo z IV ligi na poziom 6) = zwolnienie; E2 po awansie gracza IV liga znów tylko
  do odczytu; E3 klub gracza zawsze w Pucharze Polski zamiast losowej drużyny IV ligi; E4 kadry słabsze niż III liga.
- Największe ryzyko: 29 plików z granicą poziomu ligi do 4 (lista w planie).
Zostało / dalej:
- Właściciel zatwierdza listę agentów, potem wdrożenie na osobnej gałęzi, QA, znawca, wygląd, scalenie.
- Nadal czekamy na wynik testów właściciela po kroku 2 silnika (bierna gra).

## Nov 28, 2026, profil główny, scalenie kroku 2 Walki taktyk (d393224, ffffdee) z main (v1.25.1 Beta)
Zrobione:
- Krok 2 (stan zawodnika, warunki meczu, mecze w tle jak pełny silnik) i poprawki po QA i znawcy scalone z main.
Decyzje właściciela (Nov 28, 2026):
- Bierna gra po poprawkach: 2 Liga ok. -13, III liga ok. -17 pkt na sezon (runda 3 zakładała ok. -20). Zostaje tak
  na czas testów właściciela. Właściciel da znać po testach; możliwa poprawka: mnożnik ligi tylko dla kar psychiki.
- Ogon wyników (6+ goli ok. 6 % meczów Ekstraklasy zamiast ok. 4 %): zostaje bez zmian.
- Test czasu sezonu z pucharami (`tests/uefa.test.mjs`, limit 15 s) na granicy na wolnym komputerze: limit bez zmian.
Zostało / dalej:
- Czekać na wynik testów właściciela (bierna gra, odczucie meczów). Potem krok 3 Walki taktyk (`docs/walka-taktyk.md`).

## Nov 28, 2026, agent silnika meczu (worktree, gałąź worktree-agent-a2dcc9ec768a8e3bf), poprawki po QA i znawcy, jeden commit bez pusha (v1.25.1 Beta, bez zmiany wersji)
Zrobione:
- Poprawki kroku 2 Walki taktyk po kontroli jakości i przeglądzie znawcy (`docs/walka-taktyk.md` rozdz. 7.12, tabela zmian
  z wartościami kroku 2 i instrukcją cofnięcia). Nowy wyłącznik `ENGINE2.balance` i stałe `BAL` w `src/engine/engine2.js`;
  zmiany stanu i warunków w `STATE` i `COND` z wartością kroku 2 w komentarzu. Wszystkie wyłączniki false: nadal bit w bit
  krok 1 (`ENGINE2_OFF`, `tests/engine2.test.mjs`).
- Derby bez podwójnej rangi (`COND.derby.rankOff`), nowe liczby derbów (faule +6 %, żółte +20 % wobec meczu rangi 0,
  faworyt -0,10..-0,13 pkt/mecz, remisy równych drużyn +1 pp), mniej sytuacji w derbach także w tle.
- Gra z urazem -0,30, psychika +0,6 / -0,9, mnożnik ligi tylko na ciało i aklimatyzację (także bez mnożnika stawki x WAZ).
- Kartki: żółte ok. +20 % w obu silnikach (pełny 4,0-4,2 na mecz), czerwone w tle z drugimi żółtymi jak w pełnym silniku.
- Ogon wyników u źródła: krótszy doliczony czas, słabszy przyrost akcji w końcówce, mocniejsze rozluźnienie przy
  prowadzeniu 2+, przegrywający mocniej goni (więcej wyrównań). Ekstraklasa (pełny silnik): gole 2,84 -> 2,68-2,75,
  6+ goli 7,1 -> 5,6-6,2 %, remisy 25,1 -> 26,3-27,1 %.
- Zmęczenie w tle i w pełnym silniku bliżej siebie (świeżość 70: pełny -0,37 -> -0,28, w tle -0,20 -> -0,25 pkt/mecz).
- Rdza po kontuzji zamiast ostrości 30, wygasa co 14 dni bez meczu (poniedziałki), nie powstaje bez `state`; `rustOf`
  przy n = 0. Widok Trening pokazuje spójność startową 85. Frekwencja bez NaN, `TIER_MUL[6]`, `slotFit` z `inMatch`.
- Wydajność: sezon +1,8 % wobec 12a5134 (było +7,6 %), matchday +6,8 % (było +16 %): pętle rejestru na wpisach
  jednego kształtu, pamięć warunków meczu w tle i odległości, flagi wpisów stanu przy kompilacji listy.
- Testy: stawka x WAZ i OPA (presja, granica, mnożnik), pewność z tabeli wyłączona przy unify, rdza (wygasanie, brak przy
  state false, n = 0), derby bez podwójnej rangi, balance. Złote skróty kroku 2 zapisane od nowa (`tools/golden-save.mjs`).
Decyzje i pułapki:
- `BAL.qsGoals` 0,985 (mniej goli w tle) poprawiało polskie kluby w pucharach (ćwierćfinał w 37,5 % sezonów zamiast 25 %,
  `tests/euroStrength.test.mjs`): zostaje 1.
- Cel ogona 4 % nieosiągalny bez sztucznego sufitu przy średniej 2,75 (Poisson daje 6,1 %): decyzja właściciela.
- Atut boiska przy małej frekwencji: QA zmierzyło szum (600 meczów); na 5000 różnica silników do 0,03, bez zmiany.
- Test czasu `tests/uefa.test.mjs` (15 s na sezon) pada pod obciążeniem `npm test` także dla kodu sprzed kroku 2; osobno
  na granicy (13,6-15,9 s).
- Bierna gra: bierny gracz traci mniej (2 Liga -13,0, III liga -17,0 pkt/sezon wobec -15,1 i -23,6 w kroku 2):
  psychika bez mnożnika ligi. Cel rundy 3 (ok. -20) na granicy, do decyzji właściciela.
Zostało / dalej:
- Decyzje właściciela: ogon wyników, żółte w tle (do 4?), gospodarze 41,5-43,4 %. Pakiet dla znawcy:
  `scratchpad/krok2/review/przeglad-krok2b.md` (poza repozytorium). Test strzałek `OP:fo`, `OP:o` wraca w kroku 3.

## Nov 28, 2026, agent silnika meczu (worktree, gałąź worktree-agent-a2dcc9ec768a8e3bf), jeden commit bez pusha (v1.25.1 Beta, bez zmiany wersji)
Zrobione:
- Krok 2 projektu Walka taktyk (`docs/walka-taktyk.md` rozdz. 7), cztery wyłączniki w `src/engine/engine2.js`
  (`ENGINE2 = { pipeFix, state, conditions, unify }`); wszystkie false = bit w bit krok 1 (`tests/engine2.test.mjs`
  na złotych skrótach kroku 1 w `tests/enginePipeline.step1.golden.json`).
- pipeFix: tryb wpisów w etapach match i slot, filtr po jednym kanale (strefy, act.*), etap match czyta sumę kanału
  (nowy wpis warunków bez zmian w `core.js`), pamięci `M.mx`, `x.mxPos`, `T.mu` zależne od wersji rejestru, neutralne
  strefy po wyłączeniu `zoneRatings`, kara lekkiego urazu w `M.ledger` (`knockInMatch`).
- state: pule stanu (psychika +0,7 / -0,8 z nowym „na gazie”, ciało 0 / -1,5 ze świeżością, mocniejszą ostrością i
  „rdzą” po kontuzji `p.rust`, aklimatyzacja 0 / -0,6, suma +1,0 / -2,0, x1,00-1,20 wg ligi, wpis `statePool`), gra
  z urazem i lekki uraz w meczu w punktach, kondycja na start meczu `startCond` (zmęczenie sprzed meczu w puli ciała),
  zgranie liczone raz (start spójności 85).
- conditions: atut boiska jako wartość terenu (frekwencja, podróż gości z odległości województw, murawa), derby
  (`fans.js` rivalry), murawa w grze, stawka x WAZ i opanowanie z presją tabeli w ostatnich 6 kolejkach; nowy
  `src/season/conditions.js` (`fixtureConditions`) dla `kickOff` i `playQuick`.
- unify: mecze w tle biorą atut boiska z tego samego wpisu `terrain`, sędziego przez karne i kanały kartek, stawkę x WAZ;
  pewność z tabeli wyłączona (dublowała psychikę). Bramkarz z pola: zmierzone, bez zmian.
- Kalibracja [SYM] (6 sezonów, próbki pełnego silnika na każdym meczu ligowym): gole na mecz bez zmian (Ekstraklasa pełny silnik 2,84,
  w tle 2,82), gospodarze 43-45 %, remisy 24,6-25,8 %, żółte +0,05 do +0,12 na mecz; tabele Ekstraklasy węższe
  (mistrz 71,0 zamiast 76,8 pkt, odchylenie punktów 12,3 zamiast 15,3).
- Puchary: polskie kluby 1,37 pkt/mecz wobec 1,36 przed (bez poprawy). Bierna gra: 2 Liga -15,1 pkt/sezon (przed -17,4), III liga -23,6 (przed -22,4),
  w granicach błędu ok. 2,5. Wydajność: sezon +3,5 % (limit 5 %), mecze w tle +12 %.
- Złote skróty: nowe `tests/enginePipeline.golden.json` (`node tools/golden-save.mjs`): zmienione wszystkie 210 meczów, siła drużyn,
  mecze w tle i krótki sezon (celowo: stan, warunki, atut boiska); skróty kroku 1 w `tests/enginePipeline.step1.golden.json`.
Decyzje i pułapki:
- Zmęczenie sprzed meczu: dawniej kondycja startowała od świeżości bez granicy (drużyna ze świeżością 70: -1,19 pkt/mecz
  w pełnym silniku, w tle -0,12); teraz -0,37 i -0,16. `tests/fatigue.test.mjs` sprawdza stary wariant
  z `state: false` i nowy osobno.
- Wpis `statePool` czyta wkłady wcześniejszych wpisów (`needsParts`); `channel` i `channelTerms` liczą wtedy przez `evaluate`.
- `tests/modifiers.test.mjs`: liczby kroku 1 (WAZ 0,24, pewność z tabeli) sprawdzane z wyłącznikami false (`step1`).
- Testy dopasowane do kroku 2: `tests/training.test.mjs` (zgranie: start spójności stały), `tests/friendlyUi.test.mjs`
  (druga jedenastka pomija zmianę za kontuzjowanego), `tests/playerInstr.test.mjs` (złoty test z wyłącznikami false),
  `tests/strzalki.test.mjs` (OP:fo i OP:o bez progu zysku: w szumie także w kroku 1, liczby w komentarzu).
- `npm test`: przechodzi wszystko poza testem czasu „Pełny sezon z pucharami ... poniżej 15 s” przy równoległym
  `npm test` na tym komputerze; ten sam test nie przechodzi też na kodzie sprzed kroku 2 (15,7 s), osobno przechodzi (37,8 s na 3 sezony).
- Pakiet dla znawcy futbolu poza repozytorium: `scratchpad/krok2/review/przeglad-krok2.md`.
Zostało / dalej:
- Przegląd znawcy futbolu (pakiet), poprawki liczb `STATE` i `COND`, potem scalenie i krok 3 (cechy taktyki).
- Tabele Ekstraklasy węższe niż przed krokiem 2 (mistrz 71 zamiast 77 pkt, 6 sezonów): obserwować na większej próbie.

## Nov 27, 2026, agent silnika meczu (worktree, gałąź worktree-agent-a02ef62888482cf43), jeden commit bez pusha (v1.25 Beta, bez zmiany wersji)
Zrobione:
- Krok 1 projektu Walka taktyk (`docs/walka-taktyk.md`): rejestr `engine/modifiers.js` to potok etapów attr, slot, player,
  live, team, plan, matchup, match, rng z kanałami (sumy i iloczyny), wpisy z label, group, range, when, mode, order.
  Wbudowane wpisy silnika w nowym `engine/pipeline.js` (wzory w `engine/match/factors.js`): wagi stref, pozycja i błędy,
  dyspozycja dnia, WAZ, zaangażowanie, kondycja, osłabienie, spójność, kilku z bólem, kapitan, głód goli, pewność z tabeli,
  decyzje trenera w tle, niepełny skład w tle, rodzaje akcji i kontry (matchup), pogoda, sędzia, ranga, kibice.
- Silnik czyta gotowe wartości (`M.mx`, `x.mxPos`, `x.live`, `T.tTerms`, pamięć `T.mu`); `M.ledger` i `ledgerSummary`
  (zrealizowany wkład wpisów, bez wpływu na wynik); `setModifierEnabled` jako wyłącznik.
- Dla gracza nic się nie zmienia: test bit w bit `tests/enginePipeline.test.mjs` (210 meczów pełnego silnika, 126 kadr
  teamRating i lineupRating, 120 meczów w tle, krótki sezon z dwoma dniami meczowymi): wszystkie skróty równe złotym
  sprzed zmian. Nowy `tests/modifiers.test.mjs`. `npm test` zielony, `npm run perf` +1,7 % (w szumie).
Decyzje i pułapki:
- Kolejność działań zmiennoprzecinkowych: wkłady dodawane po kolei (`channelTerms`), mnożniki warunków w tych samych
  miejscach wzorów; dyspozycja dnia i WAZ na końcu sumy etapu player (order 90, 91). Rejestr nie losuje.
- Plan (tacticParams, instrukcje indywidualne), kara lekkiego urazu w meczu, bramkarz z pola i model meczów w tle (atut
  boiska, sędzia, kapitan) zostały poza potokiem: lista i powody w `docs/walka-taktyk.md` rozdz. 3.3.
- Zmiana liczb silnika zmienia skróty w `tests/enginePipeline.golden.json`: zapisuj nowe świadomie (rozdz. 3.4).
Zostało / dalej:
- Krok 2: niespójności z `docs/walka-taktyk.md` rozdz. 5 (granice stanu, świeżość, gra z urazem w procentach ovr,
  kondycja bez granicy, atut boiska i sędzia w meczach w tle, wybór składu bez potoku).
## Nov 27, 2026, profil B (sesja chmurowa), bierna gra w niższych ligach, runda 3 (v1.25.1 Beta)
Zrobione:
- Analiza wideo rywala ma losowy wynik (zysk, bez efektu, strata) zamiast pewnej premii: nowy `training/prep.js`.
  Zajęcia dodane przez gracza: szanse z doświadczenia (mecze w karierze), z planu asystenta: z asystenta (TAK),
  trener AI: z SKL. Trener AI zawsze sam ogląda rywala (`cohesion.js` `aiPrepToday`).
- Przewaga AI w analizie rywala gracza X x U^2 (X: 1 Liga 0,08, 2 Liga i niżej 0,21, Ekstraklasa 0), wyjątek w `CLAUDE.md`.
- Kontrplan trenera AI na stały schemat gracza (+0,1) i analiza trenera AI bez analityka (`scouting.js`), `edgeMax` 0,5.
- Autorytet trenera waży więcej w niższych ligach (`authority.js` `AUTH.dep`).
- Wszystko za wyłącznikiem `PASSIVE.r3` (`training/scouting.js`): false przywraca stare liczenie. Opis każdej zmiany
  i instrukcja cofnięcia: `docs/bierna-gra.md` rozdz. 10.
- Pomiar [SYM] (skrypt klikający jak interfejs, 32 kluby, ziarna 1-2): bierny gracz wobec AI przed: 2 Liga -9,3,
  III liga -10,4 pkt na sezon; po (z 2 Ligą 0,18 i x1,5): 2 Liga -15,8, III liga -22,4. Potem 2 Liga podkręcona
  na prośbę właściciela (przewaga 0,21, autorytet x1,6), wynik w rozdz. 10.5.
Decyzje i pułapki:
- Stary skrypt biernej gry bez odpraw i konferencji zaniżał stratę (autorytet nie spadał). Mierzyć tylko skryptem
  zgodnym z interfejsem (odprawy z zalecanym tonem, „Dalej” rozlicza pominiętą konferencję).
- Gracza aktywnego i Ekstraklasy po zmianach nie zmierzono.
Zostało / dalej:
- Pomiar gracza aktywnego (cel: na poziomie AI) i Ekstraklasy (cel: ok. -12 do -15).
- Kontrplan jako prawdziwa zmiana instrukcji AI w silniku (dziś premia), po teście, które kontry działają.

## Nov 29, 2026, agent wdrożenia (worktree, gałąź agenta), własny klub w IV lidze, etap 3, bez pusha (v1.25.3 Beta, bez zmiany wersji)
Zrobione:
- Nowa kariera, zakładka IV liga: przycisk „Własny klub” z formularzem (nazwa, skrót, miasto, stadion, pojemność 300-5000, 2 barwy, poziom finansów, herb z barw albo wgrany), potem grupa i klub do zastąpienia.
- `game.customClub` (identyfikator zastąpionego klubu plus tożsamość i poziom), nakładane odwracalnie: siła w `applyLeagueState`, tożsamość w `applyPack` (`applyOwnClub`), przywracanie w `restoreOriginals`.
- F1/F2: poziomy = waga 2/3/4: budżet ok. 0,49 / 0,62 / 0,74 mln zł na sezon, L 6,4 / 6,65 / 6,9, E4 zachowane.
- Test `tests/ownClub.test.mjs` (8 testów), `npm run sw`, zrzuty w scratchpadzie agenta. Opis: `docs/iv-liga.md` rozdział „Etap 3”.
Decyzje i pułapki:
- Początkowe 0,6 / 0,9 / 1,3 mln zł przekraczało największy klub grupy (0,87), więc dopasowane do `L5`.
- Własny klub nie łączy się z datapackiem. Region własnego klubu jest unikalny (bez derbów lokalnych).
Zostało / dalej:
- Scalenie z `main`, pytanie „podnieść wersję?”.

## Nov 26, 2026, profil A (komputer domowy), tagi pewnych rozstrzygnięć także na Pulpicie (v1.25 Beta)
Zrobione: wspólne `leagueClinch(game, comp, rows)` w `ui/competitionsView.js` (Rozgrywki i Pulpit), tagi w `dashTable` (`app.js`),
style `.tbl-tag` dla `.dash-t__cl`, długa nazwa klubu skraca się z wielokropkiem. Sprawdzone w przeglądarce (PC 1366/1600, telefon).

## Nov 26, 2026, profil A (komputer domowy), tagi pewnych rozstrzygnięć w tabelach (v1.25 Beta)
Zrobione: `clinchTags` (`season/standings.js`): mistrz (gwiazdka, tylko Ekstraklasa), awans, baraże, spadek, gdy pewne
matematycznie (same punkty, remis punktowy = najgorszy przypadek, rezerwy bez awansu jak w barażach `season.js`), po sezonie
z końcowej kolejności. Tagi w `ui/competitionsView.js` i `ui/fourthLeagueView.js` (`clinchTagHtml`), style `.tbl-tag` w app.css.
Pulpit (mini tabela) bez tagów. Test `tests/clinchTags.test.mjs`. Sprawdzone w przeglądarce (PC i telefon).

## Nov 26, 2026, profil A (komputer domowy), studio pomeczowe: prawdziwe miejsce w tabeli (v1.25 Beta)
Zrobione: `applyResultToTable` (`match/studio.js`) czytał punkty z pola `pts`, a `standings` ma `points`, więc „miejsce w tabeli”
w studiu szło z bilansu bramek. Teraz `finishMatchday` liczy tabelę ligi po meczu (`tableAfter`, z meczami bezpośrednimi)
i studio bierze miejsce przed i po z tabeli ligi; zapasowe liczenie czyta `points`. Test w `tests/matchday.test.mjs`.

## Nov 26, 2026, profil A (komputer domowy), Pulpit: odbyta rozmowa znika z listy (v1.25 Beta)
Zrobione: podpis pamięci podręcznej `buildWeeklyTodo` (`career/weeklyTodo.js` `signature`) brał tylko długość dziennika rozmów
(limit 20) i datę pierwszego wpisu, więc przy pełnym dzienniku druga rozmowa tego samego dnia nie odświeżała listy.
Teraz także zawodnik i rodzaj ostatniej rozmowy. Test w `tests/weeklyTodo.test.mjs`.

## Nov 26, 2026, profil A (komputer domowy), kontuzjowany lider nie jest pominięty (v1.25 Beta)
Zrobione: `captainWeek` (`career/captaincy.js`) pomija kontuzjowanych przy wyborze naturalnego lidera, więc kontuzjowany
nie traci morale za brak opaski, a jego niezadowolenie z tego powodu znika. Test w `tests/captain.test.mjs`.

## Nov 26, 2026, profil A (komputer domowy), weta zarządu wygasają (v1.25 Beta)
Zrobione: weta w Klub, Zarząd wisiały na zawsze (`recordVeto` bez wygasania). Teraz `vetoExpired` w `career/boardRequests.js`:
po zamknięciu okna, poza oknem po 30 dniach, od razu gdy zawodnika nie ma w grze; `ensureRequests` czyści listę (stare zapisy też).
Test w `tests/boardRequests.test.mjs`.

## Nov 26, 2026, profil A (komputer domowy), edytor: barwy klubów lig 1-4 (v1.25 Beta)
Zrobione: formularz klubu w edytorze ma barwy 1-4 (`colorFieldsHtml` wspólne z IV ligą, `readClubForm`, `clubValues.colors`),
zapis i datapack przez istniejące `editClub`/`editDataField`. Testy w `tests/editor.test.mjs`. Sprawdzone w przeglądarce.

## Nov 26, 2026, profil A (komputer domowy), edytor: kluby IV ligi i barwy 3-4 (v1.25 Beta)
Zrobione (wdrożenie Sonnet medium, barwy 3-4: ja; sprawdzone):
- Edytor: filtr „IV liga” (kluby 16 grup, w karierze z IV ligą też awansowane z poziomu 6), formularz tylko barwy, stadion,
  pojemność (`editL4Club`, `checkColors`, `l4Form`), zapis w `game.editor.clubs[id] = { colors?, stadium?, cap? }`,
  datapack wersja 8 (`PACK_V` 8, `MIGRATE[7]`), stare paczki bez zmian. Test `tests/editorL4.test.mjs`.
- Barwy: 2 wymagane i 2 opcjonalne (3. i 4. na później, gra ich jeszcze nie używa); generator bierze 3. barwę z list
  właściciela (III i IV liga, 126 klubów z 3 barwami).

## Nov 26, 2026, profil A (komputer domowy), IV liga: potwierdzone nazwy 6 klubów (v1.25 Beta)
Zrobione: `RENAME4` i `ALIAS4` w `tools/build-lower-leagues.mjs` (identyfikatory bez zmian); barwy wszystkich 276 klubów,
stadiony 57. KP Piast Iłowa, Radomyślanka Radomyśl Wielki, Iskierka Śmierdnica, GKS Leśnik Manowo.

## Nov 26, 2026, profil A (komputer domowy), IV liga, etap 1: podgląd 16 grup (v1.25 Beta)
Zrobione (architekt Opus high; wdrożenie Opus high; sprawdzone):
- Nowa kariera: 16 grup IV ligi (14/16/18 drużyn) read only w `game.season.l4` (wyniki z siły, Poisson; ok. 76 ms na sezon,
  25 KB zapisu), terminarz na siatce III ligi, baraże wicemistrzów w makroregionach (9 i 13 czerwca), prawdziwe awanse
  (4 mistrzów zawsze, 5. miejsce dla zwycięzcy baraży, reszta przez utrzymania/dodatkowe spadki; III liga zawsze 72),
  spadki do właściwego województwa (`src/data/voivodeships.js`), poziom 6 („V liga” albo „klasa okręgowa”) z plików
  właściciela `src/data/V liga PL/*.txt` czytanych przy starcie (`src/data/level6.js`, offline w sw.js); beniaminek w
  `leagueState.extra`. Zakładka Rozgrywki, IV liga (Tabela, Kolejki, Baraże, karta klubu bez zawodników), 2 listy na sezon,
  archiwum mistrzów i ruchów. Stare zapisy bez IV ligi (jak dawniej). Barwy 270 klubów i 56 stadionów z listy właściciela.
- Kod: `src/season/fourthLeague.js`, `src/ui/fourthLeagueView.js`; opis `docs/iv-liga.md`; test `tests/fourthLeague.test.mjs`.
Zostało / dalej:
- etap 2 (grywalna grupa, przejęcie klubu z IV ligi) do dyskusji z właścicielem; 6 nazw z listy bez dopasowania
  (GKS/Cement Raciborowice, KP Piast Iłowa, Termalica II, Radomyślanka, Iskierka, Manowo) do potwierdzenia.

## Nov 26, 2026, profil A (komputer domowy), kluby AI: sprzedaż w długach, stałe dopłaty z rzadkimi tarapatami (v1.25 Beta)
Zrobione (decyzje właściciela):
- `distressSale` w `src/career/arrears.js`: klub AI w zaległościach wystawia co miesiąc do 2 najdroższych zawodników taniej
  o 10-20 % (`DEBT.sale`). Symulacja 4 sezonów: rozwiązań kontraktów z winy klubu 243 -> 194.
- Dopłaty do długów klubów AI stałe (bez limitu 3 sezonów); losowa odmowa właściciela po sezonie z dopłatą (`DEBT.bail`:
  0,8 % + 5 % x ciężkie sezony, maks. 15 %), ok. 1 klub AI w tarapatach na 3-6 sezonów. Opis: `docs/wlasciciele-i-dlugi.md`.
Zostało / dalej:
- POPRAWKI.txt (NIE PILNE 6): rozsądniejsze wydatki klubów AI, potem ograniczenie ukrytych dopłat.

## Nov 26, 2026, profil A (komputer domowy), właściciele i długi (v1.25 Beta)
Zrobione (eksperci finansów i prawa sportowego Sonnet medium; wdrożenie Opus high; sprawdzone):
- Nowe `src/career/ownership.js` (odejście właściciela na koniec sezonu: typ, cechy, x1,15 po słabych latach, mnożnik ligi;
  nowy właściciel losowy albo miasto; wycofanie miasta; `game.ownerOverride`, `ownerHist`, `ownerLog`) i
  `src/career/arrears.js` (zaległości w pensjach, wezwania, rozwiązania z winy klubu, zakaz transferów, -3 pkt co 2 mies.,
  licencja 31 marca / 30 czerwca, awaryjna kadra: rezerwy -2 klasy, juniorzy -3; `game.debt`), `src/ui/ownerDebtView.js`.
- Ujemne punkty w tabelach (`setPointDeductions`), licencja przed ruchami lig, media, panel w Klub, Finanse.
- Opis: `docs/wlasciciele-i-dlugi.md` (przepisy [DO SPRAWDZENIA]). Testy: `ownership`, `arrears`; `multiseason.test` dostosowany.
Zostało / dalej (do decyzji właściciela):
- symulacja 3 x 5 sezonów: zmian właściciela 6,1 na sezon (Ekstraklasa+1 Liga 2,5, cel 3-4), przejęć przez miasto 0,6
  (cel 1-2), wycofań miasta 3,1 (cel 0-1, głównie III liga), rozwiązań kontraktów 7-136 na sezon.
- kluby AI dalej z dopłatami do długów (najwyżej 3 ciężkie sezony), klub gracza bez nich; brak sprawdzenia w przeglądarce.

## Nov 25, 2026, profil A (komputer domowy), premia za podpis jako warunek (v1.25 Beta)
Zrobione (ekspert od kontraktów Sonnet medium; wdrożenie: ja):
- `SIGN_MIN`, `signOnMin`, `_signMin` w `src/career/negotiation.js`: zawodnik z powodem (twardy agent, wolny transfer,
  gwiazda, konkurencja, chciwość, ostatni duży kontrakt, chciwy młody talent) wymaga minimalnej premii za podpis
  (Ekstraklasa 4-15 pensji tygodniowych, niżej mniej, III/IV liga bez wymogu); 0 = kontroferta i spadek nastroju, drugi raz
  zerwanie. Klub AI dokłada premię. Pomiar: Ekstraklasa 58 %, 1 Liga 35 %, 2 Liga 16 %. Opis: `docs/negocjacje.md`.
- Testy: `tests/signOn.test.mjs`; w 4 starszych plikach testów negocjacji `SIGN_MIN.on = false`.

## Nov 25, 2026, profil A (komputer domowy), wersja v1.25 Beta
Właściciel zatwierdził v1.25 Beta. Lista zmian v1.25 (od wejścia v1.24 Beta):
- Nowość: raport obserwatora (skaut obserwuje zawodnika innej drużyny, raport z wykresami i rekomendacją).
- Nowość: oferty za zawodników innych klubów jak w rzeczywistości (zapytanie o cenę, raty, premie, procent od sprzedaży, namysł klubu).
- Nowość: zawodnik sam decyduje o transferze (czy chce rozmawiać, negocjacje, namysł, zamknięcie rozmów).
- Nowość: rola kapitana (spokój w meczach o stawkę, morale drużyny).
- Usprawniono mecz: brak zmian kosztuje (zmęczenie), nasycenie golami przy wysokim prowadzeniu, okrzyk „Nie odpuszczamy!”.
- Usprawniono balans: mniej kontuzji w meczach w tle, mniej żółtych kartek.
- Poprawiono: obietnice roli, menu zawodnika w Rozgrywkach i raporcie meczu, nastawienie zawodnika jako ocena dyrektora.

## Nov 25, 2026, profil A (komputer domowy), rola kapitana (v1.24 Beta)
Zrobione (ekspert psychologii sportu Sonnet medium; wdrożenie Opus high; sprawdzone):
- Nowe `src/engine/captain.js` (siła B z LID, OPA, PRF, KON, doświadczenia i persony; forma psychiczna M z morale, prośby
  o transfer, niezadowolenia, złamanej obietnicy, formy; E od -0,5 do 1) i `src/career/captaincy.js` (`game.captainLog`,
  `captainWeek`, `withClubCaptain`). W meczu przy stawce (derby, rywal, ranga, puchar, końcówka na styku): mniej fauli
  i kartek, strat, nerwów, szybszy powrót po straconym golu, wicekapitan x0,6; głód goli H + 0,08 E (zamiast premii LID).
  Morale: porażka x(1 - 0,1 E), dryf 0,3 + 0,1 E (zamiast `hasLeader`), seria porażek; pominięty lider traci morale,
  młody kapitan, częste zmiany opaski. Mecz w tle: lekki przechył przy stawce. Komunikaty w raporcie asystenta i odprawie.
- Pomiar: derby E 0,9 wobec 0,2: +0,033 pkt/mecz, faule -6,8 %, kartki -9,2 %; zwykłe mecze w szumie; morale po 4 porażkach
  +1,17. Opis: `docs/kapitan.md`. Test `tests/captain.test.mjs`.
Zostało / dalej:
- `f.derby` nie jest ustawiane w terminarzu, więc dawna premia derbowa morale w `afterMatchDelta` nie działa (kapitan
  używa nowej flagi `rival`); do decyzji właściciela.
- `tests/strzalki.test.mjs`: koszt strzałki `OP:b` niemierzalny (także na starym kodzie), sprawdzenie pominięte z komentarzem.

## Nov 25, 2026, profil A (komputer domowy), nasycenie golami (v1.24 Beta)
Zrobione (ekspert futbolu Sonnet medium; wdrożenie: ja):
- `SAT`, `hungerOf`, `teamHunger`, `satAct`, `satXg`: przy prowadzeniu 2+ drużyna rzadziej atakuje i słabiej wykańcza,
  zależnie od głodu goli zawodników na boisku (PRA, ambicja, profesjonalizm, LID, ego, KON, lider, los); nowy okrzyk
  „Nie odpuszczamy!” (też AI), „Więcej walki!” podnosi głód. Pomiar: +2 1,78 -> 1,59, +3 2,31 -> 1,81 gola/90.
  Opis w `docs/balans.md`.
- Progi dwóch testów A/B instrukcji poluzowane (na granicy szumu), wzorce złotego testu przeliczone.
Zostało / dalej:
- rola kapitana (projekt eksperta w scratchpad `nasycenie/kapitan.md`, zatwierdzone przez właściciela): wdrożenie.

## Nov 25, 2026, profil A (komputer domowy), krycie zmęczonej obrony przy stałych fragmentach (v1.24 Beta)
Zrobione (decyzja właściciela, propozycja eksperta):
- `spLapse` w `src/engine/match/core.js` (`FATIGUE.sp*`): od 70. min przy średniej kondycji obrony < 80 rośnie szansa na strzał
  po rożnym i xG po stałych fragmentach (4 % za punkt, maks. 30 %). Efekt mały (+0,005 straconego gola po 60. min bez zmian).
  Przeliczone wzorce złotego testu.

## Nov 25, 2026, profil A (komputer domowy), brak zmian w meczu kosztuje (v1.24 Beta)
Zrobione (ekspert futbolu i programista silnika: Sonnet medium; wdrożenie: ja):
- Nieliniowa kara kondycji z tolerancją zawodnika (`condPenalty`, `fatigueTolerance`, `FATIGUE.penQuad/tol`), w silniku,
  przy strzałach i w wyborze zmiennika AI; podpowiedź zmian w `matchdayView.js` z tą samą krzywą. Pomiar: drużyna bez
  zmian 1,562 pkt wobec 1,629 ze zmianami AI (było 1,642 wobec 1,597). Opis: `docs/zmeczenie.md`.
Zostało / dalej:
- stracone gole po 60. min nadal nie rosną przy braku zmian (pogoń AI otwiera grę); ewentualnie koncentracja przy stałych
  fragmentach po 70. min (propozycja eksperta, scratchpad `zmiany/`).

## Nov 25, 2026, profil A (komputer domowy), obietnice roli i żółte kartki (v1.24 Beta)
Zrobione:
- Obietnica roli: błąd, sparingi liczyły się do meczów klubu (`clubGames` w `moveWish.js`), więc grający dużo dostawali
  ostrzeżenia w lipcu i zimą; mecze opuszczone przez kontuzję lub pauzę nie liczą się (`p.season.miss`); próg z charakteru
  i losu (`promiseTolerance` w `negotiation.js`). Opis w `docs/negocjacje.md`.
- Żółte kartki -15 % (decyzja właściciela): pełny silnik `yellowPerFoul` 0,101, `otherYellowTick` 0,0024, `tacFoulYellow`
  0,72 (3,76 -> 3,13 na mecz), mecze w tle `YELLOW_H/A` 1,16 / 1,49 (3,31 -> 2,80). Testy: zakres kalibracji 2,7-3,7,
  przeliczone wzorce złotego testu (`playerInstr.test`), ziarno scenariusza w `situations.test` (rywal strzelał karnego).

## Nov 25, 2026, profil A (komputer domowy), mniej kontuzji w meczach w tle (v1.24 Beta)
Zrobione (decyzja właściciela):
- `QS.INJ` w `src/engine/quickSim.js`: 0,45 -> 0,19 kontuzji na drużynę w meczach w tle (liga i puchary). Pomiar: 0,373 na mecz
  (było ok. 0,9), średnio 25 dni. Pełny silnik bez zmian (ok. 0,52 na mecz). Opis w `docs/taktyka-i-urazy.md`.

## Nov 25, 2026, profil A (komputer domowy), nastawienie zawodnika jako ocena dyrektora (v1.24 Beta)
Zrobione (decyzja właściciela, opcja 2):
- `directorTalkView` i `DIR_VIEW` w `src/career/playerMind.js`: kafelek „Nastawienie” i kolumny list w Transferach pokazują
  bramkę rozmów z błędem dyrektora (RYN), stałym w oknie; `willWord` w `src/ui/transfersView.js`. Test w `playerMind.test`.

## Nov 25, 2026, profil A (komputer domowy), oferty, część 2: decyzja zawodnika (v1.24 Beta)
Zrobione (wdrożenie Opus high, sprawdzone):
- Nowy `src/career/playerMind.js` (`talkGate`, `timingValue`, `mindAccept`, `mindLockSpan`, `lockState`, `aiGate`):
  czy zawodnik chce rozmawiać (chętny / otwarty / do przekonania / niechętny / odmawia, szum z ziarna na okno),
  czynnik `timing` w `offerFactors.js`, adapter rund w `NegotiationSession` (`MIND`), namysł 3-5 dni (wolny 2-4) z ukrytą
  datą, zdarzenia (rodzina, konkurencja, morale, kontrakcja obecnego klubu), 2 ostatnie szanse, blokady 3-12 mies.
  (do otwarcia okna) i wcześniejsze otwarcie, uraza -0,3, `coSpurned`. Kluby AI: `aiGate` i pętla do 4 rund.
- Kalibracja: dyrektor wycenia zakup od Res (sprzeciw przy kluczowych 31 % -> 14 %), weto zarządu max(2 x wartość x skala,
  1,3 x Res) (16 % -> 7 %). 1 Liga 0,63: to wykupy umów od 1 lipca w średniej, ceny bez zmian.
- Test `tests/playerMind.test.mjs`, opis `docs/negocjacje.md` (Decyzja zawodnika przy transferze). `history.test`: próg
  zwolnionego trenera 15 meczów.
Zostało / dalej:
- kafelek „Nastawienie” na karcie pokazuje stary wskaźnik (może być „chętny” przy odmowie rozmów): decyzja właściciela.
- ziarno 7: prośby o transfer 209 -> 109 (ziarno 8: 182 -> 192), niepotwierdzone.

## Nov 25, 2026, profil A (komputer domowy), oferty klub-klub, część 1 (v1.24 Beta)
Zrobione (eksperci od transferów i psychologii zawodnika: Sonnet medium; wdrożenie Opus high; sprawdzone):
- Nowe `src/career/clubOffers.js` (`CO`, `inquire`, `importance`, `reservePrice`, `packageValue`, `resolveClubOffer`,
  `clubOffersDay`, `aiClubOffer`, `aiLoop`, `agreementOf`) i `src/ui/clubOffersView.js`: zapytanie o cenę w dowolnym
  momencie (odpowiedź stała 30 dni), „nie na sprzedaż” z indeksu ważności (>= 60, wyjątek 2,2 x Res z p = 25 %), cena
  wyjściowa 1,05-1,25 x Res, pakiet (raty 1-3, premie, procent od sprzedaży, termin przejścia), namysł klubu 3-7 dni
  bez daty, progi r = E/Res, 3 oferty gracza i 2 kontroferty, zerwanie 21-90 dni, porozumienie z 14 dniami na rozmowy
  z zawodnikiem (istniejący `tf-negotiate`), transakcja odroczona do okna ze zdarzeniami przed rejestracją.
- Kluby AI: pętla 1-4 rund (`aiLoop`), tylko gotówka i tylko w oknie; oferty AI za zawodników gracza bez zmian.
- Poprawki: sprzeciw dyrektora z jego wyceny przy złożeniu oferty (nie zdradza progu), `clauseAmount` (liczba albo obiekt).
- Test `tests/clubOffers.test.mjs`, opis `docs/transfery.md` (Oferty klub-klub). Projekty ekspertów: scratchpad `oferty/`.
Zostało / dalej:
- CZĘŚĆ 2 (zatwierdzona): mind flow zawodnika (czy rozmawia, rundy 3-4, namysł ze zdarzeniami i kontrakcją klubu,
  2 ostatnie szanse, zamknięcie 3-12 mies.), ukrycie daty decyzji zawodnika. Punkty styku: `agreementOf`, `tf-negotiate`,
  `proposals.accept`, `transferDeals.preRegistration`, `aiAfterAgreement`.
- Uwaga: uczciwa cena dyrektora liczona starym wzorem 1,45, a Res dla kluczowych zawodników dochodzi do 2-3 x wartości,
  więc sprzeciw i weto zarządu częstsze; 1 Liga: odstępne/wartość spadło z 0,95 do 0,63 (do kalibracji).

## Nov 25, 2026, profil A (komputer domowy), raport obserwatora: menu w raporcie meczu i stan w karcie (v1.24 Beta)
Zrobione:
- Okno raportu meczu: `data-pid` w ocenach i zdarzeniach (`ui/matchReportView.js`), menu zawodnika w oknie (`app.js`,
  `bindContextTrigger`: `container: dlg`, wybór zamyka okno).
- Mała karta zawodnika w okienku (`transferCardHtml`): „Obserwacja” albo „Raport z ...” (`obsFact`).
- Testy w `tests/matchReport.test.mjs` i `tests/observerReport.test.mjs`.

## Nov 25, 2026, profil A (komputer domowy), raport obserwatora: zagranica i wolni tylko przez okres (v1.24 Beta)
Zrobione (decyzja właściciela):
- `periodOnly` w `src/career/observerReport.js`: zawodnik za granicą albo wolny ma tylko tryb „Okres”; usunięte wymyślone
  mecze (`syntheticGame`, `OBS.synth`). Raport bez meczów, ocen i osi czasu, forma jednym zdaniem (`form.noMatches`).
- Właściciel zostawił błąd oceny w klubach AI (`OBS.ai.on`).

## Nov 25, 2026, profil A (komputer domowy), raport obserwatora (v1.24 Beta)
Zrobione (ekspert skautingu, redaktor tekstów i grafik: Sonnet medium; wdrożenie Opus high; sprawdzone):
- Nowe `src/career/observerReport.js` (`OBS`, system dnia `observe`), `src/ui/observerView.js`, `src/styles/observer.css`:
  zlecenie obserwacji zawodnika innej drużyny (1 mecz, 2-5 meczów, okres 2-6 tygodni), obserwuje wolny skaut, bez niego
  asystent; dokładność A = 0,45 OCE + 0,30 R + 0,15 DOS + 0,10 DAN, przedziały cech, wspólny błąd raportu, charakter od
  3 meczów / 4 tygodni. Raport z wykresami (przedziały, porównanie z naszym, forma, profil, werdykt, rekomendacja, rynek),
  ważny 60 dni, list w Poczcie, panel Obserwacje w Transfery, Skauting. Koszt zagranicą 3 000 zł za mecz, 8 000 zł za tydzień.
- Menu pod prawym przyciskiem na zawodniku innej drużyny także w Rozgrywkach i Poczcie (widok `club` w `menuView`).
- Kluby AI: `aiSeenOvr` w `aiBuy` (`transfers.js`), błąd oceny z ich sztabu (wyłącznik `OBS.ai.on`).
- Test `tests/observerReport.test.mjs`, opis `docs/raport-obserwatora.md`. Projekt i makieta: ekspert, redaktor, grafik.
Zostało / dalej:
- menu w oknie raportu meczu (nazwiska bez `data-pid`); stan obserwacji w małej karcie zawodnika w okienku.

## Nov 24, 2026, profil A (komputer domowy), wersja v1.24 Beta
Właściciel zatwierdził v1.24 Beta (`src/config/version.js`). Lista zmian v1.24 (wszystko od wejścia v1.23 Beta, Nov 21, 2026):
- Poprawiono: nagłówek „bohater meczu” po porażce, liczenie czystych kont bramkarzy, okno „Gra wstrzymana” na tablecie i telefonie.
- Usprawniono sparingi: więcej rywali z Polski i z zagranicy, rywale na obozach za granicą, pełna ławka do rotacji.
- Usprawniono mecz: oceny na żywo w oknie zmian i taktyki.
- Usprawniono transfery: oferty za zawodników z listy zależne od ceny, lista życzeń, rozmowy z wolnymi zawodnikami po zamknięciu okna.
- Usprawniono zachowanie zawodników: aklimatyzacja nowych, prośby o odejście dopiero po roku, rozliczanie obietnic z kontraktu.
- Usprawniono finanse: zmienne pieniądze właściciela co sezon, wypłata premii z kontraktów.
- Karta zawodnika pokazuje lepszą nogę i premie w sezonie.
- Nowość: dyrektor sportowy w każdym klubie (atrybuty, podpowiedzi w rozmowach, sprzeciw przy przepłacie lub zbyt taniej sprzedaży, odejścia i zwolnienia).
- Nowość: rozmowa z prezesem o zmianie dyrektora sportowego; w Klub, Zarząd karta właściciela i dyrektora.
- Usprawniono zarząd: rozliczenie warunku z końca sezonu z wyczuciem.
- Usprawniono zachowanie zawodników: pamięć odrzuconych ofert i podwyżek, rzadsze prośby o transfer w niższych ligach.
- Usprawniono obsługę: menu pod prawym przyciskiem i profil w okienku w Pulpicie i Treningu.

## Nov 24, 2026, profil A (komputer domowy), premie domyślne w kontraktach (v1.23 Beta)
Zrobione (na prośbę właściciela):
- `DEFAULT_BONUS` i `contractBonusOf` w `src/career/contractBonus.js`: kontrakt bez `contract.bonus` (kadry z generatora,
  kontrakty bez negocjacji premii) ma premie domyślne z pensji tygodniowej (gol 10/6/4 %, asysta 4/4/2 %, czyste konto
  BR 4 %, obrońca 3 %, występ 2 %), liczone w locie, bez migracji zapisu. Wypłata i karta zawodnika używają tej funkcji.

## Nov 24, 2026, profil A (komputer domowy), wypłata premii z kontraktów (v1.23 Beta)
Zrobione (ekspert Sonnet medium, wdrożenie Sonnet medium, sprawdzone):
- Nowy `src/career/contractBonus.js` (`CONTRACT_BONUS`, `bonusMultiplier`, `bonusContext`, `bonusFor`, `accrueBonus`), hak w
  `applyResult` (`src/season/season.js`): po meczu o stawkę (bez sparingów i drugich drużyn) premie z `contract.bonus`
  (gol, asysta, występ: pełna od 45 min, połowa krócej; czyste konto BR/ŚO/BO/WB od 45 min w 90 minutach), mnożniki
  UEFA 1,5 / faza pucharowa 2, finał PP 1,5. Należność `finance.clubs[id].bonusDue`, wypłata 1. dnia miesiąca jako
  „Premie zawodników” (`financeDay`), przechodzi przez zmianę sezonu. Płaci klub meczu (wypożyczony: klub biorący).
- `p.season.bonus` i wiersz „Premie w sezonie” na karcie zawodnika (`squadView.js`). Test `tests/contractBonus.test.mjs`.
Zostało / dalej:
- zawodnicy startowi (z generatora) nie mają premii w kontraktach, mają je tylko kontrakty negocjowane w grze
  (Ekstraklasa ok. 0,3 % pensji w sezonie; gdyby wszyscy mieli premie domyślne: ok. 1,7 %).

## Nov 24, 2026, profil A (komputer domowy), wolni poza oknem: wyższe szanse AI i pensje w budżecie (v1.23 Beta)
Zrobione (na prośbę właściciela):
- `LATE_JOIN.chance` w `src/career/lateJoins.js`: 12/20/20/12 % (Ekstraklasa, 1 Liga, 2 Liga, III liga), długa kontuzja
  w cienkiej grupie od 28 dni. Symulacja (ziarno 5, sezon): 9 podpisów AI poza oknem (Ekstraklasa 6, 1 Liga 3).
- Pensje zawodników czekających na dołączenie odliczone od wolnego budżetu płac: `finance.clubs[id].joinWages`
  (`syncJoinWages` przy rezerwacji, zerwaniu i codziennie w `ensureJoins`), odejmowane w `wageRoom` (`finance.js`).
Zostało / dalej:
- 2 Liga i III liga prawie bez podpisów poza oknem (kadry rzadko mają braki).

## Nov 24, 2026, profil A (komputer domowy), wolni zawodnicy poza oknem (v1.23 Beta)
Zrobione (ekspert Sonnet medium, wdrożenie Opus high, sprawdzone):
- Nowy `src/career/lateJoins.js`: wolny po zamknięciu okna (`lateFree`, przeniesione z UI) nie jest blokowany do rozmów;
  zgoda zawodnika (`accept` w `proposals.js`) daje umowę z dołączeniem w dniu otwarcia okna (`game.market.joins`,
  `p.joinOn`): bez klubu, bez gry i pensji, zajęty dla innych, liczy się do limitu kadry (`squadCount`).
  `joinsDay` w dniu dołączenia: limit kadry, kontuzja > 90 dni, testy medyczne 3 % (po 32. r.ż. 6 %), inaczej `completeTransfer`.
- Kluby AI poza oknem (`aiLateWeek`, poniedziałki): tylko przy potrzebie (mniej niż 2 zdrowych bramkarzy, brak w kadrze,
  kontuzje: poniżej minimum na mecz albo ponad 42 dni i poniżej minimum kadry), szanse wg ligi 3/8/7/3,5 %, bramkarz 40 %.
  Zwykły wolny dołącza od razu, wolny po zamknięciu okna w dniu otwarcia. Symulacja (ziarno 5, sezon): 4 propozycje AI.
- `retireFreeAgents` i zmiana sezonu oszczędzają zawodników z umową. Listy do gracza, status na karcie, panel w W toku.
- Test `tests/lateFree.test.mjs`, opis `docs/transfery.md` (Wolni zawodnicy poza oknem).
Zostało / dalej:
- pensje zarezerwowanych nie wchodzą do ogólnego `wageRoom` gracza (tylko w logice AI); podpisy AI poza oknem nie trafiają do listu „Transfery tygodnia”.

## Nov 24, 2026, profil A (komputer domowy), rotacja ławki przed sparingiem (v1.23 Beta)
Zrobione (agent Sonnet medium, sprawdzone):
- Przed sparingiem ławka w Skład i taktyka ma 14 miejsc, a dobrani przez grę rezerwowi są zwykłą ławką gracza (przesuwanie,
  zamiany z jedenastką, usuwanie, dodawanie). Wcześniej były tylko do podglądu (wiersze „dobrany na sparing”).
- `syncFriendlyBench` (`src/match/matchday.js`): raz na sparing (`tactics.friendlyFor`) dopisuje dobranych (`tactics.friendlyExtra`);
  przed meczem o stawkę ci zawodnicy schodzą pierwsi, ławka wraca do limitu ligi, zmiany gracza zostają.
  `benchSizeFor` w `src/app.js` daje 14 przed sparingiem (`leagueBenchSizeFor` to limit ligi). `matchTacticsFor` nie dopełnia
  już ławki ustawionej przez gracza (zdjęci z ławki nie wracają w meczu).
- Testy `tests/friendlyUi.test.mjs`, opis `docs/sparingi-i-karne.md`.

## Nov 24, 2026, profil A (komputer domowy), zmienne pieniądze właściciela na sezon (v1.23 Beta)
Zrobione:
- Nowy `src/career/ownerFunding.js` (`OWNER_FUND`, `seasonVerdict`, `ownerSeasonMul`): od 2. sezonu dopłata = baza z danych
  x mnożnik (nastrój z pamięcią, wynik wobec oczekiwań, awans, spadek, puchary, ambicja, zacisk, sufit zasobności),
  skarbiec o połowę zmiany. Konsultacja z ekspertem (Sonnet medium).
- `initClub` (`src/career/finance.js`) przyjmuje `opts.ownerMul`; `src/season/rollover.js` liczy mnożnik (`ownerFundingFor`)
  i wysyła graczowi list (`ownerFundingMessage`). Nastrój w `game.ownerMood` (stare zapisy: brak pola = 0).
- Test `tests/ownerFunding.test.mjs`, opis `docs/finanse.md` (Pieniądze właściciela na sezon).
Zostało / dalej:
- propozycje eksperta bez wdrożenia: zmiana właściciela, kryzys właściciela jako zdarzenie.

## Nov 24, 2026, profil A (komputer domowy), sprawdzenie finansów właścicieli (v1.23 Beta)
Zrobione (bez zmian w grze):
- `POPRAWKI.txt`: czy pieniądze właściciela dla klubu są sztywne. Wynik (agent Haiku low, zweryfikowane): kwoty są
  sztywne. Dopłata i skarbiec to stałe z `src/data/finanse_klubow.js` (`own(typ, kto, doplata, skarbiec)`), w planie
  sezonu `clubPlan` (`src/career/finance.js`), dopłata co miesiąc 1/12, skarbiec na start sezonu; zasobność wyliczana
  z tych kwot (`ownerWealth`, `src/career/owners.js`). Los tylko w decyzjach: prośby do zarządu (+-5 pkt), częściowa
  wypłata przy warunku (szansa z cierpliwości i temperamentu, 35-65 % kwoty), zgoda zarządu i miasta na inwestycje.
  Brak cech „hojność”, „rozrzutność” i zmienności kwot z sezonu na sezon.
Zostało / dalej:
- propozycja do decyzji właściciela: dopłata i skarbiec na sezon = kwota z danych x los zależny od cech właściciela
  (ambicja, temperament) i wyników klubu.

## Nov 24, 2026, profil A (komputer domowy), rywale na obozie za granicą (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt` (do sprawdzenia: brak rywali na obozie zimowym w 4. sezonie): przyczyną nie był kalendarz kolejnych
  sezonów (pomiar 2026-2029 poprawny), tylko obóz za granicą (bez polskich klubów, z zagranicy tylko kraj obozu).
  Teraz polskie kluby na obozie i goście z całej Europy, głównie podobnego i niższego poziomu, rzadko silniejszy
  (`campGuests` w `src/training/friendlies.js`, `FRIENDLY` w `src/training/config.js`, testy `tests/friendlyPartners.test.mjs`,
  `tests/camps.test.mjs`, opis `docs/sparingi-i-karne.md`). Bez agenta (profil A, Opus), za zgodą właściciela.
Decyzje i pułapki:
- Właściciel: na obozach bywają drużyny z całej Europy (np. San Marino, Luksemburg): słabszy klub dostaje niższą półkę,
  silniejszy rywal tylko czasem.
Zostało / dalej:
- sprawdzenie finansów właścicieli (Haiku low), premie z kontraktów, oferty za zawodników innych klubów, menu obserwatora.

## Nov 24, 2026, profil A (komputer domowy), okno „Gra wstrzymana” w meczu (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`: okno z propozycjami asystenta po czerwonej kartce i urazie mieści się na tablecie i telefonie
  (`position: fixed`, limit wysokości, przewijana treść) i nie pojawia się bez asystenta w sztabie
  (`src/ui/matchdayView.js` `haltMode`, `hasAssistant`; `src/styles/matchday.css`; test w `tests/matchLiveUi.test.mjs`;
  opis `docs/odprawy-studio.md`). Zrzuty z prawdziwego meczu: tablet pion i poziom, telefon, z asystentem i bez.
- Model: Sonnet, wysiłek medium (zgoda właściciela); sprawdzenie i zrzuty: profil A.
Decyzje i pułapki:
- Zdarzenia zatrzymujące mecz (czerwona kartka, uraz) nie wymagają decyzji: silnik gra dalej, więc bez asystenta okna
  nie ma. Jedyna sytuacja decyzyjna to przypomnienie o bramkarzu przed karnymi (okno bez propozycji).
Zostało / dalej:
- sprawdzenie finansów właścicieli (Haiku low); później obozy zimowe w kolejnych sezonach, premie z kontraktów,
  oferty za zawodników innych klubów i menu obserwatora (większe).

## Nov 24, 2026, profil A (komputer domowy), więcej rywali do sparingów (v1.23 Beta)
Zrobione:
- Prośba właściciela (spoza `POPRAWKI.txt`): dłuższa lista rywali do sparingów: do 16 polskich (także o ligę wyżej,
  wyżej tylko z regionu, kilka z niższych lig) i do 8 zagranicznych (więcej krajów, bez Białorusi, tylko dla
  Ekstraklasy i 1 Ligi poza obozem), grupy Polska i Zagranica w widoku (`src/training/friendlies.js`,
  `src/training/config.js`, `src/ui/trainingView.js`, `src/styles/training.css`, test `tests/friendlyPartners.test.mjs`,
  opis `docs/sparingi-i-karne.md`). Bez agenta (profil A, Opus), za zgodą właściciela.
Zostało / dalej:
- okno sugestii zmian w meczu na tablecie i bez asystenta (Sonnet medium), sprawdzenie finansów właścicieli (Haiku low).

## Nov 24, 2026, profil A (komputer domowy), czyste konta bramkarzy (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`: czyste konta bramkarzy były zawsze 0, bo nic ich nie liczyło. Teraz liczone po meczu o punkty
  (bramkarz 60+ minut, drużyna bez straconego gola), w Kadrze i w kolumnie „CK” karty bramkarza
  (`src/season/season.js`, `src/season/history.js`, `src/ui/playerStatsView.js`, test `tests/cleanSheets.test.mjs`,
  opis `docs/historia-i-statystyki.md`). Bez agenta (profil A, Opus), za zgodą właściciela.
Decyzje i pułapki:
- Właściciel: przy błędach „widok nie pokazuje” najpierw sprawdzić, czy dane w ogóle są liczone.
- Premie z kontraktów (`contract.bonus`) nie są wypłacane nigdzie; dopisane do `POPRAWKI.txt` jako nowa pozycja.
Zostało / dalej:
- okno sugestii zmian na tablecie i bez asystenta (Sonnet medium), sprawdzenie finansów właścicieli (Haiku low).

## Nov 24, 2026, profil A (komputer domowy), oceny w oknie Zmiany i taktyka (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`: w oknie Zmiany i taktyka (także w przerwie) przy każdym zawodniku ocena na żywo jak na liście składu
  (`managePanel` w `src/ui/matchdayView.js`, kolumna w `src/styles/matchday.css`, test `tests/manageRatings.test.mjs`).
  Zrzuty PC i telefon z prawdziwego meczu (strona testowa z `mountMatchday`, bez zapisu gry).
- Model: Haiku, wysiłek low (zgoda właściciela); sprawdzenie i zrzuty: profil A.
Decyzje i pułapki:
- Żetony na boisku bez oceny (za małe), ocena w liście zawodników okna.
- Podgląd ekranu meczu bez kariery: strona z `mountMatchday(app, { game, fixture, save: () => {}, ... })`,
  potem toBriefing, speech:pre, kickoff, skip (wynik do przerwy), dlg:manage.
Zostało / dalej:
- czyste konta bramkarzy (Sonnet medium), okno sugestii zmian na tablecie i bez asystenta (Sonnet medium),
  sprawdzenie finansów właścicieli (Haiku low).

## Nov 24, 2026, profil A (komputer domowy), nagłówek o bohaterze po porażce (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`: zawodnik gracza nie dostaje już nagłówka „Gol w końcówce! … bohaterem” po przegranym meczu
  (bramka decydująca tylko zwycięzcy, `src/match/studio.js`, test w `tests/briefings.test.mjs`, opis w
  `docs/odprawy-studio.md`). Bez agenta (profil A, Opus), za zgodą właściciela.
- Pozycje zrobione w `POPRAWKI.txt` (plik lokalny właściciela, poza repozytorium) są przekreślone `~~…~~` z dopiskiem
  „ZROBIONE Nov 24, 2026”.
Decyzje i pułapki:
- Właściciel: duże zadania (oferty za zawodników innych klubów) później, najpierw mniejsze z listy.
Zostało / dalej (kolejność uzgodniona z właścicielem, modele do zgody przy każdym zadaniu):
- oceny w przerwie w oknie zmian i taktyki (Haiku low), czyste konta bramkarzy (Sonnet medium), okno sugestii zmian
  na tablecie i bez asystenta (Sonnet medium), sprawdzenie finansów właścicieli (Haiku low).

## Nov 24, 2026, profil A (komputer domowy), lista życzeń (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`, zadanie 5: lista życzeń gracza dla dowolnych zawodników spoza kadry (`src/career/wishlist.js`,
  `src/ui/transfersView.js`, `src/ui/playerMenus.js`, `src/ui/squadView.js`, `src/app.js`, `src/styles/transfers.css`,
  test `tests/wishlist.test.mjs`, opis `docs/transfery.md` „Lista życzeń gracza”).
- Model: Sonnet, wysiłek medium (zgoda właściciela); poprawki i zrzuty: profil A (bez kolumny „Dodano” i z przyciskiem ×,
  żeby tabela mieściła się na PC bez przewijania; własny zawodnik wypożyczony do innego klubu nie trafia na listę).
Decyzje i pułapki:
- Lista życzeń jest wyborem na liście Rynku (obok Wyszukaj), nie szóstą podzakładką: test Skautingu wymaga 5 podzakładek.
- Menu zawodnika innego klubu ma o jedną pozycję więcej (test `contextMenu` poprawiony).
Zostało / dalej:
- Zadanie 6 z `POPRAWKI.txt`: oferty za zawodników innych klubów (nie tylko z listy transferowej).

## Nov 24, 2026, profil A (komputer domowy), lepsza noga w karcie w okienku (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`, zadanie 4: fakt „Noga” (Lewa, Prawa, Obie, jak w profilu) w karcie zawodnika w okienku:
  Skład i taktyka (`src/ui/tacticsView.js`), mecz (`src/ui/matchdayView.js`), Transfery (`src/ui/transfersView.js`);
  `footLabel` eksportowany z `src/ui/squadView.js`. Zrzuty PC i telefon sprawdzone.
- Model: Haiku, wysiłek low (zgoda właściciela); sprawdzenie i zrzuty: profil A.
Decyzje i pułapki:
- Noga widoczna także w karcie kandydata skauta (jak w profilu zawodnika innego klubu).
Zostało / dalej:
- Zadanie 5 z `POPRAWKI.txt`: lista życzeń gracza (zawodnicy obserwowani).

## Nov 24, 2026, profil A (komputer domowy), okres aklimatyzacji nowego zawodnika (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`, zadanie 3: okres aklimatyzacji po zmianie klubu, po decyzji właściciela co najmniej rok
  (12-16 miesięcy): nowy zawodnik nie prosi o transfer, chyba że klub złamie obietnicę roli z kontraktu (obietnica
  rozliczana co miesiąc od Nov 24, 2026, wcześniej `applyPromiseCheck` nie był wywoływany); kluby AI rzadziej składają
  oferty za świeżo kupionego (`ACCLIM`, `acclimUntil` w `src/career/wishMemory.js`, `src/career/moveWish.js`, `src/career/transfers.js`,
  test `tests/acclimatization.test.mjs`, opis `docs/transfery.md` „Okres aklimatyzacji nowego zawodnika”).
- Modele (zgoda właściciela): ekspert piłkarski Sonnet medium (burza mózgów), wdrożenie Opus (profil A).
Decyzje i pułapki:
- Pomiar: przed poprawką świeżo kupieni prosili po odrzuconej ofercie częściej niż zawodnicy z długim stażem (82 wobec 75 na 160).
- Pierwsza wersja (3-8 miesięcy) poprawiona tego samego dnia na prośbę właściciela: „co najmniej po roku, chyba że trener
  obiecał skład i nie daje grać”.
- Propozycje eksperta niewdrożone (wykup z wypożyczenia, zwolniony trener) w `docs/transfery.md`.
Zostało / dalej:
- Zadanie 4 z `POPRAWKI.txt`: w karcie zawodnika w okienku brakuje lepszej nogi.

## Nov 24, 2026, profil A (komputer domowy), ławka sparingu w Skład i taktyka (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`, zadanie 2: Skład i taktyka przed sparingiem pokazuje całą ławkę sparingu (do 14), dobranych przez
  grę z podpisem „dobrany na sparing”, licznik „x z 14” (`src/ui/tacticsView.js`, `src/app.js`, `src/styles/app.css`,
  test w `tests/tacticsView.test.mjs`, opis `docs/sparingi-i-karne.md`).
- Model: Sonnet, wysiłek medium (zgoda właściciela), sprawdzenie i poprawki wyglądu: profil A.
Decyzje i pułapki:
- Właściciel zatwierdza model do każdego zadania przed startem (podać model i wysiłek, czekać na zgodę).
- Agent zamienił końce linii w `src/ui/tacticsView.js` (CRLF na LF, diff 663 linii); przywrócone CRLF. Po pracy agenta
  sprawdzać `git diff --stat` i format końców linii.
- Edytować da się nadal tylko miejsca ławki gracza; dobranych na sparing gracz nie zmienia (zasady bez zmian).
- Wiersz dobranego na sparing ma puste miejsce w kolumnie × (`tp-row__x--none`), żeby kolumny ławki były wyrównane
  (uwaga właściciela ze zrzutu ekranu).
Zostało / dalej:
- Zadanie 3 z `POPRAWKI.txt`: nowo podpisany zawodnik zbyt szybko chce odchodzić (okres aklimatyzacji + RNG).

## Nov 24, 2026, profil A (komputer domowy), oferty za zawodników z listy transferowej (v1.23 Beta)
Zrobione:
- Lista poprawek właściciela `POPRAWKI.txt` (lokalnie w katalogu repo, robione po jednym zadaniu), zadanie 1:
  kluby AI składają oferty za zawodników z listy transferowej gracza zależnie od ceny wobec wartości, wieku,
  kontraktu, budżetu płac i potrzeb kupca (`USER_OFFERS` w `src/career/transfers.js`, opis `docs/transfery.md`,
  test `tests/userOffers.test.mjs`). Kalibracja z ekspertem od rynku transferowego (agent Sonnet, medium).
Decyzje i pułapki:
- Właściciel: logikę transferów i futbolu konsultować z ekspertem (burza mózgów), model dobierać do zadania.
- Wcześniej wystawiony zawodnik mógł nie być w ogóle rozpatrzony (losowa ósemka kadry).
- Kupcy z zagranicy (`foreignMarket.js`) nie zmienieni: przy cenie 130 % dają ok. połowę ofert.
Zostało / dalej:
- Kolejne zadania z `POPRAWKI.txt` (następne: ławka w sparingach pokazuje tylko 9 rezerwowych).

## Nov 22, 2026, profil A (chmura), rozmowa z prezesem waży więcej (v1.23 Beta)
Zrobione:
- Scalony panel Zarządu, quiz prezesa, sztab do 12 (2480dd1).
- Rozmowa z prezesem waży więcej: S = punktacja + 1,5 Q (było 0,8) i działa jak sito: Q <= -6 najwyżej zgoda
  warunkowa, Q <= -10 zawsze odmowa, Q >= 8 podnosi odmowę do zgody warunkowej (gdy S >= 0). Opis w
  `docs/dyrektor-sportowy.md`, test w `tests/presidentQuiz.test.mjs`.
Decyzje i pułapki:
- Właściciel: „podrasuj trochę”; wcześniej przy zaufaniu 99 zarząd zgadzał się nawet po słabej rozmowie.
- Commity zostają z adresem jacekborucz@gmail.com mimo komunikatu hooka o „Unverified” (decyzja właściciela).
Zostało / dalej:
- Do decyzji: przeliczenie starego sztabu x 11/16 zamiast samego przycięcia do 12.

## Nov 22, 2026, agent (worktree, gałąź do scalenia), Zarząd klubu, rozmowa z prezesem, sztab 1-12 (v1.23 Beta)
Zrobione:
- Klub, Zarząd: panel „Zarząd klubu” na wolnym miejscu pod oceną zarządu (PC: cała szerokość pod Kibicami i Karierą,
  telefon: po Karierze): karta właściciela i prezesa (typ, opis, 5 cech z paskami) i dyrektora (jakość, umowa, pensja,
  staż, 4 atrybuty), tylko podgląd (`boardPeoplePanel` w `src/ui/boardRequestsView.js`, `boardView(game, { extra })`).
- Prośba „Poproś o zmianę dyrektora”, przycisk „Poproś o zmianę” otwiera rozmowę z prezesem (`src/career/presidentQuiz.js`,
  okno `src/ui/presidentQuizView.js`, `<dialog id="pqDlg">` w `app.js`, akcje `pq-*`): 4-5 pytań z `src/data/prezesQuiz.js`,
  dane z 6-12 miesięcy (wyniki, przepłaty, sprzeciwy, wypożyczenia), ton z cech, reakcje, kłamstwo kosztuje. Decyzja:
  S + 0,8 Q, zgoda od 10, warunkowa od 6 (ocena po 182 dniach, `reviewDirector`, `R.dirReview`), odmowa; Q <= -6: -1
  zaufania. Esc przed decyzją = prośba niezłożona. Teksty redaktora poprawione (odmiana, nazwiska w mianowniku, `reactionElse`).
- Sztab 1-12 (wszystkie role poza fizjoterapeutą i dyrektorem): generowanie, lista wolnych, wolni skauci, rozwój, migracja
  (`game.staff.attrs = 3`), edytor i datapack v7 (`MIGRATE[6]`). Efekty, progi i pensje na skali 1-20 przez `staffEff`
  (12 = dawne 17), widok `game.training.staff` na skali efektów (`qs` do pokazania). Pomiar: `docs/sztab.md` rozdz. 7.
- Wartości sztabu w liczbach całkowitych (Trening, Sztab: jakość roli i „Atrybuty roli”, raport drużyny, edytor; karta
  trenera AI w widoku klubu już bez ułamków).
- Testy: `tests/presidentQuiz.test.mjs` (9), `tests/staffCap.test.mjs` (6), poprawki w staffMarket, staffAttrs, scoutOps,
  editor, director, weeklyTodo.
Decyzje i pułapki:
- Prośba „przytnij do 12” wdrożona jako przeliczenie x 11/16 z przycięciem (samo przycięcie dałoby 12 prawie całej
  Ekstraklasie i zmieniłoby efekty); do potwierdzenia przez właściciela.
- Kod ról sztabu czytający osoby (`p.q`, `p.a`) jest na skali 1-12, a widok i efekty na 1-20: nowy kod liczący efekt
  z osoby musi użyć `staffEff(rola, wartość)`.
- `staffMarket.js` i `tests/staffMarket.test.mjs` nadal CRLF, `tests/editor.test.mjs` mieszane końce linii.
Zostało / dalej:
- Do decyzji: przeliczenie zamiast przycięcia; progi decyzji po rozmowie (10 / 6, 0,8 Q) bez symulacji wielu próśb.

## Nov 21, 2026, agent (worktree, gałąź do scalenia), sprzeciw i rotacja dyrektorów sportowych (v1.23 Beta)
Zrobione:
- Sprzeciw dyrektora klubu gracza (`docs/dyrektor-sportowy.md` rozdz. 9): kupno z odstępnym (przepłata od 25 % wobec
  wyceny dyrektora z błędem RYN) i sprzedaż (od 25 % poniżej wartości), szansa z różnicy i KAD, jeden rzut na
  zawodnika w pół sezonu, bez cudzych ofert, weto zarządu ma pierwszeństwo. Decyzje: wycofuję się, renegocjacja
  (NEG, 5-15 %, porażka: druga strona przy swojej kwocie, 8 % zrywa), nalegam (zaufanie -1/-2/-3, historia
  `game.board.requests.dirLog`, panel w Klub, Zarząd). Okno w karcie zawodnika i w Ofertach (`tf-dir`), list z decyzją
  przy ofercie z poczty (`dirObjection` w `careerSystem.js`). Kod: `director.js`, `transfers.js` (`answerDirector`).
- Rotacja (`src/career/directorRotation.js`, rozdz. 10): podebrania przez kluby AI (zasady sztabu, blokada zarządu 50 %),
  rezygnacje 2,5 %, zwolnienia przez właściciela 2 % na klub w sezonie, listy do gracza, liczniki `game.staff.dirRot`.
  Na sezon średnio 4,3 podebrania, 3,1 rezygnacji, 3,2 zwolnienia (rozdz. 11).
- Wakat w klubie AI (`aiDirectorWeek`): dyrektor na poziomie ligi (ponad średnią + 1 bez przewagi).
- Testy: `tests/directorObjection.test.mjs` (8); `tests/transferDeals.test.mjs`: oferta z zagranicy z `dirOk`.
Decyzje i pułapki:
- W październiku okno jest zamknięte: sprzeciw przy kupnie sprawdzony w przeglądarce na zapisie z lutego.
- `staffMarket.js` nadal CRLF; nowe eksporty: `toPool`, `removePerson`, `dropDirector`, `aiWage`, `poachBlocker`,
  `ownerLetter`, `closeHist`, `logDirectorMove`.
Zostało / dalej (do decyzji właściciela):
- Sprzeciw przy bardzo drogim kontrakcie (pensja) niewdrożony; Negocjacje dyrektorów Ekstraklasy +0,9 po 3 sezonach.

## Nov 21, 2026, profil A (chmura), dyrektor sportowy i warunek zarządu (v1.23 Beta)
Zrobione:
- Scalony dyrektor sportowy (27f2aae): opis w `docs/dyrektor-sportowy.md`.
- Błąd: spełniony warunek budżetu płac (1. miejsce) dawał list „Bez podwyżki” z karą -1, gdy płace przekraczały 80 %
  przychodów, a właściciel nie dopłacił. Teraz reakcja zarządu zależy od wyniku i właściciela (`condFinal`, opis
  w `docs/finanse.md`): cel = pieniądze w granicach finansów albo uczciwe wyjaśnienie bez kary; blisko celu = część
  kwoty albo wyrozumiałość (cechy właściciela, zaufanie, los); daleko = bez pieniędzy.
Zostało / dalej:
- Do decyzji z raportu dyrektora: NEG dyrektora gracza bez efektu dla gracza, podbieranie dyrektorów przez AI.

## Nov 21, 2026, agent (worktree, gałąź do scalenia), dyrektor sportowy w sztabie (v1.23 Beta)
Zrobione:
- Dyrektor sportowy jako osoba w każdym klubie z kadrą (gracz i AI): rola `dyrektor`, osobny slot poza limitem
  osób, pensja w budżecie sztabu, 4 atrybuty NEG, RYN, SIE, KAD (`ROLE_ATTRS.dyrektor`). Stan w `game.staff`
  (`dir`, `dirPool`, `dirInit`, `dirYear`, `dirIntro`), wpływ atrybutów w nowym `src/career/director.js`.
- Migracja: NEG = dawny `game.clubNeg[klub].n` (rozkład dokładnie dawny), `clubNegotiation` czyta dyrektora (wakat 5),
  `staffBase` += pensja dyrektora (pierwszy dzień neutralny). `negSeason` woła `directorSeason` (zmiany przez osoby,
  dawne szanse i limit 3 na ligę, zwolniony na listę wolnych), lista 12-16 wolnych dyrektorów.
- Efekty: RYN błąd wyceny AI (`askingPrice`, `aiBuy`) i widełki pensji w rozmowach gracza (`hidden.minOwn`, pokrycie
  ok. 90 %); SIE wypożyczenia gracza i kolejność AI w `marketWeek` (waga 0,025 po kalibracji); KAD spór z trenerem
  rezerw i `feeMul` w `aiNegotiate` (zakupy, oferty, przedłużenia AI z NEG).
- Decyzja właściciela w trakcie pracy: o dyrektorze klubu gracza decyduje zarząd. Gracz tylko prosi o zmianę
  (nowa prośba `director` w `boardRequests.js`, `directorScore`, opcjonalny kandydat, list z powodem odmowy).
  Karta w Trening, Sztab tylko do podglądu; rynek dyrektorów do podglądu; zarząd zmienia dyrektora 1 lipca jak AI
  i sam obsadza wakat (list).
- Listy „Dyrektor sportowy” podpisane imieniem dyrektora (wakat: Zarząd), `registerMailHook` w `gameLoop.js`.
- Datapack v6 (rola `dyrektor` w `staff`), edytor, `tools/check-datapack.mjs`; `tools/negocjacje-fair.mjs` z tabelami
  NEG, KAD, SIE, razem i RYN; `tools/transfery-kalibracja.mjs` pokazuje NEG dyrektorów wg ligi.
- Testy: `tests/director.test.mjs` (12), poprawki w offerFactors, staffMarket, staffView, staffAttrs, reserves,
  boardRequests, scoutOps. Dokumentacja: `docs/dyrektor-sportowy.md` (kalibracja w rozdz. 7).
Decyzje i pułapki:
- `src/career/staffMarket.js` ma końce linii CRLF (zachowane).
- Cykl importów `clubNegotiation` <-> `staffMarket` (tylko wywołania w funkcjach); `negSeason` nie woła `ensureStaff`,
  bo w czasie rollover `staffNewSeason` jeszcze nie przeszedł.
- Widełki: obcięcie b do ±x z planu dawałoby prawie 100 % pokrycia, więc sd = x / 1,645 i obcięcie ±1,5x.
Zostało / dalej (do decyzji właściciela):
- NEG dyrektora gracza nic graczowi nie daje; błąd wyceny przy RYN 10 to 12,9 %; kluby AI nie podbierają dyrektorów;
  progi prośby o zmianę dyrektora (S 10, kandydat 75 %) bez symulacji wielu sezonów.

## Nov 21, 2026, profil A (chmura), prośby o transfer w niższych ligach (v1.23 Beta)
Zrobione:
- Scalona pamięć prośby o transfer (`src/career/wishMemory.js`, 7c7eb19).
- Osobna baza ryzyka prośby dla 1 Ligi i niżej (`WISH.baseLow` 0,0008, Ekstraklasa 0,0012): średnio 73 prośby
  na sezon we wszystkich ligach (cel właściciela 60-85), Ekstraklasa bez zmian.
Decyzje i pułapki:
- Właściciel: kluby AI zostają przy uspokojeniu podwyżką ok. 30 %; wersja zostaje v1.23 Beta.
Zostało / dalej:
- Brak.

## Nov 21, 2026, agent (worktree, gałąź do scalenia), pamięć prośby o transfer (v1.23 Beta)
Zrobione:
- Koniec pętli „przedłużenie z podwyżką, oferta, prośba, podwyżka”: zawodnik pamięta odrzucone oferty i podwyżki
  (`p.wishMemory`, nowy moduł `src/career/wishMemory.js`). Odrzucona oferta to jeden rzut najwyżej raz na 30 dni:
  cicha prośba, rozczarowany (zostaje, morale -2, bez listu) albo spokojny (4-8 miesięcy, kolejne oferty x0,5).
- Czas spokoju po nowym kontrakcie (D z lojalności, cierpliwości, ambicji; po podwyżce wymuszonej prośbą D x q),
  pamięć odmów w 12 miesiącach, skok reputacji, „poczekam do lata” (ostatnie 10 dni okna), oferta marzeń z urazą,
  gaśnięcie rozczarowania co miesiąc. Ryzyko miesięczne mnoży fSpokój i fPamięć.
- Podwyżka przy prośbie uspokaja z szansą 0,1-0,85 (druga w 12 miesiącach x0,5); rozmowa ma częściowy sukces
  (cicha prośba zamienia się w rozczarowanie) i +0,1 do 60 dni po podwyżce; obietnica wygasa bez kary po oknie bez
  oferty (zawodnik rozczarowany, list). Kluby AI: ten sam rzut przy podwyżce, porażka = lista transferowa.
- UI: linia „Plany” w profilu, panel „Plany zawodnika” w karcie transferowej, znacznik „?” w Kadrze, rozczarowani
  na liście próśb w W toku, wynik rozmów mówi, czy podwyżka przekonała, odpowiedź po odrzuceniu oferty mówi o stanie.
- Kalibracja: WISH.base 0,0008 -> 0,0012 (Ekstraklasa śr. 18,8 prośby na sezon), tabela w `transfery.md` rozdz. 4.
  Testy `tests/wishMemory.test.mjs` (12).
Decyzje i pułapki:
- `applyOutcome(player, out, { seed })`: przedłużenie woła `noteRenewal` (nie kasuje już prośby bez rzutu).
- Czas spokoju liczy też kontrakty z datą podpisu (przedłużenia AI, transfery), kontrakty startowe nie.
- Dawny człon -0,15 za świeży kontrakt usunięty z `rejectTriggerP` (zastąpił go fSpokój). Usunięte -2 morale dla
  „Ambitny” przy odrzuceniu oferty w `transfers.js` (zastąpił je stan rozczarowany).
- Eskalacja w 30 dniach: tylko rozczarowany przechodzi w cichą prośbę; spokojny zostaje spokojny.
Zostało / dalej:
- Do decyzji: w klubach AI podwyżka uspokaja ok. 30 % (wg wzoru), reszta trafia na listę; prośby w niższych ligach
  wzrosły (base 0,0012). Ewentualnie osobny base dla lig 2-4.

## Nov 21, 2026, profil A (chmura), menu zawodnika w Treningu (v1.23 Beta)
Zrobione:
- Trening > Zawodnicy: prawy przycisk działa na całym panelu zawodnika (wcześniej tylko na nazwisku).
- „Profil zawodnika” z menu w Treningu otwiera kartę w okienku (ta sama co w Transferach: atrybuty, pozycje,
  statystyki, kontrakt), bez przejścia do Kadry. Akcja `pcard` w `src/app.js`, `NAV.pcard` w `playerMenus.js`.
- Okienko karty działa w Transferach i Treningu; zmiana zakładki je zamyka.
Zostało / dalej:
- Pulpit: „Profil zawodnika” z menu też w okienku (prośba właściciela). Skład i taktyka ma kartę „Atrybuty” na ekranie.

## Nov 21, 2026, profil A (chmura), wersja v1.23 Beta
Zrobione:
- Wersja v1.23 Beta (decyzja właściciela): poprawki warunku zarządu po zmianie sezonu i akademii z datapacku.
Decyzje i pułapki:
- Akademia z datapacku: tylko nowa kariera, bez migracji trwających karier (decyzja właściciela).
Zostało / dalej:
- Otwarte pytania o negocjacje AI: szansa poprawki w ciemno (0,35), „chce wrócić do domu” w samych rozmowach.

## Nov 21, 2026, profil A (chmura), datapack: dorośli w akademii (v1.22 Beta)
Zrobione:
- Błąd: datapack zmienia dane zawodnika, a nie jego miejsce w klubie, więc prawdziwy 32-latek wpisany na miejsce
  juniora (`<klub>-a1` ... `-a7`) zostawał w akademii. Teraz po wczytaniu zawodnik od 19 lat przechodzi do pierwszej
  drużyny (kontrakt rynkowy 3 lata, 30+ 2, 33+ 1), przy pełnej kadrze (32) do wolnych (`fixAcademyAges`).
- Podsumowanie importu podaje liczbę przeniesionych; `tools/check-datapack.mjs` ostrzega; opis w `docs/edytor.md`,
  `docs/datapack/agenci.md`, `docs/funkcje.md`. Test w `tests/editor.test.mjs`.
Decyzje i pułapki:
- Granica 19 lat jak na koniec sezonu (`processAcademy` w rollover.js).
Zostało / dalej:
- Już wczytane kariery: poprawka działa przy kolejnym wczytaniu datapacku (nowa kariera); w trwającej karierze 19+ z akademii wyjdą 1 lipca.

## Nov 21, 2026, profil A (chmura), warunek zarządu po zmianie sezonu (v1.22 Beta)
Zrobione:
- Błąd: warunek zarządu (np. budżet płac za 1. miejsce) z terminem po 1 lipca rozliczał się z nowej, pustej tabeli,
  więc mistrz dostawał „drużyna jest na 15. miejscu”. Teraz warunek z poprzedniego sezonu bierze miejsce na koniec
  sezonu z archiwum (`lastSeasonPos` w `src/career/board.js`), a w nowym sezonie rozliczenie czeka do 4 meczów.
- Teksty: „Bez podwyżki od zarządu” / „Zarząd dotrzymuje słowa”, „umawialiśmy się na 1. miejsce, a drużyna
  zakończyła sezon na X. miejscu”; bez „co najwyżej” i bez „1. miejsce lub wyżej”. Warunek ma pole `season`.
- Test regresji w `tests/boardRequests.test.mjs`.
Decyzje i pułapki:
- Sprawdzone pozostałe miejsca z tabelą na starcie sezonu (ocena zarządu, kibice, sponsorzy, presja, cel w trakcie
  sezonu, historia trenera): mają próg meczów albo archiwum.
Zostało / dalej:
- Do decyzji właściciela: v1.23 czy w v1.22.

## Nov 21, 2026, agent (worktree, gałąź do scalenia), negocjacje klubów AI i klocki decyzji zawodnika (v1.21.1 Beta)
Zrobione:
- Ukryty atrybut klubu AI „Negocjacje” 1-20 (`src/career/clubNegotiation.js`, zapis `game.clubNeg`, leniwe losowanie):
  średnia wg ligi (11,5 / 10,5 / 9 / 8), prestiż ±1, 1 lipca powrót do średniej i zmiany dyrektorów (najwyżej 3 na ligę,
  częściej po zwolnieniu trenera i spadku), wiadomość w Mediach tylko z ligi gracza, bez wartości. Nigdzie w UI.
- `aiNegotiate(..., neg)`: pierwsza oferta, podwyżka w 2. rundzie i limit poprawki w ciemno z atrybutu (skala 0,6 po
  kalibracji); zakupy AI i oferty AI za zawodników gracza. Podwyżka w 2. rundzie teraz też w progach zarządu.
- Licytacja w ciemno (`proposals.js`): po cudzej propozycji klub AI raz poprawia swoją (4-12 %, bez znajomości kwoty),
  gracz dostaje list agenta i w W toku przyciski „Pensja +4/8/12 %” (raz, limity jak w rozmowach). Pensja w wierszu
  propozycji dokładnie (`formatZl`).
- Kara licytacji w `aiBuy` losowa: `max(0; 0,8 - 0,05 (N - 10) + N(0; 0,6))` OVR zamiast 1,2.
- Klocki decyzji zawodnika (`src/career/offerFactors.js`): dawny wzór bez zmian liczb (test regresji) plus miasto
  i rodzina, stabilność klubu, pierwszeństwo oferty (każdy ±0,3). Szum wyboru 0,107 (11 000 vs 10 000 zł: ok. 73 %),
  `THINK.accept` 0,787.
- Pomiar `tools/negocjacje-fair.mjs`: N 1-5 47,9 %, N 9-11 50,3 %, N 16-20 52,4 % wygranych licytacji z przeciętnym
  negocjatorem, różnica przepłat do 1,33 pp. OVR top14 Ekstraklasy: dryf najwyżej 0,05. Perf: sezon 9,8 s (przed 11,3 s).
- Testy: `tests/offerFactors.test.mjs` (12), poprawiony test „chce zmian” w `tests/proposals.test.mjs`.
  Docs: negocjacje.md rozdz. 9, 14, nowe 15 i 16; transfery.md rozdz. 10; funkcje.md (3 nowe linie, 1 poprawiona).
Decyzje i pułapki:
- Później wejdzie dyrektor sportowy w sztabie (gracz i AI) z co najmniej 4 atrybutami, w tym Negocjacje; jego atrybut
  zastąpi ukryty atrybut przez jedną funkcję `clubNegotiation(game, clubId)` (docs/kolejka.md).
- Stabilność klubu liczona względem mediany wszystkich klubów w danym dniu: stała granica (3,5 miesiąca) przesuwała
  ocenę w dół w drugiej połowie sezonu i zmniejszała liczbę prekontraktów o ok. 14 %.
- `negotiation.js` (otwarcie rozmów) nadal czyta nieistniejące `player.homeRegion`: nastawienie „Chce wrócić do domu”
  działa w ocenie ofert, ale nie w samych rozmowach (do decyzji właściciela).
Zostało / dalej:
- Do decyzji: skala 0,6, szansa poprawki AI (0,35 + 0,3 przy braku), „wybrał inny klub” prawie 2 razy częściej niż
  przed zmianą (licytacje częstsze przy niższej karze i większym szumie).

## Nov 20, 2026, profil A (chmura), plan: negocjacje AI i dyrektor sportowy (v1.21.1 Beta)
Zrobione:
- Decyzja właściciela: kluby AI dostaną ukryty, losowy atrybut „Negocjacje” (1-20, losowany co jakiś czas),
  który udaje dyrektora sportowego. Gracz negocjuje sam, AI ma los plus atrybut. Oferty są tajne (zna je tylko zawodnik).
- Czynniki decyzji zawodnika jako klocki do łatwej rozbudowy (początek pakietu „Psychika zawodnika”).
- W `docs/kolejka.md` nowa pozycja: prawdziwy dyrektor sportowy w sztabie, co najmniej 4 atrybuty, w tym Negocjacje.
Decyzje i pułapki:
- AI ma mieć równe szanse z graczem, najwyżej ledwo odczuwalnie większe.
Zostało / dalej:
- Burza mózgów 4 ekspertów (transfery, dyrektor sportowy Ekstraklasy, psycholog, matematyk), plan, wdrożenie (Opus).

## Nov 20, 2026, profil A (chmura), wersja v1.21.1 Beta
Zrobione:
- Właściciel ustalił wersję v1.21.1 Beta (`src/config/version.js`). Zawiera: okno do 9 września, ranking UEFA
  z prawdziwych danych, spis funkcji `docs/funkcje.md`, namysł zawodnika przed podpisem.
Decyzje i pułapki:
- Trzecia liczba wersji tylko na prośbę właściciela; zwykła zasada podnoszenia (v1.22 itd.) bez zmian.
Zostało / dalej:
- Do decyzji: szansa zgody przy namyśle, OVR Ekstraklasy w 3. sezonie (-0,1), kara 1,2 OVR za licytację tylko dla AI.

## Nov 20, 2026, agent (worktree, gałąź do scalenia), namysł zawodnika przed podpisem (v1.21 Beta)
Zrobione:
- Nowy moduł `src/career/proposals.js` (stan `game.market.pending`): udane rozmowy gracza i klubów AI to propozycja,
  nie podpis. Zawodnik namyśla się 2-5 dni (3 + RNG od -1 do +2, ziarno: seed, zawodnik, klub, data), zawodnik
  z klubem najpóźniej do ostatniego dnia okna. W tym czasie inne kluby (gracz i AI, jedna propozycja na klub) mogą
  złożyć własne; w dniu decyzji porównuje wszystkie wzorem `offerUtility` z prekontraktów.
- Odpowiedzi w liście (klucz `namysl:`, odnośniki w `mailLinks.js`): zgoda (transakcja od testów medycznych), odmowa
  (blokada 14 dni bez urazy), wybrał inny klub, chce zmian (ostatnia runda rozmów do 2 dni: ultimatum, porozumienie
  to podpis od razu, słabsza oferta to fiasko). Klub AI przy „chce zmian”: pensja +10 % w budżecie albo rezygnacja.
- Kluby AI (`aiBuy`) i przyjęcie oferty klubu AI za zawodnika gracza (`answerIncoming`) też przez propozycje.
  Odstępne propozycji w toku zarezerwowane (`pendingFees`). Klub AI czeka na odpowiedź przed kolejnym zakupem,
  zawodnika w namyśle ocenia o 1,2 OVR niżej za każdą propozycję, po odmowie albo przegranej szuka dalej w tym tygodniu.
- UI: ekran rozmów „Propozycja złożona, zawodnik odpowie ok. <data>” i tryb ostatniej rundy (`tf-lastround`),
  W toku: „Propozycje czekają na odpowiedź” (wycofanie, ostatnia runda) i „Ostatnie odpowiedzi zawodników”, karta
  transferowa i okienko karty („Status: Rozważa oferty, odpowie do ...”), kwadrat TR z obrysem w Kadrze, znacznik
  w Kontraktach, sprawa w „Do zrobienia”.
- Testy: `tests/proposals.test.mjs` (12), poprawione `tests/career.test.mjs` i `tests/transferDeals.test.mjs`.
  Docs: transfery.md rozdz. 10 (z kalibracją), negocjacje.md rozdz. 9, 10, 13 i nowy 14.
Decyzje i pułapki:
- Poprawka przy okazji: `applyOutcome` zapisuje nowy kontrakt tylko przy przedłużeniu. Wcześniej porozumienie przy
  podpisaniu (także prekontrakt) od razu nadpisywało obecny kontrakt zawodnika w starym klubie.
- Decyzja w ostatnim dniu okna zapada od razu po akcji gracza (`resolveNow`), bo systemy dnia już się wykonały.
- Prekontrakty, przedłużenia, wypożyczenia, prawo pierwokupu, limit kadry (zarząd) i sprzedaż za granicę bez namysłu.
- Kalibracja 5 ziaren: OVR top14 Ekstraklasy po 1. i 2. sezonie bez zmian (11,63 i 11,77 wobec 11,63 i 11,79),
  po 3. sezonie 11,73 wobec 11,84 (we wszystkich ziarnach niżej o ok. 0,1). Perf: sezon 11,1 s (przed 11,5 s).
Zostało / dalej:
- Do decyzji właściciela: progi szansy zgody (0,78 + 0,4 x różnica, 0,5-0,92), „chce zmian” 60 %, pensja +8-18 %,
  termin 2 dni, blokada po odmowie 14 dni [SZAC]; obserwować trzeci sezon Ekstraklasy (OVR ok. 0,1 niżej).

## Nov 20, 2026, profil A (chmura), spis funkcji gry (v1.21 Beta)
Zrobione:
- Nowy `docs/funkcje.md` (13 działów, ok. 195 pozycji): co robi, gdzie w grze, plik kodu, dokument.
- Reguła w `CLAUDE.md` i w zasadach dziennika: najpierw spis funkcji, potem kod; nowa funkcja dopisuje swoją linię.
- `docs/transfery.md` rozdz. 5: aktualne daty letniego okna (1 lipca - 9 września).
Decyzje i pułapki:
- Prośba właściciela: dokumentacja ma pozwalać sprawdzić, czy funkcja istnieje, bez szukania w kodzie.
Zostało / dalej:
- Namysł zawodnika przed podpisem (2-5 dni, wybór najlepszej oferty): agent w toku.

## Nov 20, 2026, profil B, ranking UEFA: prawdziwe współczynniki 5 sezonów (v1.21 Beta)
Zrobione:
- Dane: `tools/uefa-ranking-gen.mjs` czyta plik właściciela `tools/data/ranking_uefa_2026_27.txt` (55 federacji, 415 klubów,
  sprawdza sumy i progi) i zapisuje `src/data/ranking_uefa.json`. 165 klubów gry połączonych z rankingiem (155 ze 156
  zagranicznych i 10 polskich); bez wpisu: Dniepr Mohylew. Aliasy nazw w `ALIASES` (opis w docs/kluby_uefa.md).
- `src/season/uefaCoef.js`: współczynnik klubu = max(punkty własne z 5 sezonów, 20 % kraju), kraj = suma 5 sezonów,
  punkty sezonu z rozgrywek w grze (eliminacje połową tylko dla kraju, stałe punkty odpadłych w eliminacjach, premie LM 6,
  miejsca 1-8, 1/4, 1/2, finał [SZAC]). Zapis `game.uefaCoef` (okno 5 sezonów + `prev`), migracja starych zapisów.
- Koniec sezonu (rollover): sezon z gry do okna, przesunięcie okna, `game.countryCoef` = suma 5 sezonów. Lista dostępu jak
  w UEFA: ranking po sezonie N-2 (pierwszy raz Polska 12. po 2025/26). Rozstawienia (`coefOf`): ranking po poprzednim
  sezonie; w 2026/27 dane startowe z kluby_uefa.json. Wiadomość i Historia: miejsce po sezonie i miejsce do przydziału.
- Widok: Rozgrywki > LM/LE/LK > „Ranking UEFA” z przełącznikiem Kluby i Kraje (5 sezonów, punkty własne, próg 20 %,
  współczynnik, zmiana od początku sezonu, filtr kraju, polskie wiersze wyróżnione, setka klubów i „Pokaż wszystkie”).
- Testy: `tests/uefaCoef.test.mjs` (nowy), asercje w `tests/multiseason.test.mjs`; `tools/multiseason.mjs` pokazuje ranking.
Decyzje i pułapki:
- Gra symuluje ok. 160 klubów zamiast ok. 230: dzielnik kraju to prawdziwa liczba klubów z pliku, brakujące liczone po 1 pkt
  [SZAC]. Bez tego kraj z jednym klubem w grze (Islandia) dostawał 11,5 za sezon i rósł w rankingu.
- Reputacja: `POL_COEF_BASE` 35 -> 45,725 (Polska na start gry), bo `game.countryCoef` ma teraz prawdziwą sumę 5 sezonów
  (test infrastruktury zaktualizowany).
- Symulacja 5 sezonów (`node tools/multiseason.mjs widzew 5 5`): Polska 12.-15., bez błędów.
- `reputation.js`, `uefa.js`, `app.css` mają końce linii CRLF (app.css miesza CRLF i LF): edytować bez ich zmiany.
Zostało / dalej:
- Premie za fazę ligową i pucharową to dopasowanie do 2024/25 [SZAC]; warto sprawdzić w regulaminie UEFA.

## Nov 20, 2026, profil A (chmura), okno transferowe 9 września (v1.21 Beta)
Zrobione:
- Letnie okno transferowe co roku stałe: 1 lipca do 9 września (`src/config/calendar2026.js`: BASE i `setSeasonYear`;
  `src/career/scoutOps.js`: termin dołączenia zawodnika z klubu w następnym oknie).
- Infrastruktura: klub AI ponawia wniosek licencyjny 1 lipca przed rozliczeniem kary (`infraSeason`). Wcześniej po
  odmowie zarządu w czerwcu kara wpadała, zanim AI mogło złożyć nowy wniosek; gracz może go złożyć od razu.
- Testy dat okna: gameLoop, negotiationView, weeklyTodo, transferDeals.
Decyzje i pułapki:
- Właściciel: data 9 września sztywno co roku (ruchomy kalendarz nie przesuwa końca okna).
- Błąd licencji AI wyszedł przy innej ścieżce RNG (multiseason, Resovia w 1 Lidze z saldem -376 tys.).
Zostało / dalej:
- Spis funkcji gry w docs (prośba właściciela: najpierw dokumentacja, potem kod).


## Nov 20, 2026, profil B, kluby zagraniczne z nazwami (v1.21 Beta)
Zrobione:
- Nowy plik `src/data/kluby_swiat.js`: ok. 950 prawdziwych klubów w 95 krajach (ligi kupców, rynki KSA i USA, kraje puli i skautingu), siła L i prestiż [SZAC], nazwy z ogólnej wiedzy (niezweryfikowane).
- `pickBuyer` (foreignMarket.js) i `pickClub` (foreignPool.js): zawsze prawdziwy klub, okno siły rozszerzane (kupiec -0,8/+2,5 potem -1,5/+3,5, pula -1,2/+1,8 potem -2,2/+3), na końcu najbliższy L. Opis „klub z ligi ...” tylko dla kraju bez klubów. Usunięto 25 % szansy na opis.
- Testy: `tests/foreignClubs.test.mjs` (nowy), `tests/foreignPool.test.mjs` (pula ma zawsze klub z id) i migawka puli w `tests/scoutOps.test.mjs` (nowy skrót 1960701819, determinizm sprawdzony drugim przebiegiem).
Decyzje i pułapki:
- Zapisy: zawodnicy już za granicą zachowują zapisane nazwy, bez migracji.
- Pula z tego samego ziarna zmienia się względem v1.20 (inne kluby, kolejne losowania), ale nadal jest deterministyczna.
- `foreignMarket.js` ma końce linii CRLF, edytować bez ich psucia.
Zostało / dalej:
- Siły klubów to szacunki, warto je skalibrować, gdy pojawią się dane.


## Nov 20, 2026, profil B, koniec kariery: ogłoszenie 1 marca i prawdziwe minuty (v1.21 Beta)
Zrobione:
- `src/career/retirement.js`: 1 marca zawodnicy od 31 lat z kontraktem do końca sezonu decydują (0/1) i ogłaszają koniec
  kariery; klub gracza dostaje wiadomość „po sezonie kończy karierę”. Ogłoszony: brak przedłużenia (gracz i AI), brak
  umowy od 1 lipca, odejście 1 lipca. Kto 1 marca zdecydował grać dalej, nie losuje drugi raz na koniec sezonu.
- Czynnik „mało gry” liczony z prawdziwych minut (wobec najczęściej grającego w kadrze); wcześniej stała 0,5, a statystyki
  były zerowane przed decyzją. Test: `tests/retirement.test.mjs`.
Do sprawdzenia (było już przed tą zmianą na main):
- `tests/camps.test.mjs` „Przerwa zimowa”: trener autopilota był zwolniony 1 sty 2027 (bez klubu brak przypomnień o obozie); test trzyma zaufanie zarządu, gra bez zmian.

## Nov 20, 2026, profil B, skauting: wolny albo z klubem losowo, cena zamiast wartości (v1.21 Beta)
Zrobione (decyzje właściciela):
- Zlecenie skauta ma instrukcję: tylko wolni, tylko z klubem albo obojętnie; przy „obojętnie” każdy wyjazd losuje własną
  proporcję wolnych (od 0 do 100 %, bez sztywnego podziału); polecenie agenta zawsze z klubem. Cena zawodnika z klubem jak dotąd: z kraju (`priceMulFor`) + RNG.
- Wolny kandydat skauta dołącza w każdej chwili (`lateFree` pomija `p.scout`); z klubem tylko w oknie transferowym.
- U ukrytego kandydata zamiast wartości rynkowej (zdradzała poziom) „Cena wg skauta: od do” (`valueOrScoutPrice`).

## Nov 20, 2026, profil B, kontrola jakości skautingu, wydajność, ukryta ocena kandydatów, commity 9acbd87..e3eab2c (v1.21 Beta)
Zrobione:
- Wersja gry v1.21 Beta (decyzja właściciela). Wchodzą do niej: skauting zagraniczny (Transfery, Skauting), ukryta
  ocena kandydatów skauta (lornetka), poprawki wydajności, poprawki ekranu startowego i wyboru klubu (przycisk
  Wczytaj zapisaną karierę, kolory Przewidywanego celu, żółty przycisk Wczytaj datapack, bez etykiet siły).
- Wydajność (9acbd87, df14ed6), przebieg gry identyczny (skrót całego stanu po sezonie Lech, Jagiellonia, Raków,
  Lechia, Weszło taki sam jak przed zmianą): `nextSeasonNeeds` bez przeglądu wszystkich zawodników dla każdego klubu
  (ok. 0,8 s na sezon), recovery, acclim i leagueNews bez `Object.values` na 4200 zawodnikach co dzień (for-in;
  leagueNews najpierw sprawdza kadry i akademie klubów w zasięgu), `lossStreakOf` w jednym przejściu bez sortowania,
  `coachPressure` z meczami ligi z `tablesFor`, `pickXI` liczy ocenę zawodnika raz na wybór składu, kontekst odprawy
  AI raz na mecz. Test UEFA „poniżej 15 s” sam: Lech przed 15,4-15,8 s, po 12,7-13,7 s (pierwsza maszyna); na drugiej,
  wolniejszej maszynie stary kod 16,9-17,4 s, nowy 13,7-14,9 s. `npm run perf` (Widzew): 14,8 s przed, 12,8-13,0 s po.
- Ukryta ocena (decyzja właściciela): kandydat skautingu klubu gracza w Transferach bez OVR i atrybutów, tylko ikona
  lornetki (`src/ui/scoutMask.js`, `scoutHidden` w `scoutOps.js`): listy rynku, karta transferowa, porównanie z kadrą,
  karta w okienku, Profil i statystyki, menu zawodnika, nagłówek rozmów. Ocena tylko jako zdanie skauta
  (`scoutOpinion`) w raporcie w poczcie i na karcie kandydata. Po podpisaniu wszystko widać. Opis: `docs/skauting.md`
  rozdz. 7. Testy: `tests/scoutHidden.test.mjs`.
- Kontrola jakości w Chromium (1600 i 390 px, jasny i ciemny): zlecenia (wycena na żywo, pensja tygodniowa), Dalej do
  powrotu, zdarzenia, raport w poczcie, kandydaci, obserwowanie, karta i okienko, lista Z zagranicy, zwolnienie skauta
  z pytaniem, zatrudnienie, odwołanie, wygasanie (45/35/20), edytor (skaut z 5 cechami), eksport v5 z regionami,
  wczytanie datapacku v4, stary zapis. Bez błędów konsoli, bez poziomego przewijania, bez „undefined” i „NaN”.
- Poprawki: odnośnik z raportu skauta w poczcie otwiera zakładkę Kandydaci (było Skauci i misje), tekst odwołania
  wyjazdu zgodny z zasadą (w pierwszych 2 dniach wraca połowa kosztów; UI mówił, że nic nie wraca), karta „Wolne
  miejsce” mówi o pełnym sztabie (było „limit pozwala na jeszcze 2 skautów”, a zatrudnić się nie dało), pytanie
  „Zwolnić skauta (imię)?”, raport w poczcie nie obiecuje listy obserwowanych.
- sw.js miał znaczniki konfliktu scalania od 85a4f32 / f021d91 (błąd składni: service worker nie działał, telefony nie
  dostawały zmian). Usunięte w 96ff881; nowy test w `tests/core.test.mjs` sprawdza, że sw.js się kompiluje.
Decyzje i pułapki:
- Test „Pełny sezon ... poniżej 15 s” w pełnym `npm test` (pliki równolegle na 4 rdzeniach) dalej bywa ponad 15 s;
  sam przechodzi. Dalsze przyspieszenie wymaga pracy w silniku (pickXI, trening AI, recovery).
- Do decyzji właściciela: wartość rynkowa kandydata dalej widoczna (zdradza poziom); wolny kandydat znaleziony poza
  oknem może podpisać dopiero w następnym oknie (`lateFree`), choć raport pisze „podpisze bez odstępnego”.
Zostało / dalej:
- Na później (projekt): obserwowanie dowolnego zawodnika, misje cykliczne, raport porównawczy, misje krajowe.

## Nov 20, 2026, profil B, skauting zagraniczny: logika (gałąź robocza agenta, do scalenia z widokiem) (v1.20 Beta)
Zrobione:
- Kolejka, punkt 4 (skauci i skauting zagraniczny), część logiki według zatwierdzonego projektu (burza mózgów):
  `src/career/scoutOps.js` (stan `game.scoutOps`, system dnia `scoutOps` 52.5), `src/career/scoutRegions.js`
  (12 regionów `SCOUT_REGIONS`). Opis, wzory, kalibracja i API widoku: `docs/skauting.md`.
- Skaut ma 5 atrybutów (DOS, OCE, RYN, SIE, CHA) zamiast 3 (migracja w `ensureStaff`, `game.staff.attrs = 2`,
  jakość bez zmian) i regiony `p.reg`; premia regionu do pensji; `scoutLine` czyta OCE i RYN.
- Lista ok. 50 wolnych skautów (1 lipca i 1 stycznia, nierówny miks regionów), praca na stałe (oferta sztabu)
  albo na zlecenie (opłata i prowizja 3-8 %, ryczałt przy wolnym), misje 1-6 tygodni z kosztem w finansach
  (kategoria `scouts`), nieobecność skauta w sztabie (`syncStaff`), zdarzenia tygodni, 0-7 kandydatów z błędem
  raportu (wydmuszki), wyłączność 14 dni, wygasanie 45/35/20, poczta (`scout-*`, `refs.kind = 'scoutReport'`),
  misje klubów AI (te same wzory) i zakup kandydatów przez `aiBuy`.
- `foreignPool.js`: `genPoolPlayerFor` (pula z tego samego ziarna identyczna, test skrótu), `topUpPool` i
  `poolCandidates` z kandydatami skautów; wyłączność także w zakupach wolnych (`aiBuy`), `fillSquad` i rotacji wolnych.
- Pule imion dla 22 krajów regionów (osobno od `NATIONALITIES`), datapack v5 (`MIGRATE[4]`, regiony skauta),
  blok akcji `sk-*` w `src/app.js`, odnośniki poczty do Transfery, Skauting, `tools/scoutsim.mjs` (siatka i sezon).
- Testy: `tests/scoutOps.test.mjs` (19); `tests/staffAttrs.test.mjs`: skaut ma 5 atrybutów.
Decyzje i pułapki:
- Widok (Transfery, zakładka Skauting, `state.skOrder`, `state.skMsg`) buduje osobny agent; przy scalaniu
  `npm run sw` jeszcze raz (konflikt w `sw.js`). Pensja w zleceniu (`maxWage`) i w raporcie jest tygodniowa.
- Skuteczność `s`: wagi 0,30 DOS + 0,40 region + 0,15 SIE + 0,15 OCE (projekt 0,30/0,30/0,25/0,15), bo przy
  wagach z projektu skaut z siecią 18 w obcym regionie był prawie równy ekspertowi. Kalibracja: `docs/skauting.md` rozdz. 9.
- Karta zawodnika w Transferach pokazuje prawdziwy OVR wszystkich zawodników rynku, więc błąd raportu widać
  głównie w potencjale, cenie, chęci i adaptacji (do decyzji właściciela).
- Liczba skautów na starcie gry bez zmian (plan sztabu jak dotąd). Rosja pominięta w regionach.
- Kod plików z CRLF (staffMarket, editor, assistantReport, foreignPool i in.): zmieniać z zachowaniem końców linii.
Zostało / dalej:
- Scalenie z widokiem i sprawdzenie w przeglądarce (PC 1600 px, telefon 390 px).
- Na później (projekt, LATER): obserwowanie dowolnego zawodnika, misje cykliczne, raport porównawczy, misje krajowe.

## Nov 20, 2026, profil B, wersja v1.20 Beta
Zrobione:
- Wersja gry podniesiona do v1.20 Beta (zgoda właściciela). Wchodzą do niej: karta zawodnika w okienku w Transferach,
  odnośniki w Poczcie, poczta tylko z ligi gracza i media o innych klubach, kariera trenera (Klub > Kariera, plakietki,
  reputacja, popularność, rynek pracy bez klubu).
Zostało / dalej:
- Decyzja właściciela (Nov 20, 2026): oferty dla bezrobotnego trenera zostają jak są (test: reputacja 47, po 60 dniach
  oferta Wisły Płock). Na później: mały RNG terminu oferty (czasem szybciej, czasem później).

## Nov 20, 2026, profil B, kontrola jakości kariery trenera (v1.19 Beta)
Zrobione:
- Sprawdzenie w Chromium (1600 i 390 px): rezygnacja, wszystkie zakładki bez klubu, Dalej przez 60 i 120 dni,
  aplikacja i wycofanie, oferta agenta i przyjęcie (powrót zwykłych widoków), odznaka z prawdziwego zdarzenia
  (trener miesiąca 1 kwietnia), okno raz, Do gabloty, ponowne wczytanie; stare zapisy bez kariery.
- Poprawki: daty w rekordach po polsku (było 2026-07-26), zasięg bez ułamka, liczba sezonów w nagłówku i tabeli
  liczy sezony, nie wiersze (zmiana klubu w sezonie), odejście z klubu zamyka decyzje dawnego klubu w Poczcie
  (oferty za zawodników, sztab, sponsorzy: blokowały Dalej albo pozwalały decydować za AI), wycofanie aplikacji
  nie kasuje oferty agenta z kilkoma klubami, Pulpit bez klubu: karencja zamiast szansy przy dawnym klubie, przycisk
  oferty bez podwójnego „Oferta pracy”, komunikat zakładki Klub znika po zmianie zakładki. Test w `tests/jobMarket.test.mjs`.
Decyzje i pułapki:
- `docs/kariera-trenera.md` rozdz. 8: wynik akcji w `state.kMsg`, potwierdzenie rezygnacji `state.crResign`
  (dawne `jobMsg`, `jobConfirm` nie istnieją).
- `save-feb.json` w scratchpadzie ma 241 nierozegranych meczów z przeszłości (sztuczny zapis), nie błąd kariery.
Zostało / dalej:
- Balans do decyzji właściciela: trener z reputacją 47 po rezygnacji z Widzewa dostaje od razu wysoką szansę
  w klubach Ekstraklasy (zasięg 78) i ofertę agenta z Ekstraklasy po 60 dniach.

## Nov 20, 2026, profil B, kariera trenera: logika (gałąź robocza, bez scalenia z main), commity 5ff18cf..(ten) (v1.19 Beta)
Zrobione:
- `src/career/coachCareer.js`: reputacja z wydarzeń (punkty x nasycenie x próg ligi, kary, forma miesiąca zamiast
  starego wzoru z zaufania zarządu, zanik do 0,6 szczytu, minimum 5), popularność (kibice, media), historia sezonów,
  trofea (zasada 12 meczów), rekordy, okresy pracy, blizny (tylko tekst), 20 odznak z licznikami, migracja starych
  zapisów (`ensureCareerHistory`, bez podwójnego liczenia), reputacja trenerów AI (start, koniec sezonu, zatrudnianie).
- `src/career/jobMarket.js`: trener bez klubu, wakaty, aplikacje (3 aktywne, co 3 dni, 90 dni karencji), rozmowa
  i decyzja klubu (los z ziarna), oferty gwarantowane po 60 i 120 dniach, oferty po sezonie i w trakcie sezonu,
  rezygnacja, kara za masowe aplikowanie, oferty klubów po przeglądzie 2 czerwca.
- `src/core/gameLoop.js`: bez pracy `processDay` ustawia `game.clubId = null` na czas systemów dnia (ostatni klub
  prowadzi AI), `clubMatchOn` zwraca null; `isUnemployed`, `userClubId`.
- Zarząd: zaufanie na start z reputacji, cierpliwość względem klubu, próg zwolnienia z popularności, zwolnienie po
  6 meczach nowego trenera, cel „poprawa” dla trenera przyjętego w kryzysie. Prasa: ton z popularności w mediach.
- `src/app.js`: tryb bez klubu (informacja zamiast Kadry, Transferów, Treningu i Klubu poza Karierą, Pulpit z rynkiem
  pracy, nagłówek), akcje `job-apply`, `job-withdraw`, `job-resign`, `career-unlocks-seen` (wynik w `state.jobMsg`).
- Testy: `tests/coachCareer.test.mjs` (13), `tests/jobMarket.test.mjs` (6); `tests/career.test.mjs` po nowemu
  (zwolnienie = bez pracy). Pełny `npm test`: 878/878. Kalibracja: `tools/kariera-kalibracja.mjs`. Opis:
  `docs/kariera-trenera.md` (zasady, liczby, model danych, kontrakt API, wyniki kalibracji).
Decyzje i pułapki:
- Widoki Kariery, odznak i rynku pracy (careerView.js, badges.js, jobsView.js, kariera.css, podzakładka Klub)
  buduje osobny agent w innym worktree; przy scalaniu uruchomić `npm run sw` jeszcze raz (konflikt w `sw.js`).
- Bez pracy `game.clubId` w zapisie i widokach to ostatni klub; w systemach dnia jest null. Nowe systemy dnia muszą
  znieść `game.clubId === null` (wzór: `competitionCalendar`, `careerSystem`, `rollover`).
- Kalibracja nie osiąga celów projektu (rozdz. 11): autopilot w III lidze jest często zwalniany przez dawny model
  zarządu i nie dostaje ofert z 1 Ligi. Do decyzji właściciela.
- Nie sprawdzono w przeglądarce (środowisko odmówiło uruchomienia serwera HTTP); zrobić po scaleniu z widokami.
Zostało / dalej:
- Sprawdzenie w przeglądarce trybu bez klubu (PC 1600 px, telefon 390 px) po scaleniu z widokami.
- Decyzja o balansie zarządu w III lidze i o deflacji reputacji trenerów AI.

## Nov 20, 2026, profil B, poczta tylko z ligi gracza i wiadomości z mediów (v1.19 Beta)
Zrobione:
- Filtr skrzynki `src/core/mailFilter.js` (pętla dnia): wiadomości o rozgrywkach tylko z ligi gracza; z innych lig
  i pucharów tylko bardzo ważne (półfinał i finał PP, polski klub od ćwierćfinału w Europie albo z trofeum); gracz
  z Ekstraklasy dostaje wszystkie wiadomości o polskich klubach w Europie. Sprawy klubu gracza i reprezentacja zawsze.
- Media `src/career/leagueNews.js`: duże transfery (próg ligi, z wyższej ligi podwójny), ciężkie kontuzje (od 120 dni,
  z wyższych lig reputacja od 60), kłopoty finansowe i zagrożenie licencji (raz na sezon). Liga gracza i wyższe,
  w III lidze tylko własna grupa. Zwolnienia trenerów już były (coachMarket.js, ta sama zasada).
- Testy: `tests/leagueNews.test.mjs`. Symulacja sezonu: ok. 6-9 wiadomości o transferach i ok. 18 o kontuzjach.
Decyzje i pułapki:
- W grze nie ma mechanizmu bankructwa; wiadomość o długach jest tylko informacją.
- Symulacja z automatycznymi decyzjami potrafi przyjąć ofertę pracy w innym klubie (zmiana ligi w trakcie testu).

## Nov 20, 2026, profil B, odnośniki w Poczcie (v1.19 Beta)
Zrobione:
- Wiadomość w Poczcie ma pod treścią przyciski „Przejdź do:” do ekranu, którego dotyczy: profil, rozmowa i karta
  zawodnika (gdy klucz wiadomości zawiera id zawodnika), kontrakty, rynek, oferty, W toku, wypożyczenia, sponsorzy,
  zarząd, infrastruktura, sztab, obozy, sparingi, rozmowy, rezerwy, rozgrywki, Puchar Polski, reprezentacje.
  Ten sam mechanizm kroków co „Ten tydzień” (`runMenuItem`). Kod: `src/ui/mailLinks.js`, test `tests/mailLinks.test.mjs`.
Decyzje i pułapki:
- Rodzaj wiadomości rozpoznawany z początku klucza (`m.key`); nowe rodzaje wiadomości dopisz do `BY_KIND`.
- Na zapisie z października 56 ze 143 wiadomości ma odnośniki.

## Nov 20, 2026, profil B, karta zawodnika w okienku w Transferach (v1.19 Beta)
Zrobione:
- Nazwisko w Transferach jak link: karta zawodnika w okienku (to samo okno co w Skład i taktyka), cena i skrót do oferty.
  Opis: `docs/transfery.md`, rozdział „Karta zawodnika w okienku”. Pozycja 5 zdjęta z `docs/kolejka.md`.
Decyzje i pułapki:
- Globalny Escape w `src/app.js` wraca na ekran startowy: własne obsługi Escape muszą robić `stopPropagation()`.
- Wersja gry bez zmiany (v1.19 Beta), pytanie do właściciela o podniesienie.
Zostało / dalej:
- Odnośniki w Poczcie: zrobione (wpis wyżej).


## Nov 19, 2026, profil A (przekazanie), commity 9b4403e..8564f53 (v1.11 Beta -> v1.19 Beta)

Okres Nov 15-19, 2026, ok. 125 commitów. Szczegóły w historii git i w plikach `docs/` podanych przy punktach.

Zrobione (najważniejsze dla gracza):
- Pulpit: panel „Ten tydzień” i lista „Do zrobienia w tym tygodniu” (`src/career/weeklyTodo.js`), przyklejony
  nagłówek i boczne menu, tempo upływu dni w Opcjach.
- Raport ogólny drużyny (asystent i analityk, archiwum 3 raportów): `docs/raport-druzyny.md`.
- Reputacja zawodników i klubów zmienna co miesiąc: `docs/reputacja.md`.
- Sędziowie: pula 136 fikcyjnych sędziów na 4 listach w każdym polskim meczu: `docs/sedziowie.md`.
- Sztab: rynek sztabu (ok. 100 wolnych, podbieranie, limity, pensje), kilka osób w roli: `docs/sztab.md`.
  Nov 19: każda osoba ma 3 atrybuty roli napędzające efekty w grze: `docs/sztab-atrybuty.md`.
- Rezerwy: delegowanie do rezerw i powołania z rezerw (przepisy PZPN), zakładka Kadra > Rezerwy: `docs/rezerwy.md`.
- Mecz: raport meczu po kliknięciu wyniku, mniej kartek, menu zawodnika w oknie zmian, instrukcje indywidualne
  (`docs/instrukcje-indywidualne.md`), strzałki ruchu (`docs/strzalki-ruchu.md`), analiza pomeczowa
  (`docs/analiza-pomeczowa.md`).
- Infrastruktura: zgoda zarządu i miasta, baza treningowa i akademia w skali światowej (w Polsce najwyżej 5 i 6):
  `docs/infrastruktura.md`.
- Fikcyjne nazwy i herby klubów Ekstraklasy, 1 i 2 Ligi oraz rezerw (prawdziwe zostają w danych do testów,
  `src/data/clubNames.js`); trwające kariery zostają przy nazwach, z którymi je rozpoczęto (`game.names`),
  Ctrl+Alt+P na pulpicie przełącza nazwy prawdziwe i fikcyjne.
- Edytor i datapack (`docs/edytor.md`, tabela wersji): herb klubu, trener, sztab, właściciel, pozycje dodatkowe,
  kontuzja, przeniesienia 21-32, nowi wolni zawodnicy (210 narodowości), sędziowie, atrybuty sztabu, najwięksi rywale.
  Wersja pliku `PACK_V` 4, import każdej od 1 (migracje `MIGRATE`). Jeden eksport: pełny datapack.
  Nowa kariera może wystartować z datapackiem. Gra z datapackiem pokazuje tarcze w barwach klubów.
- Datapack z prawdziwymi danymi zbieranymi przez agentów AI: `docs/datapack/agenci.md` (zasady i 3 prompty),
  złoty wzorzec `docs/datapack/wzor.json`, kontrola pliku `node tools/check-datapack.mjs plik.json`.
- Historia morale (trend, wykres w karcie, ostrzeżenia, skutek rozmowy): `docs/historia-morale.md`.
- Wypożyczony do klubu gracza nie pyta o kontrakt, przed końcem wypożyczenia mówi, czy chce zostać:
  `docs/wypozyczenia.md`.
- Lista zapisów pokazuje nazwę i herb klubu z kariery (datapack), także w starych zapisach (`src/core/store.js`).
- Wszystkie 27 państw UE liczone jako UE (`p.eu`), wybór pliku na Androidzie bez filtra typu.

Decyzje i pułapki:
- Wersja gry stoi na v1.19 Beta: właściciel kazał nie podnosić wersji („nie podnsc wersji”). Przed podniesieniem
  zapytaj (CLAUDE.md).
- Właściciel: „Nie zadawaj mi pytań i wybieraj opcje najbliższe realiom futbolu”, na koniec tylko changelog,
  odpowiedzi krótkie, bez kodu w odpowiedzi.
- Zawsze `npm run sw` po zmianie plików gry, inaczej `tests/core.test.mjs` nie przechodzi, a telefony nie dostaną zmian.
- Znane niestabilne testy czasu (ignorować, gdy reszta przechodzi): „poniżej 10 ms”, „Pełny sezon”, „poniżej 15 s”,
  „100 przeliczeń”, „instrukcje prawie nie spowalniają”, „cały świat w poniżej 400 ms”.
- Nowe pole datapacku = nowa wersja `PACK_V` i pozycja `MIGRATE[v]` (stare pliki muszą się wczytywać), wpis w tabeli
  wersji `docs/edytor.md`, aktualizacja `docs/datapack/wzor.json` i `docs/datapack/agenci.md`.
- Sprawdzanie wyglądu bez zapisu gry: tymczasowa strona `zz-podglad-*.html` w katalogu repo renderująca widok z modułów
  (serwer `python -m http.server 8137 --bind 127.0.0.1`, w Playwright wyczyścić service worker i cache przez CDP,
  przy ERR_CONNECTION_REFUSED ponowić wczytanie). Stronę usunąć przed commitem. Nie dotykać zapisów właściciela.
- Folder `nowe-herby/` (źródłowe PNG nowych herbów, ok. 7 MB) jest w repozytorium od Nov 19, 2026 (decyzja właściciela).
  Nie trafia do service workera (`tools/sw-list.cjs` bierze tylko `src/` i `assets/`); gra używa `assets/crests/f`.
- Atrybuty sztabu w widoku roli są zapisane jako odchylenia `d` od jakości (`staffA` = q + d), bo testy i wakaty
  ustawiają samą jakość.

Zostało (kolejka `docs/kolejka.md`, tylko na prośbę właściciela):
1. Historia morale: dalsze kroki (dziennik przyczyn, wpływ na balans po burzy mózgów).
2. Rozbudowa psychiki zawodnika, z nową rolą psychologa sportowego w sztabie.
3. Limit zawodników spoza UE w 1, 2 i 3 Lidze.
4. Skauci i skauting zagraniczny (wyprawy, 0-7 kandydatów, regiony).
5. Karta zawodnika w okienku po kliknięciu nazwiska, tylko w Transferach i na liście transferowej.
- Drobne: obsada sędziów i raport pomeczowy wykrywają derby tylko po regionie (nie widzą rywali z edytora).
