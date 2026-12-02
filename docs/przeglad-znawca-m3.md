# Przegląd znawcy futbolu i trenera, krok M3 (2 na 2), Dec 2, 2026

Agent: znawca futbolu i trener ekspert (Sonnet, medium), tylko odczyt. Liczby [SZAC].

## Najważniejsze

- Szum: 1000 akcji to ok. ±1,5 p.p. dla krótkich podań i ±3-4 p.p. dla długich; kalibrować na co najmniej 3000 akcji.
- Realne wartości: krótkie podania Ekstraklasa 86-91 %, III liga 80-86 % (pod presją ok. 5 p.p. mniej); długie
  Ekstraklasa 52-62 %, III liga 42-52 %; przechwyty 10-16 % podań (w normie); złe przyjęcia 5-9 % (III liga 9-14 %),
  długie górą 12-18 %; koniec akcji 2 na 2 bez bramkarza: strzał 25-33 %, strata 40-50 %, faul 6-9 %, aut 4-7 %.
- Za słabe: wpływ POD i WIZ (ok. 6 p.p. między 8 a 18, cel ok. 10 p.p.); wpływ UST na czytanie podań (3 p.p.);
  RUC przy kryciu strefą (brak wpływu).
- Za mocne: SZY na strzał (+15 p.p., cel +5-8); UST 18 obniża strzał o 15 p.p. (na granicy).
- Niejasna definicja „jeden-dwa” (tabela ok. 12 % podań, programista 2-3 %): ustalić jedną (udane podanie zwrotne
  do podającego w ciągu 3 s, liczone na podanie).
- Krycie strefą: partner wolny 75-79 % czasu to za dużo (cel 55-70 %), asekurujący za słabo zamyka linię podania.
  Krycie człowieka: celność krótkich 73 % za niska (cel 76-82 %).
- Faul 12,5 % akcji i aut 9,4 % za dużo (cele 6-9 % i 4-7 %).
- Brakuje (później): podanie zwrotne jako osobny wybór, zasłonięcie linii podania ciałem, gra tyłem do bramki,
  przyjęcie kierunkowe, opóźnianie zamiast doskoku, spalony, krycie po linii podania.

## Cele kalibracji [SZAC]

Strzał, przechwyt, odbiór w % akcji; krótkie, długie, złe przyjęcia i jeden-dwa w %.

| Zestaw | Strzał | Przechwyt | Odbiór | Krótkie | Długie | Złe przyjęcia | Jeden-dwa % podań |
|---|---|---|---|---|---|---|---|
| Wszyscy 10 | 24-30 | 9-13 | 32-40 | 79-85 | 48-57 | 8-12 | 5-9 |
| Wszyscy 12 (Ekstraklasa) | 27-33 | 9-13 | 32-40 | 83-88 | 52-62 | 6-10 | 6-10 |
| Dobry podający (POD/WIZ 18) | 30-36 | 8-11 | 33-40 | 86-91 | 62-72 | 6-9 | 8-14 |
| Słaby podający (POD/WIZ 8) | 22-28 | 11-15 | 33-40 | 74-80 | 46-54 | 8-12 | 3-6 |
| Dobry obrońca (UST/DEC 18) | 20-26 | 13-17 | 40-47 | 77-81 | 50-56 | 9-12 | 4-7 |
| Słaba technika (TEC 5) | 22-27 | 9-12 | 40-46 | 77-82 | 47-54 | 12-17 | 3-6 |
| Strefa (RUC 10, asekuracja) | 25-31 | 10-14 | 33-41 | 80-85 | 50-58 | 8-12 | 5-9 |
| Człowiek (RUC 10, bez asekuracji) | 30-36 | 6-10 | 36-44 | 76-82 | 50-58 | 8-12 | 5-9 |

Dodatkowo: „wolny” w strefie 55-70 %, w kryciu człowieka 25-40 %; RUC 16 kontra 6: +8-10 p.p. w obu.

## Zalecenia

- MUST (M3): faul 6-9 % i aut 4-7 % akcji; mocniejsze POD/WIZ; słabszy wpływ SZY na strzał; jedna definicja
  jeden-dwa w tabeli i teście; serie co najmniej 3000 akcji.
- SHOULD (M3): RUC działa przy kryciu strefą; mocniejsze UST/DEC w przechwytach; złe przyjęcia długich górą 12-18 %.
- LATER: M4/M5 bramkarz i strzał; B zasłonięcie linii ciałem, opóźnianie, podanie zwrotne jako wybór; C gra tyłem
  do bramki, przyjęcie kierunkowe; D spalony, krycie po linii podania.
