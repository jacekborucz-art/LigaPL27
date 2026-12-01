# Przegląd kroku A.1 (cień ataku pozycyjnego), Dec 1, 2026

Gałąź `wip-a1` (commity `34ef9cd`, `377a587`, `c691d72`, `704a2b8`) wobec `silnik-2d` (`0c9f6cd`).

## Kontrola jakości (Opus, high): bezpieczne do scalenia do `silnik-2d`

- Obecna gra bez zmian: w `core.js` tylko dwie zaplanowane wstawki i zatwierdzona poprawka komentarza;
  `node tools/wzorzec-lokalny.mjs` = „obecna gra bez zmian”.
- Cień bez skutków ubocznych także przy włączonym wyłączniku: 40 meczów minuta po minucie (dogrywki, karne, czerwone
  kartki, wszystkie formacje), pełny skrót obiektu meczu: 0 różnic; 11 928 wywołań cienia: stan meczu i losowanie bez zmian.
- Testy mutacyjne: zużycie `M.rng`, losowe ziarno i zmiana stanu zawodnika są wykrywane przez testy.
- `npm test`: 1222/1229; 7 porażek to 4 znane złote testy z chmury (te same co na bazie) i 3 progi czasowe.
- Czas meczu z cieniem 9,5 ms wobec 7,6 ms bez (tylko przy włączonym cieniu).
- Uwagi niskiej wagi (do poprawy przy kolejnym kroku): ziarno cienia liczone na ciąg z `M.rng.state`, tik i strony
  (plan mówił `seed + ':akcje'`; działa deterministycznie, do ujednolicenia w dokumentacji); brak `try/catch` wokół
  wywołania cienia w `core.js` (zmiana w kodzie gry, tylko za zgodą właściciela); nieaktualne opisy „2-6 akcji”
  i „krok 0” w teście, `config.js` i narzędziu; polska nazwa zmiennej `presja`; kilka liczb bez [SZAC] poza `ACT`
  (`chain.js`, `sectors.js`).

## Znawca futbolu (Sonnet, medium)

- Dobrze: długość ciągów (mediana 4-5), udział strzałów, rożnych, strat; odbierają głównie ŚO, DP, OP, BO.
- Źle: serie dryblingów (0,85 na ciąg, realnie 0,2-0,3 [SZAC]); za dużo prostopadłych (20-30 % strzałów, realnie
  10-15 % [SZAC]); wąski krąg strzelców (NAP 56-66 %, BP i ŚP po kilka %, ŚO prawie 0; realnie NAP 33-38 %, BP 15-20 %,
  OP 12-15 %, ŚP 8-10 %, ŚO 6-9 % [SZAC]); główki 2-3 % (realnie 10-15 %); wycofania 0,5 % (realnie 4-6 %); straty
  za blisko bramki rywala; brak bloku strzału jako wyniku.
- Czułość na siłę: lepsza drużyna powinna mieć i więcej strzałów, i trochę lepsze sytuacje; pełna odpowiedź dopiero
  z posiadaniem i odbiorem w kroku B.
- MUST przed A.2: ograniczyć serie dryblingów; rozszerzyć krąg strzelców (cel prostopadłego i dośrodkowania losowany
  wagą roli); decyzja o czułości na siłę.
- SHOULD: dośrodkowania i główki, wbieganie ŚP/OP (krok M), mniej prostopadłych (krok M i C), mniej strzałów 25+ m.
- LATER: zmiana strony, gra na trzeciego, bramkarz rozgrywający, druga piłka, blok strzału (B/C), stałe fragmenty (D).

## Decyzja architekta (rekomendacja dla właściciela)

Krok A.1 scalić do `silnik-2d` jako narzędzie pomiaru (gra bez zmian). Krok A.2 (cień przejmuje atak pozycyjny)
nie teraz: najpierw MUST znawcy i ruch z kroku M, bo wbieganie, bieg za obrońców i główki wynikają z ruchu.
