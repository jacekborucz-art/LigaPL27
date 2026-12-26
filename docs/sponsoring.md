# Sponsoring: dwa tryby, rozmowy z firmami, miejsca na stroju i stadionie

Stan: Dec 26, 2026, przed zatwierdzeniem przez właściciela. Kod: `src/career/sponsorTalks.js` (rozmowy, bandy, stałe `SPONSOR`),
`src/career/sponsors.js` (umowy, zdarzenia, księgowanie, system dnia `sponsors`), `src/ui/sponsorsView.js` (Klub, Sponsorzy).
Kalibracja: `node tools/sponsorzy-kalibracja.mjs`. Testy: `tests/sponsorTalks.test.mjs`, `tests/sponsors.test.mjs`.
Pula sponsorów, rodzaje umów, awans, spadek i premie: `docs/finanse.md`, rozdz. Sponsorzy. Wszystkie liczby niżej to [SZAC],
chyba że podano pomiar.

## 1. Co było wcześniej

| Element | Stan przed zmianą |
|---|---|
| Umowy, miesięczne wpływy, premie za wyniki, klauzule awansu i spadku, kłopoty sponsora | działały i wpływały na saldo |
| Wybór gracza | jedna firma, trzy gotowe warianty, bez rozmów o kwocie; po 14 dniach zarząd brał stałą kwotę |
| Kluby AI | podpisywały wariant według celu sezonu |
| Rozbudowa stadionu | bez wpływu na sponsorów: próg 15 tys. miejsc czytał pojemność z danych klubu, nie z gry |
| Branża firmy, siła sponsorów 1-5 w danych klubu (`sponsor`) | tylko tekst |
| „Połowa ofert od dotychczasowego sponsora” | przy wygaśnięciu nie działała (umowa znikała przed losowaniem firmy), teraz działa |
| Strefy na stroju i bandy | tylko w podglądach 3D |

## 2. Tryby

`game.sponsors.prefs = { mode, prio }`. Brak pola: tryb ręczny (jak dotąd). Ustawienie należy do trenera, więc przechodzi z nim do
nowego klubu. Zmiana trybu nie rusza podpisanych umów.

**Ręczny (Sam negocjuję).** O miejsce starają się 3 firmy. Gracz ustawia warunki (rodzaj umowy, długość, gwarancja frekwencji),
prosi firmy o +3, +6 albo +10 % i podpisuje z jedną. Może też kliknąć „Zleć dyrektorowi”: rodzaj, lata i gwarancja zostają z ustawień gracza, a dyrektor wybiera firmę i kwotę. Termin 14 dni, potem dyrektor
podpisuje najlepszą ofertę ze stałą kwotą, więc bierny gracz nie traci wobec klubów AI. Przyciski w Poczcie wybierają rodzaj
umowy, a szczegóły dogaduje dyrektor.

**Automatyczny (Dyrektor podpisuje).** Umowa powstaje w dniu oferty, gracz dostaje wiadomość. Otwarte rozmowy po przełączeniu dyrektor
zamyka następnego dnia. Priorytety:

| Priorytet | Rodzaj umowy | Długość | Gwarancja frekwencji |
|---|---|---|---|
| Według celu sezonu | jak kluby AI: cel do 3. miejsca premie, od 15. długa, reszta kwota | według rodzaju | jak w danym rodzaju |
| Najwyższa kwota | stała kwota | ulubiona długość firmy | tylko gdy zeszły sezon był pełniejszy od planu i nie ma budowy ani wniosku na stadionie |
| Premie za wyniki | z premiami | 2 lata (w zakresie miejsca) | nie |
| Długa i bezpieczna | długoterminowa | 5 lat (w zakresie miejsca) | nie |

Kluby AI: tryb automatyczny, priorytet według celu sezonu, te same funkcje i liczby co u gracza.

## 3. Rozmowy

```text
wartość miejsca V   = udział x plan.sponsor x A (x stawka stadionu dla nazwy i band)
limit firmy         = V x K x (1 + los od -0,08 do +0,08)            ukryty, K = 1,03 (3 firmy) albo 1,128 (1 firma)
pierwsza kwota      = limit x (1 - los od 0,05 do 0,15)
liczba rozmów       = los od 2 do 4, ulubiona długość = los z zakresu miejsca
żądanie <= limit                     zgoda na całość
żądanie do 1,5 % ponad limit         kontra: połowa drogi do limitu
żądanie wyższe                       firma odchodzi
kwota roczna        = kwota z rozmów x podstawa rodzaju (1 / 0,75 / 0,9) x długość x gwarancja
długość             = 1 - 0,08 x |lata - ulubione| / (zakres miejsca)
```

A (atrakcyjność 0,75-1,40) bez zmian. Partner dodatkowy: jedna firma, kwota bez rozmów. Los pochodzi z ziarna gry, klubu i numeru
oferty, więc wczytanie zapisu nie zmienia limitów. Gdy odejdą wszystkie firmy, miejsce nie zarabia, a nowe rozmowy ruszają po 30-45 dniach.

Dyrektor nie zna limitu. Szacuje go z błędem zależnym od atrybutu Negocjacje (`SPONSOR.EST`: połowa szerokości 15 / 8 / 3 % przy
atrybucie 1 / 10 / 20) i żąda największego kroku poniżej szacunku. Ostatniej firmy nie ryzykuje. Wakat: atrybut 5.

Pomiar (`tools/sponsorzy-kalibracja.mjs`, 20 000 prób), część wartości miejsca przy stałej kwocie:

| Kto | Średnio |
|---|---|
| dyrektor, Negocjacje 1 / 10 / 20 | 0,990 / 1,013 / 1,045 |
| gracz bierze od razu najwyższą pierwszą ofertę | 0,972 |
| gracz prosi każdą firmę o +3 % do pierwszej kontry | 1,033 (0,3 % prób bez umowy) |
| gracz zawsze żąda +10 % | 0 (firmy odchodzą) |
| najwyższy limit z trzech firm | 1,071 |
| prawdziwe kluby na starcie gry, razem | 0,999 |

## 4. Gwarancja frekwencji

Klub obiecuje średnią widownię w meczach ligowych u siebie: 95 % średniej z planu klubu w dniu podpisu, bez utrudnień budowy. Firma
płaci 4 % więcej. Po ostatniej kolejce ligi klub poniżej progu oddaje 15 % rocznej kwoty (koszt `sponsorFine`, „Kary umowne sponsorów”).
Umowa podpisana od 1 stycznia liczy się od nowego sezonu. Po awansie albo spadku próg zmienia się jak frekwencja w planie (`FIN.K_ATT`).

Pomiar na 3 ziarnach po 3 sezony: poniżej 95 % planu kończy 29 % sezonów w Ekstraklasie, 33 % w 1 Lidze, 27 % w 2 Lidze i 18 % w III lidze.
Kara 15 % x 29 % to ok. 4,4 % wobec 4 % dopłaty, więc średnio wychodzi na zero. Zysk ma klub, który wie, że trybuny będą pełne; strata
grozi przy budowie na stadionie (-10 do -25 % pojemności), serii porażek i meczach bez publiczności.

Dyrektor (gracza i klubów AI) daje gwarancję tylko przy stałej kwocie, gdy zapełnienie zakończonego sezonu było co najmniej równe planowi
i nic nie zamyka miejsc: budowa albo wniosek na stadionie blokują, zmiana elementu wyglądu (`kind: 'look'`) nie. Pułapka: 1 lipca system
`sponsors` (51) działa przed `infra` (55), który dopiero wtedy zapisuje `I.fill`, więc tego dnia `lastFill` czyta licznik `fillSum / fillN`.
Klub AI składa wnioski na stadion 1 lipca już po podpisie, więc budowa może obniżyć frekwencję pod gwarancję.

## 5. Miejsca i stadion

| Miejsce | Część puli | Gdzie |
|---|---|---|
| Sponsor główny | 40 % | pierś |
| Rękaw i plecy | 15 % | lewy rękaw, plecy (jedna umowa) |
| Dostawca strojów | 10 % | producent |
| Nazwa stadionu | 10 % (stadion miejski 5 %) | od 15 000 miejsc |
| Bandy przy boisku | 15 % | wydzielone z pakietu partnerów |
| Pakiet partnerów | 10 % i niesprzedana część nazwy | kark, spodenki, getry |

Sześć stref stroju i ich przypisanie do umów pochodzi z `tools/stroje/kitdata.js` (`ZONES`). Suma umów na start gry dalej równa się
`plan.sponsor`.

**Bandy.** Jedno miejsce to pakiet 6 reklam po 6 m. Liczba miejsc wynika z geometrii band w `tools/stadion`:

| Poziom stadionu | 1-2 | 3-4 | 5-6 | 7-8 | 9-10 |
|---|---|---|---|---|---|
| Miejsca | 3 | 7 | 9 | 13 | 19 |
| Układ | jedna strona | także za bramkami | dookoła | drugi rząd za bramkami | drugi rząd dookoła |

1 lipca każdy reklamodawca zostaje z szansą 70 % i powstaje nowy cennik. Od sierpnia do maja każde wolne miejsce sprzedaje się z szansą
15 % miesięcznie x (miejsca na start gry / miejsca teraz). Bez inwestycji zapełnienie wynosi średnio 83 %, a przychód równa się udziałowi
w puli. Po większej inwestycji miejsc jest więcej i są droższe, ale wolniej się zapełniają. W pierwszym sezonie bandy stoją na średnim
zapełnieniu, żeby nie zawyżać przychodu.

**Stawka stadionu** (nazwa i bandy) = M(L) / M(L0) x (frekwencja z danych + popyt z nowych trybun) / frekwencja z danych. To liczby, które
liczą też bilety (`docs/infrastruktura.md` rozdz. 4). Bez inwestycji 1. Pomiar przychodu z band: stadion 4 na 5 x1,38 (zapełnienie 79 %),
6 na 7 x1,54 (77 %), 7 na 8 x1,17 (83 %, bez nowych miejsc). Rozbudowa ponad 15 000 miejsc dodaje nazwę stadionu jako nowe miejsce od 1 lipca.
Podpisana nazwa stadionu zachowuje kwotę do końca umowy.

## 6. Wpływ na finanse

Trzy ziarna po trzy sezony, wszystkie kluby, wpływy od sponsorów minus kary wobec planu, przed i po zmianie:

| Sezon | Ekstraklasa | 1 Liga | 2 Liga | III liga |
|---|---|---|---|---|
| 2026/27 | 1,043 / 1,043 | 1,018 / 1,018 | 1,019 / 1,019 | 1,020 / 1,020 |
| 2027/28 | 1,106 / 1,079 | 0,997 / 1,002 | 1,005 / 1,009 | 1,011 / 1,003 |
| 2028/29 | 1,132 / 1,103 | 1,031 / 1,061 | 1,025 / 1,043 | 1,012 / 1,014 |

Różnice do 3 punktów procentowych w obie strony. Przebiegi od drugiego sezonu mają inne wyniki sportowe, więc część różnicy to los.
Średnie saldo klubu Ekstraklasy: 71,2 przed i 68,9 mln zł po trzech sezonach.
Gwarancję frekwencji miało 18 % umów ze stałą kwotą w sezonie 2027/28 i 31 % w 2028/29. Karę zapłaciły kluby przy ok. 1/4 i 1/5 tych umów.

## 7. Zapis, wyłącznik, stare zapisy

- `game.sponsors.v` z 1 na 2, przejście w `ensureSponsors` (`migrateV2`). `SAVE_VERSION` w `store.js` zostaje 1: `parseImport` odrzuca
  inne wersje, więc podbicie zablokowałoby pliki graczy. Tak samo robi infrastruktura (`game.infra.v`).
- Przejście dzieli obecny pakiet partnerów na pakiet i bandy (suma umów bez zmian) i dodaje firmy do otwartych ofert o tej samej wartości.
- Nowe pola: umowa `expo { min, fine }`, `spots`, `rate`, `fixed` (bandy); oferta `bids`, `terms` zamiast `variants`; `prefs` tylko po zmianie ustawień.
- `SPONSOR.on = false`: dawne oferty bez rozmów, bez band, trybów i wpływu stadionu. Sprawdzone: wychodzą dawne skróty `tests/bitGolden.test.mjs`.
  Działa też na zapisie po przejściu (bandy wygasają w lipcu, pakiet partnerów wraca do 25 %).

## 8. Decyzje i pułapki

- Rozmowy prowadzi atrybut Negocjacje dyrektora, bo gra nie ma osobnego dyrektora marketingu. Wcześniej ten atrybut nic nie dawał graczowi.
- Próg odejścia firmy 1,5 %: przy 3 % bezpieczne powtarzanie +3 % dawało graczowi 4-5 % więcej niż dyrektorowi i nie było ryzyka.
- Limity firm są w zapisie gry (`bids[].max`), widok ich nie pokazuje.
- Hojny sponsor IV ligi (`sponsor5.js`) mnoży pulę, ale umowy podpisane wcześniej zachowują kwoty; działa na nowe umowy, pakiet partnerów
  i bandy. Umowa podpisana w jego czasie zostaje po jego odejściu. Tak było przed zmianą, do osobnej decyzji.
- Pakiet partnerów po spadku liczy się z niższej puli i dodatkowo traci 30 % (dawne zachowanie). Bandy dostają tylko nowy cennik.
- Loga umów na strojach i bandach 3D nie są podłączone do gry.
