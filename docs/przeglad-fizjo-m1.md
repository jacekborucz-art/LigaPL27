# Przegląd fizjoterapeuty, krok M1 (zmęczenie chwilowe), Dec 1, 2026

Agent: fizjoterapeuta (Sonnet, medium), tylko odczyt i próby poza repozytorium. Liczby [SZAC] z ogólnej wiedzy.

## Wnioski

- Spadek szczytu prędkości po 10 sprintach (ok. 6 %) jest u górnej granicy realnych 2-5 %: dopuszczalny.
- Powrót sił za szybki, ok. 2 razy: połowa wraca w 14 s (realnie ok. 30 s, pełny powrót 2-3 min) [SZAC].
- WYT działa za słabo i w złym miejscu: dziś zmienia tylko narastanie zmęczenia; realnie wytrzymałość przyspiesza
  głównie powrót między sprintami.
- Podział, żeby nie liczyć zmęczenia dwa razy: zmęczenie chwilowe z ruchu to tylko szybka warstwa prędkości
  i przyspieszenia, nie zapisuje się do kondycji meczowej `x.cond`. Kondycja zostaje w `updateCondition` (wiek, gra
  z bólem, okrzyki, pogoda, granica, tolerancja), a w kroku B jej część „intensywność” (`P.fatMul`, rola, środek pola)
  zastąpi przebiegnięty dystans z wagami (sprint liczy się wielokrotnie bardziej niż trucht).
- Kary prędkości od `condSpeed` i od zmęczenia chwilowego mnożą się (cond 60 i zmęczenie 0,5: ok. -25 %);
  w kroku B oceniać je razem jednym testem.
- Urazy: bez nowego losowania w ruchu; zmęczenie chwilowe jako mnożnik istniejącego ryzyka urazu bez kontaktu,
  tylko przy zdarzeniu ryzykownym (sprint, zwrot w sprincie), np. 1 + 0,8 x max(0, f - 0,5)^2 [SZAC].
- Cele dystansów do kroku B [SZAC]: łącznie 10-12 km (pomocnik 11-13, napastnik i boczni 10-12, środkowy obrońca
  9-10, bramkarz 4-5); sprinty powyżej 7 m/s 20-40 na zawodnika (skrzydłowi 30-50, środkowi obrońcy 15-25),
  dystans sprintu 200-350 m; druga połowa 3-5 % mniej; średnia prędkość 1,6-1,9 m/s. Uwaga: przy SZY 10 sprint to
  7,8 m/s, więc próg „sprintu” trzeba ustalić przy kalibracji B.

## Zalecenia

| Priorytet | Krok | Co |
|---|---|---|
| MUST | M1 | zmęczenie chwilowe tylko jako warstwa prędkości, bez zapisu do `x.cond` w żadną stronę |
| SHOULD | M1 | wolniejszy powrót (połowa po ok. 30 s); WYT przyspiesza powrót |
| SHOULD | M1 | w `tools/ruch-m1.mjs` pomiar dystansu, liczby sprintów i dystansu sprintu |
| MUST | M2 | mnożnik ryzyka urazu od zmęczenia chwilowego tylko przy zdarzeniach, bez nowego losowania |
| MUST | B | intensywność w kondycji z dystansu zamiast `P.fatMul`, roli i środka pola |
| MUST | B | `fatMul` w pressingu wyłączyć albo zamienić na dystans, bez dodawania |
| MUST | B | jeden test łącznej kary prędkości (kondycja i zmęczenie chwilowe); kalibracja dystansów do celów |
| SHOULD | B | niska kondycja przyspiesza narastanie zmęczenia chwilowego (zależność w jedną stronę) |
| LATER | D | mnożnik urazów przy kontakcie i faulach po kalibracji B |
