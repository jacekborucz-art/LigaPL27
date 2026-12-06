# Kolejka zadań (do wykonania)

Lista zadań zatwierdzonych przez właściciela do zrobienia później. Po wdrożeniu zadanie znika z listy (opis trafia do własnego pliku w `docs/`).

## Uwaga: punkty 1 i 2 jako jeden pakiet „Psychika zawodnika” (decyzja właściciela Nov 20, 2026)

Historia morale (1) i rozbudowa psychiki (2) mają wspólny mianownik: morale to bieżący stan, osobowość i charakter
decydują, jak reaguje, a psycholog sportowy działa na oba. Wdrażać razem: jedna analiza kodu, jedna burza mózgów
ekspertów, jedno wdrożenie. To duża zmiana: właściciel odłożył ją na później (nie zaczynać bez zgody).

## 1. Historia morale zawodników: dalsze kroki (dodane Nov 18, 2026)

Zapis podstawowy i informacje dla gracza wdrożone Nov 19, 2026: `docs/historia-morale.md`
(strzałki trendu, wykres w karcie, raporty, Rozmowy, trend atmosfery, skutek rozmowy, zadania tygodnia przez powód rozmowy).

Zostało:
- Rozszerzony zapis (ok. pół dnia): dziennik przyczyn zmian tylko dla kadry gracza (mecz, rozmowa, zebranie, ławka, kontrakt), np. ostatnie 20 wpisów. Wymaga podpięcia w 10 plikach z `applyMorale` (teamTalks, season, coachMarket, aiClubs, sessions, matchday, briefings, attention, fans, morale).
- Wykres atmosfery całego sezonu w historii klubu (osobny zapis tygodniowej średniej drużyny, bo historia zawodnika ma 8 tygodni).

Wykorzystanie, logika gry (zmienia balans, każdy punkt do decyzji właściciela, najlepiej po burzy mózgów z ekspertami):
7. Prośba o transfer (`src/career/moveWish.js`): długi spadek morale zwiększa szansę prośby, nie tylko niski poziom.
8. Kluby AI i scouting: długo spadające morale jako okazja transferowa (także u zawodników gracza).
9. Kontrakty i negocjacje: rosnące morale ułatwia przedłużenie, spadające podnosi żądania.
10. Prasa: pytania o złą atmosferę po 3 tygodniach spadku morale drużyny.
11. Zarząd i autorytet trenera: długi spadek morale drużyny lekko obniża zaufanie zarządu.

Propozycja kolejności: burza mózgów nad punktami 7-11.

## 2. Rozbudowa psychiki zawodnika (dodane Nov 18, 2026)

Cel: sprawdzić, co dziś zawiera osobowość i charakter zawodnika, i zaplanować rozbudowę podpiętą pod logikę gry i meczu.

Krok 1, zebranie danych (agent: analityk kodu, Sonnet medium, bez edycji):
- osobowość (`p.persona`: Lider, Wrażliwy, Ambitny, Narwaniec, Spokojny), ukryte atrybuty (TMP, PRF, ADP, ambicja, ego), 11 cech, mindset (`src/career/mindset.js`), morale (`src/career/morale.js`), uwaga trenera (`src/career/attention.js`), aklimatyzacja (`src/career/acclimatization.js`);
- przy każdym: gdzie jest używane (mecz, odprawy, rozmowy, transfery, kartki, rozwój, kontrakty).

Krok 2, burza mózgów (3 agentów równolegle, Sonnet medium, z raportem z kroku 1):
- ekspert piłkarski: presja dużych meczów, derby, gra przy niekorzystnym wyniku, szatnia i liderzy, zawodnik po błędzie;
- psycholog drużyny: pewność siebie, odporność, motywacja, konflikty w szatni, wypalenie, tęsknota za domem;
- trener: co trener widzi i czym steruje (rozmowy, rola, kapitan, odprawa, zmiany w meczu, trening mentalny).

Wynik: jedna lista pomysłów z miejscem podpięcia w logice gry i meczu, oceną pracy i wpływem na balans, do decyzji właściciela. Powiązane: punkt 1 (historia morale).

Nowa rola w sztabie: psycholog sportowy (trener mentalny), dodane Nov 19, 2026. Dziś gra nie ma tej roli; psychikę obsługują po kawałku asystent (praca z zawodnikami), rozmowy, zebrania i osobowość zawodnika.
- Realia: część klubów Ekstraklasy zatrudnia psychologa na stałe, niższe ligi zwykle dorywczo albo wcale; limit osób w roli według ligi (np. Ekstraklasa 1-2, 1 Liga 1, 2 Liga i III liga 0-1) [SZAC].
- Propozycja 3 atrybutów (jak inne role, `docs/sztab-atrybuty.md`) [SZAC, do burzy mózgów]: przygotowanie do presji (wielkie mecze, karne, derby), odbudowa pewności siebie (po błędach, serii porażek, długiej kontuzji), praca z grupą (konflikty w szatni, adaptacja obcokrajowców i młodych, wypalenie).
- Możliwe miejsca podpięcia do sprawdzenia w burzy mózgów: presja w meczu i karne, spadek morale po porażkach i błędach, powrót po ciężkim urazie, aklimatyzacja, rozmowy, raport asystenta o charakterze.
- Wdrożenie razem z rynkiem sztabu (pensje, pula wolnych, limity), widokiem Sztab, edytorem i datapackiem (nowa rola w sekcji `staff`, nowa wersja pliku z migracją: starsze pliki bez psychologa wczytują się bez zmian).

## 3. Limit zawodników spoza UE w 1, 2 i 3 lidze (dodane Nov 18, 2026)

Stan dziś: limit wyłączony we wszystkich ligach (`src/config/competitions.js`), pole `p.eu` (27 państw UE, `EU` w `src/data/names.js`) jest liczone, ale nieużywane.

Przepisy (regulamin PZPN 1., 2. i 3. Ligi 2025/26): na boisku jednocześnie najwyżej 2 zawodników-cudzoziemców spoza UE, zgłaszać można dowolnie wielu. Ekstraklasa i Puchar Polski na szczeblu centralnym: bez limitu (zniesiony przed 2019/20). Do sprawdzenia przed wdrożeniem: wyjątek dla obywateli Ukrainy (starsza uchwała PZPN) i ewentualne zmiany w 2026.

Do zrobienia:
- ta sama zasada dla gracza i klubów AI: wybór składu, ławka i zmiany w meczu (trzeci zawodnik spoza UE nie wejdzie, gdy dwóch jest na boisku);
- informacja w taktyce i przy zmianie (licznik „spoza UE na boisku: 2/2”), ostrzeżenie przy ustawianiu składu;
- obywatelstwo UE z drugim paszportem: później (na razie tylko narodowość `p.nat`).

Źródło: https://pzpn.pl/public/system/files/site_content/635/6576-Regulamin%201.%20Ligi%202.%20Ligi%20i%203.%20Ligi%20na%20sezon%202025-2026.pdf

## Rynek pracy trenera: losowy termin ofert (dodane Nov 20, 2026)

Decyzja właściciela: dziś oferty dla trenera bez klubu przychodzą w stałych terminach (agent po 60 dniach, III liga po
120 dniach). Dodać mały RNG terminu (np. kilka do kilkunastu dni wcześniej albo później) [SZAC], deterministyczny
z ziarna gry. Kod: `src/career/jobMarket.js`, opis: `docs/kariera-trenera.md`.

## IV liga: pomysły znawcy na później (dodane Nov 28, 2026, bez wdrażania)

Z przeglądu grywalnej IV ligi (etap 2, `docs/iv-liga.md`). Każdy punkt wymaga decyzji właściciela przed pracą.
- Trening 3 razy w tygodniu w IV lidze (amatorzy i półamatorzy) i wolniejszy rozwój zawodników.
- Zawodnicy pracujący zawodowo: czasem niedostępni w tygodniu (trening, mecze w środku tygodnia).
- Lokalni zawodnicy i rzadsze transfery (więcej zawodników z regionu, mniejszy rynek).
- Zdarzenie: lokalny sponsor wycofuje się w trakcie sezonu (para do hojnego sponsora E8).
- Gmina jako właściciel stadionu (koszty i decyzje o obiekcie poza klubem).
- Ugodowe rozwiązywanie kontraktów i zaległości (częste w niższych ligach).
- Młodzieżowiec: obowiązek gry młodego zawodnika w IV lidze (przepisy wojewódzkich związków).
- Silnik dla niższych lig: więcej goli i mniej remisów niż w III lidze z kadrami (decyzja E6: na razie bez zmian),
  razem z krokiem 3 Walki taktyk.

## Klub z IV ligi po awansach traci skład (zgłoszenie gracza, analiza Dec 6, 2026, bez zmian w grze)

Do wdrożenia (opcja 3, decyzja właściciela Dec 6, 2026): `docs/wdrozenie-awans-prestiz.md` (klauzula awansu w kontraktach
zawodników i dynamiczny prestiż klubu). Poniżej materiał źródłowy.

Zgłoszenie: kariera od klubu IV ligi, po 5 sezonach i awansach odeszło ok. 3/4 składu. Podobnej sprawy wcześniej nie było.
Kierunek właściciela (Dec 6, 2026): reputacja klubu ma trochę rosnąć przy awansie, zależnie od siły (potęgi) klubu.
Decyzja właściciela (Dec 6, 2026): zasada A. Prestiż co sezon przesuwa się o część różnicy do poziomu z siły klubu
(mediana prestiżu ligi, od -1 dla najsłabszych do +1 dla najsilniejszych), te same zasady dla AI. Ochrona wielkich marek
(np. Legia 10 przy medianie Ekstraklasy 7) „jak w prawdziwym futbolu”: liczby od eksperta piłkarskiego (agent Opus, w toku).
Wdrożenie podnosi wersję gry (zgoda właściciela).

Ustalenia (pomiar w skryptach, ziarno 21, top 14 zawodników każdego klubu):
- Reputacja klubu = prestiż x 7 + premia ligi + marka (`clubBaseReputation` w `src/career/reputation.js`). Prestiż z danych
  jest stały (kluby IV ligi 2-4). Premia ligi `TIER_REP`: Ekstraklasa 25, 1 Liga 12, 2 Liga i niżej 0, więc awans
  z IV ligi do 2 Ligi nie podnosi reputacji. Marka (`repState.brand`) rośnie o 1/4 luki na sezon, najwyżej +12.
- Odmowy przedłużenia bez oferty rywala (`openNegotiation` kind `renew`): klub rodzimy 0-3 %, klub z IV ligi z prestiżem 2:
  III liga 5 %, 2 Liga 19 %, 1 Liga 21 %, Ekstraklasa 24 %; prestiż 3: 1 / 5 / 7 / 15 %; prestiż 4: 0 / 0 / 2 / 10 %.
- Budżet płac klubu z IV ligi po awansie (mediana, mln zł): III liga 0,68 (rodzime 0,82), 2 Liga 1,36 (1,87),
  1 Liga 4,25 (5,95), Ekstraklasa 15,3 (26,1).
- Kontrakty startowe trwają 1-4 lata (`src/world/playerGen.js`), więc po 5 sezonach zostają tylko przedłużeni.
- Symulacja 5 sezonów (agent Opus, Dec 6, 2026; ziarna 21 i 7; awanse klubu gracza wymuszone; kluby z IV ligi
  Piaseczno i Mazur Karczew, rodzime III ligi Lechia Tomaszów i Pelikan Łowicz; przedłużenia w granicy zarządu, kadra
  dopełniana wolnymi; bez sprzedaży, bo bez decyzji człowieka). Skrypty były w scratchpadzie sesji (nie w repo).
  - Po 5 sezonach z 25 zawodników kadry startowej zostaje średnio 4,25 (klub z IV ligi) i 6 (rodzimy): ok. 3/4 odchodzi
    w każdym klubie. Odejścia na sezon: 22,4 % kontra 20,3 %.
  - Powody (IV liga / rodzimy): koniec kariery 33 / 27 %, wygasł bez próby 29 / 35 %, odmowa zawodnika 24 / 13 %,
    brak porozumienia w limicie 10 / 5 %, prekontrakt 5 / 20 %. Kontrakty 1-4 lata i wiek to ok. 62 % odejść w obu.
  - Problem tylko klubu z grywalnej grupy IV ligi: pensje z IV ligi. Przy pierwszym przedłużeniu w nowej lidze pensja
    to 0,36-0,56 stawki rynkowej (III i 2 Liga), żądanie 2,0-2,6 x obecna pensja. Zarząd nie zablokował żadnej z tych prób,
    więc gracz może przedłużyć, ale musi mniej więcej podwoić pensje. Kluby AI z innych grup dostają przy awansie nowe kadry.
  - Odmowy zależą od prestiżu (2 kontra 3-4), nie od pochodzenia z IV ligi. Każdy beniaminek (także AI) traci więcej,
    głównie przez prekontrakty.
  - Zasada A z siłą z prawdziwej kadry w symulacji obniża prestiż słabych klubów z IV ligi (2 Liga: prestiż 3,6 -> 2,9),
    odmowy nie spadają. Pomaga tylko klubowi z prestiżem 2 z zawodnikami na poziomie ligi (1 Liga: 18-21 % -> 4-5 % po roku).
  - Nie zmierzono: czy budżet klubu z IV ligi utrzyma podwojone pensje.

Rekomendacja eksperta piłkarskiego (Dec 6, 2026, agent Opus, do decyzji właściciela), wszystko [SZAC]:
- Prestiż liczony raz po sezonie dla ligi nowego sezonu. Cel sportowy S = poziom ligi (stała średnia prestiżu z danych
  startowych: Ekstraklasa 7,1, 1 Liga 5,5, 2 Liga 3,75, III liga 2,9, IV liga 2,85) + siła kadry (+1 najsilniejsza,
  -1 najsłabsza, liniowo po miejscu). Cel = S + 0,5 x max(0, historia - S). Tempo: w górę 0,35 luki, w dół 0,20.
  Historia = prestiż z danych, rośnie o 0,1 x (prestiż - historia), gdy prestiż wyższy, nigdy w dół. Granice 1-10, ułamki.
- Siła z prawdziwej kadry (top 14, jest w `leagues.js`), nie z `c.L` z danych: z L z danych klub gracza zawsze byłby
  najsłabszy i zasada prawie nie działa (prestiż 2 po 5 sezonach: 3,6 zamiast 4,9).
- Osobne pole (np. `repState.prestige[id]`) tylko dla `clubBaseReputation`; prestiż z danych zostaje dla finansów, kibiców,
  sztabu. Kluby IV ligi bez kadr zostają z danymi. Stare zapisy startują od danych.
- Osobno: `TIER_REP` 2 Liga 5, III liga 2 (dziś 0).
- Przykłady: klub z prestiżem 2, awans co sezon IV liga do 1 Ligi: reputacja 14 / 21 / 28 / 42 / 46 (dziś 14 / 14 / 14 / 26 / 26).
  Legia (10) z przeciętną kadrą: 95 / 93 / 91 / 90 / 89, docelowo prestiż 8,55 (reputacja 85).
- Warianty: twarde dno (dane - 2, tempo 1/3), tylko w górę (inflacja: średnia 1 Ligi +0,53 w 10 sezonów), szybszy wzrost 0,5.
- Sprawdzić po wdrożeniu: `tools/multiseason.mjs` 10 sezonów, 2-3 ziarna (średni prestiż na ligę, mistrzowie, współczynnik
  Polski, reputacja zawodników p50 w Ekstraklasie 44-52), odmowy przedłużenia po 2 sezonach w 1 Lidze najwyżej ok. 5 %.
