# Negocjacje kontraktów: specyfikacja

Stan na Nov 10, 2026. Kod: `src/career/personality.js`, `src/career/negotiation.js`, `src/career/negotiationLines.js`. Testy: `tests/negotiation.test.mjs`.

Dokument opisuje podpisanie nowego zawodnika (transfer albo wolny zawodnik) i przedłużenie kontraktu. Wszystkie liczby to wartości balansowe [SZAC] do strojenia w testach wielu sezonów. Jednostki: pensja tygodniowa w zł, premie, prowizje i klauzule w zł.

## 1. Zasady

- **Każdy zawodnik jest inny:** 11 cech charakteru, typ agenta i mindset zależny od sytuacji. Te same liczby w ofercie działają na każdego inaczej.
- **Każda negocjacja jest inna:** ziarno z id zawodnika, klubu, rodzaju rozmów i daty (`rng.fork`), szum na ukrytych wartościach, kwestie dobierane z biblioteki 128 tekstów.
- **Spójność z reputacją:** zgoda na transfer i bazowe żądanie płacowe pochodzą z `willingnessToJoin` (`src/career/reputation.js`), reputacja klubu z `clubReputation`. Negocjacje tego nie powielają.
- **Spójny rynek:** kluby AI negocjują tą samą sesją w trybie uproszczonym (maks. 2 rundy).
- **Lekkość:** jedna negocjacja to kilkanaście liczb i najwyżej 9 rund. Brak pętli po świecie. Relacje zawodnika z klubami są zapisane w samym zawodniku.
- **Zapis gry:** sesja ma `toJSON()` i `NegotiationSession.fromJSON()`, razem ze stanem obu generatorów losowych. Wczytana w połowie rozmów daje dokładnie ten sam dalszy przebieg.

## 2. Charakter zawodnika

### 2.1 Cechy (1-20)

Losowane raz, przy generowaniu zawodnika (`generatePersonality(player, rng)`), i zapisane w `player.traits` oraz `player.agent`. Starsze zapisy bez cech dostają je deterministycznie z id (`personalityOf`).

Wzór: `cecha = clamp(round(10 + bias_osobowości + korelacja + N(0; 2,8)), 1, 20)`.

| Klucz | Cecha | Korelacja z istniejącymi danymi | Na co wpływa w negocjacjach |
|---|---|---|---|
| greed | Chciwość | +0,04 za punkt reputacji powyżej 40 | oczekiwania, minimum, waga pieniędzy i premii za podpis, chęć blefu |
| ambition | Ambicja | +0,8 x (POT - OVR), maks. +4; młodzi +1, 32+ -2 | mindset kariera i zagranica, waga klauzuli, prośba o transfer |
| loyalty | Lojalność | +0,15 na rok wieku powyżej 26 | tańsze przedłużenie, niższe minimum, chęć pozostania |
| ego | Ego | +0,06 za punkt reputacji powyżej 40 | próg i siła obrazy, pierwsze żądanie, oczekiwana rola, koszt sprawdzania blefu, długość blokady |
| patience | Cierpliwość | +0,2 x (PRF - 10) - 0,2 x (TMP - 10) | liczba rund, irytacja drobnymi krokami, krótsza blokada |
| temper | Temperament | +0,6 x (TMP - 10) | obraza, irytacja, cofanie oferty, długość blokady |
| professionalism | Profesjonalizm | +0,7 x (PRF - 10) | waga premii za wyniki |
| homeTies | Przywiązanie do miasta i rodziny | +0,25 na rok powyżej 26 | mindset powrót do domu, agent z rodziny, chęć pozostania |
| risk | Skłonność do ryzyka | -0,3 na rok powyżej 28 | premie za wyniki zamiast pensji, krótsze kontrakty |
| playTime | Potrzeba gry | +1,5 do 24 lat | waga obietnicy roli, mindset chce grać |
| security | Lęk przed niepewnością | +0,6 na rok powyżej 29 | dłuższe kontrakty, coroczna podwyżka, kara za klauzulę spadkową |

**Bias osobowości** (persona z `ekspert_futbol.md` 1.2):

| Osobowość | Przesunięcia średniej |
|---|---|
| Spokojny | cierpliwość +4, temperament -4, ego -2, ryzyko -1, lojalność +1 |
| Ambitny | ambicja +5, ego +3, chciwość +1, lojalność -2, potrzeba gry +2 |
| Wrażliwy | lęk +4, przywiązanie +3, ego -1, cierpliwość -1, ryzyko -2 |
| Lider | lojalność +3, profesjonalizm +3, ego +1, cierpliwość +2, potrzeba gry +1 |
| Narwaniec | temperament +5, cierpliwość -4, ego +2, ryzyko +3, profesjonalizm -2 |

Kolejność losowania cech jest stała, więc dwaj zawodnicy z tym samym ziarnem różnią się tylko o bias i korelacje.

### 2.2 Typ agenta

| Typ | Pierwsze żądanie | Tempo ustępstw | Cierpliwość | Szansa blefu | Oczekiwana prowizja | Wpływ prowizji na zgodę |
|---|---|---|---|---|---|---|
| Twardy rekin | x1,15 | 0,75 | x0,85 | 45 % | 12 % rocznej pensji | 1,2 |
| Rozsądny | x1,07 | 1,0 | x1,0 | 15 % | 7 % | 0,8 |
| Z rodziny | x1,04 | 1,1 | x1,15 | 8 % | 4 % | 0,5 |
| Bez agenta | x1,02 | 1,2 | x1,1 | 3 % | 0 | 0 |

Wagi losowania: rekin `0,6 + 0,08 x max(0, rep - 40) + 0,15 x (chciwość - 10)`, rozsądny 3, z rodziny `0,6 + 0,12 x (przywiązanie - 10) + 0,05 x (lęk - 10)`, bez agenta 2,5 przy reputacji poniżej 30 (0,8 poniżej 40, inaczej 0,1), +1 do 20 lat. Gwiazdy mają więc zwykle rekinów, młodzi i nieznani często nikogo.

Bez agenta mówi sam zawodnik (kwestie w 1. osobie), z agentem mówi agent (o zawodniku w 3. osobie).

### 2.3 Mindset (nastawienie)

Liczony od nowa przy każdej negocjacji (`computeMindset`): wygrywa najwyższy wynik.

| Mindset | Wynik | Idealna długość | Priorytety (mnożniki wag) |
|---|---|---|---|
| Budowanie kariery | wiek do 24: 5, 25-27: 0,5, starsi -6; + 0,4 x (ambicja - 10) + 1,5 x min(4, POT - OVR) | 3 lata | rola x1,5, klauzula x1,3, pieniądze x0,9 |
| Ostatni duży kontrakt | 29-31 lat: 6, 28 i 32: 4, inaczej -6; + 0,5 x (chciwość - 10) + 0,2 x (lęk - 10) | 5 lat | pensja x1,08, premia za podpis x1,5, długość x1,4, pieniądze x1,3, rola x0,7 |
| Chce grać | 0,5 x (potrzeba gry - 10) + (minuty < 35 %: 5; < 55 %: 2; inaczej -3) | 2 lata | rola x2, pensja x0,92, pieniądze x0,75 |
| Chce wrócić do domu | klub z rodzinnego regionu: 4 + 0,6 x (przywiązanie - 10), inaczej -10 | 3 lata | pensja x0,88 (zniżka dla „swojego” klubu) |
| Chce do zagranicznej ligi | 0,5 x (ambicja - 10) + (rep >= 45: 2, inaczej -3) + (wiek <= 28: 1, inaczej -4) + 0,2 x (ryzyko - 10) - 0,3 x (przywiązanie - 10) | 2 lata | klauzula x2 (tylko dla klubów zagranicznych jest dla niego w porządku) |
| Spokojna końcówka kariery | od 33 lat: 5 + (wiek - 33); 31-32: 0; inaczej -10; + 0,3 x (lęk - 10) - 0,3 x (ambicja - 10) | 2 lata | rola x0,5, premia za podpis x1,2, kara za spadek x1,3 |
| Szuka stabilizacji (domyślny) | 1,5 + 0,3 x (lęk - 10) | 3 lata | coroczna podwyżka x1,2 |

Idealna długość: `mindset + 0,1 x (lęk - 10) - 0,08 x (ryzyko - 10)`, od 33 lat maks. 2, od 31 lat maks. 3 (przy ostatnim dużym kontrakcie 4).

## 3. Elementy oferty i ich wagi

| Element | Pole | Zakres | Jak zawodnik go wycenia |
|---|---|---|---|
| Pensja tygodniowa | `wage` | zł | 1:1 (to waluta wyceny) |
| Długość | `years` | 1-5 (w Polsce maks. 5) | kara `0,035 x T x waga_długości x |lata - idealne|` |
| Premia za podpis | `signOn` | zł | rozłożona na tygodnie kontraktu x `signOnPref` |
| Premie za gole, asysty, czyste konto, występ | `bonus.goal/assist/cleanSheet/app` | zł za zdarzenie | oczekiwana liczba zdarzeń w sezonie / 52 x `bonusPref` |
| Coroczna podwyżka | `raise` | 0-20 % | średni wzrost pensji w kontrakcie x `raisePref` |
| Klauzula odstępnego | `clause:{amount, foreignOnly}` | zł | tylko u tych, którzy jej chcą (waga >= 1,2): brak to kara `0,05 x T x waga`, klauzula do 1,5 x wartości w pełni ich satysfakcjonuje |
| Obniżka pensji po spadku | `relegationCut` | 0-50 % | `obniżka x ryzyko spadku klubu x relegPref` |
| Obietnica roli | `role` | kluczowy, podstawowy, rotacja, perspektywiczny, rezerwowy | stopień poniżej oczekiwanej roli: `0,07 x T x waga_roli` (rozmowy z klubem gracza z rolą z kadry: 1 stopień 8 %, 2 stopnie 20 %, rozdz. 18); stopień powyżej: premia `0,015 x T x waga_roli` |
| Prowizja agenta | `agentFee` | zł | od Dec 6, 2026 bez wpływu na wycenę: nastrój agenta (`feeMood`), poniżej 50 % oczekiwanej (rekin 75 %) brak zgody bez prowizji, rozdz. 19 |

Wagi z cech (mnożone przez mindset):

```text
moneyW     = mindset.moneyW  x (1 + 0,03 x (chciwość - 10))                               0,4-2
signOnPref = mindset.signOn  x (0,9 + 0,03 x (chciwość - 10) + 0,02 x (lęk - 10))        0,4-2
bonusPref  = mindset.bonus   x (0,7 + 0,03 x (ryzyko - 10) + 0,02 x (prof. - 10) - 0,02 x (lęk - 10))
raisePref  = mindset.raise   x (0,8 + 0,03 x (lęk - 10))
relegPref  = mindset.releg   x (1 + 0,04 x (lęk - 10))
roleW      = mindset.roleW   x (1 + 0,05 x (potrzeba gry - 10) + 0,02 x (ego - 10))       0,2-3
lenW       = mindset.lenW    x (1 + 0,04 x (lęk - 10))
clauseW    = mindset.clauseW x (1 + 0,04 x (ambicja - 10))
```

**Oczekiwana rola** (`expectedRole`): z OVR względem poziomu klubu L (`>= +1,5` kluczowy, `>= +0,3` podstawowy, `>= -0,8` rotacja, niżej rezerwowy), do 21 lat zamiast rotacji i rezerwowego „perspektywiczny”. Ego >= 15 przy OVR nie niższym od L podnosi oczekiwanie o stopień. Bez L: z różnicy reputacji / 8. Kluby AI liczą tak nadal; rozmowy z klubem gracza od Dec 5, 2026 liczą rolę z prawdziwej kadry i pozycji (rozdz. 18).

### 3.1 Wycena oferty (ekwiwalent pensji, Weq)

```text
a     = 1 + podwyżka x (lata - 1) / 2 x raisePref - obniżka_po_spadku x ryzyko_spadku x relegPref
extra = premia_za_podpis / (lata x 52) x signOnPref + premie_tygodniowo x bonusPref
Weq   = pensja x a + extra - (kara_roli + kara_długości + kara_klauzuli) / moneyW - kara_niedoboru_premii (rozdz. 19)
cash  = pensja x a + extra - kara_roli / moneyW        (tylko to może obrazić)
```

Ryzyko spadku domyślnie 15 % (`ctx.relegationRisk`). Oczekiwane statystyki do premii: występy `34 x udział_roli` (kluczowy 0,85, podstawowy 0,7, rotacja 0,45, perspektywiczny 0,25, rezerwowy 0,15), na mecz: napastnik 0,35 gola i 0,15 asysty, pomocnik 0,12 i 0,15, obrońca 0,04 i 0,06 oraz 0,3 czystego konta, bramkarz 0,3 czystego konta.

Weq jest liniowe względem pensji, więc kontrofertę liczy się jednym dzieleniem, bez szukania.

## 4. Ukryte wartości zawodnika

Liczone raz przy otwarciu rozmów (`openNegotiation`). Gracz ich nie widzi; widzi nastrój, cierpliwość, mindset, typ agenta i orientacyjne żądanie rynku (`session.view()`).

### 4.1 Oczekiwania T

**Podpisanie:**

```text
w = willingnessToJoin({ player:{rep, age, persona, wage, monthsLeft, unhappy}, from, to, tiers, puchary })
T = w.wageDemand x (1 + 0,35 x (0,55 - w.score))     chęć obniża cenę, niechęć podnosi
```

Wolny zawodnik: `from` to wirtualny klub o reputacji zawodnika - 5, `monthsLeft = 0`; pensja bazowa to ostatnia pensja (`player.wage`) albo rynkowa `marketWage(OVR, liga, obcokrajowiec, płacowość) = 9000 x e^(0,45 x (OVR - 10)) x mnożnik_ligi x płacowość_klubu` (mnożnik ligi 1 / 0,66 / 0,38, obcokrajowiec w Ekstraklasie i oferta z zagranicy x1,5, najwyżej 140 000 zł tygodniowo; płacowość z `src/data/finanse_klubow.js`, np. Legia 1,75, Widzew 2,2, Korona 0,95). Kalibracja i źródła: docs/finanse.md.

**Przedłużenie:**

```text
siła_przetargowa = 0,25 x clamp((śr_ocena - 6,7) / 0,6, -1, 1,5)
                 + 0,20 x clamp((rep - rep_klubu + 20) / 20, -1, 1,5)
                 + 0,25 x clamp((udział_minut - 0,5) x 2, -1, 1)
                 + 0,20 gdy do końca kontraktu < 6 miesięcy
                 + 0,25 x clamp((rep_rywala - rep_klubu) / 15 + 0,5, 0, 1,5) przy ofercie z innego klubu
baza = max(obecna_pensja, 0,9 x rynkowa)
T    = baza x (1,05 + 0,3 x siła) x (1 - 0,012 x (lojalność - 10)) x (1 - 0,001 x (zaufanie - 50))
```

**Wspólne mnożniki:** `x (1 + 0,015 x (chciwość - 10)) x mindset.wageMul x (1 + 0,06 x złamane_obietnice) x (1 + 0,002 x uraza) x (1 + N(0; 0,04))`.

**Próg płacowy:** przy przedłużeniu T >= 0,97 x obecna pensja, przy transferze z klubu >= 0,95 x; od 32 lat i w spokojnej końcówce >= 0,8 x. Wolny zawodnik nie ma progu.

### 4.2 Minimum, pierwsze żądanie, cierpliwość, nastrój

```text
minF  = 0,84 + 0,008 x (chciwość - 10) + (chęć < 0,45: +0,05; chęć >= 0,7: -0,03)
        - 0,008 x (lojalność - 10) [przedłużenie] + 0,04 [oferta rywala] + N(0; 0,02)     -> 0,72-0,97
min   = T x minF
rywal: min >= pensja_rywala x clamp(1 + (rep_rywala - rep_klubu) / 80, 0,75, 1,3) x 0,97, a T >= 1,05 x min
anchor (pierwsze żądanie) = T x agent.anchor x (1 + 0,005 x (ego - 10))
rundy = clamp(round(2 + 0,22 x cierpliwość x agent.patienceMul + N(0; 0,5)
              - 0,7 x złamane_obietnice - 1 [rywal] - uraza / 40), 2, 8)        AI: zawsze 2
nastrój_start = clamp(55 + 40 x (chęć - 0,5) + 0,4 x (zaufanie - 50) - 0,4 x uraza
                      - 8 x złamane_obietnice + 3 [agent z rodziny] + N(0; 4), 15, 90)
```

## 5. Przebieg rozmów

### 5.1 Otwarcie

`openNegotiation({ kind, player, club, fromClub, date, rng, mode, ctx })` zwraca sesję albo odmowę:

| Powód | Kiedy | Tekst (przykład) |
|---|---|---|
| `locked` | trwa blokada po fiasku | „Na razie nie chcemy rozmawiać. Wróćmy do tematu po Sep 14, 2026.” |
| `refuseJoin` | `willingnessToJoin` daje twardą odmowę albo odmowę także przy 1,5 x żądanej pensji | „Z całym szacunkiem, to nie jest poziom mojego klienta.” |
| `tooEarly` | przedłużenie, a do końca kontraktu ponad 18 miesięcy | „Kontrakt obowiązuje jeszcze długo. Porozmawiajmy bliżej jego końca.” |
| `refuseRenew` | chęć pozostania < 0,35 (rozdz. 6) | „Dziękuję za wszystko, ale nie przedłużę umowy.” |
| `refused` | `renewRefused` już ustawione | „Decyzja zapadła. Jan nie przedłuży kontraktu.” |

### 5.2 Runda

Gracz składa pełną ofertę (`session.propose(offer)`), a zawodnik:

1. **Ocenia nastrój:**

| Zdarzenie | Zmiana nastroju (0-100) |
|---|---|
| Niska oferta: `cash / T < próg`, `próg = 0,74 + 0,006 x (ego - 10) + 0,004 x (temp. - 10)` | `-120 x obraza`, gdzie `obraza = (próg - cash/T) x max(0,3, osobowość x (0,8 + 0,06 x (ego - 10) + 0,03 x (temp. - 10)))`; osobowość: Narwaniec 1,25, Ambitny 1,15, Wrażliwy 1,1, Lider 0,9, Spokojny 0,75 |
| Cofnięcie oferty (krok < -0,5 % T) | `-(8 + 0,4 x (temp. - 10))` |
| Drobny krok (< 1,2 % T) | `-max(1, 3 + 0,4 x (10 - cierpliwość) + 0,3 x (temp. - 10))` |
| Wyraźne ustępstwo (>= 3 % T) | `+min(8, 120 x krok) x (1 + 0,02 x (10 - ego))` |
| Oferta konkurencji na stole | -1,5 co rundę |

Obraza się sumuje (`offended`) i decyduje potem o blokadzie.

2. **Decyduje** (pierwszy spełniony warunek):

| Warunek | Odpowiedź |
|---|---|
| Było ultimatum: oferta >= ultimatum | akceptacja, inaczej zerwanie |
| Weq >= aktualne żądanie albo oferta nie gorsza od jego ostatniej kontroferty | **akceptacja** (zawodnik dotrzymuje słowa) |
| Tryb AI, 2. runda | zerwanie |
| Nastrój <= 8 | **zerwanie** |
| Obraza w tej rundzie >= 0,3 i ego >= 15 | **zerwanie** („Nie pozwolę się tak traktować”) |
| Ostatnia runda albo nastrój < 22, a Weq >= 0,85 x min | **ultimatum** (konkretna oferta, ostatnia szansa) |
| Ostatnia runda, oferta daleko | **zerwanie** |
| Jedna poprawka (rola, długość, klauzula, prowizja, łagodniejsza klauzula spadkowa) wystarcza, albo brakuje < 5 % i zawodnik ceni premię za podpis | **żądanie zmiany jednego elementu** z konkretną wartością |
| W pozostałych przypadkach | **kontroferta** z konkretnymi liczbami |

3. **Ustępuje** (przed kontrofertą):

```text
żądanie -= (anchor - min) x (agent.concession + premia_po_blefie) / (rundy - 1) x clamp(0,4 + nastrój/80, 0,5, 1,3)
żądanie >= min        (AI: jednorazowo 0,7 rozpiętości)
```

Zły humor spowalnia ustępstwa, dobry przyspiesza. Rekin przy ostatniej rundzie zostaje ok. 25 % rozpiętości nad minimum.

**Kontroferta:** do oferty gracza dokłada poprawki, na których zawodnikowi zależy (rola, idealna długość, klauzula, prowizja agenta, łagodniejsza obniżka po spadku), a brakującą kwotę uzupełnia pensją (zaokrąglenie w górę do 100 zł). Chciwi i nastawieni na ostatni duży kontrakt biorą część różnicy jako premię za podpis (udział `clamp(1,5 x (signOnPref - 1), 0, 0,4)`, zaokrąglenie do 1 000 zł). Przyjęcie kontroferty bez zmian zawsze kończy się podpisem.

### 5.3 Blef agenta

- Raz na negocjacje agent może powiedzieć „Mamy na stole ofertę z innego klubu”. Gdy rywal naprawdę istnieje (`ctx.rival`), mówi to z szansą 60 % (prawda). Bez rywala blefuje z szansą `agent.bluff x (0,6 + 0,04 x (chciwość - 10))`.
- W rundzie, w której pada ta kwestia, agent nie ustępuje.
- `session.callBluff()` (nie zużywa rundy) kosztuje nastrój: `5 + 0,5 x max(0, ego - 10)`, +2 przy rekinie, +4 gdy oferta była prawdziwa (urażony brakiem zaufania).
- Zdemaskowany blef: żądanie spada o 25 % rozpiętości, a agent ustępuje szybciej (+0,3 do tempa).
- Prawdziwa oferta rywala: podnosi minimum już od otwarcia (rozdz. 4.2), skraca cierpliwość o rundę i co rundę obniża nastrój o 1,5.

### 5.4 Kwestie

Biblioteka `src/career/negotiationLines.js`: 128 kwestii w 29 kategoriach (otwarcie, akceptacja, kontroferta, kontroferta z premią, żądania 6 rodzajów, ultimatum, zerwanie, obraza, irytacja, cofnięcie, zadowolenie, blef, zdemaskowany blef, prawdziwa oferta, presja rywala, blokada, za wcześnie, odmowa przedłużenia, odmowa transferu, obietnice, prośba o transfer). Szablony: `{imie} {zawodnik} {klub} {kwota} {premia} {lata} {rola} {klauzula} {prowizja} {data} {rywal}`. Dobór ważony (`rng.weighted`): typ agenta (tylko jego kwestie, waga x2), nastrój (pasujący x3, inny x0,05), cechy (ego, temperament, spokój, chciwość, lojalność, wiek: pasujące x3, inne x0,3). Kwestie mają osobny strumień losowy, więc zmiana tekstów nie zmienia wyników negocjacji.

## 6. Przedłużenie kontraktu

- **Okno:** od 18 miesięcy przed końcem kontraktu. Wcześniej `tooEarly`, po końcu kontraktu tylko podpisanie jako wolny zawodnik.
- **Chęć pozostania:**

```text
w = willingnessToJoin({ from: klub, to: klub, ... })     reputacja zawodnika wobec obecnego klubu
chęć = 0,2 + 0,6 x w.score + 0,025 x (lojalność - 10) + 0,006 x (zaufanie - 50) - 0,12 x złamane_obietnice
       - 0,003 x uraza + 0,01 x (przywiązanie - 10) - 0,25 [mindset zagranica]
       - clamp((rep_rywala - rep_klubu) / 60, 0, 0,35) - 0,3 [niezadowolony] - 0,3 [prośba o transfer] + N(0; 0,04)
```

- **Odmowa przedłużenia:** chęć < 0,35 albo twarda odmowa z `willingnessToJoin` (zawodnik przerósł klub o ponad 30 pkt reputacji). Wynik `refuseRenew` niesie `outcome` z `renewRefused: true`; `applyOutcome` zapisuje pole w zawodniku, a `transferListCandidates` w `src/career/squad.js` dodaje powód „Nie przedłuży kontraktu”.
- **Siła przetargowa i lojalność:** rozdz. 4.1. Lojalny (18) przedłuża o ok. 15 % taniej niż najemnik (3) i ma niższe minimum.
- **Relacja z klubem:** zaufanie (0-100, start 50), uraza z wygaszaniem, liczba złamanych obietnic i historia ostatnich 8 rozmów w `player.relations[clubId]`.

## 7. Fiasko i blokada

Po zerwaniu (`outcome().lock`):

```text
obraza_końcowa = suma_obrazy + max(0, 30 - nastrój) / 100
x        = clamp(1,4 x obraza_końcowa + 0,025 x (ego - 10) + 0,02 x (temp. - 10) - 0,02 x (cierpliwość - 10) + 0,15 [nastrój < 10], 0, 1)
tygodnie = round(2 + 10 x x)                       2-12 tygodni
skrajne  = obraza_końcowa >= 0,5 albo (nastrój <= 3 i ego >= 15)
           -> blokada do późniejszej z dat: 12 tygodni albo koniec okna (podpisanie) / koniec sezonu (przedłużenie)
uraza   += 15 + 60 x obraza_końcowa                wygasa o połowę co 90 dni
```

| Skutek | Podpisanie | Przedłużenie |
|---|---|---|
| Blokada rozmów z tym klubem | tak | tak |
| Zaufanie | `-(5 + 20 x obraza)` | `-(8 + 30 x obraza)` |
| Morale | bez zmian | -3 (przy obrazie > 0,2: -4) |
| Prośba o transfer | nie | szansa `clamp(0,1 + 0,8 x obraza + 0,03 x (ambicja - 10) - 0,03 x (lojalność - 10) + 0,15 [nastrój < 15], 0, 0,9)`; ustawia `transferRequest`, `unhappy` i `renewRefused` |

Próba otwarcia rozmów przed końcem blokady zwraca `locked` z datą („do Sep 14, 2026”). Od dnia `lockUntil` można rozmawiać, ale uraza obniża startowy nastrój, skraca cierpliwość i podnosi oczekiwania.

Po udanych rozmowach: przedłużenie +3 morale i +5 zaufania, podpisanie +2 morale. Obraza w trakcie rozmów zostaje w pamięci także po podpisie (uraza `+min(20, 30 x obraza)`).

## 8. Obietnice

- Rola z oferty trafia do kontraktu: `contract.promise = { role, since, strikes, kept, broken }`.
- Co miesiąc `applyPromiseCheck(player, clubId, date, minutesShare)` porównuje udział w minutach (z meczów, w których zawodnik był dostępny) z progiem roli: kluczowy 70 %, podstawowy 55 %, rotacja 30 %, perspektywiczny 15 %, rezerwowy 5 %. Pierwszy miesiąc bez rozliczenia.
- Miesiąc powyżej progu: ostrzeżenie zdjęte (strikes - 1), zaufanie +1, co 6 takich miesięcy wiadomość „Klub dotrzymuje słowa”.
- Miesiąc poniżej 75 % progu: ostrzeżenie (strike), morale -0,5, wiadomość („Trenerze, obiecał pan mi rolę...”).
- Trzecie ostrzeżenie: **obietnica złamana**. Zaufanie -20, morale -3, `brokenPromises + 1`, a przy ambicji albo potrzebie gry >= 14 zawodnik jest niezadowolony (`unhappy`).
- Skutki w kolejnych negocjacjach z tym klubem: oczekiwania x(1 + 0,06 na obietnicę), nastrój -8, rundy -0,7, chęć pozostania -0,12 na obietnicę, a niższe zaufanie dokłada swoje.

## 9. Kluby AI

`aiNegotiate({ kind, player, club, fromClub, date, rng, budget })` używa tej samej sesji w trybie `ai`:

1. Otwarcie jak u gracza (te same odmowy i blokady, ta sama `willingnessToJoin`).
2. Oferta rynkowa: 97 % orientacyjnego żądania (nie więcej niż budżet), długość wg wieku (do 23: 4 lata, do 29: 3, do 32: 2, potem 1), oczekiwana rola, premia za gola wg pozycji, prowizja wg typu agenta (rekin 12 %, rozsądny 7 %, rodzinny 4 %, od Dec 6, 2026). Klub AI z atrybutem Negocjacje (zakupy, oferty za zawodników gracza): 0,949-0,979 zamiast 97 % (rozdz. 15).
3. Zawodnik odpowiada akceptacją albo kontrofertą (bez blefu, żądań i ultimatum). Ustępstwo jednorazowe 0,7 rozpiętości.
4. Klub przyjmuje kontrofertę, jeśli mieści się w budżecie pensji i premii; inaczej podnosi pensję o 10 % (z atrybutem: 7,5-12,3 %, rozdz. 15), zawsze w progach zarządu. Druga runda jest ostateczna.

Wynik: `{ result: 'signed'|'failed'|'refused', rounds <= 2, contract, outcome }`. Fiasko AI też blokuje rozmowy z tym klubem, więc rynek jest spójny.

Przy zakupie (`aiBuy`, oferta klubu AI za zawodnika gracza) `signed` oznacza propozycję dla zawodnika, nie podpis: zawodnik namyśla się 2-5 dni jak przy propozycji gracza (rozdz. 14). Przy „chce zmian” klub AI robi to samo co w drugiej rundzie: pensja +10 % w budżecie z rozmów albo rezygnacja.

## 10. Dane i integracja

| Pole zawodnika | Zapisuje | Czyta |
|---|---|---|
| `traits`, `agent` | `generatePersonality` (przy generowaniu) | negocjacje, obietnice |
| `relations[clubId]` `{trust, grudge, grudgeDate, brokenPromises, lockUntil, lockReason, history[]}` | `applyOutcome`, `applyPromiseCheck` | `openNegotiation`, `canNegotiate` |
| `contract` (z `promise`, `clause`, `clauseForeignOnly`, `bonus`, `raise`, `relegationCut`, `agentFee`, `signOn`) | `applyOutcome` (tylko przedłużenie), przy podpisaniu `completeTransfer` | gra, `applyPromiseCheck` |
| `renewRefused` | `applyOutcome` | `squad.js` (lista transferowa), `openNegotiation` |
| `transferRequest`, `unhappy` | `applyOutcome`, `applyPromiseCheck` | `squad.js`, `reputation.js` |
| `morale` | `applyOutcome`, `applyPromiseCheck` | silnik |
| `homeRegion` (opcjonalne) | generator | mindset „powrót do domu” (porównanie z `club.region`) |

Kontrakt: lata liczone w sezonach (koniec zawsze Jun 30). Podpis w trakcie sezonu liczy lata od następnego sezonu, ale nigdy ponad 5 lat od dnia podpisu.

Koszt: otwarcie rozmów to dwa wywołania `willingnessToJoin` i kilkanaście działań arytmetycznych, runda to kilka wycen oferty (każda ok. 30 działań). Relacje są w zawodniku, więc nic nie przeszukuje świata.

## 11. Przykłady

Liczby z prawdziwych przebiegów (`new Rng('przyklady')`). Wartości ukryte podane dla ilustracji; gracz ich nie widzi.

### 11.1 Weteran, wolny zawodnik: spokojna końcówka kariery

Marek Zieliński, 33 lata, obrońca, OVR 11,6, reputacja 44, Lider, agent z rodziny, ostatnia pensja 7 000 zł. Wieczysta Kraków, Jul 20, 2026. Mindset: spokojna końcówka (idealnie 2 lata, ceni premię za podpis). Ukryte: oczekiwania 6 165 zł, minimum 4 875 zł, pierwsze żądanie 6 411 zł, 6 rund, nastrój 72,9.

| Runda | Oferta klubu | Ocena | Odpowiedź |
|---|---|---|---|
| Otwarcie | | | „Dla nas najważniejsze, żeby Marek był szczęśliwy. Posłuchamy chętnie.” |
| 1 | 4 000 zł, 1 rok, rotacja, prowizja 8 000 zł | Weq 3 639 zł (0,59 T): obraza, nastrój 72,9 -> 65; za krótko | „Szczerze mówiąc, jest nam przykro. Liczyliśmy na więcej szacunku. Proponujemy 5 600 zł tygodniowo i premię za podpis 44 000 zł, umowa na 2 lata.” (prowizja 13 000 zł) |
| 2 | 4 600 zł, 1 rok | Weq 4 239 zł, krok +9,7 % T: nastrój 73; żądanie spada do 5 562 zł | „To już wygląda lepiej. Proponujemy 5 400 zł tygodniowo i premię za podpis 22 000 zł, umowa na 2 lata.” |
| 3 | kontroferta bez zmian: 5 400 zł, 2 lata, 22 000 zł, prowizja 13 000 zł | Weq 5 647 zł >= 5 562 zł | „Dziękujemy, to dobry krok. Marek zawsze marzył o tym klubie. Podpisujemy.” |

Wynik: kontrakt do Jun 30, 2028, obietnica roli „rotacja”, morale +2. Zawodnik wziął mniej niż ostatnio, bo chętnie przychodzi (wysoka chęć z `willingnessToJoin`), a jego agent ustępuje szybko.

### 11.2 Ambitny 23-latek z rekinem: blef sprawdzony

Kacper Wójcik, 23 lata, skrzydłowy, OVR 12,4, reputacja 47, Ambitny (chciwość 15, ambicja 17, ego 15), pensja 11 000 zł. Transfer z Radomiaka do Lecha, Aug 5, 2026, okno do Sep 1, 2026. Agent: twardy rekin. Mindset: budowanie kariery (chce klauzuli odstępnego, 3 lata). Oczekiwana rola: rotacja. Ukryte: oczekiwania 10 645 zł, minimum 9 111 zł, pierwsze żądanie 12 548 zł, tylko 3 rundy, nastrój 80,5.

| Runda | Oferta klubu | Ocena | Odpowiedź |
|---|---|---|---|
| Otwarcie | | | „Mój klient ma wielu chętnych. Słucham, co Lech Poznań ma do zaproponowania.” |
| 1 | 10 000 zł, 4 lata, rotacja, prowizja 30 000 zł, bez klauzuli | Weq 8 400 zł: brak klauzuli, za długo, za mała prowizja; żądanie 12 548 -> 10 872 zł | „Rozmowy idą dobrze. Zamknijmy temat przy 10 900 zł tygodniowo.” Kontroferta: 10 900 zł, 3 lata, klauzula 2 260 000 zł, prowizja 66 000 zł |
| 2 | 10 800 zł, 4 lata, prowizja 40 000 zł | Weq 9 315 zł, krok +8,6 % T: nastrój 87,7. Agent blefuje i nie ustępuje | „No proszę, jednak się da. (...) Dzwoniono do mnie dziś trzy razy. Inny klub da więcej.” |
| Sprawdzenie | `callBluff()` | blef: koszt nastroju 9,5 (ego +2,5, rekin +2); żądanie 10 872 -> 10 013 zł, szybsze ustępstwa | „Dobrze, nie ma innej oferty. Wróćmy do rozmów.” |
| 3 | 10 500 zł, 3 lata, klauzula 2 500 000 zł tylko dla klubów zagranicznych, prowizja 50 000 zł | Weq 10 094 zł >= 10 013 zł | „No proszę, jednak się da. Dobrze. Przygotujcie dokumenty, zanim zmienię zdanie.” |

Wynik: kontrakt do Jun 30, 2029 z klauzulą 2 500 000 zł (tylko zagranica). Klub oszczędził na pensji, bo dał to, na czym zawodnikowi zależało: klauzulę, 3 lata i prowizję. Sprawdzenie blefu było tanie, bo nastrój był wysoki.

### 11.3 Narwaniec przy przedłużeniu: fiasko i prośba o transfer

Dawid Mazur, 28 lat, napastnik, OVR 12,8, reputacja 50, Narwaniec (temperament 17, ego 16, cierpliwość 5, lojalność 7), bez agenta, pensja 14 000 zł, kontrakt do Jun 30, 2027. Jagiellonia, Dec 1, 2026 (7 miesięcy do końca), średnia ocena 7,2, 85 % minut. Mindset: ostatni duży kontrakt (5 lat, premia za podpis). Oczekiwana rola: kluczowy. Ukryte: oczekiwania 17 664 zł (siła przetargowa: forma, minuty), minimum 15 393 zł, pierwsze żądanie 18 558 zł, 4 rundy, nastrój 59,9.

| Runda | Oferta klubu | Ocena | Odpowiedź |
|---|---|---|---|
| Otwarcie | | | „Wiem, ile jestem wart. Proszę o poważną ofertę.” |
| 1 | 12 500 zł (obniżka), 2 lata, kluczowy | cash / T = 0,71 < próg 0,80: obraza 0,16, nastrój 59,9 -> 40,1 | „Słucham? To dla mnie obraźliwe. Pieniądze mają znaczenie: 15 500 zł tygodniowo i 345 000 zł na start.” (5 lat) |
| 2 | 12 600 zł | znowu obraza i drobny krok: nastrój 14,4 (obrażony) | „Czy pan wie, z kim rozmawia? To jest kpina. Zgodzę się na 15 100 zł tygodniowo, jeśli dostanę 286 000 zł za podpis.” |
| 3 | 12 700 zł | nastrój 0: zerwanie | „Czy pan wie, z kim rozmawia? To jest kpina. Nie pozwolę się tak traktować. Wychodzę. Proszę o wystawienie mnie na listę transferową. Zawodnik nie chce rozmawiać do Jun 30, 2027.” |

Wynik: suma obrazy ponad 0,5, więc blokada skrajna do końca sezonu (Jun 30, 2027), czyli do końca kontraktu: zawodnik odejdzie za darmo albo trzeba go sprzedać zimą. Uraza +61, zaufanie -31, morale -4, prośba o transfer (`transferRequest`, `unhappy`, `renewRefused`). Klub AI w tej sytuacji wystawiłby go na listę („Chce odejść”, „Nie przedłuży kontraktu”).

## 12. Do strojenia

- Ile negocjacji gracza kończy się podpisem przy rozsądnej grze (cel: ok. 70-80 %) i jak często AI podpisuje w 1. rundzie.
- Czy premie za podpis w mindsecie „ostatni duży kontrakt” nie są za wysokie wobec budżetów 1 i 2 Ligi.
- Ryzyko spadku z prognozy miejsca (rozdz. 9.7 eksperta) zamiast stałych 15 %.
- Widoczność cech po skautingu: przedziały zamiast liczb, jak przy atrybutach ukrytych.

## 13. Ekran rozmów

Kod: `src/ui/negotiationView.js`, style `src/styles/negotiation.css`. Testy: `tests/negotiationView.test.mjs`.

### 13.1 Co widzi gracz

- **Nagłówek:** imię i nazwisko, wiek, pozycja, OVR (zaokrąglony), obecny klub. Przy przedłużeniu obecna pensja i data końca kontraktu, przy transferze kontrakt w obecnym klubie i kwota transferu. Obok: typ agenta (albo „Bez agenta”), nastawienie (mindset), nastrój, cierpliwość, oczekiwana rola, orientacyjne żądanie rynku i numer rundy. Wszystko z `session.view()`, bez ukrytych wartości.
- **Rozmowa:** dymki, najnowszy na dole. Kwestie agenta i zawodnika po lewej (zawodnik ma żółty pasek), oferty klubu po prawej w kolorze akcentu. Pod rozmową ostatnia kontroferta, żądanie albo ultimatum z przyciskami „Przyjmij te warunki” i „Wpisz do formularza”.
- **Oferta:** pensja tygodniowa (pole liczbowe, krok 100 zł) i pod nim suwak kwoty zmiany z przyciskami − i + po obu stronach: suwak ma 10 kwot (100 zł, 500 zł, 1 tys., 2 tys., 5 tys., 10 tys., 50 tys., 100 tys., 0,5 mln zł, 1 mln zł), nad kciukiem kafelek z wybraną kwotą, a − i + zmieniają pensję tygodniowo o tę kwotę (akcja `ng-wage-step`, `WAGE_STEPS` w `ui/negotiationView.js`; domyślnie 100 zł; wynik ponad limit klubu dostaje ostrzeżenie jak przy polu), długość 1-5 lat, obiecana rola (oczekiwana oznaczona „oczekuje”), premia za podpis, premia za gola, premia za występ, klauzula odstępnego (opcjonalna, z opcją „tylko dla klubów zagranicznych”) i prowizja agenta (tylko gdy zawodnik ma agenta). Nad polami limity klubu.
- **Limity:** pensja ponad `maxWage` albo premia za podpis ponad `maxSignOn` blokują przycisk „Złóż ofertę” i pokazują ostrzeżenie. Taka oferta nie trafia do silnika (nie zużywa rundy). Kontroferty ponad limit też nie da się przyjąć.
- **Przyciski:** „Złóż ofertę”, „Sprawdź blef” (tylko gdy `view().canCallBluff`), „Zakończ rozmowy”. Przy ultimatum ostrzeżenie, że słabsza oferta zerwie rozmowy.
- **Koniec:** po porozumieniu przy przedłużeniu i prekontrakcie podsumowanie kontraktu i przycisk „Podpisz kontrakt”; przy podpisaniu zawodnika „Propozycja złożona, zawodnik odpowie ok. <data>”, warunki i przycisk „Wróć do transferów” (rozdz. 14); po fiasku powód, data blokady, spadek morale i ewentualna prośba o transfer oraz przycisk „Wróć”. Przyciski zamykają ekran.
- **Zakończenie rozmów przez klub:** przed pierwszą ofertą bez skutków. Po złożeniu oferty działa jak zerwanie (rozliczenie silnika `_finish(false, 'walkaway')`: blokada, uraza, przy przedłużeniu morale i szansa na prośbę o transfer), żeby nie dało się „zresetować” rozmów bez kosztu.

### 13.2 Integracja

```js
import {
  startNegotiation, renderNegotiation, handleNegotiationAction, isNegotiationAction,
  readNegotiationForm, refreshNegotiationHints,
} from './ui/negotiationView.js';

// Otwarcie (np. z kadry albo z listy transferowej):
const r = startNegotiation(game, { kind: 'renew', playerId, limits: { maxWage, maxSignOn } });
// albo { kind: 'sign', playerId, fromClub: 'legia' | null, limits, fee }
if (r.ok) state.ng = r.ng; else pokażTekst(r.text);    // r.save: odmowa przedłużenia zmieniła zawodnika

// Kliknięcia (data-act z prefiksem „ng-”):
if (isNegotiationAction(act)) {
  const res = handleNegotiationAction(game, state.ng, act, el.dataset, readNegotiationForm(app));
  if (res.done?.accepted && res.done.kind === 'sign') { /* propozycja dla zawodnika: submitUserProposal (proposals.js) */ }
  if (res.done?.lastRound) { /* ostatnia runda: finishLastRound(game, id, contract, accepted) */ }
  state.ng = res.ng;                                    // null = wyjście z ekranu
  if (res.save) await save();
  render();
}

// Ostrzeżenia o limitach w trakcie wpisywania (bez przerysowania ekranu):
app.addEventListener('input', (ev) => { if (state.ng && ev.target.closest('[data-ng-form]')) refreshNegotiationHints(app, state.ng); });
```

- `startNegotiation(game, { kind, playerId, fromClub = null, limits = { maxWage, maxSignOn }, fee = 0, rival = null, relegationRisk })` buduje kontekst z gry: klub gracza z `anyClub(game.clubId)`, udział w minutach z `player.season.min` (minuty / (rozegrane mecze klubu x 90), 0,5 przed 3. meczem), średnią ocenę z `player.season.rating`, puchary UEFA (mecz z `comp: 'uefa'` w `game.fixtures`), koniec sezonu i koniec okna transferowego z `DOMESTIC.transferWindows`. Ziarno: `${game.seed}:ng:${playerId}:${game.date}`, więc ponowne otwarcie tego samego dnia daje te same rozmowy. Zwraca `{ ok: true, ng }` albo `{ ok: false, reason, text, speaker, until, save }`; dodatkowe powody ekranu: `noPlayer`, `noClub`, `notOwn` (przedłużenie cudzego zawodnika), `ownPlayer` (podpisanie własnego).
- `ng` żyje tylko w pamięci i nie trafia do zapisu: sesja, rozmowa `log: [{ who: 'agent'|'player'|'me', speaker, text }]`, szkic oferty `draft`, `limits`, `kind`, `playerId`, `fromClub`, `fee`, ostatnia kontroferta i `done`.
- `handleNegotiationAction` zwraca `{ ng, done, save }`. `done` pojawia się raz, w akcji kończącej rozmowy: `{ accepted, outcome, contract, kind, playerId, fromClub, fee, pre, lastRound }`. Skutki są już zapisane w zawodniku przez `applyOutcome` (relacja z klubem, blokada, uraza, morale; `player.contract` tylko przy przedłużeniu). Zawodnik nie zmienia klubu: przy podpisaniu udane rozmowy to propozycja (rozdz. 14), a klub zmienia moduł transferów. Przy propozycji morale +2 dopiero po zgodzie zawodnika.
- Akcje: `ng-propose`, `ng-wage` (`data-d` = zmiana pensji), `ng-take` (przyjęcie kontroferty), `ng-fill` (kontroferta do formularza), `ng-bluff`, `ng-walk`, `ng-close`.
- Pomocnicze czyste funkcje (testowane bez DOM): `negotiationContext`, `minutesShareOf`, `clubInEurope`, `windowEndFor`, `mergeDraft`, `offerIssues`, `offerSummary`, `ageLabel`.

### 13.3 Okno rozmowy (Dec 4, 2026, v1.26.1 Beta)

Rozmowa nie zastępuje już strony Transfery: jedna rozmowa (`state.ng`) to jedno okno `dialog#ngDlg` (`showModal`). Logika (`handleNegotiationAction`, silnik) bez zmian, okno używa tych samych fragmentów HTML (`chat`, `offerForm`, `outcomePanel`), tylko w nowej obudowie (`negotiationDialogHtml`).

- **Układ:** nagłówek (pozycja, imię i nazwisko, wiersz o zawodniku, pas faktów przewijany poziomo), pasek rundy, treść, stopka. PC: dwie kolumny przewijane osobno, Rozmowa po lewej i Twoja oferta po prawej. Telefon (do 760 px): pełny ekran, zakładki `role="tablist"` „Rozmowa” i „Oferta” (strzałki w lewo i prawo przełączają), jeden panel naraz.
- **Pasek rundy:** „Runda N” i kreski za rundami, które już były, plus opis cierpliwości. Liczby rund w rozmowie nie pokazujemy (to ukryta część cierpliwości zawodnika, `hidden.maxRounds`).
- **Stopka:** komunikat o limitach (aktualizowany przy wpisywaniu), „Zakończ rozmowy” i „Złóż ofertę”. „Odwołaj się od weta” i „Sprawdź blef” zostają w panelu oferty.
- **Zakończenie:** przed pierwszą ofertą bez pytania (zawodnik nie ma pretensji). Po złożonej ofercie „Zakończ rozmowy” pokazuje w stopce potwierdzenie (`role="alertdialog"`: „Wróć do rozmowy”, fokus początkowy, „Zakończ rozmowy”); Esc w potwierdzeniu wraca do rozmowy.
- **Ukrycie:** Esc i krzyżyk chowają okno, rozmowa trwa (wpisane warunki zostają), w Transferach stoi pasek „Wznów rozmowę” (`ng-resume`). Po wyniku krzyżyk i Esc zamykają rozmowę. Fokus: tytuł okna, po ukryciu przycisk „Wznów rozmowę”, po zamknięciu wyniku nagłówek Transfery.
- **Wynik:** to samo okno zmienia treść na „Propozycja złożona”, „Porozumienie” albo „Rozmowy zakończone” z jednym przyciskiem w stopce.
- **Stan UI** (nie w zapisie): `state.ng`, `state.ngOpen`, `state.ngTab`, `state.ngConfirm`. Akcje okna: `ng-hide`, `ng-resume`, `ng-tab`, `ng-walk-ask`, `ng-walk-back`; reszta jak w 13.2. Stary `renderNegotiation` zostaje (pełny ekran, testy, wspólne części).
- **Test:** `tests/negotiationView.test.mjs` (okno, zakładki, stopka, potwierdzenie, wynik, brak liczby rund, pasek wznowienia).

## 14. Namysł zawodnika i ostatnia runda (Nov 20, 2026)

Decyzja właściciela: rozmowy zostają jak są, ale ich udany koniec przy podpisaniu zawodnika (transfer albo wolny
zawodnik) to propozycja, nie podpis. Pełny opis z liczbami: docs/transfery.md, rozdz. 10. Kod: `src/career/proposals.js`.

- Zawodnik namyśla się 2-5 dni (3 dni + RNG od -1 do +2), zawodnik z klubem najpóźniej do ostatniego dnia okna.
  W tym czasie może dostać propozycje innych klubów (gracza i AI, jedna na klub) i porównuje wszystkie wzorem
  użyteczności z prekontraktów (`offerUtility`: pieniądze, prestiż, rola, puchary, szum). Gracz nie wie z góry,
  czy zawodnik się zgodzi.
- Odpowiedź w liście: zgoda (transakcja od testów medycznych), odmowa (blokada rozmów 14 dni bez urazy), wybrał inny
  klub (z nazwą), chce zmian.
- Chce zmian: ostatnia szansa, jedna runda rozmów do 2 dni (najpóźniej koniec okna). Ekran rozmów w trybie ostatniej
  rundy (`startNegotiation(..., { lastRound: { propId, want, until } })`, akcja `tf-lastround`): zawodnik od razu
  stawia ultimatum z pensją wyżej o 8-18 % [SZAC], `maxRounds = 1`. Oferta co najmniej tak dobra (albo „Przyjmij te
  warunki”) to podpis od razu, bez kolejnego namysłu; słabsza oferta albo „Zakończ rozmowy” po ofercie kończy rozmowy
  ze zwykłymi skutkami fiaska (rozdz. 7). Bez odpowiedzi w terminie propozycja wygasa.
- Klub AI w tej samej sytuacji: pensja +10 % w budżecie albo rezygnacja (rozdz. 9; z atrybutem Negocjacje jak druga runda, rozdz. 15).
- Od v1.21.1 Beta: licytacja w ciemno (rozdz. 15.3) i klocki decyzji zawodnika z nowym szumem i szansą zgody (rozdz. 16).
- Prekontrakty, przedłużenia, wypożyczenia i działania zarządu przy limicie kadry bez zmian.

## 15. Negocjacje klubów AI: atrybut i licytacja w ciemno (Nov 21, 2026, v1.21.1 Beta)

Decyzja właściciela: oferty są tajne (kwoty zna tylko zawodnik; ani gracz, ani klub AI nie wiedzą, kto ile dał,
wiedzą tylko, że zawodnik rozważa inne oferty). Gracz negocjuje sam; klub AI ma los plus ukryty atrybut Negocjacje.
AI ma równe szanse z graczem, najwyżej ledwo odczuwalnie większe. Bez sufitów i suwaków trudności.
Kod: `src/career/clubNegotiation.js`, `src/career/negotiation.js` (`aiNegotiate`), `src/career/proposals.js`
(`blindRaise`, `improveUserProposal`), `src/career/transfers.js` (`aiBuy`). Testy: `tests/offerFactors.test.mjs`.
Pomiar: `node tools/negocjacje-fair.mjs [próby na ziarno] [ziarna] [skala]`. Wszystkie liczby [SZAC].

### 15.1 Atrybut Negocjacje (1-20)

- Od v1.23 Beta (Nov 21, 2026) to atrybut Negocjacje dyrektora sportowego klubu (osoba w sztabie, 4 atrybuty,
  `docs/dyrektor-sportowy.md`); wakat: 5. Jedyny punkt odczytu bez zmian: `clubNegotiation(game, clubId)`.
  Rozkład po migracji dokładnie dawny (NEG = `game.clubNeg[klub].n`). Poniższe losowanie i zmiany 1 lipca działają
  dalej dla gry bez stanu sztabu (narzędzia, testy bez świata); w grze zmiany dyrektora idą przez osobę
  (`directorSeason`, dawne szanse i limit 3 na ligę), a dawny dryf co sezon zastąpił rozwój osoby.
- Zapis `game.clubNeg = { [klub]: { n, y (sezon), d (numer dyrektora) } }`. Stary zapis i nowa gra: leniwe losowanie
  przy pierwszym odczycie, ziarno `negInit:<seed>:<klub>:<sezon>`.
- Start: rozkład normalny obcięty do 1-20 (odrzucanie), odchylenie 3, średnia wg ligi: Ekstraklasa 11,5; 1 Liga 10,5;
  2 Liga 9; III liga 8; IV liga 7; prestiż 1-10 przesuwa średnią o -1 do +1.
- 1 lipca (`negSeason` w `rolloverSeason`, po zmianie lig): `n = round(n + 0,25 x (średnia - n) + N(0; 1,2))`, 1-20,
  ziarno `negYr:<seed>:<klub>:<sezon>`.
- Zmiana dyrektora (nowe losowanie, ziarno `negDir`): Ekstraklasa 12 %, 1 Liga 10 %, 2 Liga 8 %, III liga 7 % na sezon;
  25 % po zwolnieniu trenera w sezonie (wpisy `game.coachLog`: wyniki, kibice, po sezonie) albo po spadku. Najwyżej
  3 zmiany na ligę (grupę III ligi) w sezonie. Wiadomość „<klub>: nowy dyrektor sportowy” (Media, priorytet info, klucz
  `dyrektor:`) tylko z ligi gracza (`mailFilter.js`), bez wartości atrybutu.

### 15.2 Rozmowy klubu AI (`aiNegotiate`, parametr `neg`)

`q = 9/19 + 0,6 x ((N - 1)/19 - 9/19)`: wzory z planu, przeskalowane wokół N = 10 (skala 0,6 po kalibracji, rozdz. 15.5).

| Dźwignia | Wzór | N 1 | N 10 | N 20 |
|---|---|---|---|---|
| pierwsza oferta (x orientacyjne żądanie) | 0,94 + 0,05 q | 0,949 | 0,964 | 0,979 |
| podwyżka w 2. rundzie i przy „chce zmian” | 1,06 + 0,08 q | 1,075 | 1,098 | 1,123 |
| limit poprawki w ciemno (x żądanie) | 1,00 + 0,10 q² | 1,004 | 1,022 | 1,062 |

- Dawne stałe (0,97 i +10 %) przy N = 10 zostają prawie bez zmian. Bez atrybutu (`neg = null`: klub gracza w rozmowach
  automatycznych, opcje wypożyczeń, sprzedaż przy limicie kadry) dawne stałe. Przedłużenia AI od v1.23 Beta z atrybutem
  dyrektora, a `feeMul` (Zarządzanie kadrą dyrektora) mnoży prowizję i górną granicę premii za podpis.
- Atrybut działa przy zakupach klubów AI (`aiBuy`) i ofertach klubów AI za zawodników gracza (`answerIncoming`).
- Budżet pensji i progi zarządu (`budget.wage`, `total`, `maxYears`) zawsze twardym limitem; poprawka: podwyżka w drugiej
  rundzie też przechodzi przez `fit` (wcześniej mogła przekroczyć roczny koszt kontraktu).
- `aiNegotiate` zwraca też `demand` (orientacyjne żądanie), zapisane w propozycji do limitu poprawki w ciemno.

### 15.3 Licytacja w ciemno

- Gdy inny klub (gracz albo AI) złoży propozycję zawodnikowi, który rozważa wcześniejszą propozycję, właściciel
  wcześniejszej dowiaduje się tylko tyle: zawodnik rozważa inną propozycję (bez klubu i kwoty).
- Klub AI raz decyduje o poprawce (`blindRaise`, ziarno `przebicie:<seed>:<zawodnik>:<klub>:<data>`): szansa
  `0,35 + 0,3 (brak w kadrze na tej pozycji) + 0,3 x (q - q10)`, 5-95 %; poprawka 4-12 % pensji, najwyżej limit z tabeli,
  budżet pensji z rozmów i roczny koszt kontraktu z progów zarządu; poniżej +2 % nie ma poprawki. Kwota rywala nie
  wchodzi do decyzji (test: ta sama decyzja przy różnych kwotach rywala).
- Gracz dostaje list „<zawodnik> rozważa też inną propozycję” (agent, bez klubu i warunków) i w Transfery, W toku może raz
  poprawić pensję: „Pensja +4 %”, „+8 %”, „+12 %” (zaokrąglenie do 50 zł). Limity jak w rozmowach: wolne miejsce
  w budżecie płac i progi zarządu dla pensji i rocznego kosztu. Wcześniej gracz mógł tylko wycofać propozycję i zacząć
  rozmowy od nowa. Równe zasady: poprawka przysługuje temu, kto złożył propozycję przed rywalem, gracz i AI tak samo.
- Poprawka nie wywołuje kolejnej poprawki rywala; druga cudza propozycja nie daje drugiej poprawki.

### 15.4 Kara licytacji przy wyborze celu (`aiBuy`)

Dawna stała kara 1,2 OVR za każdą propozycję w toku zastąpiona losową:
`max(0; 0,8 - 0,05 x (N - 10) + N(0; 0,6))` OVR za propozycję, ziarno `licytacja:<seed>:<zawodnik>:<klub>:<data>`
(średnio ok. 0,84 przy N = 10, mniej u lepszego negocjatora). Próba z bazą 1,1 dała podobny wynik
(OVR Ekstraklasy w 3. sezonie 11,72 wobec 11,76), więc zostaje 0,8 z planu.

### 15.5 Kalibracja (Nov 21, 2026)

Pomiar sprawiedliwości (`node tools/negocjacje-fair.mjs 30000 5,7,9`): ten sam klub, zawodnik, budżet i progi zarządu,
różni je tylko sposób rozmów; losowa kolejność propozycji, poprawka w ciemno dla wcześniejszej, decyzja zawodnika jak
w grze. Autopilot A: przeciętny negocjator (N = 10). Przepłata: pensja / orientacyjne żądanie - 1.

| N klubu AI | Licytacje | Wygrane AI | Przepłata AI | Przepłata autopilota | Różnica |
|---|---|---|---|---|---|
| 1-5 | 22 138 | 47,9 % | -1,9 % | -0,6 % | -1,33 pp |
| 6-8 | 13 414 | 49,7 % | -1,0 % | -0,6 % | -0,39 pp |
| 9-11 | 13 203 | 50,3 % | -0,6 % | -0,6 % | 0,01 pp |
| 12-15 | 17 766 | 50,8 % | 0,0 % | -0,4 % | 0,42 pp |
| 16-20 | 22 372 | 52,4 % | 0,8 % | -0,4 % | 1,17 pp |
| razem | 88 893 | 50,3 % | | | |

Autopilot B (dawne AI: 0,97, +10 %, bez poprawki): 47,7 / 48,6 / 49,9 / 50,0 / 51,9 %, razem 49,7 %.
Bez skali (wzory z planu wprost) N 1-5 wygrywało 45,7 %, a N 16-20 53,8 %; skala 0,7 dawała 47,4 % i 52,6 %, ale
różnicę przepłat -1,67 pp przy N 1-5.

Transfery (`node tools/transfery-kalibracja.mjs widzew <ziarno> 3`, ziarna 5, 7, 9), OVR top14 Ekstraklasy po sezonach
2026/27, 2027/28, 2028/29:

| Ziarno | Przed (main) | Po |
|---|---|---|
| 5 | 11,57 / 11,70 / 11,69 | 11,57 / 11,69 / 11,80 |
| 7 | 11,62 / 11,77 / 11,75 | 11,62 / 11,65 / 11,67 |
| 9 | 11,66 / 11,85 / 11,74 | 11,62 / 11,84 / 11,77 |
| średnio | 11,62 / 11,77 / 11,73 | 11,60 / 11,73 / 11,75 |

Dryf najwyżej 0,05 (cel < 0,3); trzeci sezon wyżej o 0,02, więc spadek o ok. 0,1 po namyśle (rozdz. 14) zniwelowany
tylko w małej części. Propozycje klubów AI w 3 sezonach: 752 wobec 702, zgoda wobec odmowy 93,2 % wobec 94,8 %,
„wybrał inny klub” 93 wobec 48 (licytacje częstsze), poprawki w ciemno 28, prekontrakty 1650 wobec 1719 (-4 %).
Kluby AI z ujemnym saldem: 0. `node tools/multiseason.mjs widzew 5 3` bez błędów.

## 16. Klocki decyzji zawodnika (Nov 21, 2026, v1.21.1 Beta)

Początek pakietu „Psychika zawodnika”. Kod: `src/career/offerFactors.js` (`OFFER_FACTORS`, `scoreOffer`), z niego
korzysta `offerUtility` (prekontrakty, namysł przed podpisem, `referenceUtility`). Oferta to suma czynników
`weight(zawodnik, cechy, preferencje, mindset) x value(zawodnik, oferta, kontekst)` plus szum u wywołującego.
Te same czynniki działają dla gracza i klubów AI.

| Czynnik | Waga | Wartość | Zakres |
|---|---|---|---|
| Pieniądze | moneyW | ln(pensja / pensja odniesienia) | bez limitu |
| Prestiż klubu | 1 + 0,05 (ambicja - 10) | 0,03 (rep klubu - rep zawodnika) | dawny |
| Rola | 0,25 roleW | ranga roli - 2 | dawny |
| Europa | 0,3 | gra w pucharach 0/1 | dawny |
| Zagranica | 0,5 | chęć wyjazdu 0-1 | dawny |
| Lojalność | 1 | własny klub: 0,04 (lojalność - 10) + 0,004 (zaufanie - 50) | dawny |
| Miasto i rodzina | 0,02 (przywiązanie - 10), +0,1 przy „Chce wrócić do domu” | klub z regionu rodzinnego 0/1 | ±0,3 |
| Stabilność klubu | 0,3 x (lęk przed niepewnością - 4) / 16 | -1..1 | ±0,3 |
| Pierwszeństwo oferty | 0,05 x (1 + 0,1 (cierpliwość - 10)), 0-0,1 | najwcześniejsza z kilku 0/1 | ±0,3 |

- Dawne składniki przeniesione bez zmiany liczb: test regresji porównuje z kopią dawnego wzoru (ponad 2000 par
  zawodnik i oferta, wynik identyczny co do bitu).
- Region rodzinny (`homeRegionOf`): polski zawodnik, region klubu z danych (`clubs_pl.js`) pierwszego klubu w historii
  (wychowanek albo klub, w którym zaczynał w grze). Zagraniczny, bez klubu i bez historii: brak, czynnik 0.
  Nastawienie „Chce wrócić do domu” (dotąd martwe w ocenie oferty) dodaje 0,1 do wagi, gdy zawodnik gra poza regionem
  rodzinnym, a oferta jest z tego regionu (nie przy pozostaniu).
- Stabilność (`clubStability`): zapas gotówki w miesiącach kosztów względem mediany wszystkich klubów w tym dniu
  (`ln(zapas / mediana) / ln 4`; mediana spada w sezonie z ok. 2,3 do ok. 1 miesiąca) plus 0,1 bez zmiany trenera
  w ostatnich 12 miesiącach, -0,3 za każdą zmianę (najwyżej 2). Średnio ok. 0.
- Pierwszeństwo: propozycja złożona najwcześniej spośród rozważanych (data, potem kolejność złożenia); w prekontraktach
  najwcześniejsza oferta, gdy są późniejsze.
- Szum wyboru `THINK.noise` 0,08 -> 0,107: przy 11 000 zł wobec 10 000 zł (reszta równa) lepsza oferta wygrywa ok. 73 %
  (dawniej ok. 80 %). Szansa zgody `THINK.accept` 0,78 -> 0,787, żeby średnia szansa zgody została jak dawniej
  (0,806 na 15 000 propozycjach klubów AI). Szum prekontraktów (0,08) bez zmian.
- Nie zrobione: `negotiation.js` (otwarcie rozmów) nadal szuka `player.homeRegion`, którego nie ma w danych, więc
  nastawienie „Chce wrócić do domu” w samych rozmowach dalej się nie włącza (zmiana balansu rozmów, do decyzji).

Jak dodać klocek: obiekt na końcu `OFFER_FACTORS` (`id`, `label`, `cap: 0.3`, `weight`, `value`, opcjonalnie `why`),
`value` zwraca 0 przy braku danych, dane klubu dopisuje widok oferty u wywołującego (`offerView` w `preContracts.js`
i `proposals.js`, `referenceUtility`), potem przekalibrować `THINK.accept` i dopisać test w `tests/offerFactors.test.mjs`.

## Decyzja zawodnika przy transferze (Nov 25, 2026)

Część 2 ofert klub-klub (docs/transfery.md, „Oferty klub-klub”), projekt: psycholog sportu i agent piłkarski
(scratchpad `oferty/ekspert-zawodnik.md`), zatwierdzony przez właściciela. Kod: `src/career/playerMind.js` (`PM`,
`talkGate`, `aiGate`, `userGate`, `timingValue`, `setLock`, `lockState`, `noteSpurned`), `negotiation.js` (`MIND`,
`mindRounds`, `mindLockSpan`, `lockWords`, sesja z `ctx.mind`), `proposals.js` (namysł, `mindAccept`, ostatnie
szanse, kontrakcja klubu), `offerFactors.js` (czynnik `timing`), `transfers.js` (`aiBuy`, `answerIncoming`),
`clubOffers.js` (`slotOf`, `markPlayerRefused`, `maybeUpset`), `ui/transfersView.js` (`tf-negotiate`, `tf-pre`),
`ui/negotiationView.js`, `ui/transferDealsView.js`. Test: `tests/playerMind.test.mjs`. Te same zasady dla gracza
i klubów AI (kluby AI w wersji uproszczonej). Gracz widzi tylko słowa, nigdy liczb oczekiwań. Wszystkie liczby [SZAC].

### Bramka „czy chce rozmawiać”

Po porozumieniu klubów (przycisk „Rozmawiaj z zawodnikiem”), przy wolnym zawodniku, zawodniku z zagranicy i umowie
od 1 lipca. S = s z `willingnessToJoin` (wynik przed sigmoidą, pole `s`, bez dublowania reputacji, ligi i Europy)
+ korekty + N(0; 0,35). Szum losowany raz na parę zawodnik-klub w oknie (ziarno: gra, zawodnik, klub, okno), więc
ponowne pytanie daje tę samą odpowiedź, dopóki nie zmieni się sytuacja.

| Korekta | Wartość |
|---|---|
| Rola i minuty | 1,2 x (udział minut w roli u nas - obecny udział), -0,6..+0,8 |
| Rozwój (do 23 lat, POT - OVR >= 3) | +0,35 miejsce w składzie, -0,3 ławka |
| Morale | do 8: +0,4; od 16: -0,3 |
| Prośba o transfer | +0,7 |
| Lojalność | -0,06 x (lojalność - 10) |
| Wychowanek (do 23 lat, bez zmiany klubu) | -0,25 |
| Kapitan klubu gracza | -0,2 |
| Wiek | od 32 lat +0,2; do 20 lat i mało gra +0,2 |
| Dom | powrót do regionu +0,1; wyjazd z domu -0,05 x (przywiązanie - 10) |
| Zagranica | +0,25 x chęć wyjazdu, przy przywiązaniu od 15: -0,2 |
| Aklimatyzacja (bez niezadowolenia) | -0,5, świeży kontrakt -0,8 |
| Kontrakt 7-12 mies. | +0,1 (do 6 mies. już w bazie +0,25) |
| Zadowolony z długiego kontraktu | -1,8 x (kontrakt 12 -> 36 mies.) - 0,4 x (minuty 30 -> 80 %), bez niezadowolenia, prośby i przy morale od 9 |
| Uraza | -0,03 x uraza; po fiasku z naszym klubem -0,3 na czas blokady (także po wcześniejszym otwarciu) |
| Agent | rekin +0,15, z rodziny -0,1 |
| Klub odrzucił uczciwą ofertę, a chciał odejść | +0,5 przez 3 miesiące |
| Termin przejścia | `timingValue`, -0,3..+0,4 (niżej) |

Progi: od 0,6 chętny, 0-0,6 otwarty, -0,7..0 do przekonania (rozmawia, ale wyższe żądania), -1,4..-0,7 niechętny
(jedna rozmowa), poniżej -1,4 odmawia rozmów. Twarda odmowa z `willingnessToJoin` (klub dużo poniżej poziomu
zawodnika) zostaje. Kalibracja: zawodnik zadowolony (podstawowy, kontrakt na 3+ lata, bez niezadowolenia) przy klubie
o podobnej reputacji odmawia rozmów w 56 % na starcie sezonu i w 72 % w październiku (3 ziarna, Ekstraklasa;
średnio ok. 62 %). Wszystkie pary w Ekstraklasie o podobnej reputacji: ok. 13 % odmów, 30 % do przekonania albo
niechętny.

Słowa (Poczta, ekran rozmów): chętny „Zawodnik jest zainteresowany i gotów usiąść do rozmów.”, otwarty „Zawodnik
wysłucha propozycji, nic nie obiecuje.”, do przekonania „Agent zastrzega: zawodnik ma wątpliwości, oferta musi być
naprawdę dobra.”, niechętny „Zawodnik jest zadowolony tam, gdzie jest. Zgodzi się na jedną rozmowę.”, odmowa
„Zawodnik nie widzi sensu rozmów z waszym klubem. <powód> Wróćcie do tematu za kilka miesięcy.” (powód z
najmocniejszej korekty ujemnej: zadowolony w klubie, związany z klubem, rodzina, dopiero się zadomowił, nie ten
kierunek, pamięta ostatnie rozmowy). Odmowa po porozumieniu klubów zamyka porozumienie (status „Zawodnik nie chce
rozmawiać, porozumienie przepadło”).

### Termin przejścia

Termin z porozumienia klubów (teraz, najbliższe okno, następny sezon) widać w nagłówku rozmów („Termin przejścia”).
„Szybko” to teraz albo najbliższe okno przy zamkniętym oknie. `timingValue`: prosi o transfer szybko +0,4, mało gra
(poniżej 35 % minut) albo niezadowolony szybko +0,25, później -0,3; kontrakt do 6 mies.: później +0,3; podstawowy
z kontraktem od 24 mies. albo w walce o cel: szybko -0,2 (w trakcie sezonu w walce o cel -0,3), później +0,1.
Działa w bramce, w oczekiwaniach rozmów (cel x (1 - 0,1 x timing)) i jako czynnik `timing` w `OFFER_FACTORS`
(waga 1, cap 0,3) przy namyśle.

### Rundy i reakcje

Rozmowy o podpisie z werdyktem bramki (`ctx.mind`) korzystają z tej samej `NegotiationSession` (nastrój, cel,
minimum, blef, ultimatum, agent), zmienia się adapter:

- Werdykt: chętny cel x1, nastrój +5, rundy 4-5; otwarty bez zmian; do przekonania cel x1,08, nastrój -8, rundy 2-3;
  niechętny cel x1,15, nastrój -12, 2 rundy, „wow” 1,30.
- Rundy: round((3,5 + 0,12 (cierpliwość - 10) - 0,08 (temperament - 10) + 0,1 (profesjonalizm - 10) + U(-0,6; 0,6))
  x cierpliwość agenta), 2-5 (typowo 3-4: 75 % w teście na 3000 losowaniach), klub AI najwyżej 4.
- Cel rundy mięknie z rundami: cel - 0,9 x (cel - minimum) x ustępliwość agenta x (runda - 1) / (rundy - 1)
  (zastępuje dawne ustępstwa żądania; zdemaskowany blef: cel -3 %).
- r = wartość oferty / cel rundy: od 1,20 (niechętny 1,30) zgoda od razu; 1,00-1,20 zgoda, w 30 % raz prośba
  o drobny dodatek (5 % celu); 0,92-1,00 kontroferta podbija o (1 - r) x cel x U(0,5; 1) na ulubionym elemencie
  (pensja, premia za podpis, rola, długość, klauzula, premia za występ; z preferencji i cech, szum 30 %; poprawka warta
  więcej niż różnica: pensja); 0,85-0,92 twardo (szansa 0,35 + 0,02 (ego - 10) - 0,02 (cierpliwość - 10)) albo mała
  kontroferta; poniżej 0,85 odmowa tej oferty bez kontroferty (nastrój -4); obraza jak dotąd (linia 0,74 + ...).
  Ostatnia runda: ultimatum na poziomie celu rundy (od r 0,85) albo zerwanie.
- Kwestie bez liczb oczekiwań: „Pensja powinna lepiej oddawać pozycję...”, „prosi o większą gwarancję na start”,
  „chce usłyszeć, że będzie ważnym ogniwem”, „Nie ruszymy się ani o krok”, „To dla nas zbyt mało” (`negotiationLines.js`,
  klucze `mind_*`). Kontroferta pokazuje warunki zawodnika jak dotąd.

### Namysł

- Zawodnik z klubem 3-5 dni, wolny 2-4. Data decyzji ukryta: UI i listy mówią „Zawodnik się zastanawia”, odpowiedź
  w Poczcie.
- Szansa zgody: clamp(1 - zmiana zdania + 0,4 x (U - U_odniesienia), 0,5; 0,95); zmiana zdania z werdyktu (chętny 8 %,
  otwarty 15 %, do przekonania 25 %, niechętny 30 %), +10 pp po zignorowanej kontrakcji klubu, -5 pp przy zaufaniu do
  klubu od 70, -0,2 x przesunięcie S ze zdarzeń.
- Zdarzenia dnia (propozycje gracza): rozmowa z rodziną 20 %/dzień x (1 + 0,04 (przywiązanie - 10)), S +0,3 przy klubie
  z regionu domu, -0,3 przy przywiązaniu od 13, inaczej +-0,15; morale zmienione o 2 od złożenia: +-0,15. Wszystkie
  propozycje: inna oferta 6 %/dzień x reputacja / 50 (raz, bez prawdziwej konkurencji), S -0,2. Sygnał słowny w W toku.
- Kontrakcja obecnego klubu AI (raz na namysł): p = clamp(0,15 + 0,35 podstawowy + 0,1 (reputacja zawodnika >= 55)
  + 0,15 (kontrakt do 12 mies.), 0, 0,7), dzień w trakcie namysłu, podwyżka 10-25 % przez przedłużenie kontraktu
  (`aiNegotiate` w trybie AI, progi zarządu). Zawodnik zostaje z szansą 1 / (1 + exp(-(U_obecny - U_nowy) / 0,15))
  (`scoreOffer`): nowy kontrakt, wszystkie propozycje odrzucone, rozmowy z nim dopiero od następnego okna (bez urazy),
  list „Zawodnik zostaje, doceniając gest klubu”; inaczej myśli dalej (+10 pp zmiany zdania, list informacyjny).
  Zawodnik gracza: kontrakcja to decyzja gracza (przedłużenie), bez automatu.
- Dwie ostatnie szanse gracza po odmowie: (1) poprawka pensji +4/8/12 % w 2 dni (W toku, list „ma wątpliwości”),
  zgoda 15 % + 5 pp za punkt procentowy (do 85 %), bez poprawki odmowa; (2) gdy rozmowy skończyły się przy r >= 0,97
  i nastroju >= 40: kontrpropozycja zawodnika (dawne „chce zmian”, ostatnia runda z ultimatum). Kluby AI: jak dotąd
  (podwyżka w budżecie albo rezygnacja).
- Odmowa po namyśle: spór o pieniądze, 14-60 dni bez rozmów (słownie „kilka tygodni”), uraza na ten czas.

### Zamknięcie rozmów i wcześniejsze otwarcie

- Odmowa w bramce: 3 miesiące (6 przy lojalności od 15 i walce obecnego klubu o cel). Nieudane rozmowy: wyczerpane
  rundy 3-6 mies., bliska odmowa (r 0,90-0,97) 4, zerwanie z nastroju i odrzucone ultimatum 6, obraza 8 + 0,4 (ego - 10)
  + 0,3 (temperament - 10); agent rekin x1,2, bez agenta x0,7; RNG +-1 mies.; 3-12 mies.; koniec poza oknem przesunięty
  do otwarcia najbliższego okna. Spór o pieniądze (r >= 0,97): 14-60 dni bez zaokrąglenia.
- Zapis: `rel.lockUntil`, `rel.lockReason`, `rel.lockCtx` (data, klub, liga, reputacja naszego klubu, minuty),
  `rel.sour` (uraza -0,3 do końca pierwotnej blokady); `canNegotiate` bez zmian.
- Wcześniejsze otwarcie (sprawdzane przy próbie rozmów, `lockState`): zmiana klubu, kontrakt do 6 mies., spadek jego
  klubu, nasz klub +20 reputacji, nowy trener w jego klubie, prośba o transfer (po obrazie połowa blokady), przestał
  grać (grał od 50 % minut, teraz poniżej 35 %, potrzeba gry od 12): połowa blokady. Słowa: „Sytuacja zawodnika
  zmieniła się. Jest gotów porozmawiać ponownie.”
- UI tylko słowami: „Zawodnik nie chce teraz rozmawiać, wróć za kilka miesięcy.” (kilka dni / tygodni / miesięcy).

### Skutki

- Klub odrzucił uczciwą ofertę (E >= V), a zawodnik chciał odejść (prośba, niezadowolenie albo chętny/otwarty na tego
  kupca): dotychczasowa reakcja (`onOfferRejected`, morale -3 przy odmowie prośby), do tego S +0,5 i ryzyko prośby
  o transfer x1,5 przez 3 miesiące (`p.coSpurned`, `monthlyHazard`).
- Nieudane rozmowy z naszym klubem: uraza -0,3 w bramce wobec nas na czas blokady, uraza z rozmów (`grudge`) jak dotąd.
- Szatnia: bez nowego systemu (kapitan tylko jako korekta bramki).

### Kluby AI

- `aiBuy`: ta sama bramka (`aiGate`, pamięć na parę i okno), odmowa: następny kandydat. Rozmowy `aiNegotiate` z
  werdyktem: prosta pętla do 4 rund (kontroferta w budżecie, przy kontrofercie ponad budżet granica budżetu, bez
  kontroferty podwyżka z atrybutu Negocjacje, na granicy budżetu ta sama oferta). Namysł bez zdarzeń rodzinnych,
  z kontrakcją obecnego klubu i konkurencją.
- Klub AI chce zawodnika gracza: po przyjęciu oferty zawodnik decyduje tą samą bramką; odmowa rozmów: oferta przepada,
  list „<zawodnik> nie chce rozmawiać z <klub>”.

### Symulacja (sezon 2026/27, Widzew, ziarna 5, 6, 7; przed / po)

- Transfery AI-AI z odstępnym: 13 / 15, 14 / 15, 22 / 19 (Ekstraklasa 32 / 30, 1 Liga 14 / 17, 2 Liga 2 / 2).
  Propozycje klubów AI 85 / 74, 97 / 84, 103 / 91; zgody 74 / 63, 74 / 65, 85 / 68; wolni zawodnicy 57 / 50, 58 / 57,
  55 / 47 (ok. -10 %: wątpliwości zawodników, cel bliżej żądania). Ziarno 8: odstępne 20 / 18, propozycje 89 / 89.
- Kwota do wartości (w dniu transferu, wartość w lidze sprzedającego) w ofertach klub-klub: Ekstraklasa 1,17-1,29 /
  1,10-1,36, 1 Liga 0,83-1,02 / 0,85-1,35 (małe próbki 1-6). Spadek „1 Liga 0,63” z części 1 to głównie wcześniejszy
  wykup zawodników z umową od 1 lipca (`earlyPrice`, 0,11-0,14 x wartość, 2-6 na sezon) liczony razem z ofertami;
  bez nich 1 Liga jest w przedziale 0,85-1,0, więc wzory Res i `CO.ai.stretch` bez zmian.
- Bramka klubów AI: 535-547 ocen na sezon, odmowy 1-4 (kluby AI kupują głównie w górę i wolnych). Rundy pętli AI
  (liczba rund rozmowy): 1: 45 %, 2: 33 %, 3: 8 %, 4: 9 %. Kontrakcja obecnego klubu 3-8 na sezon (zostaje 0-3).
  Gracz: rundy 2-5, 3-4 w 75 % (test).
- Sprzeciw dyrektora i weto: docs/transfery.md, „Oferty klub-klub”, punkt „Sprzeciw dyrektora”.
- `npm run perf` (ten sam komputer, przed / po): sezon 10,5-10,7 s / 10,3-10,5 s (szum), system transfers 700 / 750-770 ms
  (+7-10 %).

### Nastawienie w Transferach (ocena dyrektora, Nov 25, 2026)
- Kafelek „Nastawienie” na karcie i kolumny list w Transferach pokazują wynik bramki rozmów (`talkGate`) tak, jak widzi go
  dyrektor sportowy gracza (`directorTalkView`, `DIR_VIEW`): błąd N(0; 0,15 + 0,55 (1 - q)), q ze Znajomości rynku (RYN),
  stały dla zawodnika w danym oknie [SZAC]. Słowa: chętny, otwarty, do przekonania, niechętny, odmówi rozmów. Własny zawodnik:
  dawny wskaźnik `playerWillingness`. Dobry dyrektor rzadko się myli, słaby czasem pokaże „chętny” przy odmowie rozmów.

### Obietnica roli: sprawdzanie minut (Nov 25, 2026)
- Mecze klubu bez sparingów (`clubGames`, `moveWish.js`): wcześniej sparingi zaniżały udział minut (lipiec, przerwa zimowa).
- Mecze opuszczone przez kontuzję albo pauzę nie liczą się zawodnikowi (`p.season.miss`, `season.js applyResult`).
- Próg cierpliwości z charakteru i losu (`promiseTolerance`, `PROMISE_TOL`): ostrzeżenie, gdy udział < wymagany x tol,
  tol = 0,75 + 0,02 (ambicja - 10) + 0,02 (temperament - 10) - 0,025 (cierpliwość - 10) - 0,015 (profesjonalizm - 10)
  + N(0; 0,04) w miesiącu, w granicach 0,6-0,9 [SZAC].

### Premia za podpis jako osobny warunek (Nov 25, 2026)
Zgłoszenie: przy przedłużeniu zawodnik godził się na 0 zł za podpis, bo premia była tylko częścią wartości oferty. Ekspert od kontraktów w polskich ligach: premia za podpis jest częsta w Ekstraklasie (ok. 40-60 % umów kluczowych zawodników), rzadsza w 1 Lidze (20-35 %), rzadka w 2 Lidze (10-20 %), wyjątkowa w III i IV lidze.
- `SIGN_MIN`, `signOnMin` w `src/career/negotiation.js`, minimum w `d.hidden.signMin`, sprawdzenie w `propose` (`_signMin`).
- Powody (zmienione Dec 6, 2026, rozdz. 19: wolny transfer już nie jest powodem, twarda blokada tylko gwiazda i rekin): twardy agent (rekin), wolny transfer, gwiazda (reputacja 55+), oferta konkurencji, chciwość 14+, 29+ przy ostatnim dużym kontrakcie, młody talent (do 21 lat, potencjał +3) chciwy albo z twardym agentem. Bez powodu: szansa 25 % (Ekstraklasa, 1 Liga), 10 % (2 Liga), inny agent +10 pp. Młody bez talentu i bez chciwości: zgoda na 0. Niższe ligi: powód działa w 45 % (1 Liga), 25 % (2 Liga). III i IV liga: bez wymogu.
- Minimum w pensjach tygodniowych (cel): zwykle 4 / 2 / 1, mocny powód 10 / 6 / 3, ostatni duży kontrakt 8 / 4 / 2; chciwy x1,5, lojalny x0,5; przedłużenie z podwyżką pensji 20 %+: połowa.
- Oferta poniżej minimum (od Dec 6, 2026 tylko gwiazda i rekin, rozdz. 19): kontroferta z premią i spadek nastroju (-4); druga taka oferta: zerwanie rozmów (spór o pieniądze, przy transferze blokada 14-60 dni). Klub AI dokłada premię w granicach budżetu.
- Pomiar (przedłużenia, ziarno 5): wymaga premii Ekstraklasa 58 % (średnio 7 pensji tygodniowych), 1 Liga 35 % (3), 2 Liga 16 % (1,6), III i IV liga 0. Testy: `tests/signOn.test.mjs`; starsze testy negocjacji wyłączają wymóg (`SIGN_MIN.on = false`).

## 17. Przedłużenie kontraktu o okres (Dec 4, 2026, paczka 1)

- Przy przedłużeniu (`kind: 'renew'`) `o.years` to okres przedłużenia, nie długość całej umowy. `buildContract(o, data,
  { extendFrom })`: nowy koniec = rok końca obecnej umowy (`d.curUntil`, nie wcześniej niż koniec bieżącego sezonu)
  + `o.years`, 30 czerwca; najwyżej 5 lat od dziś. Podpisanie nowego kontraktu bez zmian.
- Dawny błąd: jesienią „1 rok” dla umowy do 30 czerwca dawał tę samą datę końca (lata liczone od początku sezonu).
  Wiosną dawna i nowa reguła dają to samo.
- Te same zasady u klubów AI (aiNegotiate używa tej samej sesji); domyślny okres w oknie rozmów: do 23 lat 3, do 29 lat 2,
  starsi 1 (w granicy zarządu). Kluby AI biorą okres z wieku jak przy podpisaniu (do 23 lat 4, do 29 lat 3, do 32 lat 2, starsi 1).
- Limit zarządu z wieku (`maxYearsFor`: 33+ rok, 31-32 dwa, 29-30 trzy, bramkarze o rok dłużej) przy przedłużeniu oznacza
  najdłuższe przedłużenie; tekst weta: „zarząd przedłuży kontrakt najwyżej o 1 rok” (`caps.kind`).
- Okno rozmów: „Przedłużenie umowy” z opcjami „o 1 rok”, „o 2 lata”…, pod spodem „Nowy koniec umowy” (odświeżany przy
  zmianie wyboru), w podsumowaniu oferty „przedłużenie o 1 rok”, w wypowiedziach „kolejny rok”, „kolejne 2 lata”.
- Sprawa kierownika drużyny „Przedłuż kontrakt” (Pulpit, Do zrobienia) znika po przedłużeniu (nowa data jest dalej niż rok)
  i po odmowie zawodnika (`renewRefused`).
- Złote skróty `tests/bitGolden.test.mjs` przeliczone (kluby AI przedłużające w trakcie sezonu). Testy: `tests/renewExtension.test.mjs`.
- Decyzja właściciela (wariant B, Dec 4, 2026): zawodnik 33+ dostaje przedłużenie (najwyżej o rok z limitu zarządu;
  bramkarz o dwa, jak w `maxYearsFor`) tylko wtedy, gdy do końca umowy zostało najwyżej 12 miesięcy
  (`OLD_RENEW = { age: 33, months: 12 }` [SZAC], `oldRenewBlock` w `src/career/negotiation.js`). Wcześniej rozmowy
  kończą się powodem `oldRenew` i tekstem „Zarząd przedłuża umowy zawodników 33+ dopiero w ostatnim roku kontraktu
  (rozmowy od …)”; ten sam tekst w karcie kontraktu i w menu zawodnika. Sprawdzenie jest w `openNegotiation`, więc
  obejmuje też kluby AI (kontrakcja w `proposals.js`, prośba o transfer w `moveWish.js`, `aiRenewals`).
- Ocena oferty przy przedłużeniu: `prefs.idealYears` to idealne przedłużenie = idealna długość umowy z `elementPrefs`
  minus pozostała część obecnej umowy (zaokrąglone, 1-5). Kara za długość porównuje więc okres przedłużenia.
- Przedłużenie nigdy nie skraca umowy; gdy granica 5 lat od dziś nie pozwala przesunąć końca, okno pokazuje ostrzeżenie
  „przedłużenie nie zmieni końca umowy” (`renewUntilText`).
- Złote skróty przeliczone ponownie po tych zmianach (kluby AI przedłużają inaczej już 1 lipca).

## 18. Oczekiwana rola z kadry klubu gracza (Dec 5, 2026, etap 1)

Decyzja właściciela (Dec 5, 2026): w rozmowach z klubem gracza zawodnik liczy oczekiwaną rolę z prawdziwej kadry
i pozycji, a nie ze stałego poziomu klubu L z danych. Rozmowy klubów AI (`aiNegotiate`) zostają przy `expectedRole`
(rozdz. 3). Od decyzji znawcy futbolu (18.6) porównania ofert liczą rolę tym samym wzorem dla każdego klubu.
Kod: `src/career/squadRole.js` (`SQUAD_ROLE`, `squadRole`, `userRole`, `userRoleCtx`, `compareRole`, `slotsFor`).
Wszystkie liczby [SZAC] w `SQUAD_ROLE`; wyłącznik `SQUAD_ROLE.on = false` przywraca dawne zachowanie (rola z L i kara
7 % za stopień).

Dlaczego: L klubu nie zmienia się po zakupach ani po awansie. W klubie wzmocnionym o 0,8 do 1,5 OVR 27-70 % kandydatów
chciało roli wyższej niż ich miejsce w składzie (np. każdy bramkarz po awansie chciał roli kluczowej), a na starcie
kariery zawodnicy pierwszej 11 w ok. 60 % chcieli tylko rotacji. Analiza i burza mózgów (znawca futbolu, trener):
scratchpad `rola/analiza.md`, `znawca.md`, `trener.md`.

### 18.1 Gdzie działa

Rozmowy (oczekiwana rola i skutki z 18.3) tylko z klubem gracza: podpis wolnego, transfer do klubu gracza, przedłużenie w klubie gracza
(`startNegotiation` w `ui/negotiationView.js`), wykup po wypożyczeniu i prawo pierwokupu (`exerciseOption`,
`matchFirstRefusal` w `career/loans.js`). Porównania dla każdego klubu z kadrą (`compareRole`, 18.6): bramka „czy chce
rozmawiać” (`talkGate` w `career/playerMind.js`, klocek roli `parts.role`), propozycje i zostać czy odejść (klocek „Rola
w drużynie” w `career/offerFactors.js` czyta `o.roleExp`; `proposals.js` `offerView`, `referenceUtility`, `counterMove`),
prekontrakty (`preContracts.js` `offerView`, `ownView`). Oferty z zagranicy i wolny bez oferty (odniesienie): dawne L.
Formularz oferty dalej podpowiada oczekiwaną rolę (już nową, `defaultDraft` z `view.expectedRole`).

### 18.2 Zasady

- Poziom kadry = średnia 11 najlepszych OVR w kadrze (z zawodnikiem) - 0,3.
- Miejsce w grupie pozycji z rankingu OVR w kadrze po dołączeniu zawodnika (przy przedłużeniu kadra z nim). Wypożyczeni
  do innych klubów się nie liczą. Grupy: BR, ŚO, boczni obrońcy (BO, WB), pomoc (DP, ŚP, OP, BP), atak (SN, NAP).
  Miejsca w pierwszej 11 z formacji (18.6, `slotsFor`); bez formacji stałe BR 1, ŚO 2, boczni 2, pomoc 3, atak 3.
  Kluczowych w grupie najwyżej tylu, ile miejsc (ŚO 2, reszta 1).
- Samoocena: OVR + 0,06 x (ego - 10), tylko w górę (`egoSelfDown: false`), tylko do miejsca w rankingu. Wzór symetryczny
  (skromni z ego poniżej 10 niżej) obniżał „ławka jako rotacja” do 51-66 % w Widzewie (cel ponad 75 %); `egoSelfDown: true`
  go przywraca.
- Zawodnik uniwersalny: najlepsze miejsce spośród grup, w których traci najwyżej 0,5 OVR (ocena na pozycji `ovrAt` x
  `posEff(biegłość)`, biegłość co najmniej 70 %). Konkurenci liczą się tylko w swojej grupie naturalnej.
- Kluczowy: najlepszy w grupie (ŚO: jeden z dwóch najlepszych) i OVR >= poziom kadry + 0,8. Podstawowy: w pierwszej 11.
  Rotacja: pierwszy zmiennik w grupie (III i IV liga: także drugi). Rezerwowy: dalej. Do 21 lat zmiennik i dalej:
  perspektywiczny.
- Bramkarze: drugi rotacja, gdy traci do pierwszego najwyżej 0,5 OVR albo w III i IV lidze, inaczej rezerwowy; trzeci
  rezerwowy.
- Ego 15+: +1 stopień od prawdziwego miejsca, gdy samoocena nie dała więcej; z ławki najwyżej podstawowy; spoza kadry
  (także drugi bramkarz, który traci ponad 0,5) bez dodatkowego stopnia, zostaje miejsce z samooceną. Rola nie maleje,
  gdy ego rośnie (test monotoniczności, poprawka QA Dec 5, 2026).
- Weteran 33+: -1 stopień; z pierwszej 11 nie niżej niż rotacja.
- Wolny bez klubu (`freeSince`; bez daty, np. wolni od startu gry: od startu kariery `GAME_START`, 1 lipca 2026):
  po 90 dniach -1 stopień, po 180 dniach -2. Zawodnik z kontraktem za granicą (pula) nie jest wolny.
- OVR zawodnika albo kogoś z kadry nie jest liczbą: dawne `expectedRole`.
- Przedłużenie: rola nie niższa niż faktyczna z udziału minut w sezonie (od 3. meczu klubu: 75 %+ podstawowy, 35 %+
  rotacja), chyba że w ostatnich 365 dniach przyszedł lepszy zawodnik na jego grupę pozycji (`lastMove`).
- Kadra mniejsza niż 12 osób (z zawodnikiem): dawne `expectedRole`.

Przykłady (testy `tests/squadRole.test.mjs`): napastnik 11 przy napastnikach 13 i 12 (i skrzydłowym 11,6): rotacja,
z ego 16 podstawowy; drugi bramkarz 11,1 przy 11,5: rotacja, przy 12,0: rezerwowy; gwiazda 13,4 w klubie ze średnią 11,8:
kluczowy; 20-latek zmiennik: perspektywiczny; wolny 8 miesięcy, czwarty w pomocy: rezerwowy.

### 18.3 Skutki w rozmowach z klubem gracza

Sesja z rolą z kadry ma `d.sr = { free: dni bez klubu }` (zapisuje się z rozmową; stare zapisane rozmowy liczą jak dawniej).

| Oferta roli niższej niż oczekiwana | Skutek |
|---|---|
| o 1 stopień | kara `0,08 x T x waga_roli` (dawniej 0,07) |
| o 2 stopnie | kara `0,20 x T x waga_roli` (dawniej 0,14); zgoda tylko przy ego poniżej 14 albo wolny po 90 dniach, inaczej zawodnik żąda roli (kontroferta z rolą, w ostatniej rundzie ultimatum); po podpisie morale -2 względem zwykłego (+2 przy podpisie: 0, +3 przy przedłużeniu: +1) i uraza na 12 miesięcy (18.6) |
| o 3 stopnie (kluczowy, a w ofercie rezerwowy) | zerwanie rozmów z powodem `role` („Za niska rola w ofercie”), blokada jak po zerwaniu (rozmowy o transferze z werdyktem bramki: stałe 4 miesiące do okna, `SQUAD_ROLE.gap3.lockMonths`); wyjątek: wolny po 180 dniach albo 33+ (wtedy zasady dla 2 stopni, kara 0,35) |

Stopień to różnica `ROLE_RANK` (perspektywiczny dorosłego 1,5, do 21 lat jak rotacja); ułamki interpoluje `rolePenalty`.
„Nastrój” z decyzji wdrożony jako morale zawodnika po podpisie (od decyzji znawcy -2; nastrój rozmowy 0-100 zmienia się
o kilka punktów na rundę).

### 18.4 Pomiar (Dec 5, 2026)

Skrypt scratchpad `rola/v2.mjs` (ziarna 5 i 7): dorośli kandydaci z OVR w L-2,5..L+3 wobec kadry klubu gracza, także
kadry wzmocnionej o +0,8..+1,5 OVR. Miarka: miejsce z prawdziwego OVR w grupach z 18.2 (drugi bramkarz na ławce tylko
przy stracie do 0,5). Zawyżona rola = wyższa niż wynika z miejsca.

| Klub (ziarno 5) | Zawyżone przed / po | 11 podst. lub klucz. przed / po | Ławka rotacja przed / po | Poza rezerwowy przed / po |
|---|---|---|---|---|
| Widzew | 4,4 / 4,0 % | 42 / 99 % | 44 / 85 % | 94 / 99 % |
| Widzew +0,8 | 27 / 7,1 % | 74 / 100 % | 70 / 81 % | 65 / 97 % |
| Widzew +1,5 | 70 / 6,7 % | 100 / 100 % | 45 / 79 % | 24 / 97,5 % |
| Legia | 15 / 4,0 % | 45 / 100 % | 20 / 88 % | 78 / 99 % |
| GKS Tychy | 11 / 4,3 % | 85 / 98 % | 30 / 89 % | 78 / 96 % |
| GKS Tychy +1,2 | 45 / 4,4 % | 100 / 97 % | 40 / 90 % | 31 / 96 % |
| Weszło | 3,9 / 4,6 % | 69 / 99 % | 43 / 91 % | 100 / 90 % |
| Weszło +1,5 | 47 / 4,0 % | 100 / 99 % | 38 / 90 % | 26 / 96 % |

Tabela po poprawce QA (ego spoza kadry: miejsce z samooceną). Ziarno 7 przed poprawką: zawyżone po 2,3-4,4 %, pierwsza 11
98-100 %, ławka 71-91 % (Widzew +1,5: 71 % przy 14 zawodnikach na ławce), poza składem 90-99 %. Zawyżenia po zmianie to
głównie ego 15+ (zamierzone +1 stopień) i samoocena (ego 15+ spoza kadry może wejść na ławkę).
Cele: zawyżone poniżej 5 % (niespełnione w Widzewie wzmocnionym w ziarnie 5: 6,7-7,1 %, przed poprawką QA 5,5-5,6 %),
pozostałe spełnione.
Pensja (kontroferta na ofertę rynkową na punkt OVR): z rolą oczekiwaną bez zmian (1,000), z rolą wg miejsca 0,994-1,003
(cel ±3 %). Kluby AI: złote skróty `tests/bitGolden.test.mjs` bez zmian przy włączonej i wyłączonej zmianie.

### 18.5 Do decyzji, później (etap 2)

- Rozliczanie obietnic roli z nowymi rolami (okno meczów, karencja, co nie jest złamaniem, raport miesięczny dla gracza;
  propozycje w `rola/trener.md` rozdz. 3).
- Rola z kadry w rozmowach klubów AI (AI zawsze obiecuje oczekiwaną rolę; przy rolach z kadry trzeba liczyć wolne miejsca
  po obietnicach) i pomiar wielu sezonów (wolni bez klubu, złamane obietnice AI, dryf L).
- Powrót po kontuzji, reputacja gwiazdy, agent rekin (dopłata za obniżony stopień).
- Skrzydłowy SN w formacji bez SN (np. 4-2-3-1: atak 1 miejsce): rywalizuje o miejsce napastnika; do obserwacji.

### 18.6 Decyzje znawcy futbolu (Dec 5, 2026, przekazane przez właściciela)

1. Porównania ofert, wariant A: rola tym samym wzorem dla każdego klubu z kadrą (`compareRole`; klub AI: jego prawdziwa
   kadra po dołączeniu zawodnika), w bramce „czy chce rozmawiać”, propozycjach, prekontraktach i „zostać czy odejść”.
   Rozmowy AI (`aiNegotiate`) bez zmian. Wyłącznik `SQUAD_ROLE.compareAll` (false: tylko klub gracza, jak po etapie 1).
   Dlaczego: klub gracza oceniany po kadrze, a rywal po stałym L dawał fałszywą przewagę gracza (zasada: te same reguły).
2. Rola niższa o 2 stopnie, wariant B łagodny: morale -2 względem zwykłego bonusu (`gap2.morale`) i uraza w kontrakcie
   (`contract.roleGrudge`, 12 miesięcy): przy udziale minut w sezonie poniżej 35 % miesięczne ryzyko prośby o transfer
   x1,5 (`monthlyHazard`, ok. 3 miesiące zamiast 5); uraza znika po 2 miesiącach z rzędu z 50 %+ minut (`grudgeMonth`,
   1. dnia miesiąca w `requestsMonth`) albo po 12 miesiącach. Ego 14+ nadal odmawia 2 stopni. Liczby w `SQUAD_ROLE.grudge`.
3. Miejsca w pierwszej 11 z formacji, wariant B z ochroną (`SQUAD_ROLE.formSlots`, `form`): klub gracza: formacja
   najczęstsza w ostatnich 8 meczach o stawkę (dziennik analizy rywali `game.scouting.log`), zmiana dopiero, gdy nowa
   zagrała co najmniej 5 z 8 (pamięć `game.roleForm`); przed 8 meczami domyślna 4-2-3-1. Klub AI: formacja w zgraniu
   (`game.training.clubs[id].form`), bez niej stałe miejsca. Np. 4-4-2: BR 1, ŚO 2, boczni 2, pomoc 4, atak 2; 4-3-3:
   pomoc 3, atak 3; 4-2-3-1: pomoc 5, atak 1. Ławka bez zmian (1 zmiennik na grupę, III i IV liga 2).

Pomiar (scratchpad `rola/v3.mjs`, ziarno 5, 250 dorosłych kandydatów z innych klubów, wszyscy rywale z tej samej ligi):
średnia różnica stopni roli (klub gracza - klub AI). Fałszywa przewaga z różnych wzorów (przed - po): Widzew +0,20,
Legia +0,18, GKS Tychy +0,23, Weszło +0,40; po zmianie 0 (oba kluby tym samym wzorem; zostaje tylko różnica kadr:
Widzew +0,04, Legia -0,80, GKS Tychy -0,60, Weszło -0,34). Role w klubie gracza (`rola/v2.mjs`, Widzew w 4-2-3-1,
4-3-3 i 4-4-2): pierwsza 11 jako podstawowy/kluczowy 97-100 %, ławka jako rotacja 78-92 %, poza składem rezerwowy
90-99 %, zawyżone 3-9 % (najwięcej Widzew wzmocniony w 4-4-2: 8,9 %). Złote skróty `tests/bitGolden.test.mjs`
przeliczone od 2026-08 (kluby AI w porównaniach), także skróty krótkiego sezonu (`tests/enginePipeline*.golden.json`,
pole `season`); przy `SQUAD_ROLE.on = false` dawne skróty. Bramka: przy roli z kadry odmowy zadowolonych (kontrakt 3+ lata,
gra regularnie) spadły z 58 % do 51 % (cel 55-70 %, `tests/playerMind.test.mjs`); waga długiego kontraktu w bramce
`PM.stay.contractSR` 2,0 zamiast 1,8 (tylko przy `compareAll`) daje 61 %. Czas sezonu (`npm run perf`, ten sam
komputer) ok. +5 % przy włączonej zmianie.

## 19. Wolny zawodnik, agent i premia za podpis: decyzje znawcy rynku (Dec 6, 2026)
Zgłoszenie właściciela: oferta z wysoką pensją odrzucana tylko z powodu premii za podpis; analiza zewnętrzna porównała decision flow z rynkiem. Część punktów już była w grze (czas bez klubu `dFree`, prawdziwe oferty konkurencji, namysł 2-4 dni, decyzja oddzielona od akceptacji, typ „Bez agenta”). Wdrożone 4 zmiany, liczby od znawcy rynku agentów [SZAC]:
- **A. Premia za podpis.** Twarda blokada (kontra i zerwanie po 2 razach) tylko gwiazda (reputacja 55+) albo agent-rekin (`signOnHard`, `d.hidden.signHard`). U reszty niedobór premii to kara w wycenie (`signShortPenalty`): niedobór x1,25 (chciwy x1,5, lojalny x1,0) rozłożony na tygodnie kontraktu, do nadrobienia pensją. Wolny zawodnik nie jest już mocnym powodem. Wymóg maleje z dniami bez klubu (`SIGN_MIN.decay`): do 30 dni x1, 30-90 x0,5, 90+ 0; gwiazda i rekin (`decayHard`): do 60 dni x1, 60-150 x0,6, 150+ x0,3.
- **B. Próg obrazy** (74 % celu z korektą ego i temperamentu) obniżony o `insultDrop`: 1 miesiąc bez klubu 2 pp, 3 miesiące 6, 6 miesięcy 10, 9 miesięcy 13, najwyżej 14; wiek do 22 lat x0,6, 30-33 x1,3, 34+ x1,6.
- **C. Prowizja agenta** nie zmienia wyceny zawodnika. Zmienia nastrój rozmowy (`feeMood`, `FEE_MOOD`): 75 % oczekiwanej -6, 50 % -15, 25 % -25, 0 -35 (rekin x1,5, rodzinny x0,5); hojnie 125 % +4, 150 %+ +6 (rekin x1,25, rodzinny x0,33). Liczy się zmiana względem poprzedniej rundy (podniesienie prowizji oddaje nastrój). Rekin zrywa rozmowy przy prowizji poniżej 50 % i nastroju poniżej 25 (50 % na rundę). Prowizja poniżej 75 % trafia do kontroferty jako żądanie agenta.
- **D. Rekomendacja agenta w namyśle** (`agentAdvice`, `THINK.agent` w `src/career/proposals.js`): raz na propozycję gracza; agent się wypowiada: rekin 85 %, rozsądny 60 %, rodzinny 40 %, bez agenta nigdy. Odradza przy prowizji poniżej 75 % albo innej ofercie (rekin 70 %, inni 50 %); popiera przy prowizji powyżej 125 % albo 90+ dniach bez klubu (+0,1); po 180 dniach bez klubu nie odradza. Przesunięcie decyzji: za rekin +0,3, rozsądny +0,2, rodzinny +0,15; przeciw -0,4 / -0,3 / -0,2. Rodzina i agent razem najwyżej +-0,5 (`talkShift`). Notatka w W toku: „Agent namawia…”, „Agent odradza…”, „Agent zostawia decyzję zawodnikowi.”
- Kontrola jakości (Dec 6, 2026), poprawki: agent nie przyjmuje warunków z prowizją poniżej 50 % oczekiwanej (rekin 75 %), wraca z żądaniem prowizji (`FEE_MOOD.block`); klub AI i domyślne pole formularza płacą prowizję wg typu agenta; po ustępstwie, które zeszło do oferty, zgoda (bez żądania z ujemną premią); dopłata premii liczy też zmniejszenie kary niedoboru (`signOnTopUp`); zerwanie przez prowizję przy transferze to spór o pieniądze (blokada 14-60 dni); etykieta „Agent zerwał rozmowy: za niska prowizja”; agent wypowiada się po innej ofercie albo dzień przed decyzją; stary zapis rozmowy: rekin dostaje twardy wymóg.
- Prowizja, decyzja ekspertów futbolu i transferów (Dec 6, 2026, po pytaniu właściciela „czy za ostro”): pierwsza runda z niską prowizją to ostrzeżenie (`FEE_MOOD.warn`: 0 % -12, 25 % -9, 50 % -5, 75 % -2) i żądanie prowizji; kolejne rundy poziom `low` (0 % -28, 25 % -20, 50 % -11, 75 % -5), od 3. rundy przy prowizji < 50 % dodatkowo -4 na rundę; rekin zrywa dopiero po ostrzeżeniu; przedłużenie: kary x0,75 przy umowie ponad 12 miesięcy, x1,0 przy 6 i mniej. Naprawiona pętla: przy dobrych warunkach i za niskiej prowizji agent w ostatniej rundzie stawia ultimatum z prowizją, przy złym nastroju albo odrzuconym ultimatum zrywa. Pomiar (200 rozmów, pensja 105 % celu, prowizja 0): rozsądny 1. runda nastrój ok. 50 i żądanie, zerwanie w 4-6 rundzie; rekin zerwanie w 2-5 rundzie.
- Notatki namysłu (redaktor tekstów, Dec 6, 2026): „rozmowa z rodziną” zastąpiona otoczeniem zawodnika (bliscy, partnerka, szkoła dzieci, rodzinne strony); rodzinne strony: za (szansa x1,5), mocno przywiązany i klub daleko: przeciw, inaczej neutralnie bez wpływu; brak zdarzenia, gdy obecny klub jest w tym samym regionie; najwyżej 2 razy na namysł, bez powtórek wariantu; W toku pokazuje 2 ostatnie notatki; agent zamiast „odradza” mówi „radzi poczekać na inne propozycje”.
- Pomiar QA (1200 rozmów AI, przed zmianami QA): podpisane 33 % -> 34 %, średnia premia za podpis AI 43,7 -> 29,1 tys. zł, zerwania „premia” 11 % -> 6 %.
- Testy: `tests/signOn.test.mjs`.
