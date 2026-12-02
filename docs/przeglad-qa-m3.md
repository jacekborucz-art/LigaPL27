# Przegląd kontroli jakości, krok M3 (Dec 2, 2026)

Agent: QA (Opus, high), diff `a646256..wip-m3` (HEAD `a98c133`), tylko odczyt, eksperymenty poza repozytorium.

Werdykt: bezpieczne do scalenia (gra bez zmian bit w bit, scenariusze M1 i M2 bajt w bajt, deterministyczne, bez NaN
w 6600 skrajnych przebiegach, wyniki płynne po POD, WIZ, UST, DEC, RUC, TEC, SZY 1-20). Poprawki przed scaleniem.

## Ustalenia

- S1 ŚREDNIE: rekord faulu w 2 na 2 (`play2v2.js` ok. 411) ma 11 pól, a w M2 ok. 25 (brak m.in. rodzaju, wślizgu,
  prędkości, czy obrońca mógł grać piłką, pozycji, sytuacji bramkowej, korzyści). Poprawka: wspólny konstruktor
  rekordu z M2 plus asekuracja, test kompletności.
- S2 ŚREDNIE: 7 z 23 mutacji przeżyło: przecinanie piłki na każdej wysokości, UST bez wpływu na odczyt toru,
  wzrok bez wpływu na ocenę podania (dwa warianty), „ostatni” zamiast „pierwszy” na drodze piłki, RUC bez wpływu
  na szukanie miejsca, okrojony rekord faulu. Poprawka: testy z jednym atrybutem na raz i sytuacje kontrolowane.
- NISKIE: tolerancja testu fizyki piłki 0,02 na 0,03 m (zapisywać niezaokrąglone prędkości i wrócić do 0,02);
  test jeden-dwa sprawdza tylko definicję; trącenie piłki liczone jako przechwyt (268 z 665); teksty zdarzeń z id
  zamiast etykiet; scenariusz „podaj i biegnij” z własną definicją jeden-dwa; komentarze „co 25 %” i o wspólnym
  błędzie oceny niezgodne z kodem (losowanie bez skutku zużywa generator); kilka liczb poza ACT; `loftForRange` po
  cichu daje prędkość maksymalną dla celu poza zasięgiem; podgląd odrzuca klatki piłki dłuższe niż 4 liczby.
- Do decyzji architekta (zasada 9): `coverPace` (asekuracja osłabia przewagę szybkości rywala) oraz `reflexR`
  i `recvStay` (obejście zawyżonego czasu dotarcia z M1 na bardzo krótkim dystansie).

## Decyzje architekta (Dec 2, 2026)

- `coverPace` zostaje: to mechanizm piłkarski (asekurujący zabiera napastnikowi miejsce na wyprzedzenie), nie korekta
  wyniku; działa tylko przy realnej asekuracji.
- `reflexR` i `recvStay` zostają tymczasowo z opisem; przyczyna (czas dotarcia do koła 0,3 m na bardzo krótkim
  dystansie w M1) do poprawy w kroku B, wtedy usunąć obejście.
