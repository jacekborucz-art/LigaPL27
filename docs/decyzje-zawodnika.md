# Decyzje i zagrania zawodnika: mapa i lista zaległości silnika 2D

Stan Dec 2, 2026, gałąź `silnik-2d`. Decyzja właściciela: „nic nie może zginąć”. Ten plik jest jedynym spisem:
każda decyzja zawodnika, każde zagranie i każda sprawa odłożona w recenzjach ma tu wiersz z krokiem, w którym
powstaje albo ma być załatwiona. Po każdym kroku aktualizuj status (zrobione, częściowo, do zrobienia) i datę.
Szczegóły kroków: `docs/silnik-akcje.md` (rozdz. 5 i „Krok M”), plany `docs/plan-krok-*.md`, przeglądy `docs/przeglad-*.md`.

Oznaczenia kroków: A.1 cień w sektorach; M1 ruch; M2 1 na 1; M3 2 na 2; M4 bramkarz; M5 2 na 2 z bramkarzem; B cała
drużyna 2D i oś czasu (B.1, B.2a, B.2b); C pressing, przejścia, kontra; D stałe fragmenty, sędzia, kartki, urazy;
E podgląd 2D; F oceny i statystyki z akcji; G kalibracja końcowa i włączenie.

## 1. Ruch (bez piłki i z piłką)

| Element | Status | Krok | Gdzie |
|---|---|---|---|
| Bieg do punktu: przyspieszenie, hamowanie, skręt zależny od prędkości | zrobione | M1 | `motion.js` |
| Bieg bokiem i tyłem, ustawienie ciała osobno od kierunku biegu | zrobione | M1 | `motion.js` |
| Zmęczenie chwilowe i powrót sił (WYT) | zrobione | M1 | `motion.js` |
| Czas dotarcia do punktu (dokładny przy zwrocie, „na sucho”) | zrobione | M1 | `timeToReachFrom` |
| Opóźnienie reakcji na nowe zdarzenie (DEC, PRA) | częściowo (pojedynek, odczyt toru) | M2, M3, B | `moveParams.reaction` |
| Krok odstawny obrońcy jako osobny tryb | do zrobienia (dziś bieg bokiem) | B | |
| Miękka separacja zawodników (bez zderzeń) | do zrobienia | B | rozdz. 2.8 |
| Bramkarz: ruch (szybszy obrót, wolniejszy sprint) | zrobione (parametry), użycie w M4 | M1, M4 | `moveParams(gk)` |
| Koszt ruchu 22 zawodników do budżetu (dziś 53-74 ms na mecz, cel 30 ms [SZAC]) | do zrobienia | B | `tools/ruch-m1.mjs` |
| Czas dotarcia na bardzo krótkim dystansie (usunąć obejście `reflexR`, `recvStay` z M3) | do zrobienia | B | `przeglad-qa-m3.md` |

## 2. Z piłką: prowadzenie, kiwanie, osłona

| Element | Status | Krok | Gdzie |
|---|---|---|---|
| Prowadzenie piłki (odskok od nogi zależny od prędkości i techniki) | zrobione | M2 | `duel.js` |
| Zwód i minięcie, zmiana kierunku | zrobione | M2 | `duel.js` |
| Minięcie szybkością, wypuszczenie piłki i wyścig | zrobione | M2 | `duel.js` |
| Osłona piłki | zrobione | M2 | `duel.js` |
| Zejście do środka i do linii (kierunki prowadzenia) | częściowo (A.1 sektory, M2 kierunki) | B | |
| Przyjęcie kierunkowe (pierwszy kontakt w stronę wolnego miejsca) | do zrobienia | B | `przeglad-znawca-m3.md` |
| Gra tyłem do bramki (przyjęcie z obrońcą na plecach, odegranie) | do zrobienia | B | `przeglad-znawca-m3.md` |
| Zmuszanie do gry na słabszą nogę, spychanie do linii | do zrobienia | B | `przeglad-znawca-m2.md` |
| Słabsza noga zawodnika (dane i wpływ) | do zrobienia | B | |
| Ograniczenie serii dryblingów (MUST znawcy A.1) | do zrobienia w 2D | B | `przeglad-a1.md` |
| Rzadki rajd zawodnika o wybitnej technice przez kilku obrońców aż do bramkarza: bez sztucznego limitu i bez wpisywania z góry; każde minięcie to osobny pojedynek M2 (DRY, TEC, ZWI, SZY, OPA), zmęczenie z M1, asekuracja i podwojenie krycia utrudniają. Pogodzone z MUST znawcy A.1: serie rzadkie u wszystkich, realne tylko u wybitnych. Test: wybitny drybler kończy rajd przez 2 obrońców wyraźnie częściej niż przeciętny, ale rzadko; przeciętny prawie nigdy | do zrobienia | M5, B | uwaga właściciela Dec 2, 2026 |

## 3. Podania

| Element | Status | Krok | Gdzie |
|---|---|---|---|
| Podanie krótkie do nogi, wybór z oceną ryzyka (softmax, WIZ, DEC) | zrobione | M3 | `pass.js` |
| Podanie na wolne pole przed biegnącego | zrobione | M3 | `pass.js` |
| Podanie górą nad obrońcą (lot, odbicie, przejście w toczenie) | zrobione | M3 | `ball.js`, `pass.js` |
| Prostopadłe za linię obrony | zrobione (bez spalonego) | M3, M5 | `pass.js` |
| Przechwyt „kto pierwszy” z czasów dotarcia, trącenie | zrobione | M3 | `pass.js`, `play2v2.js` |
| Przyjęcie (czyste, złe, z powietrza) | zrobione | M3 | `pass.js` |
| Niecelne dośrodkowanie i centra w pole karne (rozrzut z DOS, TEC, presji, zmęczenia, słabszej nogi, piłki w ruchu) | do zrobienia | M5, M6 | uwaga właściciela Dec 2, 2026 |
| Dośrodkowanie „zeszło z nogi” (rzadki duży błąd kierunku: za bramkę, w aut, do bramkarza, za daleko); rozrzut z cięższym ogonem, częściej u słabszych i pod presją | do zrobienia | M5, M6 | uwaga właściciela Dec 2, 2026 |
| Szczęśliwa wrzutka do bramki: NIE wpisywana z góry; wynika z toru piłki (podkręcenie, błąd kierunku) i ustawienia bramkarza pod dośrodkowanie (bliżej środka lub dalszego słupka); test: zdarza się bardzo rzadko i częściej przy źle ustawionym lub słabym bramkarzu | do zrobienia | M5, M6 | zasada 9 |
| Szybszy zawodnik szybciej nabiega na bliższy słupek przy rożnym, wolnym i dośrodkowaniu: wynika z ruchu M1 (SZY, przyspieszenie), „kto pierwszy” M3 i momentu startu (RUC); przy kryciu indywidualnym może uciec wolniejszemu obrońcy, przy strefie mniej. Test: szybszy częściej pierwszy przy piłce na bliższym słupku, przewaga mniejsza przy strefie | do zrobienia | M5, M6 | uwaga właściciela Dec 2, 2026 |
| Podanie zwrotne i „jeden-dwa” jako osobny wybór (dziś 2-3 % podań, cel 5-9 %) | do zrobienia | B | `kalibracja-m3.md` |
| Podanie omijające nogę rywala (dobry podający za mało lepszy od słabego) | do zrobienia | B | `kalibracja-m3.md` |
| Przerzut na drugą stronę (zmiana strony) | do zrobienia | B | |
| Dośrodkowanie w 2D (bliższy, dalszy słupek, wycofanie) | do zrobienia w 2D (jest w A.1) | M5, B | |
| Gra na trzeciego, z pierwszej piłki | do zrobienia | B | `przeglad-a1.md` |
| Wycofanie do obrońcy, cierpliwe rozegranie | do zrobienia | B | `przeglad-a1.md` |
| Wybicie pod presją: obrońca z zamkniętymi liniami podania wybiera wybicie daleko lub na aut zamiast ryzykownego podania (lepiej wybić niż źle podać); lepszy decydent (DEC, OPA) rzadziej traci piłkę złym podaniem; częściej przy prowadzeniu w końcówce. Propozycja: pierwsza wersja w M5 (obrońca przy własnej bramce), pełna w B | do zrobienia | M5, B | uwaga właściciela Dec 2, 2026 |
| Spalony przy podaniu (linia z pozycji w chwili podania, moment startu z RUC, pułapka) | do zrobienia | M5 | decyzja właściciela Dec 2, 2026 |

## 4. Strzał

| Element | Status | Krok | Gdzie |
|---|---|---|---|
| Geometria bramki, słupek, poprzeczka, obok, nad | w toku | M4 | `goal.js` |
| Generator strzałów do testów (punkt, cel, siła, wysokość, rozrzut z WYK/TEC) | w toku | M4 | `shots.js` |
| Decyzja o strzale (kiedy strzelać, a kiedy podać) | do zrobienia | M5 | |
| Celowanie: wybór punktu w bramce wg ustawienia bramkarza | do zrobienia | M5 | |
| Strzały z różnych pozycji i kątów, z dystansu (z ryzykiem bloku) | do zrobienia | M5 | `przeglad-a1.md` |
| Nietypowe strzały: z ostrego kąta, przy słupku, „po długim rogu”, lob | do zrobienia | M5 | uwaga właściciela Dec 2, 2026 |
| Podkręcenie piłki (piłka zakręca w locie; siła i dokładność z TEC, DOS, WYK; bramkarz reaguje na zmianę toru) | do zrobienia | M5 | uwaga właściciela Dec 2, 2026 |
| Strzał głową po dośrodkowaniu, wolej | do zrobienia | M5, B | |
| Dobitka po obronie bramkarza | do zrobienia | M5 | |
| Blok strzału przez obrońcę jako wynik | do zrobienia | M5 | `przeglad-a1.md` |
| Szerszy krąg strzelców (BP, ŚP, ŚO z główek; MUST znawcy A.1) | do zrobienia w 2D | B, D | `przeglad-a1.md` |

## 5. Bramkarz

| Element | Status | Krok | Gdzie |
|---|---|---|---|
| Ustawienie na dwusiecznej kąta, głębokość, wyjście sam na sam | w toku | M4 | `keeper.js` |
| Reakcja, rzut, rodzaj obrony (złapanie, odbicie, na rożny) | w toku | M4 | `keeper.js` |
| Dośrodkowania: wyjście, złapanie albo piąstkowanie | w toku (podstawy) | M4, D | `keeper.js` |
| Wyjście bramkarza w sam na sam zależy od czasu, a nie od stałego ułamka: bramkarz wychodzi, gdy zdąży dobiec do przewidywanego toru piłki przed napastnikiem (czasy z `timeToReachFrom`, UST i WYJ). Obecny parametr `ooFrac` został dobrany pod odsetek obron, co jest błędem modelu. Test: typowe sam na sam, bramkarz wychodzi wyraźnie wcześniej, napastnik rzadko dochodzi do bramkarza na 5 m | zrobione (scalone do silnik-2d w 5a39c60; poprawki QA Q1, Q2, Q4, Q5 w wip-gk-wyjscie-2: hamowanie przed punktem wyjścia, reguła lobu bez nasycenia, WYJ nie obniża obron, UST +12 p.p.); poprawka: wyjście 11-15 m (wip-gk-wyjscie-3, rozpoznanie od 40 m), scalone do silnik-2d w 591a32d po ocenie znawcy (b) i QA 3 (`docs/przeglad-qa-wyjscie-3.md`) | M5 | uwaga właściciela Dec 8, 2026 |
| Znane sprawy wyjścia sam na sam (MUSI w M5, ocena znawcy i QA 3, Dec 8, 2026): (1) scena sam na sam nie jest miarą jakości bramkarza, dopóki napastnik jest zastępczy (strzela po progu odstępu albo lobuje), więc jej odsetków obron nie używać do strojenia ani oceny profili; (2) reguła lobu czyta `kp.setDist` (JNJ) i `kp.lobMul` bramkarza zamiast obserwowalnego stanu: decyzja napastnika do przepisania; (3) JNJ 4 / 18 w sam na sam +31,8 p.p. (cel 8-12), znany skutek uboczny punktu 2; (4) każdy bramkarz decyduje o wyjściu w tej samej chwili (piłka 34,2 m), UST nie zmienia chwili ani głębokości, a SZY napastnika nie zmienia wyjścia (decyzja przy stojącym napastniku); `ooSee` 40 m wcześnie, 35 m daje ten sam wynik | do zrobienia | M5 | `przeglad-qa-wyjscie-3.md` |
| Bramkarz jako rozgrywający (krótko albo długo zależnie od pressingu), wybicie, wyrzut | do zrobienia | B | `przeglad-a1.md` |
| Sam na sam z bramkarzem: napastnik mija bramkarza, strzela z bliska, lobuje albo czeka; bramkarz wychodzi, skraca kąt, rzuca się pod nogi albo czeka; obrona strzału z bliska (z M4) | do zrobienia | M5 | uwaga właściciela Dec 2, 2026 |
| Faul bramkarza na zawodniku w sam na sam (zapis jak w M2, z danymi do oceny czystej sytuacji bramkowej) | do zrobienia (zapis), ocena D | M5, D | uwaga właściciela Dec 2, 2026 |
| Bramkarz poza polem karnym: wybiega do prostopadłego, gra głową, nogą, podaje, wybija na aut albo daleko (WYJ, NOG, DEC) | do zrobienia | M5 | uwaga właściciela Dec 2, 2026 |
| Bardzo rzadkie: zagranie ręką i faul bramkarza poza polem karnym (z błędnej oceny miejsca, spóźnionego wyjścia); zapis w M5, ocena sędziego, rzut wolny i kartka w D | do zrobienia | M5, D | uwaga właściciela Dec 2, 2026 |

## 6. Bez piłki i obrona

| Element | Status | Krok | Gdzie |
|---|---|---|---|
| Wybieganie na wolne pole (kontrola boiska), „podaj i biegnij” (RUC) | zrobione | M3 | `offball.js` |
| Doskok albo trzymanie dystansu, odbiór, wślizg, faul | zrobione | M2 | `duel.js` |
| Role obrońców: naciska, kryje człowieka, strefa, asekuracja, przejęcie krycia | zrobione | M3 | `offball.js` |
| Asekuracja jako dobra jakość przez większą część czasu (dziś ok. 8 %) | do zrobienia | B | `kalibracja-m3.md` |
| Zasłonięcie linii podania ciałem | do zrobienia | B | `przeglad-znawca-m3.md` |
| Opóźnianie (cofanie się zamiast doskoku), krycie po linii podania | do zrobienia | B, C | `przeglad-znawca-m3.md` |
| Blok drużyny jako bryła, linia obrony, szerokość, przesunięcia do piłki | do zrobienia | B | rozdz. 2.3, 2.8 |
| Pressing drużyny, kontrpressing, przejścia, kontra | do zrobienia | C | |
| Tiki-taka i przetrzymywanie piłki (instrukcje „Podania” krótkie, „Tempo” wolne): bezpieczne podania, cierpliwe rozegranie, powroty do tyłu; skuteczność z TEC, POD, WIZ drużyny | do zrobienia | B | uwaga właściciela Dec 2, 2026 |
| Celowe podania do tyłu (do obrońcy, do bramkarza) przy braku bezpiecznej opcji albo przy prowadzeniu | do zrobienia | B | uwaga właściciela Dec 2, 2026 |
| Zachowanie przy korzystnym wyniku pod koniec meczu: bezpieczniej, wolniej, mniej ryzyka (reakcja na bieżący wynik, zasada 9; zastępuje dzisiejsze mnożniki stanu meczu) | do zrobienia | B | rozdz. 3.2, uwaga właściciela |
| Przetrzymywanie piłki w narożniku rywala (po akcji albo po krótkim rożnym): prowadzenie do chorągiewki, osłona z M2; rywale odbierają, faulują albo wybijają na rożny | do zrobienia | B | uwaga właściciela Dec 2, 2026 |
| Gra na czas przy wznowieniach (aut, wybicie od bramki, wolne, zmiany); dzisiejsza instrukcja „Gra na czas” przeniesiona do prawdziwych wznowień; żółta za grę na czas i doliczony czas | do zrobienia | D | uwaga właściciela Dec 2, 2026 |
| Blokowanie drogi ciałem (rodzaj `block`) | do zrobienia | M5, D | `przeglad-sedzia-m2.md` |
| Druga piłka, piłka luźna w tłoku | do zrobienia | B, C | `przeglad-a1.md` |

## 7. Sędzia, faule, stałe fragmenty, urazy

| Element | Status | Krok | Gdzie |
|---|---|---|---|
| Rekord faulu z danymi do oceny sędziego (rodzaj, kąt, prędkości, czy mógł grać piłką, korzyść) | zrobione | M2, M3 | `duel.js`, `play2v2.js` |
| Ocena sędziego i kartki (nierozważne, z narażeniem, nadmierna siła), DOGSO/SPA, korzyść, VAR | do zrobienia | D | `przeglad-sedzia-m2.md` |
| Ciągnięcie za koszulkę i trzymanie (rodzaj faulu `hold_push`): po przegranym pojedynku lub minięciu, w walce o pozycję przy rożnych i wolnych; z AGR, sytuacji (groźna akcja, końcówka), zmęczenia; sędzia nie zawsze widzi, w polu karnym karny (także po VAR). Zachowanie w M5 i M6, ocena w D | do zrobienia | M5, M6, D | uwaga właściciela Dec 2, 2026 |
| Niesportowe zachowanie: symulowanie faulu (sędzia może przejrzeć, żółta), protesty i dyskusje, kopnięcie piłki po gwizdku, prowokowanie; z charakteru, AGR, emocji i stanu meczu; te same zasady dla gracza i AI | do zrobienia | D | uwaga właściciela Dec 2, 2026 |
| Kalibracja fauli do 25-28 na mecz i ok. 4 żółtych (dziś za dużo w 2 na 2; bez korekt „tylko w 2 na 2”) | do zrobienia | D | `kalibracja-m3.md` |
| Sędzia liniowy przy spalonym (błąd oceny) | do zrobienia | D | |
| Piłka trafia w rękę (zdarzenie fizyczne, nie losowanie „na rękę”): blok strzału lub dośrodkowania z bliska, ręce szerzej przy wślizgu, wyskoku, obrocie tyłem; szybka piłka z bliska, rykoszet od ciała; mur (ręce przy ciele, mała szansa); ręka napastnika (gol nieważny). Zapis: pozycja ręki (naturalna/powiększająca sylwetkę), ruch ręki do piłki, odległość, prędkość piłki, rykoszet, miejsce (pole karne) | do zrobienia | M5, M6 | uwaga właściciela Dec 2, 2026 |
| Ocena zagrania ręką przez sędziego (Przepis 12: nienaturalna pozycja, ruch do piłki, odbicie od własnego ciała, odległość), błąd sędziego, VAR, karny; zastępuje dzisiejsze protesty „ręka w polu karnym” | do zrobienia | D | `core.js` (`penaltyClaim`) |
| Rzut rożny w piaskownicy: wykonawca, rodzaj dośrodkowania, wbiegnięcia na bliższy i dalszy słupek, krycie, wyjście bramkarza, główka, druga piłka | do zrobienia | M6 | |
| Rzut wolny w piaskownicy: mur (liczba, ustawienie), bramkarz za murem, strzał nad murem lub obok, dośrodkowanie, wbiegnięcia | do zrobienia | M6 | |
| Stałe fragmenty w meczu: rożne, wolne, auty, wybicie od bramki, karne (z klocków M6) | częściowo (Dec 8, 2026: mur i rzut karny w meczu 2D, scalone z wip-mecz-stale) | D | `setpieces.js`, `przeglad-qa-mecz-stale.md` |
| Mur: strzał dołem nigdy nie przechodzi pod skaczącym murem (piłka na wysokości muru 0,54-2,34 m, skok 0,38-0,52 m), skaczący mur blokuje dołem częściej niż stojący, mylny skok bez kosztu; cel wysokości strzału dołem liczyć na wysokości muru | do zrobienia (QA W1, Dec 8, 2026) | D | `przeglad-qa-mecz-stale.md` |
| Testy meczu 2D: blok muru w meczu (mutacja „bez bloku” przeżywa) i decyzja bramkarza przy karnym (mutacja „bramkarz bez ruchu” przeżywa); „karny zawsze gol” zabity tylko przypadkiem | do zrobienia (QA W2, Dec 8, 2026) | D | `przeglad-qa-mecz-stale.md` |
| Rzuty karne w meczu 2D: 69-70 % goli wobec 75-78 % (spec 6.5), bramkarz M4 sięga rogu ze środka za często | do zrobienia (kalibracja) | D, G | `keeper.js`, `plan-mecz-mur-karne-taktyki.md` |
| Rzuty rożne w meczu 2D ok. 1,4 na mecz (cel ok. 9) | do zrobienia (następna runda) | D | `przeglad-qa-mecz-stale.md` |
| Taktyka w meczu 2D: nastawienie, krycie, agresja w odbiorze i kontratak bez wpływu; skrajne zestawienie taktyk 39 strzałów i 6,3 gola gospodarzy na mecz | do zrobienia | C, G | `plan-mecz-mur-karne-taktyki.md` |
| Rozpoczęcie gry od środka (początek, po przerwie, po golu, dogrywka): ustawienie obu drużyn wg formacji na swoich połowach, pierwsze podanie | do zrobienia | B | uwaga właściciela Dec 2, 2026 |
| Wszystkie wznowienia z miejsca wyjścia piłki lub faulu (zasada): aut (krótki albo długi wrzut w pole karne z SIL), rzut od bramki (krótko albo długo: taktyka, pressing rywala, NOG bramkarza), rzut wolny w każdym miejscu (własna połowa: szybkie wznowienie lub długie podanie; połowa rywala: z M6), rzut wolny pośredni (np. gra niebezpieczna, spalony), rzut karny, piłka sędziowska | do zrobienia | D | uwaga właściciela Dec 2, 2026 |
| Szybkie wznowienie, gdy rywale nie zdążą się ustawić (z czasów dotarcia M1) | do zrobienia | D | uwaga właściciela Dec 2, 2026 |
| Radość po golu (cieszynki): strzelec biegnie do narożnika lub pod kibiców, koledzy dobiegają, rywale wracają na połowę, bramkarz wyjmuje piłkę; siła radości z sytuacji (zwycięski gol w końcówce, derby, ranga, pierwszy gol w karierze; słabsza przy 5:0, brak przeciw byłemu klubowi) i charakteru; czas do wznowienia (doliczony czas); zdjęcie koszulki = żółta; gol unieważniony przez VAR po radości (rozczarowanie w relacji). Ruch i czas w B, kartka i VAR w D, animacja w widoku 2D dla gracza | częściowo: mecz 2D za wyłącznikiem `ACT.match2d.cieszynki` (sześć rodzajów radości z sytuacji, pięć miejsc strzelca, koledzy według rodzaju i odległości, rywale marszem, bramkarz wyjmuje piłkę, pośpiech przy stracie w końcówce, wznowienie po dobiegnięciu ostatniego świętującego i powrocie na połowę, żółta za koszulkę, ciche sprawdzenie VAR); do zrobienia: unieważnienie gola przez VAR (gdy silnik zapamięta przewinienie przed golem), derby z tabeli rywalizacji, kariera (pierwszy gol, były klub), relacje w szatni, doliczony czas za gole | B, D, widok 2D | uwaga właściciela Dec 2, 2026; dziennik Dec 16, 2026 |
| Fair play przy urazie: zawodnik leży (uraz na boisku), drużyna z piłką może wybić ją na aut (decyzja, nie obowiązek: częściej przy poważnym urazie i daleko od bramki rywala, rzadziej w groźnej akcji lub przy przegrywaniu w końcówce; charakter zawodnika), po aucie rywale oddają piłkę wyrzutem; bardzo rzadko brak oddania (relacja, kibice, prasa); sędzia sam przerywa przy poważnym urazie (np. głowy), potem piłka sędziowska. Te same zasady dla gracza i AI | do zrobienia | D | uwaga właściciela Dec 2, 2026 |
| Mnożnik ryzyka urazu od zmęczenia chwilowego (tylko przy zdarzeniach) | zapis jest, użycie do zrobienia | D | `przeglad-fizjo-m1.md` |
| Urazy kontaktowe po faulu | do zrobienia | D | |

## 8. Zmęczenie i kondycja w meczu

| Element | Status | Krok | Gdzie |
|---|---|---|---|
| Podział: zmęczenie chwilowe (ruch) a kondycja meczowa (`x.cond`), bez liczenia dwa razy | zasada zapisana | B | `przeglad-fizjo-m1.md` |
| Intensywność w kondycji z przebiegniętego dystansu zamiast `P.fatMul`, roli, środka pola | do zrobienia | B | `przeglad-fizjo-m1.md` |
| `fatMul` w pressingu wyłączyć albo zamienić na dystans | do zrobienia | B, C | `przeglad-fizjo-m1.md` |
| Jeden test łącznej kary prędkości (kondycja i zmęczenie chwilowe; zmęczony obrońca w M2) | do zrobienia | B | `kalibracja-m2.md` |
| Dystanse w meczu wg pozycji (10-12 km, sprinty 20-40) | do zrobienia | B | `przeglad-fizjo-m1.md` |

## 8a. Błędy zawodników (pytanie właściciela Dec 2, 2026)

Zasada: błąd nie jest wpisany z góry; wynika z atrybutów, sytuacji (presja, zmęczenie, pogoda, murawa, stawka) i losowania.

| Błąd | Status | Krok | Gdzie |
|---|---|---|---|
| Niecelne podanie (rozrzut z POD, TEC, presji, zmęczenia), podanie do rywala, w aut | zrobione | M3 | `pass.js` |
| Złe przyjęcie, piłka luźna | zrobione | M3 | `pass.js` |
| Zła decyzja pod presją (DEC, WIZ, OPA w wyborze) | zrobione | A.1, M3 | `decide.js`, `pass.js` |
| Spóźniony doskok, nieudany wślizg, faul, źle odczytany tor podania | zrobione | M2, M3 | `duel.js`, `pass.js` |
| Bramkarz: piąstkowanie w tłoku, odbicie przed siebie, muśnięcie, brak sięgnięcia | w toku | M4 | `keeper.js` |
| Fatalny błąd bramkarza (piłka wyślizguje się z rąk, przechodzi pod ręką przy łatwym strzale; CHW, OPA, deszcz, stawka) | w toku (decyzja Dec 2, 2026) | M4 | `keeper.js` |
| Niefortunne zderzenie obrońców (lub obrońcy z bramkarzem) w zamieszaniu przy tej samej piłce | do zrobienia | M5 | |
| Samobój (trącenie, rykoszet od obrońcy, wybicie) | do zrobienia | M5 | dzisiejsza gra: `ownGoal` |
| Złe podanie do bramkarza, błąd bramkarza przy wybiciu i grze nogami (NOG) | do zrobienia | B | dzisiejsza gra: `defError` |
| Poślizgnięcie na mokrej lub słabej murawie | do zrobienia | B | |
| Dekoncentracja (OPA, zmęczenie, końcówka meczu, stawka) | do zrobienia | B | |
| Błąd przy stałym fragmencie (krycie, wyjście bramkarza do dośrodkowania) | do zrobienia | D | |

## 9. Kalibracja i drobne sprawy odłożone

| Sprawa | Krok | Gdzie |
|---|---|---|
| A.1: czułość liczby strzałów na siłę drużyny (lepsza drużyna: więcej strzałów i lepsze sytuacje) | B | `przeglad-a1.md` |
| A.1: drobne uwagi QA (opisy „2-6 akcji”, „krok 0”, nazwa `presja`, liczby bez [SZAC]) | B | `przeglad-a1.md` |
| M2: wślizgi trochę za rzadko, agresywny obrońca mijany odrobinę za często | B, D | `kalibracja-m2.md` |
| M2: rozdzielić „piłka daleko od nogi” od „prowadzący szybko” w trudności odbioru | B | `kalibracja-m2.md` |
| M3: miara „wolny” w strefie u dobrego obrońcy i Ekstraklasy (52-53 % wobec 55-70) | B | `kalibracja-m3.md` |
| M3: długie podania lekko za celne, dobry podający poniżej celu | B | `kalibracja-m3.md` |
| M4: rozstęp bramkarzy świetny i słaby ok. 14 p.p. obron (cel 8-10) oraz sam na sam: świetny za często (64 %, cel 48-54), słaby za rzadko (26 %, cel 33-38); scena sam na sam to zastępstwo do decyzji strzału w M5; sprawdzić na pełnych meczach | M5, B | `kalibracja-m4.md` |
| M4 sam na sam po poprawce wyjścia (Dec 8, 2026, wip-gk-wyjscie-2): świetny 81 % (cel 48-54), słaby 32,5 %, JNJ 18 kontra 4 ok. +22 p.p. (cel 8-12); zastępcza reguła lobu do decyzji napastnika (przegląd QA Q3) | M5 | `przeglad-qa-wyjscie.md`, `dziennik.md` |
| M4: strzał w róg z bliska broniony za rzadko (odczyt kierunku strzału przez bramkarza) | M5 | `kalibracja-m4.md` |
| Złote testy z chmury nie pasują na komputerze z Ghidrą (przyczyna nieustalona; zamiast nich wzorzec lokalny) | do wyjaśnienia przy okazji | `dziennik.md` |
| `main` rozwija się dalej (Dec 4-7, 2026: v1.26.3 Beta, m.in. `src/match/matchday.js`, `src/match/press.js`); przy łączeniu silnika 2D z grą: najpierw `main` do `silnik-2d`, nowy wzorzec lokalny z aktualnego `main`, sprawdzić `kickOff` w `matchday.js` (wyłącznik `ctx.actions`) | przed krokiem G | `dziennik.md` |

## Zasady aktualizacji

- Każdy plan kroku (`docs/plan-krok-*.md`) wymienia wiersze z tego pliku, które zamyka.
- Każdy przegląd, który coś odkłada, dopisuje tu wiersz (nic nie może zginąć, decyzja właściciela Dec 2, 2026).
- Po scaleniu kroku do `silnik-2d` zmień status wierszy i dopisz datę w nagłówku.
