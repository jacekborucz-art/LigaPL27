# Silnik transferów: proces, prekontrakty, nastawienie, prośby o transfer, zagranica

Opracowanie: Nov 13, 2026. Wszystkie liczby oznaczone [SZAC] to wartości balansowe do strojenia.
Kod: `src/career/transferDeals.js`, `src/career/preContracts.js`, `src/career/mindset.js`,
`src/career/moveWish.js`, `src/career/foreignMarket.js`, `src/career/transferSystem.js` (system dnia „transfers”,
kolejność 53), widok `src/ui/transferDealsView.js` (zakładka Transfery, W toku), style `.td-` w `src/styles/transfers.css`.
Kalibracja: `node tools/transfery-kalibracja.mjs [klub] [ziarno] [sezony]`. Wypożyczenia są osobnym modułem (nie tutaj).

## 1. Transfer jako proces

Źródło etapów: Sky Sports, „How does a transfer work?”
(https://www.skysports.com/football/news/10558620/how-does-a-transfer-work).

Transakcja (`game.market.deals[]`) przechodzi etapy: porozumienie klubów, warunki osobiste, testy medyczne,
certyfikat ITC i podróż (tylko zagranica), ogłoszenie, zgłoszenie. Może upaść: warunki, testy medyczne,
koniec okna, wycofanie się strony.

| Rodzaj | Warunki | Testy | ITC i podróż | Ogłoszenie | Razem |
|---|---|---|---|---|---|
| Krajowy (gracz) | 1-2 | 1 | 0 | 0-1 | 2-4 dni |
| Zagraniczny | 2-4 | 1 | 1-3 | 1 | 5-9 dni |
| Wolny zawodnik | 0-2 | 1 | 0 | 0-1 | 1-4 dni |
| AI-AI | 0-1 | 1 | 0 | 0-1 | 1-3 dni |

- Czasy losowane raz przy założeniu z `Rng('deal:${seed}:${id}')`, zdarzenia (testy, termin okna) z osobnych ziaren
  tej samej transakcji, więc przebieg jest taki sam po zapisie i wczytaniu.
- Do zgłoszenia zawodnik zostaje w starym klubie na starej pensji. Od testów medycznych `p.transfer.hold = true`:
  `isAvailable` (src/career/squad.js) i studio meczowe go pomijają, kluby AI go nie wystawiają, a asystent zdejmuje
  go ze składu gracza przed meczem (`refreshTactics`).
- Zawodnik z otwartą transakcją nie dostaje innych ofert (oferty gracza, kluby AI, zagranica, prekontrakty).
  Odstępne w otwartych transakcjach (i w propozycjach w toku, rozdz. 10) jest zarezerwowane w budżecie kupującego,
  a zawodnik w drodze liczy się do limitu kadry.
- Testy medyczne: `pFail = 0,01 + 0,004 max(0, 10 - ODP) + (uraz ? 0,20 : 0) + (wiek >= 31 ? 0,01 : 0)`,
  ODP to ukryty atrybut odporności na urazy (`p.hidden.ODP`). Przy porażce 50 % renegocjacja (kwota -15 %),
  50 % koniec transakcji. Kupiec AI przy urazie ponad 28 dni wycofuje się w 70 %.
- Ostatni dzień okna: transakcje po testach medycznych są zgłaszane („zgłoszony w ostatniej chwili”) z ryzykiem
  porażki 5 % (krajowe) albo 12 % (zagraniczne); transakcje przed testami upadają. Kluby AI skracają etapy, żeby
  zdążyć; kluby zagraniczne nie zaczynają transakcji w ostatnich 3 dniach okna.
- Morale: +1, gdy zawodnik idzie do wyraźnie większego klubu (reputacja +10). Gdy gracz wstrzyma sprzedaż:
  morale -2 i niezadowolenie z szansą `0,3 + 0,03 (ambicja - 10)`.
- Listy w poczcie tylko dla transakcji gracza: „Porozumienie z X w sprawie Y”, „Y przeszedł testy medyczne”,
  „Y jest już w mieście” (zagranica), „Oficjalnie: Y zawodnikiem klubu X”, „Transfer Y upadł (powód)”.
  Transakcje AI-AI trafiają tylko do tygodniowego podsumowania rynku.
- `completeTransfer` (src/career/transfers.js) jest ostatnim krokiem. Udane rozmowy (gracza i klubu AI) to propozycja
  dla zawodnika, który namyśla się 2-5 dni (rozdz. 10); po jego zgodzie transakcja zaczyna się od testów medycznych.
  Wyjątki: działania zarządu przy limicie kadry (src/career/squadLimitSystem.js) zostają natychmiastowe, bo zarząd
  liczy kadrę od razu po działaniu; prekontrakty, wypożyczenia i prawo pierwokupu bez namysłu; sprzedaż za granicę
  ma własny etap warunków osobistych (2-4 dni).

## 2. Prekontrakty (umowa od 1 lipca)

Źródło: FIFA RSTP art. 18.3, opis w Goal
(https://www.goal.com/en/news/what-is-pre-contract-football-when-can-players-sign-them/blt5d41e839dacbcd34).
Zawodnik może podpisać umowę z innym klubem, gdy do końca kontraktu zostało najwyżej 6 miesięcy (kontrakty do
Jun 30: od Jan 1). Rozmowy o przedłużeniu z własnym klubem zaczynają się wcześniej (18 miesięcy,
`RENEW_WINDOW_MONTHS`), to inna reguła.

- Kto proponuje: gracz (karta zawodnika, przycisk „Umowa od Jul 1”, ekran rozmów w trybie prekontraktu, bez odstępnego),
  kluby AI (raz w miesiącu Jan-May, najwyżej jedna propozycja, gdy klubowi brakuje zawodników z kontraktem na
  przyszły sezon w grupie pozycji), kluby zagraniczne (zawodnicy z reputacją >= 45).
- Rozłożenie w czasie (Dec 4, 2026, paczka 1): każdy klub AI i każda oferta z zagranicy ma swój dzień miesiąca 1-28
  (`preDayOf`, ziarno gry, klub albo zawodnik, miesiąc; `PRE.spreadDays`), zamiast wszystkich propozycji 1. dnia.
  Zawodnik rozpatruje ofertę najwcześniej `PRE.think` = 5 dni po jej złożeniu [SZAC]. Pomiar (Widzew, ziarno 5): przed
  zmianą 1 stycznia 115 propozycji, 4 stycznia (pierwszy poniedziałek) 29 podpisów, 1-3 stycznia 0 podpisów; po zmianie
  1-3 stycznia 15 propozycji, 2-6 propozycji dziennie przez cały miesiąc, podpisy w kolejne poniedziałki (10, 10, 5),
  w styczniu 25 podpisów (było 32), w lutym 30 (było 28). Wolni zawodnicy: w styczniu bez podpisów i przed, i po
  (poza oknem tylko przy wyraźnej potrzebie, `aiLateWeek`), od 1 lutego (okno) kilka dziennie.
- Przyjęta oferta klubu AI za zawodnika gracza (sprawdzone w paczce 1, bez zmian): zawodnik rozpatruje warunki
  3-5 dni (`THINK`, `makeProposal`), w ostatnim dniu okna odpowiada od razu; zagranica: etap warunków osobistych
  w transakcji (kilka dni). Test: `tests/aiContractSpread.test.mjs`.
- Art. 18.3 wymaga poinformowania obecnego klubu: gracz dostaje list „Agent: X pyta o Y”, potem ostrzeżenie
  „Y rozmawia z X” (ostatnia szansa na przedłużenie) i „Y podpisał umowę z X od Jul 1, 2027”.
- Decyzja zawodnika w poniedziałki od stycznia, oferty porównane z ofertą własnego klubu:
  `U = moneyW ln(pensja/pensja_ref) + 0,03 (rep klubu - rep zawodnika) ambW + 0,25 roleW (rola - 2) + 0,3 Europa
  + (zagranica ? 0,5 chęć wyjazdu : 0) + (własny klub ? 0,04 (lojalność - 10) + 0,004 (zaufanie - 50) : 0) + N(0; 0,08)`,
  szum z `Rng('prekontrakt:${seed}:${pid}:${tydzień}')`. Podpis najlepszej oferty, gdy `U >= T`,
  `T = 0,6 - 0,08 x miesiące od Jan 1 - 0,4 D`, i gdy jest lepsza od oferty własnego klubu.
  Cechy: moneyW i roleW z `elementPrefs` (src/career/personality.js), ambW = 1 + 0,05 (ambicja - 10),
  chęć wyjazdu z ambicji, ryzyka i przywiązania (nastawienie „zagranica” = 1).
  Ofertę pozostania ma zawodnik gracza zawsze, zawodnik AI tylko wtedy, gdy klub AI przedłużyłby jego kontrakt
  (te same kryteria co `aiRenewals`).
- Po podpisie `p.preContract = { club, foreign, start: 'YYYY-07-01', signedOn, contract }`: brak innych ofert,
  brak przedłużenia (rozmowy zwracają powód `preContract`), znacznik „porozumienie z X od Jul 1, 2027”.
- Zimą obecny klub może sprzedać zawodnika wcześniej tylko do klubu z prekontraktu, cena
  `wartość x 0,25 x miesiące do końca / 6`. Kluby AI robią to z szansą 0,25 w tygodniu, gdy brakuje im zawodników
  na tej pozycji; gracz dostaje ofertę albo sam ściąga zawodnika przyciskiem w karcie.
- 1 lipca rollover przenosi zawodników do nowych klubów przed wygaśnięciem kontraktów (zagranica: `p.abroad`,
  `clubId = null`, zawodnik zostaje w świecie gry dla historii). Premia za podpis i prowizja agenta księgowane 1 lipca.
  Klub, który spadł do III ligi, traci umowę.
- Ograniczenia gracza: najwyżej 4 aktywne prekontrakty, kadra na przyszły sezon (kontrakty po Jun 30 i prekontrakty)
  nie większa niż maksimum kadry, progi zarządu jak przy transferze, prekontraktu nie da się zerwać.
- „Spakowana walizka”: modyfikator gry `transferMind` (src/engine/modifiers.js) dla zawodnika z umową w innym
  klubie, `clamp(-0,03 (12 - profesjonalizm), -0,25, +0,05)` punktu atrybutu; Lider co najmniej +0,02.

## 3. Nastawienie D (gotowość do zejścia poziom niżej)

Poniedziałki, `p.stepDown` w zakresie 0-1:
`D = clamp(D_wiek + D_bez klubu + D_brak ofert + D_charakter, 0, 1)`.

- `D_wiek`: 33+ lat 0,2; 30-32 lat 0,1.
- `D_bez klubu = 0,6 (1 - exp(-m/τ))`, m miesiące bez klubu, τ: do 21 lat 3, 22-27 lat 5, 28-31 lat 4, 32+ lat 2,5.
- `D_brak ofert = min(0,4; 0,08 x miesiące od Jan 1 bez oferty na jego poziomie)`, tylko przy kontrakcie
  kończącym się w tym sezonie.
- `D_charakter = -0,015 (ambicja - 10) - 0,01 (ego - 10) + 0,01 (lęk przed niepewnością - 10)
  - 0,05 clamp(POT - OVR, 0, 4)`, Ambitny -0,1, Spokojny +0,05.
- W `willingnessToJoin`: różnica reputacji pomniejszona o 25 D, próg twardej odmowy 30 + 20 D, kara za niższą ligę
  x (1 - D). Powód w karcie: „Długo bez klubu, obniżył wymagania” albo „Brak ofert, obniżył wymagania”.
- Wolny zawodnik: `żądanie_eff = max(0,6 rynek, żądanie x (1 - 0,45 D_bez klubu))`. W rozmowach gracza podstawą
  jest pensja rynkowa klubu, obniżana tym samym wzorem. `p.freeSince` ustawiane także w `addFreeAgents` i przy
  rozwiązaniu kontraktu.
- Emerytura: wolny zawodnik 32+ po 6 miesiącach bez klubu kończy karierę z szansą 0,15 w miesiącu.

## 4. Prośby o transfer i kupcy z zagranicy

Prośba (`p.moveWish`) powstaje po odrzuconej ofercie (jeden rzut z pamięcią, niżej) albo z ryzyka miesięcznego.
Od Nov 21, 2026 zawodnik pamięta odrzucone oferty i podwyżki (`p.wishMemory`, `src/career/wishMemory.js`), więc
nie ma pętli „podwyżka = reset, oferta = nowa prośba”. Wszystkie liczby [SZAC].

Pamięć zawodnika: `p.wishMemory = { rejects: [daty], lastRoll, lastRaise, raises: [daty], lastTalk, calmUntil, mood,
moodSince, dream, grudge, waitUntil, settle: { from, months, forced } }`. Stary zapis bez pola: brak wspomnień
(wszystkie czynniki 1), pole powstaje przy pierwszej odrzuconej ofercie albo przedłużeniu.
Stany: spokojny (przyjął odmowę), rozczarowany (zostaje, ale pamięta: bez listu, morale -2, dopisek w karcie),
cicha i oficjalna prośba (jak wcześniej), czeka (obietnica zgody na transfer).

Odrzucona oferta (klub o reputacji co najmniej o 10 wyższej albo oferta z zagranicy z pensją >= 1,5 obecnej;
zawodnik klubu AI dowiaduje się o odrzuconej ofercie z zagranicy w 50 % przypadków):
- jeden rzut `u` (`Rng('prosba-odrzucenie:${seed}:${pid}:${data}')`): `u < Pc` cicha prośba; `u < Pc + Pr`
  rozczarowany; reszta spokojny na 4-8 miesięcy (`calmUntil`, kolejne oferty x0,5 do Pc). Najwyżej jeden rzut na
  zawodnika na 30 dni; kolejna oferta w tym czasie tylko eskaluje stan: rozczarowany prosi po cichu o transfer,
  spokojny zostaje spokojny. Rozczarowany nie uspokaja się od kolejnej odmowy;
- `Pc = clamp(P0 x fSpokój x fPamięć x fSkok x fPora, 0, 0,65)`, `P0 = 0,25 + 0,03 (ambicja - 10) + 0,02 (ego - 10)
  - 0,03 (lojalność - 10) + (rep zawodnika - rep klubu > 15 ? 0,15 : 0) + (21-27 lat ? 0,1 : 0)` (dawny człon -0,15
  za świeży kontrakt zastąpił fSpokój);
- `Pr = clamp(0,30 + 0,02 (ambicja - 10) + 0,015 (ego - 10) - 0,02 (lojalność - 10), 0,1, 0,5) x (1 - Pc)`;
- czas spokoju po nowym kontrakcie: `D = clamp(9 + 0,5 (lojalność - 10) + 0,3 (cierpliwość - 10) - 0,4 (ambicja - 10),
  4, 14)` miesięcy; po podwyżce wymuszonej prośbą `D x q`, `q = clamp(0,6 + 0,04 (chciwość - 10) - 0,05 (ambicja - 10),
  0,25, 1,1)`, najmniej 2 miesiące. `fSpokój = 1 - 0,8 x max(0, 1 - m/D)`, m = miesiące od kontraktu (tuż po
  podpisie 0,2, po D miesiącach 1). Liczy się każdy kontrakt z datą podpisu (przedłużenie gracza i AI, transfer),
  kontrakty startowe nie;
- pamięć: `n` = odrzucone oferty w 12 miesiącach (starsze niż 6 miesięcy z wagą 1/2), `k = 0,04 (ambicja - 10)
  + 0,03 (ego - 10) - 0,04 (lojalność - 10) - 0,02 (cierpliwość - 10)`, `fPamięć = clamp(1 + n k, 0,3, 2)`: ambitnego
  kolejne odmowy złoszczą, lojalnego uspokajają;
- skok: `fSkok = clamp(0,5 + (rep kupca - rep klubu)/30, 0,4, 1,6) x (pensja >= 1,5 obecnej ? 1,2 : 1)`;
- pora („poczekam do lata”): oferta w ostatnich 10 dniach okna: `fPora = 0,6`, `Pr x1,5`; rozczarowany dostaje
  `waitUntil` = otwarcie następnego okna (do tego dnia bez prośby z ryzyka, potem w oknie ryzyko x2);
- oferta marzeń (24-29 lat, kupiec >= rep klubu + 25, pierwsza taka): `fSpokój = max(fSpokój, 0,8)`, `fSkok x1,3`.
  Odrzucenie zapisuje `dream` i urazę (+10 do urazy w relacji z klubem, `negotiation.js`, wygasa z połową co
  `GRUDGE_HALF_LIFE_DAYS`, obniża chęć przedłużenia). Kolejna oferta tego poziomu działa z wagą 0,7
  (`fSpokój >= 0,56`, `fSkok x1,21`).

Ryzyko miesięczne (1. dnia miesiąca, `Rng('prosba-transfer:${seed}:${pid}:${YYYY-MM}')`):
`h = base x f_rep x f_ławka x f_odmowa x f_wiek x f_charakter x f_miesiąc x fSpokój x fPamięć x f_nastrój`
(najwyżej 0,08), f_rep = 1 + max(0, rep zawodnika - rep klubu - 10)/10, f_ławka 2,5 (udział minut < 0,35 przy >= 6
meczach), f_odmowa 3 (odmówił przedłużenia), f_wiek 1,5 (21-27) albo 0,5 (31+), f_charakter = (1 + 0,08 (ambicja - 10))
(1 - 0,05 (lojalność - 10)) x (niezadowolony ? 2 : 1), f_miesiąc 2 (Jun-Aug, Jan-Feb) albo 0,5, f_nastrój: 0 przed
`waitUntil`, 2 dla rozczarowanego w oknie transferowym; 0 przy prekontrakcie, x0,2 po transferze w ostatnich 180 dniach.
Spec podaje base = 0,003; kalibracja: 0,0008 bez pamięci, od pamięci 0,0012 (niżej).
Rozczarowany co miesiąc godzi się z klubem z szansą `clamp(0,25 + 0,02 (lojalność - 10) + 0,02 (cierpliwość - 10)
- 0,02 (ambicja - 10), 0,05, 0,6)`; spokój mija z `calmUntil`.

Przebieg: etap cichy (agent daje znać, morale -1), po 4 tygodniach bez reakcji oficjalna prośba
(`p.transferRequest = true`). Reakcje gracza (list w poczcie i karta zawodnika):
- lista transferowa (morale +2), bez zmian;
- obietnica zgody na ofertę większego klubu od wartości zawodnika: stan „czeka” (bez rzutów i ryzyka) do końca
  najbliższego okna (w ostatnich 10 dniach okna: do końca następnego). Brak oferty >= kwoty do końca okna: obietnica
  wygasa bez kary, zawodnik zostaje rozczarowany (list „zostaje po oknie bez oferty”). Odrzucenie oferty >= kwoty od
  większego klubu: złamana obietnica (morale -2,5, zaufanie -20, licznik złamanych obietnic jak przy obietnicy roli);
- podwyżka (rozmowy o przedłużeniu z bonusem +0,15 do chęci pozostania, także przed oknem 18 miesięcy). Podpisany
  kontrakt uspokaja z szansą `clamp(0,3 + 0,05 (chciwość - 10) - 0,04 (ambicja - 10) + 0,15 x wzrost pensji / 20 %,
  0,1, 0,85)`, druga podwyżka w 12 miesiącach x0,5 (chciwy, chciwość >= 14: x0,7), `Rng('prosba-podwyzka:...')`.
  Sukces: prośba znika, spokój `D x q`; porażka: prośba trwa, podwyżka zapisana (wynik rozmów to mówi);
- rozmowa: `pCalm = 0,35 + 0,03 (lojalność - 10) - 0,03 (ambicja - 10) + 0,004 (zaufanie - 50)` (+0,1 do 60 dni po
  podwyżce), raz na 14 dni. Sukces: prośba znika; częściowy sukces (kolejne 50 % szansy sukcesu, tylko cicha prośba):
  zawodnik wycofuje prośbę, ale jest rozczarowany; inaczej morale -1;
- odmowa (morale -3, przy oficjalnej prośbie modyfikator gry -0,15).
Po zamkniętym oknie bez oferty zawodnik odpuszcza prośbę z szansą 30 % w miesiącu. Kluby AI: 60 % lista
transferowa (0,95 wartości), 30 % podwyżka i przedłużenie przez ten sam rzut uspokojenia (porażka: lista
transferowa), 10 % nic (zawodnik niezadowolony). Integracja z rozmowami z Kadry jest uproszczona: reakcja
„Porozmawiaj” liczy się jako rozmowa trenera (licznik uwagi, src/career/attention.js), ale ma własny limit 14 dni.

Czytelność: profil zawodnika (Kadra, linia „Plany”) i karta w Transferach (panel „Plany zawodnika”) pokazują stan:
„Rozczarowany, ale zostaje”, „Spokojny do <data>”, „Czeka do okna”, „Ostatnio dostał podwyżkę”. Kadra: znacznik
„?” (rozczarowany, tylko u gracza), „!” z podpowiedzią „Czeka do okna” przy obietnicy. Transfery, W toku: lista
próśb z rozczarowanymi. Odpowiedź po odrzuceniu oferty mówi, czy zawodnik prosi, jest rozczarowany, czy spokojny.

Kalibracja (Nov 21, 2026, `node tools/transfery-kalibracja.mjs widzew <ziarno> 3`, prośby w Ekstraklasie na sezon,
w nawiasie wszystkie ligi; przed zmianą base 0,0008 bez pamięci, po zmianie base 0,0012):

| Ziarno | Przed: 26/27, 27/28, 28/29 | Po: 26/27, 27/28, 28/29 | OVR top14 Ekstraklasy na koniec, przed / po |
|--------|----------------------------|-------------------------|---------------------------------------------|
| 5 | 25 (89), 21 (77), 20 (81) | 23 (119), 10 (105), 26 (104) | 11,80 / 11,82 |
| 7 | 22 (100), 21 (84), 16 (75) | 21 (126), 18 (96), 15 (87) | 11,67 / 11,64 |
| 9 | 23 (81), 22 (86), 25 (73) | 21 (97), 16 (87), 19 (85) | 11,77 / 11,80 |

Średnio 18,8 prośby w Ekstraklasie na sezon (przed 21,7). Na sezon (wszystkie ligi) ok. 15-30 spokojnych i 5-17
rozczarowanych po odrzuconej ofercie, 4-13 pogodzeń, 0-3 eskalacje, w klubach AI ok. 4-11 podwyżek, które
uspokoiły, i 16-27, które nie uspokoiły (zawodnik trafia na listę transferową). Prośby z ryzyka w niższych ligach
rosną (base 0,0012), siła lig bez dryfu.

Osobna baza dla 1 Ligi i niżej (Nov 21, 2026, decyzja właściciela: 60-85 próśb na sezon we wszystkich ligach):
`baseLow = 0,0008` (Ekstraklasa zostaje 0,0012). Kalibracja, ziarna 5, 7, 9, trzy sezony, wszystkie ligi
(Ekstraklasa): 81 (23), 69 (9), 75 (23); 97 (19), 58 (16), 69 (19); 73 (20), 66 (11), 69 (19). Średnio 73 na sezon,
OVR top14 Ekstraklasy 11,56-11,85, bez dryfu.

Kupcy z zagranicy: ligi z `src/data/kluby_uefa.json` o sile >= Ekstraklasa - 0,5 (L >= 11,5) oraz rynki pieniężne
(Turcja z większą wagą, Arabia Saudyjska, MLS). Kupiec to zawsze prawdziwy klub o sile bliskiej poziomowi
zawodnika: z `kluby_uefa.json` (czołówka) i z `src/data/kluby_swiat.js` (ok. 950 klubów średniego i niższego
poziomu w 95 krajach, także puli obcokrajowców i skautingu; nazwy z ogólnej wiedzy, siła [SZAC]). Okno siły:
od L - 0,8 do L + 2,5, potem od L - 1,5 do L + 3,5, na końcu najbliższe pod względem L; opis („klub z ligi
tureckiej”) tylko, gdy kraj nie ma żadnego klubu. Te same dane i okna (od -1,2 do +1,8, potem od -2,2 do +3)
wybierają klub zawodnika z puli (`foreignPool.js`). Zawodnicy już za granicą zachowują zapisaną nazwę klubu. Reputacja kupca `30 + 9 (L - 11)` (prośby o transfer);
do decyzji zawodnika używamy reputacji w skali polskich klubów (prestiż x 7 + 25), bo wzór ligi daje kupcom
reputację niższą niż polskim klubom (Widzew 81, liga turecka 43) i zawodnicy nigdy by nie wyjeżdżali.
Tygodniowo w oknie, zawodnik z reputacją >= 40 albo do 23 lat z POT >= 13:
`pF = pBase (1 + (rep - 40)/15) x (do 25 lat 1,5; 30+ lat 0,4) x (średnia ocena >= 7,0 ? 1,5 : 1)`,
spec pBase = 0,006, po kalibracji 0,025, od dynamicznej reputacji 0,033 (rezerwowi Ekstraklasy mają niższą reputację, `docs/reputacja.md`). Kwota `wartość x U(0,9; 1,35)`, pensja `pensja x U(1,5; 3,0)`.
Klub AI sprzedaje, gdy kwota >= 0,85 ceny dla zagranicy (wartość x mnożnik reputacji; trzech najlepszych po pełnej
cenie wywoławczej) albo zawodnik prosi o transfer, nigdy poniżej minimum kadry. Gracz dostaje ofertę w poczcie
i w zakładce Oferty (najwyżej 2 otwarte naraz). Co druga sprzedaż za granicę dodaje do wolnych jednego
zawodnika z zagranicy na poziomie Ekstraklasy (klub reinwestuje pieniądze), inaczej poziom ligi spada.

## 5. Okna transferowe

Źródło lata 2026: transfery.info
(https://transfery.info/aktualnosci/kiedy-koniec-letniego-okna-transferowego-w-2026-roku/280982), koniec Sep 9, 2026.
Zima 2027 według szacunku: Jan 25 - Feb 24, 2027 [SZAC].
Gra ma lato od 1 lipca do 9 września co roku (decyzja właściciela Nov 20, 2026, v1.21 Beta; ruchomy kalendarz
nie przesuwa końca okna, `setSeasonYear` w `src/config/calendar2026.js`) i zimę Feb 1 - Feb 26.

Wolny zawodnik, który stracił klub po zamknięciu ostatniego okna, nie może być zgłoszony przed kolejnym oknem
(FIFA RSTP art. 6.1, `lateFree` w src/career/lateJoins.js). Klub (gracz i AI) może się z nim dogadać od razu,
ale zawodnik dołącza w pierwszym dniu najbliższego okna (rozdział „Wolni zawodnicy poza oknem”). Zawodnicy wolni
od lata (kontrakty do Jun 30, wolni z puli startowej) są do zgłoszenia przez cały rok.

## 6. Interfejs

Zakładka Transfery, podzakładka „W toku”: propozycje czekające na odpowiedź zawodnika i ostatnie odpowiedzi
(rozdz. 10), transakcje twojego klubu z paskiem etapów, spodziewaną datą zgłoszenia i przyciskiem wycofania, ostatnio zakończone, transakcje w Polsce, umowy od 1 lipca (przyjdą, odejdą), prośby
o transfer. Kontrakty: znaczniki „porozumienie z X od Jul 1, 2027”, „chce odejść”, „prosi o transfer”,
„transfer w toku”. Karta własnego zawodnika: panel prośby o transfer z reakcjami, transakcja w toku. Karta zawodnika
innego klubu: „Umowa od Jul 1” (do 6 miesięcy przed końcem kontraktu), wcześniejszy transfer zimą, stan transakcji.

## 7. Kalibracja (Nov 13, 2026)

Kontekst: polskie kluby sprzedały w sezonie 2024/25 zawodników za rekordowe 220 mln zł (Soccerway, raport
finansowy Ekstraklasy:
https://pl.soccerway.com/wiadomosci/pi-ka-nozna-pko-bp-ekstraklasa-raport-finansowy-ekstraklasy-rekordowe-wp-ywy-dla-klubow-w-sezonie-2024-25/xYPovGUb).

`node tools/transfery-kalibracja.mjs widzew <ziarno> 3`, gracz bez decyzji (oferty dla gracza wygasają).
Wartości na sezon 2026/27, 2027/28, 2028/29:

| Ziarno | AI-AI | Za granicę z EK | Prośby w EK | Prekontrakty EK | w tym zagranica | OVR top14 EK |
|---|---|---|---|---|---|---|
| 5 | 34 / 54 / 42 | 41 / 25 / 18 | 20 / 18 / 19 | 33 / 29 / 52 | 10 / 3 / 10 | 11,61 / 11,53 / 11,69 |
| 11 | 46 / 54 / 59 | 44 / 15 / 23 | 19 / 19 / 15 | 36 / 40 / 48 | 6 / 6 / 2 | 11,55 / 11,54 / 11,61 |
| 23 | 34 / 37 / 56 | 40 / 25 / 19 | 20 / 22 / 23 | 33 / 39 / 58 | 8 / 8 / 6 | 11,66 / 11,76 / 11,84 |

Przed zmianą: AI-AI 48 / 37, OVR top14 EK 11,55 / 11,58 (ziarno 5). Prekontrakty EK liczone, gdy sprzedający albo
kupujący gra w Ekstraklasie. Kluby AI z ujemnym saldem: 0 we wszystkich przebiegach. Ofert z zagranicy za
zawodników gracza: 2-11 na sezon (gracz decyduje, cel 1-3 sprzedaży). Czas symulacji sezonu: 3,2-3,7 s (przed: 3,9-4,9 s).

Do obserwacji: transfery AI-AI w trzecim sezonie rosną do 56-59 (cel 35-45), prekontrakty w trzecim sezonie do 48-58
(cel 30-45), prekontrakty zagraniczne średnio 6,6 (cel 8-12), sprzedaże za granicę spadają po pierwszym sezonie
(pierwszy sezon wyprzedaje najlepszych).

## 8. Stare zapisy

`ensureTransferState` (wywoływane w `ensureCareer`) tworzy `game.market.deals` i `game.market.pre`.
Brak `p.freeSince`, `p.stepDown`, `p.moveWish` oznacza wartości domyślne. Statystyki kalibracji: `game.market.tstats`.

## 9. Zawodnicy z zagranicy na rynku

Moduł `src/career/foreignPool.js`, lista `game.market.foreign`, w interfejsie Transfery > Rynek > „Z zagranicy”.
Na rynku jest ok. 100 obcokrajowców zainteresowanych grą w Polsce. Wszystkie liczby [SZAC].

Narodowości (region, potem kraj z wagą w regionie):

| Region | Udział | Kraje (waga) |
|---|---|---|
| Ameryka Południowa | 24 % | BRA 3, ARG 2, COL 1,5, URU 1, ECU 1, PAR 0,8, VEN 0,6, CHI 0,6, PER 0,5 |
| Afryka | 24 % | NGA 1,5, GHA 1,2, SEN 1,2, CIV 1,2, CMR 1, MAR 0,8, ALG, TUN, MLI, GUI, COD po 0,6 |
| Bałkany | 24 % | SRB 1,5, CRO 1,2, SVN 1, BIH 1, MKD, MNE, ALB, BUL po 0,8, KOS 0,6 |
| Bliski Wschód | 7 % | ISR 1,2, LBN 1, JOR 1, IRQ 1, SYR 0,8 |
| Europa Wschodnia | 7 % | UKR 2, GEO 1 |
| Skandynawia | 6 % | SWE, NOR, DEN po 1,2, FIN 0,8, ISL 0,6 |
| Hiszpania, Portugalia | po 4 % | ESP, POR |

Poziomy (L dla `genPlayer`, przesunięcie -0,4, premia obcokrajowca ligi 1):

| Poziom | Udział | L | Wiek | Szansa, że wolny |
|---|---|---|---|---|
| Czołówka Ekstraklasy | 25 % | 12,0-12,8 | 23-30 | 10 % |
| Ekstraklasa i 1 Liga | 45 % | 10,6-11,8 | 21-31 | 55 % |
| Perspektywiczni | 30 % | 9,5-10,5 | 18-21, POT co najmniej OVR + 2-4,5 | 60 % |

Razem ok. 45 % wolnych. Najlepsi rzadko są wolni, bo przy wolnych z poziomu czołówki siła lig rosła (niżej).

Wolny zawodnik z puli to zwykły wolny zawodnik (`p.free`, `p.askWage`, `p.freeSince`, `game.market.free`):
oczekuje pensji obcokrajowca w Ekstraklasie (rynek x1,5 x U(0,85; 1,1)), podpisują go gracz i kluby AI jak
każdego wolnego. Zawodnik z kontraktem ma `p.clubId = null`, `p.free = false`, `p.foreignPool = true`, kontrakt na
1-3 lata i `p.abroad = { country, countryName, club, clubId, league, rep, vt, priceMul, since }` (ten sam kształt co
po sprzedaży za granicę w `completeAbroad`, plus poziom ligi i cena). Klub to prawdziwy klub z `kluby_uefa.json`
z kraju zawodnika o sile L między OVR - 1,2 a OVR + 1,8, inaczej opis „klub z ligi brazylijskiej” (przymiotnik
z mapy w module). Siła lig spoza danych UEFA jest szacowana (Brazylia 12,8, Argentyna 12,4, Maroko 10,6,
Nigeria 8,6, Liban 8,0 i inne). Pensja w klubie zagranicznym: rynek Ekstraklasy x 0,5-0,95 według siły ligi.

Cena wywoławcza: `wartość rynkowa (poziom ligi klubu) x mnożnik ligi`, najmniej 25 tys. zł. Mnożnik: ligi słabsze
niż 10,5 od 1,0 do 1,15, ligi od 12 oraz Hiszpania i Portugalia od 1,3 do 1,5, pozostałe od 1,15 do 1,3.
Nastawienie zawodnika liczy klub sprzedający z reputacją ligi w skali polskich klubów: prawdziwy klub
prestiż x 7 + 25, opis ligi `30 + 9 (L - 11) + 25` (ten sam wzór co kupcy z zagranicy), poziom ligi 1-3 z L.

Kupno przez gracza (`offerForForeign`, `offerForPlayer` przekazuje do niej zawodników z puli): okno transferowe,
budżet z odstępnym w otwartych transakcjach, weto zarządu (`checkUserFee`), limit kadry, kontroferta od 0,82 ceny,
po trzech za niskich ofertach przerwa 14 dni. Po zgodzie klubu ekran rozmów z `fromClub` jako klub zagraniczny,
potem transakcja typu „zagraniczny” z etapem certyfikatu ITC i podróży (`d.origin`, `startDeal` rozpoznaje
zawodnika z puli sam). Przy zgłoszeniu odstępne idzie z kasy kupującego, po stronie sprzedającego nie ma
polskiego klubu (historia: `fromName`, `country`). Zawodnik traci `p.abroad` i wypada z puli.

Kluby AI: wolnych z puli podpisują zwykłą drogą. Zawodnika z kontraktem rozważają rzadko: przy 10 % zakupów
(`Rng('zagranica-ai:${seed}:${klub}:${data}')`), tylko lepszego od progu grupy, za najwyżej połowę wolnych środków.
Przy okazji zakup AI wybiera najlepszego chętnego z pięciu pierwszych kandydatów, a przy brakach w kadrze najpierw
takich, których pensja mieści się w budżecie płac (wcześniej odmowa albo zbyt wysoka pensja najlepszego
blokowała zakup co tydzień, np. bramkarz po powrocie z wypożyczenia).

Uzupełnienie: nowa gra tworzy 100 zawodników (`createMarket`), stary zapis raz, leniwie w `ensureTransferState`
(flaga `game.market.foreignPoolV1`). Raz na okno (7 dni przed otwarciem albo pierwszego dnia okna, `foreignTop`):
odpadają zawodnicy, którzy trafili do polskiego klubu albo zniknęli z wolnych; najlepsi z wygasłym kontraktem
przedłużają go za granicą, pozostali z wygasłym kontraktem zostają na rynku jako wolni; 15 % zawodników
z kontraktem (bez rozmów i transakcji w toku) zostaje za granicą i znika ze świata gry; braki do 100 to nowi
zawodnicy (`Rng('zagranica:${seed}:${okno}')`, identyfikatory `zag-${okno}-${n}`).

Wolni z zagranicy przychodzą teraz także z puli, więc letnia dostawa importów w `addFreeAgents` spadła z 22 do 8
zawodników (src/season/rollover.js).

Kalibracja (Nov 14, 2026), `node tools/transfery-kalibracja.mjs widzew <ziarno> 3`, OVR top14 Ekstraklasa / 1 Liga
po sezonach 2026/27, 2027/28, 2028/29:

| Ziarno | Przed | Po |
|---|---|---|
| 5 | 11,55 / 11,55 / 11,66; 10,08 / 10,14 / 10,16 | 11,62 / 11,59 / 11,75; 10,07 / 10,30 / 10,14 |
| 7 | 11,53 / 11,61 / 11,81; 10,04 / 10,21 / 10,12 | 11,60 / 11,62 / 11,70; 10,08 / 10,24 / 10,22 |
| 9 | 11,58 / 11,64 / 11,79; 10,09 / 10,26 / 10,17 | 11,58 / 11,69 / 11,63; 10,14 / 10,20 / 10,22 |

Średnio Ekstraklasa 11,64 przed i 11,64 po, 1 Liga 10,14 i 10,18, 2 Liga 8,60 i 8,55. Pierwsza wersja (wolni
z czołówki co czwarty, importy 22, przesunięcie -0,3) podnosiła Ekstraklasę do 11,85-11,90 w trzecim sezonie.
Z puli w sezonie: 17-23 wolnych podpisanych przez transakcje i 3-6 kupionych przez kluby AI (ziarno 5,
`tstats.poolFree`, `poolBought`), uzupełnienia 21-69 zawodników na okno.


## 10. Namysł zawodnika przed podpisem (Nov 20, 2026)

Decyzja właściciela: kluby AI nie mogą „przechwytywać” zawodników z rynku z dnia na dzień, a gracz musi móc złożyć
kontrofertę. Kod: `src/career/proposals.js` (stan `game.market.pending`), system dnia „transfers” (decyzje codziennie,
przed transakcjami), ekran rozmów (`src/ui/negotiationView.js`), widoki w `src/ui/transferDealsView.js`.
Testy: `tests/proposals.test.mjs`. Wszystkie liczby [SZAC].

Przebieg:
- Udane rozmowy (gracza na ekranie rozmów, klubu AI przez `aiNegotiate`) kończą się propozycją dla zawodnika, nie
  podpisem. Dotyczy wolnych zawodników i zawodników z klubem (po porozumieniu klubów), także z puli zagranicznej
  i oferty klubu AI za zawodnika gracza (gracz przyjmuje ofertę, potem namyśla się jego zawodnik).
- Namysł: 3 dni + RNG od -1 do +2, czyli 2-5 dni, `Rng('namysl:${seed}:${zawodnik}:${klub}:${data}')`. Zawodnik
  z klubem decyduje najpóźniej w ostatnim dniu okna (decyzja = min(namysł, koniec okna)); wolny zawodnik bez limitu
  (reguła `lateFree` bez zmian). Propozycja złożona w trakcie namysłu dołącza do tej samej decyzji.
- W czasie namysłu zawodnik nie jest zajęty: dostaje propozycje gracza i klubów AI, najwyżej jedną od klubu.
  Zajęty jest dopiero po wyborze (otwarta transakcja). Klub AI z propozycją w toku nie składa w tym tygodniu kolejnej,
  a zawodnika, który już rozważa propozycje, ocenia o 1,2 OVR niżej za każdą (woli cel bez licytacji). Klub,
  któremu w ostatnim tygodniu zawodnik odmówił albo wybrał inny klub, szuka dalej w najbliższym tygodniu rynku.
- Odstępne propozycji w toku jest zarezerwowane (`pendingFees`). Do limitu kadry zawodnik liczy się dopiero po
  wyborze (transakcja); gdy w dniu decyzji kadra klubu jest pełna, propozycja przepada.

Decyzja (dzień namysłu, `Rng('namysl-decyzja:${seed}:${zawodnik}:${data}')`):
- Każda propozycja dostaje użyteczność ze wzoru prekontraktów (rozdz. 2, `offerUtility`: pieniądze z `moneyW`,
  prestiż klubu z ambicją, rola z `roleW`, puchary; premia za podpis rozłożona na tygodnie kontraktu) z szumem
  N(0; 0,08). Odniesienie: zawodnik z klubem porównuje z pozostaniem (ta sama funkcja dla obecnego klubu z lojalnością
  i zaufaniem; -0,2, gdy jest na liście transferowej, -0,3, gdy jest niezadowolony albo prosi o transfer); wolny
  zawodnik z ofertą klubu o reputacji o 15 wyższej od własnej przy oczekiwanej pensji, minus 0,4 x gotowość do zejścia
  niżej (rozdz. 3).
- Propozycje od najlepszej: szansa zgody `clamp(0,78 + 0,4 (U - U_odniesienia), 0,5; 0,92)`; bez zgody 60 %
  „chce zmian”, 40 % odmowa. Pierwsza zgoda wygrywa, pozostałe kluby dostają „wybrał inny klub”. Odmowa przechodzi
  do następnej propozycji.
- Odpowiedzi dla gracza (list „Agent zawodnika X” w poczcie, odnośniki do W toku i karty zawodnika):
  - zgoda: transakcja od testów medycznych (rozdz. 1), morale +2;
  - odmowa: zawodnik nie rozmawia z klubem 14 dni (blokada bez urazy);
  - wybrał inny klub (z nazwą);
  - chce zmian: pensja wyżej o 8-18 %, ostatnia runda rozmów do 2 dni (najpóźniej koniec okna). Ekran rozmów
    w trybie ostatniej rundy: zawodnik stawia ultimatum, jedna oferta. Warunki zawodnika albo lepsze to podpis od razu
    (bez kolejnego namysłu), słabsza oferta albo „Zakończ rozmowy” kończy propozycję ze zwykłymi skutkami fiaska
    (docs/negocjacje.md, rozdz. 7). Brak odpowiedzi do terminu: propozycja wygasa. Inne propozycje czekają do końca
    ostatniej rundy.
- Klub AI przy „chce zmian” robi to, co w drugiej rundzie `aiNegotiate`: pensja +10 %, jeśli mieści się w budżecie
  z rozmów, inaczej rezygnuje.
- Propozycja przepada, gdy zawodnik zmienił klub, ma inną transakcję albo prekontrakt, zamknęło się okno, trener
  zmienił klub albo zabrakło pieniędzy.
- Ostatni dzień okna: systemy dnia już się wykonały, więc propozycja gracza (i przyjęcie oferty klubu AI za jego
  zawodnika) dostaje odpowiedź od razu, a transakcja jest zgłaszana w ostatniej chwili jak dotąd.

Interfejs: ekran rozmów po porozumieniu pokazuje „Propozycja złożona, zawodnik odpowie ok. <data>” i przycisk
„Wróć do transferów”. Transfery > W toku: „Propozycje czekają na odpowiedź” (status, „Wycofaj propozycję”, przy
„chce zmian” przycisk „Ostatnia runda rozmów”) i „Ostatnie odpowiedzi zawodników”. Karta transferowa: twoja
propozycja w toku albo „Rozważa oferty, odpowie do <data>” (bez wyniku); karta w okienku: wiersz „Status”.
Kwadrat „TR” z obrysem przy nazwisku i znacznik „rozważa ofertę” w Kontraktach. Ostatnia runda trafia do listy
„Do zrobienia” na Pulpicie.

Zapis: `game.market.pending` (propozycje, zamknięte trzymane 60 dni) i `pendingSeq`; stary zapis dostaje pustą listę
(`ensureProposals` w `ensureTransferState`). Rozmowy przy podpisaniu nie nadpisują już kontraktu zawodnika
(`applyOutcome` zapisuje nowy kontrakt tylko przy przedłużeniu), bo zawodnik zostaje na starym kontrakcie do zgłoszenia.

Kalibracja (Nov 20, 2026, `node tools/transfery-kalibracja.mjs widzew <ziarno> 3`), OVR top14 Ekstraklasy po
sezonach 2026/27, 2027/28, 2028/29:

| Ziarno | Przed | Po |
|---|---|---|
| 5 | 11,60 / 11,77 / 11,83 | 11,57 / 11,70 / 11,69 |
| 7 | 11,66 / 11,72 / 11,84 | 11,62 / 11,77 / 11,75 |
| 9 | 11,69 / 11,89 / 11,85 | 11,66 / 11,85 / 11,74 |
| 11 | 11,55 / 11,70 / 11,78 | 11,64 / 11,64 / 11,71 |
| 23 | 11,66 / 11,88 / 11,88 | 11,67 / 11,87 / 11,76 |

Średnio Ekstraklasa 11,63 / 11,79 / 11,84 przed i 11,63 / 11,77 / 11,73 po, 1 Liga 10,16 / 10,27 / 10,33 przed
i 10,12 / 10,31 / 10,30 po. Propozycje klubów AI w sezonie: 54-106, zgoda 78-87 %, wybrał inny klub 1-9, odmowa
2-9, nieaktualne 1-7. Wolni podpisani przez kluby AI ok. 7 % mniej w dwóch pierwszych sezonach, transakcje ogółem
podobnie (110-150 na sezon). Kluby AI z ujemnym saldem: 0. Do obserwacji: trzeci sezon Ekstraklasy niżej
o ok. 0,1 OVR we wszystkich pięciu ziarnach (pierwsze dwa sezony bez zmian); pierwsza wersja bez kary za licytację
dawała 28 przegranych propozycji w sezonie i 11,51 po pierwszym sezonie.

Zmiany od v1.21.1 Beta (docs/negocjacje.md, rozdz. 15 i 16): szum użyteczności 0,107 (było 0,08), szansa zgody
`clamp(0,787 + 0,4 (U - U_odniesienia), 0,5; 0,92)`, nowe klocki oceny (miasto i rodzina, stabilność klubu,
pierwszeństwo oferty), kara licytacji w `aiBuy` losowa `max(0; 0,8 - 0,05 (N - 10) + N(0; 0,6))` OVR zamiast 1,2,
jedna poprawka propozycji w ciemno dla klubu AI i gracza po cudzej propozycji, podwyżka klubu AI przy „chce zmian”
z atrybutu Negocjacje.

## Rotacja wolnych zawodników (Nov 14, 2026)

1. dnia każdego miesiąca wolny zawodnik, który długo nie znajduje klubu, może zniknąć z rynku (koniec kariery, gra za granicą albo w niższej lidze) [SZAC]: pierwsze 2 miesiące bez zmian, potem 8 % i +5 % za każdy kolejny miesiąc (najwyżej 45 %), zawodnicy 30+ x1,5, weterani 32+ po pół roku co najmniej 15 %. Na jego miejsce od razu pojawia się nowy, losowy wolny zawodnik (za zawodnika z puli zagranicznej: nowy z puli, za pozostałych: zwykły wolny), dopóki na rynku jest mniej niż 150 wolnych. Na każdej grupie pozycji zawsze zostaje kilku wolnych (bramkarze 8, obrońcy i pomocnicy 14, napastnicy 10), bo kluby AI uzupełniają nimi braki w kadrze. Kluby AI z brakiem w kadrze wybierają najpierw najlepszego z wolnych, na których je stać (`aiBuy`).

## Karta zawodnika w okienku (Nov 20, 2026, v1.19 Beta)

- Nazwisko zawodnika w Transferach działa jak link (podkreślone): kliknięcie otwiera jego kartę w okienku nad listą,
  bez przechodzenia na inny ekran. Dotyczy rynku (wszystkie listy), Kontraktów, W toku, wypożyczeń i list zawodników.
  Kliknięcie reszty wiersza jak dotąd otwiera kartę transferową.
- Okno to ta sama karta co w Skład i taktyka (`renderPlayerCard`, `src/ui/playerCard.js`): na PC pływające okno
  (przeciąganie za pasek, położenie zapamiętane), na telefonie okno modalne od dołu. Zamyka się krzyżykiem, Escape
  albo dotknięciem tła.
- Treść jak w profilu zawodnika: atrybuty, pozycje, forma, statystyki, do tego klub, kontrakt, wartość, cena
  i przycisk „Przejdź do oferty” (własny zawodnik: „Otwórz kartę transferową”, morale zamiast ceny).
- Kod: `transferCardHtml` i `cardLink` w `src/ui/transfersView.js`, otwieranie i zamykanie (`state.tfCard`) w `src/app.js`.


## Oferty klubów AI za zawodników z listy transferowej gracza (Nov 24, 2026)

Zgłoszenie właściciela: dobrzy zawodnicy wystawieni taniej niż ich wartość nie dostawali ofert. Przyczyny: co tydzień
okna kluby patrzyły tylko na 8 losowych zawodników kadry, cena z listy nie zmieniała szansy, kupiec musiał mieć
pieniądze na wartość rynkową, a nie na cenę. Kalibracja z ekspertem od rynku transferowego (Sonnet, burza mózgów),
`aiOffersForUser` i `USER_OFFERS` w `src/career/transfers.js` [SZAC]:
- wystawieni zawodnicy rozpatrywani zawsze, pozostali jak dotąd (8 losowych, szansa 3,5 %);
- szansa tygodniowa: 0,25 x jakość (OVR 12+: 1,4, 14+: 1,8) x wiek (do 22: 1,2, 23-29: 1, 30-32: 0,7, 33+: 0,4)
  x kontrakt (mniej niż 6 miesięcy: 0,5, do roku: 0,8) x okazja^w, okazja = wartość / cena (0,4-3), w = 1,6 dla
  ceny poniżej wartości i 4,5 powyżej, najwyżej 0,7;
- kupiec: miejsce w kadrze, pieniądze na cenę (po odliczeniu transakcji w toku), budżet płac na co najmniej 80 %
  pensji, reputacja klubu od reputacji zawodnika - 15 do + 25, klub z luką na pozycji wybierany chętniej (1,5 wobec 0,7),
  ten sam klub nie wraca z ofertą przez 14 dni po odrzuceniu;
- kwota: okazja (cena co najmniej 15 % poniżej wartości) 100-112 % ceny, inaczej 90-110 %;
- najwyżej 2 nowe oferty na tydzień i 4 otwarte naraz (było 3).

Pomiar (3 zawodników z czołówki kadry Widzewa, lato do 20 sierpnia, 3 światy, oferty klubów z Polski i z zagranicy):
cena 70 % wartości: 1,9 -> 3,3 oferty na zawodnika; 100 %: 1,9 -> 2,0; 130 %: 1,3 -> 1,3, w tym kluby z Polski ok. 0,7
(kupcy z zagranicy, `foreignMarket.js`, bez zmian).

## Okres aklimatyzacji nowego zawodnika (Nov 24, 2026)

Zgłoszenie właściciela: nowo kupiony zawodnik chciał odchodzić po kilku kolejkach. Przyczyna: po odrzuconej ofercie
większego klubu „czas spokoju” po podpisie obniżał szansę prośby tylko do 20 %, a rozczarowanie nie zależało od stażu.
Pomiar (160 zawodników 21-27 lat, 3 tygodnie po podpisie, odrzucona oferta dużo większego klubu): przed 82 prośby
(zawodnicy z długim stażem 75), po 0 (długi staż bez zmian).

Decyzja właściciela: zawodnik, który właśnie podpisał kontrakt, nie chce odchodzić; prosić może najwcześniej po roku.
Wyjątek: trener obiecał w kontrakcie rolę (np. podstawowy skład), a zawodnik nie gra albo nie trafia do kadry.
- `acclimUntil` w `src/career/wishMemory.js` (`ACCLIM`): od zmiany klubu (`p.lastMove`) 12 miesięcy + lojalność
  i cierpliwość (do +2) + los (0-2), zakres 12-16 miesięcy [SZAC]. Ziarno z id i daty zmiany klubu, przedłużenie
  kontraktu okresu nie zmienia.
- W tym czasie: brak prośby z ryzyka miesięcznego i po odrzuconej ofercie (także ofercie marzeń), rozczarowanie x0,3,
  bez eskalacji rozczarowania kolejną odmową. Te same zasady dla gracza i klubów AI.
- Obietnica roli (`contract.promise`, `evaluatePromise` w `src/career/negotiation.js`) jest od Nov 24, 2026 naprawdę
  rozliczana: wcześniej `applyPromiseCheck` nie był nigdzie wywoływany. `promiseMonth` w `src/career/moveWish.js`
  1. dnia miesiąca liczy udział w minutach meczów klubu z ostatniego miesiąca (miesiąc bez meczów albo z kontuzją
  się nie liczy, pierwszy miesiąc po podpisie bez rozliczenia). Udział poniżej 75 % progu roli (kluczowy 0,7,
  podstawowy 0,55, rotacja 0,3, perspektywiczny 0,15, rezerwowy 0,05): ostrzeżenie (wiadomość dla gracza),
  3 takie miesiące: obietnica złamana (zaufanie -20, morale -3, wiadomość), koniec aklimatyzacji i prośba o odejście
  z szansą 0,5 + 0,03 x (ambicja - 10) + 0,03 x (chęć gry - 10), od 0,2 do 0,9.
- Oferty klubów AI za zawodnika gracza, który nie jest na liście transferowej: 0-2 miesiące po zmianie klubu x0,1,
  2-4 x0,25, 4-6 x0,6 (`aiOffersForUser`, `src/career/transfers.js`).
- Pół sezonu w klubach AI (2 światy): prośby z ryzyka i po ofertach bez zmian (52 i 9), doszło 7 próśb po złamanej
  obietnicy u nowych zawodników (3-4 miesiące po transferze).
- Nie wdrożone (propozycje eksperta, do decyzji): krótsza aklimatyzacja po wykupie z wypożyczenia, koniec aklimatyzacji
  po zwolnieniu trenera, który sprowadził zawodnika.

## Lista życzeń gracza (Nov 24, 2026)

Zgłoszenie właściciela: lista życzeń, do której gracz dodaje zawodników. Stan `game.market.wishlist = [{ id, added }]`
(stare zapisy: pusta lista tworzona leniwie), moduł `src/career/wishlist.js` (`add`, `remove`, `toggle`, `list`,
`prune`). Dodać można zawodnika spoza kadry gracza (inny klub, wolny, z zagranicy), bez własnych wypożyczonych do
innych klubów; zawodnik, który przejdzie do klubu gracza albo zniknie ze świata, wypada z listy przy odczycie.
- Dodawanie i usuwanie (`data-act="tf-wl"`): karta zawodnika w Transferach i w okienku, menu pod prawym przyciskiem
  na zawodniku innego klubu, profil zawodnika innego klubu.
- Transfery, Rynek, wybór „Lista życzeń (N)” (obok Wyszukaj): pozycja, nazwisko (karta w okienku), OVR, wiek, klub,
  cena (wolny: oczekiwana pensja; „nie na sprzedaż”), koniec kontraktu, nastawienie, stan (lista transferowa,
  do wypożyczenia, kontuzja, prekontrakt, transakcja w toku; data dodania w podpowiedzi), Oferta albo Rozmowy
  i usunięcie (`tf-wl-del`), filtr pozycji i sortowanie. Pod tabelą liczba obserwowanych przez skautów i przejście
  do Skautingu (`tf-wl-scout`), bez dublowania listy „Obserwowani”.
- Test `tests/wishlist.test.mjs`.

## Wolni zawodnicy poza oknem (Nov 24, 2026)

Kod: `src/career/lateJoins.js` (stałe `LATE_JOIN`), wywołania w `src/career/transferSystem.js` i `src/career/proposals.js`.
Test: `tests/lateFree.test.mjs`. Te same zasady dla gracza i klubów AI.

- **Wolny po zamknięciu okna** (`lateFree`: bez klubu od dnia po końcu ostatniego okna, poza oknem, nie kandydat
  skauta): rozmowy o kontrakcie i propozycja jak zwykle (namysł 2-5 dni). Zgoda zawodnika to umowa z dołączeniem
  w pierwszym dniu najbliższego okna (`nextWindowOpen`: 1 lutego albo 1 lipca); bez wyboru innej daty.
- **Do dnia dołączenia** zawodnik jest bez klubu (`p.clubId` null, zostaje w `game.market.free`), nie gra, nie
  dostaje pensji. Jest zarezerwowany: inne kluby (gracz i AI) nie mogą go podpisać (`p.joinOn` jak transakcja
  w toku albo prekontrakt). Umowa w `game.market.joins` (`{ pid, to, date, since, contract, prop }`), skrót
  `p.joinOn = { clubId, date }`.
- **Limit kadry**: rezerwacja liczy się do limitu od dnia porozumienia (`squadCount`), więc ani gracz, ani klub AI
  nie zostaje z nadmiarem w dniu dołączenia.
- **Dzień dołączenia** (codziennie, przed decyzjami zawodników): kadra ponad maksimum, poważna kontuzja (ponad
  90 dni przerwy) albo nieudane testy medyczne (3 %, powyżej 32 lat 6 %, ziarno: gra, zawodnik, data) [SZAC]:
  umowa wygasa bez kosztów, zawodnik wraca do wolnych (`freeSince` = ten dzień). Inaczej `completeTransfer`
  jak wolny zawodnik, kontrakt i pensja od tego dnia (wpis historii rynku z `late: true`). Zawodnik nie może się
  wycofać (pierwsza wersja). Limit obcokrajowców jest w grze wyłączony, więc nie jest sprawdzany.
- **Budżet płac**: pensje zawodników z umową poza oknem są odliczone od wolnego budżetu płac klubu od dnia porozumienia
  (`finance.clubs[id].joinWages`, odejmowane w `wageRoom`), u gracza i klubów AI.
- **Rotacja wolnych i koniec sezonu**: zawodnik z umową nie znika z rynku (`retireFreeAgents`, wolni 34+ i długo
  bez klubu przy zmianie sezonu, uzupełnianie kadr wolnymi).
- **Kluby AI poza oknem** (poniedziałki): tylko przy wyraźnej potrzebie: mniej niż 2 bramkarzy bez kontuzji
  dłuższej niż 14 dni (szansa 40 % na tydzień), brak w kadrze (minimum grupy pozycji) albo długie kontuzje
  zostawiają grupę poniżej minimum na mecz (ponad 14 dni) albo poniżej minimum kadry (ponad 28 dni). Szansa na tydzień (podniesiona Nov 24, 2026): Ekstraklasa 12 %, 1 Liga 20 %, 2 Liga 20 %,
  III liga 12 % [SZAC]; bez potrzeby 0. Symulacja (ziarno 5, sezon): 9 podpisów poza oknem (Ekstraklasa 6, 1 Liga 3). Kandydat: wolny z grupy pozycji, OVR co najmniej 90 % mediany
  grupy w klubie, wiek do 36 lat, oczekiwana pensja (askWage, bez zniżek) w wolnym budżecie płac, bez transakcji, umowy i wyłączności skauta innego klubu. Dalej propozycja
  i namysł jak w oknie: zwykły wolny dołącza od razu (transakcja wolnego zawodnika), wolny po zamknięciu okna
  w pierwszym dniu okna.
- **Listy dla gracza**: po zgodzie „Umowa z X: dołączy DD mmm RRRR” (bez pensji do tego dnia), w dniu dołączenia
  „Oficjalnie: X zawodnikiem klubu ...” albo „X nie dołączy do ...” z powodem.
- **Interfejs**: karta wolnego po zamknięciu okna: „Zawodnik wolny po zamknięciu okna: możesz się z nim dogadać,
  dołączy DD mmm RRRR (otwarcie okna).”; zawodnik z umową: status „Dołączy do X DD mmm RRRR” w karcie, w menu
  zawodnika (rozmowy wyłączone dla innych) i znacznik PK; W toku: panel „Dołączą w oknie transferowym”.

## Oferty klub-klub (Nov 25, 2026)

Kod: `src/career/clubOffers.js` (stałe `CO`), widok `src/ui/clubOffersView.js`, wywołania w `transfers.js`
(`offerForPlayer`, `notForSale`, `completeTransfer`, `aiBuy`, `aiMaxPay`, `aiAfterAgreement`, `answerDirector`),
`transferDeals.js` (etap „Porozumienie klubów” z datą rejestracji, `preRegistration`, `cashOf`, `pendingFees`),
`proposals.js` (propozycja z pakietem i datą rejestracji) i `transferSystem.js` (`clubOffersDay` codziennie, przed
decyzjami zawodników). Test: `tests/clubOffers.test.mjs`. Projekt: ekspert transferów (Nov 25, 2026). Te same funkcje
dla gracza i klubów AI. Wszystkie liczby [SZAC]. Etap zawodnika po porozumieniu klubów (czy chce rozmawiać, termin
przejścia, rundy, namysł bez daty, kontrakcja klubu, ostatnie szanse, zamknięcie rozmów): docs/negocjacje.md,
„Decyzja zawodnika przy transferze (Nov 25, 2026)”.

- **Zapytanie o cenę** (przycisk „Zapytaj o cenę” w karcie zawodnika polskiego klubu AI, w każdej chwili): zarząd
  klubu odpowiada od razu i bez ponownego losowania (ziarno: gra, klub, zawodnik, okres = bieżące okno albo czas do
  następnego), odpowiedź ważna 30 dni (`game.market.inq`). Odpowiedź: „nie na sprzedaż” albo cena wywoławcza
  A0 = Res x (1,10 + 0,01 x (12 - N)), obcięta do 1,05-1,25 (N: Negocjacje dyrektora sprzedającego), i warunki
  (raty możliwe albo „woli całą kwotę od razu” przy kłopotach finansowych; procent od sprzedaży u młodych z potencjałem;
  „tylko za bardzo dobrą cenę”). Zawodnik z listy transferowej: A0 = cena z listy. Kontrakt kończy się w ciągu
  6 miesięcy: odpowiedź wskazuje umowę od 1 lipca bez zgody klubu (prekontrakty, rozdz. 2).
- **Indeks istotności I** (zamiast stałej „trójki najlepszych”, liczony raz w tygodniu na klub): miejsce w kadrze wg
  OVR (1. +40, 2. +30, 3. +20, 4.-6. +8), minuty w sezonie (od 75 % +15, od 50 % +7; przed 5 meczami: poprzedni
  sezon albo miejsce w kadrze), wychowanek (nigdy nie zmienił klubu, do 23 lat) +10, kupiony w ostatnich 240 dniach
  +10, brak zastępcy (minimum grupy albo nikt w grupie z OVR >= jego - 1) +15, walka o cel (do 6 pkt od 3. miejsca,
  w III lidze od 1., albo o utrzymanie do 4 pkt nad strefą, od 5 kolejek) +15, środek sezonu (zostało co najmniej
  10 kolejek) +10, właściciel ambitny (od 15) i klub w czołowej trójce +5, zasobny (od 15) +5. I >= 60: nie na
  sprzedaż (klauzula odstępnego działa zawsze); 40-60: tylko za bardzo dobrą cenę (Res x 1,25, nie dotyczy
  trzech najlepszych, którzy mają już rolę x 1,45). Kluby AI nie mają kapitana w danych, więc bez punktów za opaskę.
  Wyjątek: oferta o ekwiwalencie >= 2,2 x Res otwiera rozmowę z szansą 25 % (+2 pp za punkt zasobności właściciela
  poniżej 10), ziarno: gra, klub, zawodnik, okres.
- **Cena minimalna Res** = V x rola x cel x zastępca x finanse x kupujący x okres x reputacja x błąd dyrektora (RYN),
  V = `marketValue`. Rola: kluczowy (3 najlepszych) 1,45, podstawowy 1,25, rotacja 1,05, rezerwa 0,85, lista
  transferowa 1,08, rozwiązanie kontraktu 0,4, wychowanek +0,10. Cel: 1,15 (kluczowy 1,25). Zastępca: brak 1,30,
  zastępca z OVR >= jego - 0,5 0,95. Finanse: saldo ujemne 0,80, budżet płac przekroczony albo saldo poniżej 8 tygodni
  płac 0,90, właściciel zasobny 1,08. Kupujący: rywal w tabeli (ta sama liga, do 4 miejsc) 1,20, klub Ekstraklasy 1,08,
  zagranica 0,97. Okres: ostatnie 3 dni okna 1,10 bez zastępcy, 0,92 przy kadrze ponad 26. Reputacja:
  `askingPriceMultiplier`. Kontrakt krótszy niż 6 miesięcy: Res <= 0,6 V, podłoga 0,25 V; inaczej podłoga 0,55 V;
  bez górnej granicy. Kilka ofert naraz za tego samego zawodnika: Res x (1 + 0,03 x (n - 1)). Szum decyzji:
  Res x exp(N(0; 0,04)), ziarno: gra, klub, zawodnik, kupujący, runda, okres.
- **Pakiet gracza** (formularz w karcie po zapytaniu): kwota stała, płatność (całość, 2 raty: 60 % przy transferze
  i 40 % po roku, 3 raty: 50 %, 25 % po roku, 25 % po 2 latach), premie warunkowe (za 25 występów w klubie, za awans,
  za grę w pucharach europejskich; ważne 2 lata, tylko gdy zawodnik jest w klubie), procent od następnej sprzedaży
  5-30 %, termin przejścia (teraz: tylko w otwartym oknie; najbliższe okno; następny sezon: 1 lipca). Wypożyczenie
  z opcją wykupu zostaje jak było (`loans.js`).
- **Wartość pakietu dla sprzedającego** E = gotówka + raty x δ(t) x (1 - ρ) + premie x P x 0,6 + sell-on.
  δ: 6 mies. 0,96, 12 mies. 0,92, 24 mies. 0,85 (klub w kłopotach finansowych: δ do kwadratu); ρ: kupujący z saldem
  ujemnym 0,08, z saldem poniżej kwoty 0,03. P (prognoza): występy 0,75 / 0,35 / 0,10 (wg liczby lepszych na pozycji
  u kupującego), awans 0,45 (miejsca 1-2), 0,2 (górna połowa), 0,05, puchary 0,5 (miejsca 1-3 Ekstraklasy), 0,2
  (4-6), 0,05. Sell-on: s x V x g(wiek) x π(wiek) x 0,8; g: do 21 lat 1,6, 22-24 1,3, 25-27 1,0, 28-30 0,55, 31+ 0,2;
  π: 0,6 / 0,6 / 0,5 / 0,35 / 0,1 (20 lat, V 4 mln, 15 %: 0,46 mln).
- **Namysł klubu**: 3 + U(0..2) + U(0..2) dni, +1 przy decyzji właściciela (kwota ponad 1,5 V albo zawodnik nie na
  sprzedaż), -1 przy ofercie od ceny wywoławczej (najmniej 3), w ostatnich 4 dniach okna (transfer „teraz”) najwyżej
  do końca okna. Gracz widzi tylko „Klub rozważa ofertę” (bez daty).
- **Odpowiedź** (r = E / Res): od 1,0 zgoda (0,97-1,0: zgoda w 35 %); 0,82-1,0 kontroferta
  A_k = Res x (1 + (A0 / Res - 1) x (1 - c_k)), c_1 = 0,45 - 0,25 x (q - 0,47), c_2 = 0,80, q = (N - 1) / 19, kwota
  przy tej samej strukturze pakietu; po dwóch kontrofertach odrzucenie („ostateczna cena”); 0,65-0,82 odrzucenie;
  poniżej 0,65 obraza i przerwa 21-45 dni (poniżej 0,4: 60-90 dni). Gracz ma 3 oferty w rozmowie, trzecia nieudana:
  przerwa 14-30 dni. Kontroferta czeka 5 dni (przyjmij, popraw ofertę, wycofaj się). Najwyżej 5 aktywnych rozmów
  naraz. Przerwa w UI tylko słownie („kilka dni”, „kilka tygodni”, „najbliższe miesiące”). Nowa rozmowa (liczniki od
  zera) po 30 dniach od ostatniej odpowiedzi albo po przerwie. Listy w Poczcie po każdej odpowiedzi klubu.
- **Porozumienie klubów** jest warunkowe: 14 dni na warunki osobiste z zawodnikiem (FIFA RSTP art. 18.3). Rozmowy
  z zawodnikiem (ekran rozmów, propozycja, namysł zawodnika `proposals.js`), także poza oknem; od Nov 25, 2026 najpierw
  bramka „czy chce rozmawiać” (odmowa zamyka porozumienie) i termin przejścia w rozmowach (docs/negocjacje.md). Bez
  propozycji w ciągu 14 dni zgoda wygasa (list). Pieniądze na kwotę płatną przy transferze są zarezerwowane od
  złożenia oferty (`offerReserve` w `pendingFees`), raty późniejszych sezonów nie.
- **Data rejestracji**: zgoda zawodnika poza oknem albo z terminem „najbliższe okno” lub „następny sezon” zakłada
  transakcję na etapie „Porozumienie klubów” z datą rejestracji (`d.deferred`): zawodnik gra w starym klubie,
  pieniądze na pierwszą ratę i miejsce w kadrze są zarezerwowane, W toku: „Oczekuje na okno: transfer od DD mmm RRRR”.
  W dniu rejestracji (`preRegistration`): kadra ponad maksimum: upadek; kontuzja od 6 tygodni: obniżka 15 % + 10 % za
  każdy miesiąc ponad (najwyżej 50 %), sprzedawca zgadza się w 50 %, inaczej kupujący wycofuje się bez kosztów;
  zmiana wartości o ponad 25 % (raz): wzrost, sprzedawca żąda połowy wzrostu w 35 %, spadek, kupujący wynegocjowuje
  połowę spadku w 60 %; zawodnik zmienia zdanie 5 % (przy ponad 60 dniach czekania 8 %); brak pieniędzy: odroczenie
  o 7 dni, potem upadek. Dalej testy medyczne i zgłoszenie jak zwykle. Data rejestracji po końcu kontraktu
  zawodnika: oferta odrzucona ze wskazaniem umowy od 1 lipca (prekontrakt, bez odstępnego).
- **Księgowanie**: przy rejestracji pierwsza rata (albo całość), kolejne raty w terminach (`game.market.instal`,
  koszt „Transfery” u kupującego, przychód „Sprzedaż zawodników” u sprzedającego, budżety transferowe jak przy
  odstępnym), premie 1. dnia miesiąca po spełnieniu warunku (`game.market.bonuses`, list dla gracza), procent od
  następnej sprzedaży (`p.sellOn = { club, pct, owner }`) wypłacany przy kolejnej sprzedaży z odstępnym, także AI-AI
  i za granicę; wolny transfer i rozwiązanie kontraktu kasują zobowiązanie.
- **Kluby AI**: zakup zawodnika polskiego klubu to lekki rekord oferty (`aiClubOffer`, odpowiedź za 3-7 dni,
  najpóźniej koniec okna) z warunkami z rozmów z zawodnikiem; w dniu odpowiedzi pętla do 4 rund (`aiLoop`, ta sama
  `resolveClubOffer`): pierwsza oferta 85-95 % ceny orientacyjnej, kontroferta przyjęta do kwoty maksymalnej
  (`aiMaxPay`: wartość x 1,45 x 1,25 zapasu, z listy x 1,08, x reputacja, błąd wyceny kupującego, przy braku
  w kadrze x 1,1, nie więcej niż wolne środki), inaczej podbicie do połowy różnicy, po odrzuceniu +12 %, po obrazie
  albo „nie na sprzedaż” koniec. Po zgodzie propozycja dla zawodnika (namysł). Kluby AI płacą całość od razu (bez rat,
  premii i sell-on w v1) i składają oferty tylko w oknie. Oferty klubów AI za zawodników gracza bez zmian (kwota,
  odpowiedź w Poczcie).
- **Prośba o odejście** po odrzuconej albo zawyżonej (kontroferta ponad 1,25 V) uczciwej ofercie (E >= V):
  szansa 0,25 x (0,5 + ambicja / 20) x 1,3 przy kontrakcie do 18 miesięcy, najwyżej raz na 60 dni, potem dotychczasowa
  reakcja `onOfferRejected` (`moveWish.js`). „Nie na sprzedaż” nie wyzwala prośby.
- **Sprzeciw dyrektora** liczony przy składaniu oferty z jego własnej wyceny, także gdy klub by odrzucił (wcześniej
  tylko gdy klub przyjąłby kwotę, co zdradzało próg). Renegocjacja dyrektora obniża ofertę o 5-15 %, a klub
  rozważa ją jak każdą inną. Od Nov 25, 2026 (część 2) wycena dyrektora przy kupnie od polskiego klubu to cena
  minimalna Res tego klubu (bez błędu dyrektora sprzedającego) z własnym błędem RYN (wcześniej wartość x 1,45, a kluczowi
  kosztują 2-3 x wartość). Weto zarządu (`boardCaps`, także kluby AI): odstępne do max(2 x wartość x skala, 1,3 x Res
  bez błędu), ostrzeżenie od max(1,5 x wartość x skala, 1,1 x Res). Symulacja (3 ziarna, start sezonu, kupno przez
  Widzew za cenę wywoławczą A0 / za Res, przed / po): kluczowi (Res >= 1,7 V) sprzeciw 31 / 14 % i 17 / 5 %, weto 16 / 7 %
  i 9 / 2 %; pozostali sprzeciw 1,5-3,7 / 4-9 % (A0) i 0,4-0,6 / 1-2 % (Res), weto 0 %.
- **Klauzula odstępnego**: jeden odczyt `clauseAmount` (liczba albo `{ amount, foreignOnly }`; klauzula tylko dla
  klubów zagranicznych nie dotyczy polskiego kupca). Oferta jednorazowa od kwoty klauzuli: porozumienie od razu.
- **Stare zapisy**: `game.market.talks` zostaje lustrem dla starszego kodu; przy pierwszym wczytaniu `accepted`
  zmienia się w porozumienie z oknem 14 dni, `counter` w kontrofertę (5 dni), `until` w przerwę.
- **Symulacja** (ziarno 5, Widzew, sezon 2026/27, przed i po): transfery AI-AI z odstępnym 11 / 13 (Ekstraklasa 4 / 9,
  1 Liga 6 / 4, 2 Liga 1 / 0), kwota do wartości w Ekstraklasie 1,37 / 1,46; „nie na sprzedaż” 12 % (stała trójka)
  wobec 2-5 % na starcie sezonu, 6-10 % w sierpniu, 9-13 % zimą; pętla AI: 22 oferty, 14 zgód, rundy 1: 14, 2: 2,
  3: 4, 4: 1. `npm run perf` na tym samym komputerze: sezon 10,2 s przed, 10,8 s po (+5 %, system transfers +5 %).
