# Wywiady od gazet poza konferencjami

Stan na Dec 16, 2026. Kod: `src/career/mediaInterview.js`, rejestracja w `src/season/dailySystems.js`, testy `tests/mediaInterview.test.mjs`.

## Co widzi gracz
- W Poczcie (kategoria Media) pojawia się zaproszenie od losowej redakcji (dziennik, portal, tabloid itd.).
- Pytanie jest jednego z pięciu typów: pochwała, podnoszące na duchu, krytyka, złośliwe, potępiające.
- Do wyboru pięć stylów odpowiedzi: spokojnie, skromnie, stanowczo, dyplomatycznie, ostro, oraz „Nie odpowiadaj”.
- Odpowiedź jest dobrowolna. Zaproszenie nie blokuje dni (`optional: true`).
- Po odpowiedzi w Poczcie pojawia się krótki cytat z wywiadu.

## Kiedy pojawia się zaproszenie
- Zwykle co 30 do 60 dni, pierwsze po 14 do 30 dniach od startu kariery.
- Dodatkowo przed ważnym meczem w ciągu 3 dni: mecz europejski albo ostatnie 3 kolejki ligi.
- Co najmniej 30 dni między dowolnymi dwoma zaproszeniami, także przed ważnym meczem.
- Liczba w sezonie: [SZAC] ok. 8 do 10 (zwykłe i przed ważnymi meczami).
- Źródło: decyzja właściciela (Dec 16, 2026) i raporty znawcy futbolu i eksperta PR (Sonnet, medium).

## Skutki (zakres [SZAC])
| Styl | Zarząd | Kibice | Media | Morale kadry |
|---|---|---|---|---|
| Spokojnie | +1 | 0 | +0,5 | +0,1 |
| Skromnie | +1 | +1 | +0,5 | +0,3 |
| Stanowczo | -1 | +2 | 0 | +0,1 |
| Dyplomatycznie | 0 | -1 | 0 | 0 |
| Ostro | -2 | +2 | -2 | -0,3 |
| Nie odpowiadaj (po 7 dniach) | 0 | 0 | -0,5 | 0 |

Ograniczenia na jedną odpowiedź: zarząd ±2, kibice ±3, media ±3, morale ±0,5. Morale kadry idzie tą samą drogą co morale po konferencji (`pressMoraleDelta`, zależnie od charakteru zawodnika).

## Zapis
- `game.mediaInv` = `{ next, last, imp }`: następne zwykłe zaproszenie, ostatnie zaproszenie, id ważnych meczów już obsłużonych.
- Wiadomość ma `refs.kind = 'mediaInterview'` i obsługę w `registerDecision`.
- Po 7 dniach bez odpowiedzi system sam wybiera „Nie odpowiadaj” i oznacza wiadomość jako rozstrzygniętą.

## Znane ograniczenia
- Ważny mecz ustala się tylko z terminarza (europejskie i ostatnie 3 kolejki). Derby nie są rozpoznawane.
- Treść pytań i odpowiedzi jest krótka (4 pytania na typ, 2 odpowiedzi na styl). Rozszerzenie: osobna runda treści.
