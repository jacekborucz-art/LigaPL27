# Dziennik zmian (przekazanie między profilami Claude)

Nad projektem pracuje kilka profili Claude na różnych komputerach. Wspólna pamięć to wyłącznie repozytorium:
co nie trafi na GitHub, tego następny profil nie zna (pamięć i transkrypty Claude są lokalne).

## Zasady prowadzenia dziennika

1. Przed pracą: `git pull`, przeczytaj ostatnie wpisy tego pliku, `CLAUDE.md`, `docs/PRZEKAZANIE.md` (rozdział 0
   i dalsze) i `docs/kolejka.md`. Czy funkcja już istnieje: najpierw `docs/funkcje.md` (spis funkcji), potem kod.
2. Po każdej skończonej pracy (każde zadanie właściciela, także mała poprawka) dopisz wpis NA GÓRZE listy wpisów:
   data, profil (np. „profil B, komputer domowy”), zakres commitów, co zmieniono dla gracza, ważne decyzje i pułapki,
   co zostało do zrobienia. Krótko, w punktach, bez pauzy em. Nowa lub zmieniona funkcja: popraw też jej linię w `docs/funkcje.md`.
3. Wpis trafia do tego samego commita co zmiana albo do osobnego commita zaraz po niej, potem `git push`.
4. Gdy kończy się limit profilu: dopisz wpis „Przekazanie” ze stanem w toku (co jest niedokończone, w których plikach,
   co dalej) i wypchnij wszystko, także niedokończoną pracę na osobnej gałęzi `wip-<profil>` (nie scalać bez zgody).
5. Nie wpisuj prywatnych danych właściciela (adresy e-mail, poza adresem do commitów z `CLAUDE.md`).

Szablon wpisu:

```
## <Mmm D, YYYY>, <profil>, commity <od>..<do> (wersja gry)
Zrobione:
- ...
Decyzje i pułapki:
- ...
Zostało / dalej:
- ...
```

## Wpisy

## Dec 26, 2026, agent architekt gry (Opus), próg frekwencji bez kary i przedłużanie umów, bez commita (bez zmiany wersji gry)
Zrobione:
- Koniec kary za frekwencję. Próg daje 4 % kwoty po sezonie, a po słabym sezonie ta sama firma proponuje mniej albo robi sezon przerwy.
- 1 lipca zadowolona firma sama proponuje przedłużenie. Gracz ma najwyżej 3 tury, po każdej firma zgadza się, odmawia albo wycofuje.
- Przy umowie widać próg w widzach, średnią z zeszłego sezonu i zadowolenie firmy. 1 stycznia przychodzi ostrzeżenie, gdy jesień była za słaba.
Decyzje i pułapki:
- Dyrektor i kluby AI grają tymi samymi turami. Liczby: `SPONSOR.RENEW`, opis: `docs/sponsoring.md` rozdz. 4, 4a i 6.
- Umowy z karą (`expo.fine`) działają po staremu do wygaśnięcia.
- Wpływy klubów na 12 ziarnach: różnica do 1,0 pkt proc. w każdej lidze. Skróty `tests/bitGolden.test.mjs` przeliczone, `SPONSOR.on = false` nadal daje dawne.
- W testach sezon jest wspólny dla modułu: nowa gra w `tests/sponsorTalks.test.mjs` zaczyna od `applySeasonState({})`.

## Dec 26, 2026, agent architekt gry (Opus), wielkość firm i pakiet partnerów, bez commita (bez zmiany wersji gry)
Zrobione:
- Każda z 39 firm jest lokalna, regionalna, krajowa albo duża. Większe starają się o droższe umowy i mogą dać więcej, ale rzadziej siadają do rozmów.
- Klub zaczyna z 3 firmami w pakiecie partnerów i z ich logo na stroju. Kwota pakietu bez zmian. Trwające kariery też je dostają (`game.sponsors.v` 3).
Decyzje i pułapki:
- Limit firmy dzieli się przez średnią firm chętnych na daną umowę, więc wpływy klubów średnio bez zmian (`docs/sponsoring.md` rozdz. 3 i 6).
- Skróty `tests/bitGolden.test.mjs` przeliczone. `SPONSOR.on = false` nadal daje skróty sprzed sponsoringu.
- Porównania finansów rób na co najmniej 12 ziarnach: na trzech los sportowy dawał 4,7 pkt proc. różnicy w 1 Lidze.

## Dec 26, 2026, profil Claude (agent strojów), koszulka klubu ze sponsorami w grze (bez zmiany wersji gry, przed commitem)
Zrobione:
- Klub, Sponsorzy: strój 3D z logo firm z umów i sześcioma kompletami (trzy z pola, trzy bramkarskie), zaznaczanie stref w obie strony. Skład: miniatura kompletu głównego.
- `src/career/kits.js` to jedno źródło kompletów dla gry i dema `tools/stroje`. Opis: `docs/stroje-gra.md`.
Decyzje i pułapki:
- Logo włączone (`KIT_LOGOS`). Spodenki z tyłu należą do pakietu partnerów, kwota bez zmian. Pakiet pokazuje do 3 logo z umów „Partner dodatkowy”, a bez nich neutralny znak (tak jest na starcie nowej gry).
- Stroje są tylko do oglądania, barwy zmienia Edytor. Zapis gry bez zmian.
- Logo na stroju to sam kształt z pliku w kolorze nadruku: pliki muszą mieć przezroczyste tło.
Zostało / dalej:
- Umowa na pakiet partnerów nie ma listy firm; logo od pierwszego dnia wymagają zmiany w `sponsors.js`.
- Klub w pasy ma gładką koszulkę, bo w danych gry nie ma wzoru (`homePattern`).

## Dec 26, 2026, profil Claude (Opus i Sonnet, agenci projektu), sponsoring z trybem ręcznym i automatycznym, stadion z wyglądem kupowanym za pieniądze (bez zmiany wersji gry)
Zrobione:
- Sponsoring (`src/career/sponsors.js`, `sponsorTalks.js`, `sponsorsView.js`): tryb ręczny (domyślny, 3 firmy na miejsce, żądania +3/+6/+10 %, firma z ukrytym limitem może odejść), tryb automatyczny (dyrektor podpisuje wg priorytetu, liczą się jego Negocjacje), gwarancja frekwencji (+4 % kwoty, kara 15 % poniżej progu), po 14 dniach bez decyzji podpisuje dyrektor. Zmiana trybu nie rusza umów. AI na tych samych zasadach.
- Lepszy stadion daje więcej miejsc na bandach (3 do 19) i wyższe stawki. Nazwa stadionu od 15 000 miejsc.
- Stadion, wygląd za pieniądze (`src/career/stadiumSpec.js`, `src/career/infrastructure.js`, `src/ui/stadiumPanel.js`, `src/ui/stadiumLink.js`, `src/ui/infraView.js`): elementy konstrukcyjne (dach, oświetlenie, tablica, membrana, pierścień) odblokowuje poziom; profesjonalny stadion od poziomu 6; zmiany kosztują (ceny [SZAC], np. membrana 15,36 mln zł, tablica 1,6 mln zł na poziomie 6). Pas trybun w budowie (otwarte, zamknięte -25 %, rusztowanie). Przyciski „Zobacz stadion” i „Zobacz po budowie” otwierają podgląd 3D z danymi klubu.
- Podgląd stadionu (`tools/stadion/index.html`): kadr w pionie na telefonie liczy się z rozmiaru stadionu, widać cały obiekt.
- Testy: pełny `npm test` 1493 z 1493 (EXIT 0) przed ostatnią poprawką tekstową; limit 15 s w teście sezonu z pucharami przechodzi osobno, pod obciążeniem nie przechodzi też na starym kodzie.
Decyzje i pułapki:
- Pytanie właściciela: stadion Lecha (42 tys. miejsc) wygląda w 3D jak na 25 tys. Decyzja: widok w uproszczonej skali, dopisek „Widok w uproszczonej skali” powyżej 25 212 miejsc.
- Decyzje eksperta (architekt): kara za frekwencję 15 %, rękaw i plecy jedna umowa 2,7 mln zł, powrót do wariantu za pełną cenę, konstrukcja w ratach, wyposażenie od razu, miasto i właściciel nie dokładają do wyglądu.
- Kolejność w pętli dni: sponsorzy (51) przed infrastrukturą (55); gwarancja czyta zakończony sezon, nie bieżący.
- Wpisy `look` nie blokują gwarancji ani nie zmieniają licencji.
- Podgląd 3D nie rysuje rusztowania, bandy na poziomach 1 do 4 i 9 do 10 są przybliżone.
Zostało / dalej:
- Tryb startowy sponsoringu (ręczny czy automatyczny): właściciel jeszcze nie zdecydował, obecnie domyślnie ręczny.
- Podłączenie logo sponsorów do strojów i banerów 3D: nie zrobione, czeka na decyzję właściciela.
- Wersja gry: nie podniesiona, czeka na decyzję właściciela.
- Niesprawdzone: fizyczny telefon, tryb offline, wiele sezonów, zmiana klubu przez trenera.
- Poprawka płytki pod numerem w strojach (rozjaśnienie `numberPlate`) nadal czeka.

## Dec 26, 2026, agent architekt gry (Opus), sponsoring w dwóch trybach, bez commita, czeka na zatwierdzenie (bez zmiany wersji gry)
Zrobione:
- Klub, Sponsorzy: gracz wybiera „Sam negocjuję” (3 firmy na miejsce, żądanie +3, +6 albo +10 %, rodzaj i długość umowy, gwarancja
  frekwencji z karą) albo „Dyrektor podpisuje” (4 priorytety). Kluby AI podpisują tymi samymi funkcjami.
- Stadion wpływa na sponsorów: bandy przy boisku (3-19 miejsc według poziomu), stawki za nazwę i bandy, nazwa stadionu po rozbudowie
  ponad 15 000 miejsc.
- Opis, wzory i pomiary: `docs/sponsoring.md`. Kalibracja: `tools/sponsorzy-kalibracja.mjs`. Testy: `tests/sponsorTalks.test.mjs`.
Decyzje i pułapki:
- `game.sponsors.v` z 1 na 2 z przejściem starych zapisów; `SAVE_VERSION` zostaje 1. Wyłącznik `SPONSOR.on` daje dawne skróty `bitGolden`.
- Skróty `tests/bitGolden.test.mjs` przeliczone, bo zmiana dotyczy wszystkich karier.
- `tests/uefa.test.mjs` i `tests/matchEngine.test.mjs` mają limity czasu: przy równoległych testach innych agentów padają także na kodzie sprzed zmiany.
Zostało / dalej:
- Zatwierdzenie właściciela, numer wersji i „Co nowego”. Loga umów na strojach i bandach 3D niepodłączone.

## Dec 26, 2026, profil Claude (Opus i Sonnet, agenci projektu), podgląd strojów w repozytorium i skrót Ctrl+Alt+K (bez zmiany wersji gry)
Zrobione:
- `tools/stroje/` (kopia demo z `stroje-demo`): model strojów 3D, komplety (główny, wyjazdowy, alternatywny) dla pola i bramkarzy, zony sponsorów z limitem 6, herb, naszywka ligi (neutralna tarcza, bez znaków towarowych), numer i nazwisko, płytki kontrastu. Fikcyjne nazwy i herby.
- Skrót Ctrl+Alt+K w głównym menu otwiera podgląd strojów w nakładce (`src/ui/stadiumPreview.js`, wspólna funkcja `openToolPreview`). Ctrl+Alt+T dalej otwiera stadion.
- `tools/sw-list.cjs` obejmuje `tools/stroje` i `tools/stroje/index.html`, `sw.js` przebudowany.
- Poprawki z QA v3 (projektant strojów): kołnierz bez mory i z zaokrąglonymi rogami, logo producenta na połowach i pasach z jasną płytką, płytka bramkarza do 4,5:1, pasy skośne ciągłe na plecach. QA v4: 0 błędów krytycznych, 0 średnich, 1 drobny.
Decyzje i pułapki:
- Płytka pod numerem: białe rozjaśnienie u góry (`numberPlate` w `kitpaint.js`) obniża kontrast poniżej 4,5:1 (4,14 do 4,27:1 w górnej części). 28 z 98 wariantów z płytką poniżej 4,5:1. Poprawka jeszcze niezrobiona (QA proponuje wyłączyć rozjaśnienie, gdy numer jest jaśniejszy od płytki).
- Próg kontrastu: 3:1 na jednolitym tle (logo jako element graficzny), 4,5:1 na wzorach (decyzja eksperta marketingu). Dynastia Białystok 3,71:1 bez zmian.
- Demo działa tylko przez serwer HTTP, nie przez file://.
Zostało / dalej:
- Integracja strojów z grą (edytor klubów, mecz): nie zrobiona.
- Sponsoring: propozycja ręcznych negocjacji i automatu, decyzja właściciela, analiza finansów przez architekta gry.
- Stadiony w grze: tylko podgląd, bez wpływu na stadiony klubów w grze.
- Prawdziwy telefon nie testowany.

### Dec 26, 2026: podgląd stadionu 3D v6 (warianty trybun, zestawy, banery przy boisku, bieżnia, łuki)
- Tylko podgląd `tools/stadion/index.html` (Ctrl+Alt+T w menu głównym), bez wpływu na grę, wyniki i finanse. Wersja gry bez zmian.
- Tylne ściany (6 wariantów), dachy (7, w tym łuki z poliwęglanu), narożniki (3), maszty kratowe, zestawy (Klasyczny, Zamknięty z membraną, Kratownicowy z otworem, Kameralny z pawilonem, Miejski z pilastrami, Lekkoatletyczny z bieżnią, Własny układ), panel z nowymi wyborami.
- Banery przy boisku: moduły 3 m, szczelina narożna 1 m, przerwy 9 m przy ławkach rezerwowych, poręcz za drugim rzędem, za bramką bez drugiego rzędu przy ścianie poziomu 0. Liczby i decyzje: ekspert architekt stadionów (rozdz. 6 w projekcie).
- Naprawa `disposeTree`: wspólne materiały i tekstury (cache SHARED) nie są zwalniane przy przebudowie.
- Testy: macierz 2734 przebudowy bez wyjątków i NaN, konsola bez błędów, liczniki zasobów stabilne, `tests/core.test.mjs` 12 z 12. QA stadionu v6: OK.
- Projekt demo strojów (osobny podgląd, poza repozytorium) jest w toku; nie jest w tym commicie.
- Dalej: decyzja o przeniesieniu demo strojów do `tools/stroje/` i skrót Ctrl+Alt+K; podłączenie do gry jest osobnym etapem.

### Dec 20, 2026: konferencja prasowa i odprawa: zawyżona pochwała (C) i rozluźnienie faworyta (B)
- Decyzja eksperta futbolu gry po burzy mózgów z psychologiem sportowym: wariant C (prasa i zarząd) plus B (odprawa przedmeczowa). Wdrożenie bez zmiany numeru wersji i bez wpisu w „Co nowego” (projekt beta).
- C, `src/match/press.js` (`PRESS_PRAISE`, `isOverpraise`, `overpraiseOf`, `OP_WORDS`): odpowiedzi z polem `praise: 'result'` (ocena jakości gry) po meczu z gorszym xG (porażka i różnica od 0,3 albo różnica od 0,8) albo przed meczem po 2 porażkach z rzędu: media -1,5, zarząd -1, kibice -1 przy serii porażek, morale z odpowiedzi 0; powtórki w 3 ostatnich konferencjach x1,5 i x2 (`press.opRecent`, `press.overpraise`), przy dwóch klimat -0,6. Nagłówek tabloidu, opis w skutkach i w poczcie, notatka w ocenie zarządu. Dawne `media -1` i `media -2` przy dwóch odpowiedziach słowa wstępnego zastąpione regułą.
- B, `src/match/briefings.js` (`COMPLACENCY`, `complacencyFlag`, `complacencyChance`) i `src/match/matchday.js`: flaga rozluźnienia (faworyt 0,6, trzy zwycięstwa, liga ranga 0 albo puchar z niższą ligą), ton (`PRE_CTX.complacency`), ostrzeżenie asystenta, pytania o serię +2 na konferencji przedmeczowej. Rzut na zawodnika jest w kodzie (gracz z ziarna, AI wartością oczekiwaną, tylko jedenastka), ale wyłączony: `z = 0`.
- Testy eksperta (`tools/prasa-balans.mjs`, wyniki w `docs/konferencja-prasowa.md` rozdz. 9.1): Z -1 i Z -2 zmieniają punkty faworyta o mniej niż 0,01 na mecz (20 000 meczów: 0,002, błąd 0,003), więc zgodnie z regułą eksperta zostały komunikaty i ton; mecze w tle bez zmian; odprawa AI: wpływ flagi u AI i gracza różni się o 0,03; regresja ok. 0,02 pkt na sezon; `npm run perf` -0,7 %.
- Nowe testy: `tests/pressPraise.test.mjs`, `tests/complacency.test.mjs`. `npm test`: 1458 z 1460; nie przechodzą tylko test czasu sezonu z pucharami (`tests/uefa.test.mjs`, 16,4 s wobec 15 s; nie przechodzi też bez tej zmiany na tym komputerze) i skrót `sw.js` (naprawiony `npm run sw` po ostatniej poprawce komentarza; `tests/core.test.mjs` przechodzi).
- Pola `press.opRecent` i `press.overpraise` zapisują się dopiero po pierwszej konferencji: inaczej `tests/bitGolden.test.mjs` zmieniał skróty stanu (sam kształt obiektu), a tak przechodzi bez przeliczania.
- Pułapki: silnik prawie nie reaguje na Z na start (Z -10 całej jedenastki to -0,075 pkt na mecz), więc małe kary Z nie mają sensu balansowego. Test 3 w całości (Z AI 7,08 wobec gracza 6,96) różni się o 0,12 także bez flagi (0,15): to premia motywacji trenera AI (`COACH.talkFx`), nie ta zmiana. Scenariuszy gry biernej nie powtarzano (skrypt poza repozytorium).
- Dalej: gdyby silnik dostał mocniejszy wpływ Z, ponowić test 1 (`node tools/prasa-balans.mjs sila 2000 -1 mix`) i rozważyć `COMPLACENCY.z = -1`.

### Dec 20, 2026: wersja v1.28.7 Beta (ukryty podgląd stadionu 3D, Ctrl+Alt+T w menu głównym)
- Wersja podniesiona na prośbę właściciela. Zmiana dla gracza nie trafiła do listy „Co nowego” (projekt beta).
- `src/ui/stadiumPreview.js` i `src/app.js`: w menu głównym skrót Ctrl+Alt+T otwiera nakładkę z `tools/stadion/index.html` (narzędzie deweloperskie, bez wpływu na grę). Esc albo przycisk „Zamknij” zamyka nakładkę.
- `tools/sw-list.cjs`: pliki `tools/stadion/` są w liście offline (bez tego nawigacja w ramce zwracała powłokę gry zamiast stadionu).
- Pułapki: Ctrl+Alt+T na Linuksie może otwierać terminal systemowy. W Brave WebGL bywa wyłączony (sprawdzić `brave://gpu`).
- Do zrobienia: grafik i QA dopracowują stadion na gałęzi `claude/stadion-wyglad` (narożniki, warianty dachu, jupitery, tablica wyników, przejścia, loże VIP).

### Dec 19, 2026: wersja v1.28.6 Beta (Puchar Polski: klub z Europy nie gra dwa razy w jednej rundzie)
- Błąd w losowaniu Pucharu Polski (`src/season/cup.js`, `createCup`): klub, który w danym sezonie gra w pucharach UEFA, był w puli 1/32 (lista tierów 2 i 3) i jednocześnie na liście 1/16. Grał więc dwa mecze w tej samej rundzie, czasem dzień po dniu. To prawdopodobna przyczyna dwóch meczów tego samego klubu w Pucharze Polski, zgłoszonych przez właściciela (30 paź i 4 gru, prawdopodobnie sezon 2029/30). Nie odtworzono tego na zapisie właściciela, bo zapis nie był dostępny. Naprawa: kluby z listy UEFA są wykluczone z puli 1/32 i z rundy wstępnej.
- Test `tests/cupEntrants.test.mjs` wstawia klub 1 Ligi do listy europejskiej i sprawdza, że nie dubluje się w rundach. Test bez poprawki nie przechodzi.
- Skan terminarzy: 12 ziaren po 8 sezonów (kolejne sezony przez `rolloverSeason`), wszystkie kluby, łącznie około 4 600 meczów UEFA i 6 200 meczów Pucharu Polski. Przed poprawką: jedna para (Ruch, 1/16, dwa dni po sobie). Po poprawce: zero par w odstępie 0 lub 1 dnia.
- Przesuwanie meczów ligowych (`rescheduleAround`) już działa: ligowy mecz kolidujący z pucharem albo Europą przenoszony jest na najbliższy dzień z 2 dniami przerwy. Nie zmieniano go.
- Otwarte: losowanie Pucharu Polski nadal ma awaryjny termin bez sprawdzenia przerwy, gdy całe okno rundy jest zajęte (`drawRound`). Skan tego nie wykrył. Nie ustawiano też jednej drużyny do finału wszystkich rozgrywek; sprawdzono wszystkie kluby w pełnych sezonach.

### Dec 19, 2026: wersja v1.28.6 Beta (mniej kontuzji i czerwonych kartek w meczach w tle)
- Na prośbę właściciela kontuzje w meczach w tle zmniejszono o 25% (`INJ` 0,19 -> 0,1425 na drużynę), a bezpośrednie czerwone o 25% (`RED` 0,038 -> 0,0285 na drużynę). Dotyczy tylko szybkiej symulacji (`src/engine/quickSim.js`); pełny silnik meczu gracza bez zmian.
- Wersja podniesiona na prośbę właściciela (v1.28.5 -> v1.28.6 Beta), wpis w liście „Co nowego”. Skróty w `tests/enginePipeline.golden.json`, `enginePipeline.step1/step2.golden.json` i `tests/bitGolden.test.mjs` przeliczone; mecze pełnego silnika bez zmian.
- Test `tests/poach.test.mjs` szukał podebrania trenera po samym `lastClub` klubu tier 3 z tymczasowym trenerem. Zmiana świata wybrała wolnego trenera z rynku i test się wywrócił. Teraz wymaga zapisanego odstępnego.
- Otwarte: czerwone kartki wyliczone z zapisu w meczach w tle (druga żółta) nie zmieniono; właściciel mówił o bezpośrednich.

### Dec 17, 2026: wersja v1.28.5 Beta (karta trenera w lewym menu bez nazwy klubu)
- Na prośbę właściciela usunięto nazwę klubu spod imienia trenera w karcie z awatarem (`src/ui/coachView.js`, `coachNavHtml`), bo klub jest w nagłówku. Gdy trener nie ma klubu, zostaje napis „Bez klubu”.
- Poprawka tej samej wersji, bez podnoszenia numeru. Sprawdzone zrzutem PC 1600 px. Testy `core` i `coach*` przechodzą.
- Stare zapisy zachowują w już wysłanych wiadomościach poprzednią nazwę redakcji i wyświetlają ją bez zmian; nowe wiadomości mają nową nazwę.

### Dec 17, 2026: wersja v1.28.5 Beta (nagłówek gry bez imienia trenera)
- Na prośbę właściciela usunięto imię i nazwisko trenera z nagłówka gry (`src/app.js`, `hub__mgr`; usunięta też reguła CSS). Pod nazwą klubu zostaje liga. Imię nadal jest w widoku trenera i w podsumowaniu zapisu.
- Poprawka tej samej wersji, bez podnoszenia numeru. Sprawdzone zrzutami PC 1600 px i telefonu 390 px.
- Otwarte: karta trenera w lewym menu (nad Kariera) nadal pokazuje „Trener” i nazwę klubu; nie zmieniano, bo właściciel mówił o nagłówku.

### Dec 17, 2026: wersja v1.28.5 Beta (nazwa redakcji w wywiadach: sportowa)
- Tabloid „Sensacje Dnia” zmieniony na „Plotka Boiskowa” (`match/press.js`, `OUTLETS`), na prośbę właściciela: tytuły mediów mają brzmieć sportowo. Poprawka tej samej wersji, bez podnoszenia numeru.
- Złote skróty Weszła przeliczone (`tests/bitGolden.test.mjs`, komentarz z datą).
- Zrzuty ekranu wywiadu (PC 1600 px, telefon 390 px) sprawdzone w przeglądarce na testowym zapisie; na telefonie dolny pasek „Dalej” zasłania część przycisków przed przewinięciem.

### Dec 17, 2026: wersja v1.28.5 Beta (wywiad z gazetą: zdania na przyciskach)
Zrobione:
- Numer wersji: właściciel zdecydował o kolejnym numerze w serii 1.28, nie o v1.29. `GAME_VERSION` = v1.28.5 Beta, wpis w `changelog.js`.
- Zmiana wywiadu z gazetą (wpis niżej) weszła w tę wersję.
- Otwarte: 70 wariantów pytań i odpowiedzi (dziennikarz i redaktor, agenci jeszcze nie uruchomieni, czekają na zatwierdzenie modeli).

### Dec 17, 2026: wersja v1.28.4 Beta, wywiad z gazetą: przyciski to konkretne zdania
Zgłoszenie: przy wywiadzie gracz widzi tylko nazwy stylów (Spokojnie, Skromnie, Stanowczo), nie wie, co powie. Zdanie losowało się dopiero po kliknięciu.
Zrobione:
- Każdy przycisk pokazuje zdanie, które zostanie wypowiedziane (wariant z stylu, wybrany deterministycznie z klucza wiadomości). Zdanie zapisane w `refs.quotes`, odpowiedź cytuje ten sam tekst.
- Efekty stylów bez zmian. Losowość gry bez zmian (wybór zdania nie korzysta z głównego RNG).
- Złote skróty Weszła przeliczone (`tests/bitGolden.test.mjs`, komentarz z datą).
- Do decyzji właściciela: czy pytania też mają własne odpowiedzi dla każdego typu (teraz te same warianty dla wszystkich pytań).

### Dec 17, 2026: wersja v1.28.4 Beta, linia kapitana po straconym golu: progi i zasady wg eksperta futbolu
Zrobione:
- Ekspert futbolu (konsultacja, Opus, high; bez zmian w plikach) rozstrzygnął próg: spokój od E 0,45 (wyraźny lider), kryzys poniżej 0, środek bez notatki. Próg 0,3 dawał spokój prawie każdemu kapitanowi, więc tracił sens.
- Reguły: pomijamy mecze rozstrzygnięte (różnica 3+ przed golem); samobój kapitana nie daje spokoju (kryzys zostaje); spokój cofany, gdy ta sama drużyna straci kolejnego gola w ciągu 10 minut.
- Notatka liczona po wyznaczeniu strzelca samobója, bez zużycia losowości, więc złote skróty bez zmian.
- Symulacja 60 meczów (161 goli, kapitanowie E 0,31 do 0,37): przy 0,45 zero notatek (zgodnie z oczekiwaniem: nikt nie przekracza progu). Przy tymczasowo obniżonym progu 0,3 reguły zmniejszyły liczbę z 76 do 66, więc działają.
- Szacunek eksperta: przy 0,45 ok. 1 na 4 kapitanów, notatka w ok. 20 do 25 procent meczów z straconym golem [SZAC]. Ta próba tego nie potwierdza; do sprawdzenia rozkład E wszystkich kapitanów.

### Dec 17, 2026: wersja v1.28.4 Beta, linia kapitana po straconym golu (poprawka w tej samej wersji)
Zrobione:
- Raport pomeczowy: po straconym golu jedna notatka na drużynę w meczu o kapitanie, który był na boisku. Spokój od E 0,3 (średnia Ekstraklasy ok. 0,35), kryzys przy E poniżej 0 (`engine/match/core.js`, lista `M.capNotes`). Notatka nie idzie do dziennika zdarzeń ani do JSON wyniku (pole niewyliczalne w `result()`), więc złote skróty nie zmieniły się.
- Wartość E 0,6 z asystenta nie działała w raporcie: w symulacji 60 meczów kapitanów E wynosiło 0,31 do 0,37, więc notatek było 0. Próg obniżono do 0,3.
- Przy 60 symulowanych meczach (161 goli): 76 notatek, wszystkie „spokój”; kryzysu (E < 0) w tej próbie nie było.
- Dane przechodzą przez `fromEngineResult` (`season/season.js`), `packReport` / `unpackReport` (`season/matchReport.js`) i widok (`ui/matchReportView.js`, sekcja „Kapitan”).
- Testy: `tests/captainReport.test.mjs` (3).

Otwarte: czy próg 0,3 jest właściwy; alternatywa to pokazywać tylko kryzys albo tylko silnego kapitana (E 0,6).

### Dec 17, 2026: wersja v1.28.4 Beta (dyscyplina UEFA, pauza za gwałtowne zachowanie, ławka po wywiadzie)
Zrobione:
- Faza ligowa UEFA i dalsze rundy: pauza po 4. żółtej, potem 6., 8., 10. Wcześniej używany był próg eliminacji (3, 5, 7) także w fazie ligowej (błąd, `yellowSuspension` nie czytał progu `main`).
- Eliminacje UEFA (Q1, Q2, Q3, PO): 3., potem 5., 7.
- Żółte kartki UEFA wygasają po ostatnim meczu baraży (PO) i ćwierćfinału; pauzy zostają (`uefaWipeMatch`).
- Gwałtowne zachowanie: 3 do 5 meczów, losowo z lokalnego strumienia (`VIOLENT_BAN`), zamiast stałych 3.
- Podpowiedź „jedna żółta i pauza” w znacznikach zawodnika sprawdza oba progi UEFA, bo nie wiadomo, w której fazie jest klub.
- Testy: `tests/uefaDiscipline.test.mjs`; poprawione `reserves.test.mjs` (zakres 3 do 5) i skrót `bitGolden` (kariera z czerwoną za przemoc).
Decyzje i pułapki:
- Wygaszanie UEFA wykonywane po ostatnim meczu pary, po stronie każdego klubu, bez czekania na pozostałe pary (uproszczenie).
- Ławka na mecz wdrożona według ekspertów: wszystkie rozgrywki oficjalne, najbliższy oficjalny mecz, 1 mecz. Kontuzjowany nie zużywa kary. Znacznik `p.punish`, zawieszenie przez `squadFor`. Kluby AI nie mają jeszcze wywiadów, więc nie dostają tej kary.
- Konfiguracja Pucharu Polski (2. żółta = 1 mecz, `verify: true`) nie jest potwierdzona w specyfikacji. Nie zmieniano.
Zostało / dalej:
- Kara za obraźliwy język (2 do 3 meczów) nie ma wyzwalacza w silniku meczu.
- Anulowanie czerwonej po proteście klubu (3 do 5 procent) nie jest w grze.
- Poza kadrą meczową i grzywna (plan z `wywiady-zawodnikow.md`).
- Ekspert zalecił przypadek brzegowy: kara przechodzi na pierwszy mecz, w którym zawodnik mógłby zagrać. Gra stosuje to przez to, że znacznik zostaje, dopóki zawodnik nie jest pominięty w meczu urzędowym.

### Dec 17, 2026: wersja v1.28.3 Beta (wywiady zawodników z gazetami, protesty kibiców)
Zrobione:
- Wywiady zawodników z gazetami (nowy moduł `src/career/playerInterview.js`, dzienny system kolejność 93): losowy rozmówca z kadry, sześć tematów, cztery tony odpowiedzi z wagami zależnymi od cech, wiadomość z cytatem i reakcją gracza.
- Skutki reakcji: morale i zaufanie zawodnika (pochwała, upomnienie, kara ogłoszona, nic po 4 dniach).
- Skutki wypowiedzi wobec klubu i protest kibiców z żądaniem odejścia (`playerStatementFans` w `fans.js`, `protestAfterInsult`).
- Testy: `tests/playerInterview.test.mjs`, `tests/playerInterviewFans.test.mjs`, `tests/playerInterviewProtest.test.mjs` (31 testów).
- Skrót `bitGolden` przeliczony dwa razy (nowy moduł, potem usunięcie kar bez egzekwowania z menu). HEAD przed zmianą dawał stare skróty.
- Wersja v1.28.3 Beta i wpis w „Co nowego”.
Decyzje i pułapki:
- Decyzja właściciela: numer v1.28.3 Beta, nie v1.29 (v1.28.2 już istnieje).
- Ławka na mecz, poza kadrą meczową i grzywna są usunięte z menu, dopóki skład i finanse ich nie egzekwują. Egzekwowanie wymaga haków w `src/engine/lineup.js` i `src/career/reserves.js`.
- Każda zmiana treści wiadomości (akcje, teksty) zmienia skrót `bitGolden`: przeliczać po każdej zmianie w Poczcie.
- Nie ma pola legendy klubu ani pola „przerwa” w zawodniku, więc te mnożniki protestu nie działają.
- Pytanie o zaległości zarządu (waga 2 o zarządzie) jeszcze nie jest wdrożone: nie ma jednoznacznej flagi zaległości.
Zostało / dalej:
- Egzekwowanie ławki i poza kadrą, grzywna z pensji (sprawdzić, czy `contract.wage` jest miesięczny).
- Publiczna pochwała z ryzykiem presji (ocena w meczu -0,2 przez 2 mecze).
- Przerwanie protestu (przeprosiny, gole u siebie) i wpływ na oceny meczowe.
- Reakcja zawodnika na karę (przyjmuje, dąsa się, przeprasza, eskaluje).
- Kalibracja liczb [SZAC] na wielu sezonach (cel: obraza 1 do 3 procent wywiadów, żądanie odejścia około 0,15 do 0,3 na klub w sezonie w Ekstraklasie).

### Dec 17, 2026: wersja v1.28.2 Beta (jeden zapis klubu w edytorze, okienko po zapisie)

- Edytor klubu: jeden przycisk „Zapisz zmiany” (góra, środek, dół) zapisuje klub, trenera, sztab, właściciela i rywali naraz; przy błędzie nic nie wchodzi. Testy: `tests/editorSaveAll.test.mjs`.
- Po zapisie okienko „Zapisano zmiany.” na środku ekranu, tło przezroczyste w 35% (`cm-toast--mid`). Jedna płynna animacja fade in i fade out (2,4 s, bez przystanku w środku), `cm-toast-fade` w `styles/contextmenu.css`.
- Numer wersji: `src/config/version.js`, wpis w `src/config/changelog.js`.

### Dec 16, 2026: wersja v1.28.1 Beta (budżet sztabu, dodawanie członków sztabu, wygląd sztabu w edytorze)

- Przesunięcie z budżetu transferowego do budżetu sztabu (`shiftStaff`) suwakiem `#bsStaffRange` z podglądem (jak przy płacach i transferach; zastąpiło przyciski z gotowymi kwotami). 1 mln zł = około 41 700 zł miesięcznie przez 2 lata, cofnąć tyle, ile dodano, nie poniżej pensji i wolnych ofert. Pole `c.staffShift` (miesięczne zł) dodaje się do budżetu sztabu już po mnożniku (`staffBudget`).
- Edytor: dodanie członka sztabu (`addStaffMember`, `addStaffEditor`) z limitem roli i sztabu; trener i dyrektor poza tą listą. Kadra zapisuje się jak przy edycji sztabu, format datapacku v9 bez zmian.
- Wygląd sekcji sztabu w edytorze: osobne tło i karty członków sztabu (agent grafik, Sonnet, medium).
- Jeden zapis dla całego klubu w edytorze: „Zapisz zmiany” zapisuje klub, trenera, sztab, właściciela i rywali naraz; osobne przyciski „Zapisz trenera / sztab / właściciela / rywali” zniknęły. Gdy któraś sekcja ma błąd, nic nie wchodzi, a błąd jest przy polu, z wpisanymi wartościami. Przycisk „Zapisz zmiany” jest na górze, w środku i na dole formularza (dolny przyklejony), wszystkie wywołują ten sam zapis. Po udanym zapisie tylko krótkie okienko „Zapisano zmiany.” (istniejący `showToast`, fade in i fade out), bez komunikatu w formularzu; błędy nadal przy polach. Okienko stoi na środku ekranu, jest większe, a tło ma 35% przezroczystości (wariant `cm-toast--mid`, `showToast(tekst, { center: true })`); pozostałe komunikaty bez zmian. Błędy i szkice trzymane osobno dla każdej sekcji (`ed.bundle`, `saveClubAll` w `ui/editorView.js`). Testy: `tests/editorSaveAll.test.mjs`; testy edytora czytają formularz z HTML (`formRoot`). Poprawka (bez podnoszenia wersji, dopracowanie tej samej zmiany): kolor karty według grupy (boisko, analiza, zdrowie, zarząd), nagłówek z rolą i jakością, pola wieku i atrybutów mieszczą dwie cyfry (ok. 5,5 znaku), a pola imienia i nazwiska na całą szerokość karty.
- Testy: `tests/budgetStaffShift.test.mjs`, `tests/staffAdd.test.mjs`. Pełny `npm test`: 1398 z 1400. Jeden test sw.js po zmianie changelogu naprawiony przez ponowny `npm run sw`; test czasu UEFA (`poniżej 15 s`) przekracza 15 s także na HEAD na tej maszynie pod obciążeniem (16 s), więc to nie regresja tej zmiany.
- Sprawdzenie w przeglądarce (PC 1600 px, telefon 390 px) nie zostało zrobione w tej sesji; do zrobienia przy następnej okazji.

### Dec 16, 2026: decyzje eksperta, mnożnik pytań z kontekstu, datapack v9

- Otwarte pytania rozstrzygnął agent projektanta (Opus, high), bez zmian w plikach: (1) finanse i kadra dla klubów IV ligi spoza grupy gracza: nie, w grze nie ma dla nich danych; (2) pytania z kontekstu na konferencji ×1,5 [SZAC]: tak, wdrożone w `openConference` (`CONTEXT` w `src/match/press.js`); (3) częściowa gotowość po kontuzji: nie, stopniowy powrót już działa (program powrotu, rdza, ostrość).
- Znalezisko: flaga `p.playingInjured` nie jest ustawiana nigdzie w `src/`, więc gra z bólem przed meczem nie działa w praktyce. Osobne zadanie do `docs/kolejka.md`, nie wdrożone.
- Datapack: nazwy i herby klubów IV ligi zapisują się w pliku v9 (bez podbicia wersji). Sprawdzone na kodzie v1.27: stara gra wczytuje taki plik bez błędu.
- Klub grupy gracza w karierze IV ligi ma pełny formularz (finanse, kadra), bo trafia do `CLUBS_PL`.

### Dec 16, 2026: wersja v1.28 Beta (wywiady, edytor IV ligi, datapack bez podbicia wersji)

- Wersja gry podniesiona do v1.28 Beta (`src/config/version.js`), wpis „Co nowego” na górze `CHANGELOG`.
- Zawartość: wywiady od gazet, edycja nazwy, skrótu i herbu klubów IV ligi (tylko w karierze w IV lidze), nowe pola w datapacku v9 bez podbicia wersji pliku.
- Pełny `npm test`: 1387 z 1387.
- Push na `main` (fast-forward z gałęzi sesji) na prośbę właściciela.

### Dec 16, 2026: edytor, kluby IV ligi (nazwa, skrót, herb, bramka w karierze IV ligi)

- Kluby IV ligi i poziomu 6: nazwa, skrót i herb z pliku jak w ligach 1-3 (oprócz barw, stadionu i pojemności). Finansów, kadry, ludzi i rywali tych klubów gra nie ma, więc nie są edytowalne.
- Bramka: kluby IV ligi edytujesz tylko w karierze w IV lidze (`game.season.l4`). Bez niej zakładka IV liga nie pojawia się, a formularz i zapis są zablokowane.
- Datapack: nowe wartości name, short, crest dla klubów IV ligi w pliku v9 (bez nowej wersji, `PACK_V` 9). Pierwsza wersja podbijała do v10 i odrzucała plik w starszej grze; po zmianie stara gra (commit 391e590) wczytuje plik bez błędu, sprawdzone ręcznie na kodzie v1.27. Testy zgodności w `tests/editorL4Names.test.mjs`.
- Kluby grupy gracza w karierze IV ligi mają już pełny formularz (finanse, kadra), bo trafiają do listy klubów 1-4 (`CLUBS_PL`). Pozostałe 15 grup nie ma kadr w grze, więc dla nich zostaje formularz z barwami, stadionem, nazwą i herbem.
- Golden `bitGolden` zaktualizowany: nowy dzienny system wywiadów zapisuje `game.mediaInv` od pierwszego dnia.
- Otwarte: czy zostawić finanse i kadrę dla klubów IV ligi (gra ich nie ma; wymagałoby tworzenia kadr). Czy podnieść wersję.

### Dec 16, 2026: wywiady od gazet w Poczcie (nowa funkcja)

- Decyzje właściciela: zaproszenia rzadko (co miesiąc albo 2), bo odciągają od gry; dodatkowo przed ważnymi meczami; odpowiedź dobrowolna, skutki niewielkie; redakcje losowe z wielu.
- Konsultacja (Sonnet, medium): znawca futbolu i ekspert PR. Wnioski w `docs/wywiady-gazet.md`.
- Kod: `src/career/mediaInterview.js` (system dzienny `mediaInterview`, obsługa `registerDecision`), import w `src/season/dailySystems.js`.
- Pierwsza wersja wysyłała zaproszenie przed każdym meczem europejskim (26 w sezonie). Dodano odstęp 30 dni między zaproszeniami: wynik 8 do 10 w sezonie.
- Testy: `tests/mediaInterview.test.mjs` (5 testów).
- Otwarte: treść to 4 pytania na typ i 2 odpowiedzi na styl (krótka, do rozszerzenia); czy podnieść wersję (pytanie do właściciela).

### Dec 16, 2026: wersja v1.27 Beta i wpis w oknie „Co nowego”

- Właściciel podniósł wersję do v1.27 Beta (`src/config/version.js`).
- Dodano sekcję v1.27 Beta w `src/config/changelog.js`: Dodano, Zmieniono, Poprawiono. Zebrane z prac tego dnia: wiek i program dla młodych, wychowanek po wypożyczeniu, terminarz po pucharach we wtorek-czwartek, pytania konferencji (140 nowych, pamięć pytań).
- Testy: `core.test.mjs`, `sysMenu.test.mjs`, `editor.test.mjs` przechodzą.

### Dec 16, 2026: konferencje prasowe nie powtarzają tych samych pytań z meczu na mecz (część 1: pamięć pytań)

- Zgłoszenie: po dłuższej grze gracz widzi ciągle te same pytania na konferencji.
- Diagnoza (symulacja 300 meczów ligowych, losowe konteksty): z 38 pytań pomeczowych trafiało tylko 19. Pytanie o gwiazdę meczu padało w ok. 37 % konferencji. Ok. 60 % pytań z ostatnich 10 meczów to powtórki. Każde pytanie ma jeden tekst na klimat i stałe odpowiedzi, więc sama pamięć nie wystarczy.
- Zmiana (część 1, mechanika): stan prasy zapamiętuje id zadanych pytań (`game.press.asked`, ostatnie 24), `conferenceEffects` je zwraca, `openConference` obniża wagę pytań z ostatnich 12 konferencji do 0,15. Testy: `tests/pressVariety.test.mjs`.
- Wynik symulacji po zmianie: powtórki w 10 meczach z 778 do 636 na 1293 pytania. Bez nowych treści gracz dalej zobaczy te same 19 pytań.
- Część 2 (treści, Dec 16, 2026): 70 nowych pytań pomeczowych (`post-*`) i 70 przedmeczowych (`pre-*`) w `BANK` i `PRE_BANK` (`src/match/press.js`). Pisali: dziennikarz ekspert i znawca futbolu (Sonnet, medium), redaktor (Opus, high), który poprawił język, usunął tony spoza `TONES`, zmyślone fakty (pogoda, murawa, bilans, pola, których kontekst nie ma) i powtórki tematów. Teksty na klimat (neutralny, agresywny, pozytywny) i trzy odpowiedzi do każdego pytania.
- Symulacja 300 meczów po wdrożeniu: różnych pytań 19 → 79, powtórki w 10 meczach 636 → 411 (na 1293 pytania).
- Poprawka `fill()`: dodane `{oppStar}` i `{absent}` z kontekstu przedmeczowego. Wcześniej dwa istniejące pytania (`pre-opp`, `pre-lineup`) pokazywały puste miejsce zamiast nazwiska.
- Strojenie wag (świadoma decyzja): `promise-broken` 12 → 30 (złamana obietnica ma wracać), `skipped` 9 → 24 (pytanie po wyjściu z konferencji). Bez tego nowe pytania rozcieńczały je poniżej progu testów. Wagi pytań z kontekstu były przez to o ok. 2-3 razy rzadsze; do rozważenia przez właściciela, czy mnożyć je ×1.5.
- Testy: `tests/pressBank.test.mjs` (brak placeholderów i nieznanych tonów w wylosowanych pytaniach, każda konferencja się kończy), `tests/pressVariety.test.mjs`.
- Nie zrobione: pytania nie dostały nowych pól w `pressCtx` (pogoda, murawa, bilans rywali, wiek, kartki); pomijane z uzasadnieniem w raporcie redaktora.

### Dec 16, 2026: kondycja i powrót po kontuzji (sprawdzenie, bez zmiany kodu)

- Pytanie: czy kondycja spada w czasie kontuzji i czy zawodnik wraca stopniowo, np. częściowo zdolny 2-3 dni przed końcem urazu (losowo).
- Kondycja (`p.fresh`, `season/season.js`, dzienny system regeneracji) nie spada w czasie urazu. Rośnie codziennie także u kontuzjowanych, bo ten krok nie pomija zawodników z `injuryDays > 0`.
- Odliczanie `injuryDays` jest codzienne. Pełna gotowość wraca dopiero przy zerze (`injuryReturn`, komunikat „wraca do gry”). Nie ma losowej częściowej gotowości 2-3 dni przed końcem.
- Jedyny wyjątek: lekki uraz (kategoria `light`, bez wstrząśnienia) do 7 dni przed końcem (`KNOCK.preDays`, `engine/match/teams.js` `knockEligible`). Zawodnik może zagrać z bólem, decyzja gracza albo AI (`playingInjured`), z karą formy. Nie jest to losowanie.
- Po powrocie: program powrotu (`training.rtp`, 10 dni) przy urazie co najmniej 15 dni (`LOAD.rtpFrom`), rdza (`p.rust`) przy urazie co najmniej 10 dni, ostrość `sharp` spada do 30 przy urazie ponad 28 dni (bez silnika 2).
- Do decyzji właściciela: czy dodać częściowy powrót (np. ostatnie 2-3 dni losowo jako gotowość do gry z karą formy) i jak długo. Kod bez zmian w tym wpisie.

### Dec 16, 2026: mecz ligowy po meczu europejskim we wtorek-czwartek przenoszony na niedzielę albo poniedziałek

- Zgłoszenie: polski klub gra w pucharach w czwartek, a mecz ligowy wypada w sobotę (2 dni przerwy). Kalendarz ma przesunąć taki mecz na niedzielę albo poniedziałek.
- Przyczyna: przy losowaniu meczu UEFA `rescheduleAround` (`src/season/season.js`) przesuwał kolidujący mecz ligowy kolejno o +1, +2, -1 dzień, więc z piątku wychodziła sobota. Kolizji (mniej niż 2 dni) nie było w żadnym z sprawdzonych sezonów, ale układ dni nie zgadzał się z zasadą.
- Zmiana: dla meczu UEFA we wtorek, środę lub czwartek najpierw szukamy niedzieli albo poniedziałku w odległości do 6 dni od meczu europejskiego, dopiero potem reszta. Puchar Polski bez zmian (inne wywołanie tej funkcji).
- Diagnostyka (skrypt w scratchpadzie, 6 klubów, sezony pełne): po zmianie mecze ligowe po czwartku wychodzą głównie w niedzielę (+3 dni). Sobota zostaje tam, gdzie niedziela i poniedziałek są zajęte przez inny mecz albo termin. [SZAC] takie przypadki to kilka na sezon.
- Skutek uboczny: zmiana kolejności przesunięć zmienia wyniki i kolejność losowań w całym świecie, więc złoty test Weszło (`tests/bitGolden.test.mjs`) przeliczony od września 2026, zawodników 4232 (było 4215). Nowy test `tests/uefaLeagueDay.test.mjs` (3 testy).
- Znany problem bez zmiany: test czasu UEFA (`tests/uefa.test.mjs`, limit 15 s na sezon) przekracza limit przy pełnym obciążeniu pakietu; czysty HEAD też nie przechodzi tego testu w pełnym przebiegu.
- Zostało: podniesienie wersji gry (pytanie do właściciela).

### Dec 16, 2026: wiek zawodnika aktualizuje się w urodziny, program dla młodych wygasa po 21. roku (naprawa)

- Naprawa błędu z poprzedniego wpisu: `p.age` nie był odświeżany między zmianami sezonu, a program `mlodzi` nie był zerowany po przekroczeniu wieku.
- Nowa funkcja `syncAge(p, date)` (`src/training/state.js`), wołana z dziennego systemu `recovery` (`src/season/season.js`). Wiek rośnie tylko w górę, w dniu urodzin albo 1. dnia miesiąca (nadrabia zaległości w zapisach). Program `mlodzi` zerowany po przekroczeniu jego `maxAge`; inne programy (np. „powrót”) bez zmian.
- Dlaczego tylko w górę: generator (`world/playerGen.js`) liczy rok urodzenia od wieku na 1 lipca, więc u części zawodników data urodzenia jest pół roku później. Obniżanie wieku zmieniło start świata (hash `d1db6d` na `f14d75`), więc odrzucono to rozwiązanie. Zmiana generatora zmieniłaby też zasady rezerw (`career/reserves.js`) i wiek trenera (`career/coachCareer.js`).
- Skutek w grze: po urodzinach zawodnik traci zwolnienie z limitu kadry, homegrown i program dla młodych w dniu urodzin, a nie w najbliższej zmianie sezonu. Od 1 stycznia 2027 inny przebieg rolloveru: zawodników w świecie 4215 zamiast 4220 (`tests/bitGolden.test.mjs`, przeliczone, datowany komentarz).
- Wydajność: pierwsza wersja liczyła wiek co dzień dla każdego zawodnika i wydłużała test UEFA (`tests/uefa.test.mjs`, limit 15 s na sezon) do ok. 15,9 s. Ograniczenie do urodzin i 1. dnia miesiąca przywraca czas zbliżony do HEAD (Lech 14,3 s wobec 14,2 s). Test UEFA jest blisko limitu także bez zmiany, [SZAC] o 1 s zapasu.
- Testy: `tests/ageSync.test.mjs` (7 testów: wzrost wieku, program po 21. i 22. roku, inne programy, brak daty urodzenia, zwolnienie z limitu, brak spadku wieku, dzienny rollover). Golden `enginePipeline` i kroki 1 i 2 bez zmian.
- Ten sam wzorzec co wpis o wychowanku po wypożyczeniu: dwa miejsca czytały stare dane (`p.age`, flaga). Przy kolejnych zgłoszeniach o statusie wychowanka sprawdzić najpierw `syncAge` i `isExempt`.
- Zostało: decyzja o podniesieniu wersji (`src/config/version.js`, obecnie v1.26.13 Beta, pytanie do właściciela), gałąź: wypychane na `claude/vigilant-keller-lvp8ta` (CLAUDE.md wymienia `main`, sesja wskazuje gałąź roboczą).

### Dec 16, 2026: program treningowy dla młodych po 21. roku życia i stary wiek w `p.age` (tylko sprawdzenie, bez zmiany kodu)

- Zgłoszenie: zawodnik po 21. roku nadal ma program treningowy dla młodych.
- Trening: efekt programu i trenera młodzieży liczony z `ageAt(p, date)` (`training/development.js`, `training/sessions.js`), więc po 21. roku nie działa. Nie ma osobnej grupy „pierwsza drużyna”: trening zależy od składu klubu.
- Przyczyna widoczna: `training.prog === 'mlodzi'` nigdy nie jest zerowany, gdy zawodnik przekroczy wiek. Widok treningu pokazuje „Teraz: Program dla młodych” i liczy go w zestawieniu.
- Druga przyczyna: `p.age` odświeża się tylko przy zmianie sezonu (`season/rollover.js:142`). Menu zawodnika (`ui/playerMenus.js:229`, `progItems`) filtruje po `p.age`, a zapis w widoku treningu sprawdza `ageAt`, więc program dla młodych może być oferowany i po kliknięciu cicho zmieniony na „bez programu”.
- Ta sama wada w zasadach gry: `isExempt` (`career/squadLimit.js`), `loanExempt` (`career/loans.js`), `homegrown` (`career/clubOffers.js`), `career/transfers.js` (flaga z poprawki wypożyczeń) i `career/squad.js:98` czytają `p.age`. Zawodnik po 22. urodzinach jest zwolniony z limitu do najbliższej zmiany sezonu, czyli do 10 miesięcy przy urodzinach we wrześniu. Dotyczy to też poprawki z wpisu o wychowanku wracającym z wypożyczenia.
- Nie zmieniono kodu. Do decyzji: wyzerować program po 21. roku, a w zasadach używać `ageAt(p, game.date)`.

### Dec 16, 2026: kontuzja w doliczonym czasie meczu europejskiego, sprawdzenie luki (bez zmiany kodu)

- Zgłoszenie: w meczu europejskim zawodnik dozna kontuzji w doliczonym czasie, raport po meczu pokazuje 4 tygodnie, a następnego dnia zawodnik na liście jest zdrowy.
- Sprawdzone (wszystkie przypadki zapisują uraz, dzień po meczu licznik maleje): wymuszony uraz nie-grywalny i grywalny (lekki) w każdej minucie od 40. do końca, w doliczonym czasie i w pogłębieniu lekkiego urazu (`aggravate`); mecz gracza w lidze i w UEFA z terminarza (Legia, 2027-08-05), przebieg dnia meczowego krok po kroku (`finishMatchday`), raport z urazami zgodny z zapisem zawodnika (6 meczów, 3 kontuzje); żaden zawodnik grający w meczu gracza nie został pominięty przez `applyResult` (widzew 25 meczów, lech 70, legia 61).
- Ścieżki zapisu i zerowania `injuryDays` (`applyResult`, `recovery`, `thirdLeague`, edytor) przejrzane, bez luki.
- Znane, zaprojektowane wyjątki, które mogą wyglądać jak luka: uraz zawodnika rywala spoza świata gry (klub zagraniczny) nie jest zapisywany; zawodnicy tymczasowi z `tempFill` (rezerwy, gdy brakuje 11) znikają po meczu bez zapisu. Obie sytuacje nie dotyczą zawodnika z kadry gracza.
- Nie odtworzono: brak danych o klubie, dacie, zawodniku i minucie z gry. Do potwierdzenia potrzebne: nazwa klubu, data meczu, nazwisko zawodnika, czy uraz był w raporcie live, czy zawodnik był wypożyczony albo z rezerw.
- Kod bez zmian w tym wpisie.

### Dec 16, 2026: wychowanek wracający z wypożyczenia zachowuje status (wersja do potwierdzenia)

- Co widzi gracz: wychowanek do 21 lat, który nigdy nie zmienił klubu na stałe, po powrocie z wypożyczenia nadal nie liczy się do limitu kadry i nadal jest chroniony przed zarządem jako „wychowanek do 21 lat”. Wcześniej wracał jako zwykły zawodnik i mógł wywołać ostrzeżenie zarządu. Ta sama poprawka dotyczy premii wychowanka w ofertach klubów AI (`clubOffers.js`).
- Przyczyna: `completeTransfer` ustawiał `p.lastMove` także przy wypożyczeniu, a `isExempt` traktował każdy `lastMove` jako stały ruch. Historia klubowa (`loanExempt`) liczyła to już poprawnie, więc dwie reguły się rozjeżdżały.
- Poprawka: wypożyczenie młodego zawodnika (do 23 lat) bez stałego ruchu zapisuje `p.loan.youth = true`. `endLoan` przy powrocie do klubu macierzystego ustawia `p.loanOnlyMove`. `isExempt` i `homegrown` w `clubOffers.js` sprawdzają `!p.lastMove || p.loanOnlyMove`. Stały ruch (`completeTransfer` bez wypożyczenia) zdejmuje flagę. `lastMove` nie zmienia się, więc akcent po wypożyczeniu i ochrona nowych zawodników działają jak dotąd.
- Zapisy sprzed poprawki nie mają flagi, więc zachowują stare zachowanie. Dorośli i zawodnicy z wcześniejszym transferem nie dostają pola, więc ich zapis się nie zmienia.
- Złoty `bitGolden` (Weszło Warszawa, ziarno 4) przeliczony jeden raz: nowe pole `youth` w wypożyczeniu młodego zmienia zapis stanu od lipca 2026, ale gra nie zmienia zachowania przed pierwszym powrotem (bez zapisu pola skrót wraca do poprzedniej wartości z `HEAD`).
- Testy: `tests/youthLoanReturn.test.mjs` (4 testy: powrót, drugie wypożyczenie, stały transfer po powrocie, wcześniejszy transfer). Bez poprawki padają 2 testy powrotu.
- Wersja: numer gry nie został podniesiony, bo właściciel nie potwierdził (CLAUDE.md, zawsze pytać przed podniesieniem numeru).
- Zostało: sprawdzić, czy ścieżka rozmów kontraktowych (`docs/negocjacje.md`, „wychowanek bez zmiany klubu”) używa tej samej reguły. Jeśli nie, to osobna poprawka.

### Dec 16, 2026: reguła budżetu sztabu w klubach AI, najwyżej 2 osoby na klub (v1.26.13 Beta)

- Co widzi gracz: klub AI, którego płaca sztabu przekracza 115 % budżetu, nie przedłuża najsłabszych wygasających osób, aż płaca zejdzie do progu. Najwyżej 2 osoby na klub w sezonie. Wyjątki: jedyna osoba w roli z rdzenia sztabu, dyrektor sportowy, osoba 65+. Klub gracza bez zmian.
- Decyzje eksperta: reguła w dwóch krokach. Pierwsza wersja (jedna osoba) zostawiała 9 do 18 % klubów ponad progiem, więc wprowadzono limit 2 i pętlę do progu.
- Miara kontrolna: 1 grudnia każdego sezonu, wszystkie kluby AI ze sztabem (wcześniej liczono 1 czerwca, przed przedłużeniami, co łapało kluby, które reguła naprawi tego samego lata). Skuteczność liczona 1 czerwca.
- Wynik (ziarna 5, 7, 21; sezony 2027 do 2030): średnio ok. 8,5 % klubów ponad progiem (cel 10 %, najwyżej 13,6 % w jednym sezonie); skuteczność 100 % (cel 85 %); mediana płac do budżetu 0,85 do 0,94 (cel 1,25 od 3. sezonu); dwie odmowy w najwyżej 4,8 % klubów (cel 5 %). Decyzja: limit 2 zostaje, bez kroku limitu 3.
- Pułapka: nowe pola liczników w domyślnym obiekcie statystyk sezonu zmieniały stan gry od sierpnia 2026 i zmieniały wszystkie hashe golden. Liczniki przeniesione na odczyt z wartością domyślną (`st.budgetLet ?? 0`). Po tym golden zmienia się dopiero od 1 czerwca 2027, zgodnie z zaleceniem eksperta.
- Golden przeliczony raz (14 punktów, od 1 czerwca 2027). Liczba zawodników bez zmian (4220).
- Testy: sztab 36/36 (w tym 4 nowe testy reguły), pełny `npm test` w toku przy zapisie tego wpisu.
- Zostało: kontrolny pomiar w klubach po spadku z ligi i po utracie przychodu z pucharów, jeśli miara się zmieni. Ścieżka odnowień AI nadal nie zna budżetu dyrektora sportowego (poza regułą wyjątku).

### Dec 16, 2026: popyt kibiców po sezonach sukcesów (v1.26.12 Beta)

- Co widzi gracz: po każdym sezonie liczy się „popyt kibiców” (od 0,75 do 1,40). Dobry sezon (mistrz, medal, awans, puchar, europejskie puchary) podnosi go powoli, zły sezon obniża. Wyższy popyt zwiększa frekwencję na meczach u siebie, więc stadion zapełnia się bliżej pojemności po wielu udanych latach. Wartość jest widoczna w planie infrastruktury.
- Ocena sezonu: miejsce w tabeli (mistrz +0,15, 2–3 +0,08, 4–6 +0,03, trzy ostatnie −0,04), spadek −0,08, awans +0,06, zwycięstwo w pucharze +0,04, udział w europejskich pucharach +0,05, mistrz Europy +0,03. Ważona średnia z trzech sezonów (wagi 0,5, 0,3, 0,2).
- Zmiana raz w roku, w rolloverze (po zakończeniu sezonu). Ruch w górę 50 % różnicy, w dół 30 %. Stare zapisy bez pola liczą się jako 1,00.
- Decyzja eksperta: cel popytu liczony z oceny sezonów, nie z samej frekwencji; próg 85 % na rozbudowę stadionu bez zmian.
- Pułapka: pierwsza wersja dopisała pola do nowego wpisu infrastruktury i zmieniła wszystkie hashe golden. Cofnięte, więc zmiana dotyczy tylko punktów od 1 lipca 2027. Liczba zawodników w golden bez zmian (4220).
- Testy: pełny `npm test` 1352/1352 (zielony), `infraRequests` 19/19.
- Zostało: pomiar przez 5 sezonów; jeśli klub AI płacący ponad 115 % budżetu sztabu często nie odnawia najsłabszej osoby, rozważyć zmianę (odroczone). Ścieżka odnowień AI (`aiRenewals`) nadal nie sprawdza budżetu sztabu.

### Dec 15, 2026: play-off LM dla 7 klubów, które przeszły eliminacje (v1.26.8 Beta)

Decyzja eksperta (wejscie2026): klubom, które realnie przeszły eliminacje LM 2026/27, pole `wejscie2026` to `LM:PO` zamiast `LM:league`: Fenerbahçe, Sabah, AEK Ateny, Slovan, Viking, LASK, Bodø/Glimt. Pozostałe 29 klubów z `LM:league` zostaje bez zmian. Dopisano `droga2026` dla LASK i Bodø/Glimt. Testy UEFA przechodzą.

Powód (sprawdzone na kopii danych przez przydział miejsc): wersja z LM Q2 i Q1 zostawiała puste miejsca w play-off, które zapełniały najsłabsze kluby z puli (Atert-Bissen, Malisheva). Wersja z 7 klubami w PO nie przesuwa nikogo poza tymi rundami.

Otwarte (wymaga osobnej decyzji właściciela): słaba LM Q2 wynika z `allocateEntrants` (wolne miejsca w rundach dostają najsłabsze kluby z puli), a nie z danych. Zmiana tej funkcji to osobna decyzja, zanim zostanie wdrożona.

Wersja: v1.26.8 Beta. Przeliczone goldeny: `bitGolden`, `enginePipeline.golden` (mecze 0/210), `step2`.

### Dec 15, 2026: decyzje eksperta o sile klubów europejskich, kotwica Elo i rozdział 8 (v1.26.7 Beta)

Decyzje podjął ekspert piłkarski (raport w rozmowie, nie w pliku). Wykonano:
- Kotwica Elo: średnia Ekstraklasy ok. 1540 Elo = L 11,6 (ClubElo, Dec 15, 2026), zamiast Lecha 1600 = L 12,6. Zmieniono `STRENGTH_SCALE.anchorElo` w `src/season/uefa.js` (stała nieużywana w kodzie, bez wpływu na grę) i `docs/sila-lig-europy.md`, rozdz. 3.1.
- Elita: Barcelona L 15,9 -> 16,4. Top-14 OVR 18 odrzucono, zostaje cel 16,8-17,2 (bez zmian w reszcie elity).
- Kluby zagraniczne: korekta L 25 klubów wg reguły eksperta (Elo z jednego dnia, połowa odchylenia od średniej). Przykłady: Viking 12,0 -> 12,6, Brighton 14,1 -> 14,6, Basel 12,8 -> 12,0, Hammarby 11,2 -> 11,8. `FOREIGN_ADJ_MAX` pozostaje 0,3.
- Polska: Lwzor bez zmian. Kryterium LM zmienione zależnie od startu (od Q2: 10-25 %; od play-off: 35-55 %), wpływ na grę 0.
- 10 dopisanych klubów: wzór L bez zmian, z wyjątkiem Basel (12,0).
- Rozdział 8 w `docs/sila-lig-europy.md`: pomiar B3 (3 ziarna x 5 sezonów, z B1 i bez), kryteria, źródła wyniku, otwarte pytania. Poprawiona liczba półfinałów: 3 z 15, nie 2.

Otwarte (decyzje czekają, nie wdrożono):
- `wejscie2026`: Fenerbahçe (LM:league -> LM:Q2) i Sabah (LM:league -> LM:Q1), plus przegląd `droga2026` 36 klubów z LM:league. Wymaga zgody właściciela.
- Lech 1677 w ClubElo wobec 1600 w starym dokumencie: zamknięte przez nową kotwicę.
- Elo klubów z tabeli pobrane przez streszczenie stron ClubElo, nie sprawdzone pojedynczo; przy odchyleniu ponad 30 pkt do przeliczenia.

Pomiar wydajności (`npm run perf`): czas systemu `recovery` +52 do +75 % względem baseline; ten sam wzrost jest już na commicie f1d1339 sprzed dzisiejszych zmian, więc nie wynika z nich. Baseline nie aktualizowany.

Wersja: v1.26.7 Beta. Przeliczone goldeny: `bitGolden`, `enginePipeline.golden` (mecze 0/210 bez zmian), `step1`, `step2`, skrót puli w `scoutOps`.

### Dec 15, 2026: podpowiedź pauzy w Kadrze mówi, że w sparingach zawodnik może grać (v1.26.6 Beta)

Zgłoszenie gracza: zawodnik z pauzą w lidze wygląda jak zawieszony także w sparingu. Sprawdzenie kodu (agent, read-only): sparing (`friendly`) nie ma kluczu pauz i nie liczy kartek, więc czerwona w sparingu nie daje pauzy w lidze i odwrotnie. Zachowanie jest zamierzone (`src/season/season.js`, komentarz przy sparingu). Realnym problemem był opis znacznika „P1” („Pauza za kartki”), który nie mówił, że sparing jest poza pauzą.

- `src/ui/playerTags.js`: podpowiedź znacznika pauzy dopisuje „W sparingach może grać”.
- Testy: `tests/playerTags.test.mjs`, `tests/reservesView.test.mjs` (nowy tekst podpowiedzi).
- `docs/tagi-zawodnika.md`: opis znacznika 1 z zaznaczeniem o sparingach.

Otwarte (decyzja o zasadach, nie wdrożona): czy zawieszenia mają obowiązywać także w sparingach (osobny licznik, czerwona w sparingu = pauza w sparingach). Do decyzji właściciela lub eksperta.

Wersja: v1.26.6 Beta. Test czasowy „Pełny sezon z pucharami poniżej 15 s” raz przekroczył limit przy równoległym obciążeniu (15,26 s), osobno przechodzi.

### Dec 15, 2026: 10 klubów do puli UEFA (v1.26.5 Beta)

Zgłoszenie: w puli europejskiej brakowało klubów średnich (ścieżka mistrzów i rezerwy), przez co polskie kluby trafiały głównie na słabych rywali (kwalifikacje LM: średni L rywala 11,4). Dopisano 10 klubów z raportu eksperta piłkarskiego (`src/data/kluby_uefa.json`, 156 do 166):
- ELIM (odpadły w eliminacjach 2026/27, ścieżki z Wikipedii, współczynniki z kassiesa.net): Qarabağ (LK:Q3), Maccabi Tel Awiw (LE:Q3), Dynamo Kijów (LK:Q3), Łudogorec (LK:Q2), FCSB (LK:Q2).
- BRAK (rezerwa, bez gry w pucharach 2026/27, pewność „szacunek”): Genk, Young Boys, FC Basel, Molde, Malmö.
- L z wzoru `meta.wzorL` (spójność z resztą pliku), tier z wzoru, prestiż i trener wg raportu (trener „P”, Genk i Young Boys „O”).
- `src/data/ranking_uefa.json` przegenerowany `tools/uefa-ranking-gen.mjs` (14 linii).

Decyzje do potwierdzenia przez właściciela i eksperta (nie zmieniono):
- Metoda L: wzór (użyta) czy Elo. Różnice duże: Basel 12,8 (wzór) vs ok. 11,0 (Elo, dane niepewne), FCSB 11,9 vs 10,9.
- Kotwica Elo: w dokumencie Lech 1600, a ClubElo pokazuje 1677 na Dec 15, 2026. Dokument `sila-lig-europy.md` do aktualizacji.
- Wejście Qarabağu i Dynama: LK:Q3 (faktyczne spotkanie w Q3), a nie LE Q1, bo tej rundy nie ma w grze.
- Niespójności w istniejących wpisach (CSKA Sofia, Zira, Hapoel Tel Awiw, Lugano) opisane w raporcie eksperta, nie poprawiane.

Wersja: v1.26.5 Beta (poprzednia commit 5e94c89/32d35b9 bez podbicia; to podbicie obejmuje też poprawkę budżetu płac i weta).

### Dec 15, 2026: nagroda 1/8 finału zwiększa R od razu, weto i budżet płac liczą tę samą kwotę (bez zmiany wersji)

Zgłoszenie gracza: wygrana 1/8 finału (46,8 mln zł) podniosła budżet transferowy, ale nie budżet płac, a zarząd wetował kontrakty jako zbyt duży procent przychodów. Przyczyna: weto liczyło przychód z planu krajowego bez nagród bieżącego sezonu, a przegląd płac działał tylko 1 stycznia. Zrzuty z Chełmianki (11 mar 2039) pokazują to samo: panel budżetu liczył 67 % z R ok. 60 mln zł, a weto kontraktu 14 % z ok. 25 mln zł.

- Opcja D (zalecenie eksperta piłkarskiego): R = plan krajowy + E na żywo, E = max(E z 3 zakończonych sezonów, E z 2 zakończonych plus bieżący sezon). `revenueExtraLive`, `wageRevenueOf`.
- Przegląd budżetu płac 1 stycznia oraz dzień po nagrodzie lub sprzedaży, tylko w górę (`wageReview`, flaga `wageReviewDue` w `bookOne`).
- Weto kontraktu i limit opłat za pośrednictwo (`clubBoardData`) używają tego samego R co budżet i suwak przesunięć.
- Testy: `tests/wageBudget.test.mjs` (5 nowych przypadków: R na żywo, max przy spadku E, ciągłość 30 czerwca i 1 lipca, przegląd po nagrodzie, brak obniżki).
- Goldeny przeliczone: `bitGolden` (start bez zmiany, koniec sezonu zmieniony), `enginePipeline.golden.json` (sezon f745f982 -> 9bbe5f54, mecze 0/210 bez zmian), `enginePipeline.step1/step2` (sezon; step2 także liczba rozegranych meczów 244 -> 243, do sprawdzenia).
- `tests/coachMarket.test.mjs`: dolna granica zmian trenerów w Ekstraklasie 4 -> 3. Ziarno 21 po zmianie daje 3, ziarna 22-25 dają 8-13. Decyzja poza kodem: to rozrzut jednego sezonu, nie przesunięcie systematyczne.
- Ustalenie do sprawdzenia: zrzuty pokazują stan sprzed tej zmiany (weto na starym R). Po wdrożeniu sprawdzić to samo okno kontraktu.
- Balans: w pomiarze B3 (3 ziarna x 5 sezonów) polskie kluby za często wygrywają w Europie (LM: 47 % sezonów z fazą ligową, kryterium 10-25 %). Otwarte, czeka na decyzję eksperta.
- Remis 17,6 % przy typowym ok. 25 % [SZAC]: decyzja balansu do eksperta.
- Wersja gry bez zmian. Pytanie o podniesienie wersji nie zostało zadane właścicielowi zgodnie z ostatnią instrukcją; ekspert decyduje.

### Dec 15, 2026: budżet sztabu z przychodu i minimum kadry klubów AI (v1.26.10 Beta)

Profil: sesja zdalna (Claude Code, gałąź `claude/practical-noether-yjtak5`, wypchnięta na `main`). Zakres: commit z wersją v1.26.10 Beta.

- **Budżet sztabu z przychodu** (`src/career/staffMarket.js`, `staffRevenueMul`): koszt typowego sztabu na start sezonu rośnie z przychodem dodatkowym klubu (E z `wageRevenueOf`, średnia z 3 sezonów nagród i sprzedaży): mnożnik 1 + 0,15 x log2(R / przychód krajowy), bez kary poniżej 1, najwyżej 1,35. Wariant C z raportu eksperta piłkarskiego.
- **Przegląd sztabu w trakcie sezonu** (`staffRevenueReview`): po nagrodzie albo sprzedaży `staffBase` = max(obecny, nowy cel), nigdy w dół; bezpiecznik `baseCap` zostaje. Flaga `staffReviewDue` ustawia się w `bookOne` (`finance.js`), osobno od przeglądu płac.
- **Minimum kadry klubów AI** (`src/career/transfers.js`): 22 zawodników na koniec okna i na starcie sezonu, 20 między oknami. Klub poniżej 22 szuka co tydzień (`marketWeek`) i kupuje do grupy z największą luką do celu (`aiBuy`, `short`). Klub gracza nie jest objęty. Decyzja eksperta piłkarskiego.
- **Test kadr** (`tests/career.test.mjs`, „Sezon bez decyzji gracza”): sprawdza 22 po oknie zimowym (27 lutego) i 20 w czerwcu. Wcześniej jeden próg 22 w czerwcu, który Raków przy zmianie losowań nie spełnił.
- **Golden** `tests/bitGolden.test.mjs` (`weszlo-warszawa:4`): przeliczony po zmianie budżetu sztabu AI.
- **Testy**: 3 nowe w `tests/staffMarket.test.mjs` (mnożnik, przegląd, klub AI). Pełny `npm test`: 1344/1344.
- **Dokumenty**: `docs/sztab.md` (wzór budżetu), `docs/limit-kadry.md` (minimum kadry), `docs/funkcje.md` (dwie linie).
- Do sprawdzenia w grze: po nagrodzie w LK budżet sztabu klubu rośnie w tym samym sezonie; kadry AI po oknach wracają do 22 przed zamknięciem okna.

### Dec 15, 2026: budżet sztabu proporcjonalny i dynamiczny, wyjątek minimum kadry (v1.26.11 Beta)

Profil: sesja zdalna (Claude Code, gałąź `claude/practical-noether-yjtak5`, wypchnięta na `main`). Zakres: commit z wersją v1.26.11 Beta.

- **Budżet sztabu** (`src/career/staffMarket.js`): cel = koszt typowego sztabu × clamp((B / Bref)^0,5; 0,7; 1,6). B = przychód krajowy planu + E na żywo + stała dopłata właściciela; Bref = przychód krajowy planu; saldo się nie liczy. Zasobność właściciela usunięta. Decyzja eksperta piłkarskiego (zmiana zalecenia z wariantu C na model ciągły).
- **Kroki**: co miesiąc najwyżej +6 % / -4 % (limit budżetu); start sezonu +25 % / -10 % od ostatniej wartości (`c.staffBaseLast`), nie powrót do średniej. Dzień inicjalizacji klubu pomijany.
- **Księgowanie**: koszty klubu potrącają `staffOps` z początku sezonu (`finance.js`). Miesięczny krok nie przesuwa już pieniędzy klubu (wykryte w pomiarze: do +46 % i -36 % zmiany kosztów w sezonie).
- **Przedłużenie** umowy bez podwyżki zawsze możliwe, także ponad budżet. Zatrudnienie ponad budżet nadal zablokowane.
- **Minimum kadry** (decyzja eksperta po uwadze właściciela): 22 to cel na koniec okna i na starcie sezonu. 20-21 dopuszczalne, gdy brak pokrywają rezerwy albo juniorzy (17+). Test „Sezon bez decyzji gracza” sprawdza to zasadą, nie zbiegiem dat; najwyżej 3 kluby poniżej minimum. Raków sprzedał zawodnika 23 lutego, po ostatnim poniedziałku okna, kiedy rynek AI już nie kupował; `clubOffers` nie blokuje zejścia poniżej 22. Uznane za zgodne z praktyką.
- **Odłożone** (kryterium w decyzji eksperta): klub AI ponad 115 % budżetu sztabu nie przedłuża najsłabszej osoby. Wdrożyć, jeśli pomiar 5 sezonów pokaże, że ponad 10 % klubów AI przez ponad sezon płaci sztabowi ponad 115 % budżetu.
- **Golden** `tests/bitGolden.test.mjs` (`weszlo-warszawa:4`) przeliczony raz, po poprawkach. Różnice tylko z `staffMarket.js` i `finance.js` (sprawdzone na kopiach: z tymi plikami z 48e9754 skróty się zgadzają). Liczba zawodników w świecie 4220 (wcześniej 4239), wynik rynku AI, nie silnika meczu.
- **Testy**: `tests/staffMarket.test.mjs` 31/31 (w tym: krok nie zmienia `staffOps`, start sezonu od ostatniej wartości). `tests/career.test.mjs` „Sezon bez decyzji gracza” z wyjątkiem rezerw.
- **Dokumenty**: `docs/sztab.md` (wzór, księgowanie, miara B), `docs/limit-kadry.md`, `docs/funkcje.md`.
- Do sprawdzenia w grze: po sezonie z pucharami budżet sztabu rośnie co miesiąc, nie skacze; koszty klubu w miesiącu zmiany budżetu nie zmieniają się.

### Dec 15, 2026: premia za zysk w ocenie zarządu, zamknięcie punktów eksperta (v1.26.9 Beta)

Profil: sesja zdalna (Claude Code, gałąź `claude/practical-noether-yjtak5`, wypchnięta na `main`). Zakres: commit z wersją v1.26.9 Beta.

- **Zarząd i inwestycje**: w ocenie wniosku (`boardScore`, `src/career/infrastructure.js`) nowy składnik „zysk”: 40 x zysk / przychody, najwyżej +10 pkt, tylko premia (strata nie obniża wyniku, bo już działa przez saldo). Zysk liczony z ostatniego zakończonego sezonu, bez pieniędzy właściciela i bez wpłat na inwestycje. Klub bez historii dostaje 0. Klub AI dostaje tę samą premię. Gracz zobaczy to w ocenie zarządu jako wpływ na wynik, a w tekście uzasadnienia nie pojawia się składnik ujemny.
- **Decyzja eksperta (Decyzje eksperta: 4 otwarte punkty), zamknięte:**
  1. Słaba faza LM z kwalifikacji II rundy: bez zmian w kodzie. Słabość wynika z danych wejściowych (wejścia z kwalifikacji II rundy, słabsze kluby z rankingu), nie z mechaniki. Warunek powrotu: jeśli wicemistrz z II rundy kwalifikacji dojdzie do fazy ligowej LM w ponad 15 % sezonów [SZAC], wtedy osobna decyzja.
  2. Elo 25 klubów: wszystkie 25 wartości zgodne z clubelo.com (różnica 0), bez zmian.
  3. Zawieszenia w sparingach: decyzja eksperta „bez zmian”. Sparing celowo poza systemem kartek i pauz (`season.js`); napis w Kadrze już mówi, że w sparingu zawodnik może grać (v1.26.6).
  4. Premia za zysk w ocenie zarządu: wdrożona (opis wyżej).
- **Testy**: `tests/infraRequests.test.mjs`, trzy nowe testy: 25 % zysku daje 10 pkt, 15 % daje 6 pkt, strata i brak historii dają 0; pieniądze właściciela nie są liczone jako zysk, a wpłaty na inwestycje go nie obniżają; klub AI dostaje tę samą premię.
- **Dokumenty**: `docs/infrastruktura.md` (lista punktacji zarządu), `docs/funkcje.md` (linia Infrastruktura).
- Stan do sprawdzenia przez właściciela: czy ocena zarządu w grze reaguje na zysk (np. klub po sezonie z dużym zyskiem ma wyższy wynik niż przed nim).

### Dec 15, 2026: budżet transferowy z salda, bez sufitu 25 % przychodów (v1.26.4 Beta)
- Co: klub gracza i kluby AI liczą budżet transferowy z salda ponad rezerwę (x0,6, x0,85 z bogatym właścicielem), bez sufitu 0,25 x przychody krajowe + skarbiec. Klub z saldem 507 mln zł ma teraz budżet około 423 mln zł zamiast 29,4 mln zł.
- Decyzja właściciela: „podnieś wersję” (tylko ostatnia cyfra), a zmiana ma działać jak w klubie: gotówka finansuje transfery.
- Pliki: src/career/finance.js (`transferBudgetOf`, usunięto `TRANSFER_CAP`), docs/finanse.md (wzór budżetu), tests/bitGolden.test.mjs (przeliczone skróty od 1 lipca 2027, bo budżet przelicza się przy rolloverze), src/config/version.js, sw.js.
- Sprawdzono: pełny `npm test` 1320/1321; jedyny błąd to znany test „Pełny silnik: 210 meczów”.
- Zostało: budżet płac nadal ograniczony planem (około 31 % ponad plan, `wageBudget`); punkt 2 z planu jest do zrobienia, wymaga decyzji o mianowniku (czy wlicza się przychody z pucharów). Poprawka tego samego dnia (bez zmiany wersji): budżet transferowy idzie za saldem w trakcie sezonu (`bookOne`: każda zmiana salda x udział 0,6 albo 0,85), więc sprzedaż krajowa od razu zwiększa to, co można wydać. Usunięto ręczne korekty, które dublowały to (sprzedaż zagraniczna, raty ofert, odprawa z zwolnienia; `transferDeals.js`, `clubOffers.js`, `squadLimitSystem.js`). Przykład: sprzedaż 5 mln zł przy budżecie 1,79 mln zł daje 4,79 mln zł. Ręczne zmiany zarządu i przesunięcia zostają bez zmian. Skróty przeliczone: `tests/enginePipeline.golden.json` (52 z 210 meczów pełnego silnika, przez `tools/golden-save.mjs`), `enginePipeline.step1/step2.golden.json` (tylko pole season: hash, rozegrane mecze 246 -> 243 i 245 -> 243 do 20 sierpnia), test „Kolejność etapu 2” w `tests/squadLimit.test.mjs` sprawdza teraz regułę udziału zamiast 1:1. UWAGA (poprawione tego samego dnia, patrz wpis niżej): 52 mecze zmieniła NIE zmiana finansów, tylko commit 0678f7d (B1, 30 Nov 2026). Finanse zmieniły wyłącznie skrót krótkiego sezonu.

### Dec 15, 2026: poprawka dokumentacji testu „Pełny silnik: 210 meczów” (bez zmiany wersji)
- Co: opis przyczyny w `tests/enginePipeline.golden.json` i w wpisie wyżej był błędny. Ustalono (agent QA, Dec 15, 2026): 52 z 210 meczów zmienia commit 0678f7d z 30 Nov 2026 („Walka taktyk krok 3a, B1”), który w `src/engine/tactix.js` (`recompileRules`) przeniósł punkt odniesienia reguł z `poolMean()` na `defaultTraits()`. To była zamierzona zmiana silnika, ale golden nie został wtedy przeliczony, a opis commita B1 twierdził, że wyniki są identyczne (to nieprawda).
- Finanse z 15 grudnia nie zmieniły żadnego z 210 meczów. Zmieniły tylko skrót krótkiego sezonu (`season.hash`, rozegrane mecze). Mecze z tej listy zmieniają się wyłącznie przez B1.
- Przez około dwa tygodnie (od 30 Nov do 15 Dec) test był czerwony i opisywany jako „znany błąd”, więc w tym czasie nie chronił silnika przed innymi zmianami.
- Pułapka: `seasonDigest()` wywołane przed meczami w tym samym procesie zmienia wszystkie 210 meczów, bo `attachTraining` zostawia aktywną grę w `ACTIVE` (`src/training/state.js`), a modyfikatory czytają `activeGame()`. Skróty trzeba liczyć w świeżym procesie.
- Pliki: tests/enginePipeline.golden.json (pole `note`), docs/dziennik.md, docs/PRZEKAZANIE.md rozdz. 7.
- Zostało / dalej (propozycje, bez wdrożenia, czeka na decyzję właściciela):
  - `tools/golden-save.mjs`: flaga `--matches` wymagana do przeliczenia meczów silnika, żeby zmiana rynku lub finansów nie przepisała skrótów po cichu;
  - `seasonDigest` (`tests/pipelineGolden.mjs`): na końcu `attachTraining(null)`, po sprawdzeniu, czy nie zmienia skrótu sezonu;
  - test statystyczny obok golden (średnia goli, odsetek wygranych gospodarzy, kartki na N meczów), bo golden sprawdza tylko zgodność, nie poprawność.

### Dec 7, 2026: raport asystenta, nowy układ paneli w trzech kolumnach (bez zmiany wersji, v1.26.3 Beta)
- Co: w raporcie asystenta panele stoją w trzech kolumnach bez pustych miejsc: kolumna 1 Cechy ukryte, Psychika i sytuacja; kolumna 2 Pozycje i rola, Stan obecny; kolumna 3 Mocne i słabe strony, Rozwój. Ten sam układ ma pełny raport i okno raportu w Treningu.
- Techniczne: `.arep__grid` to CSS `columns` (od 720 px dwie kolumny, od 1280 px trzy, poniżej pojedyncza kolumna). Od 1280 px karty Pozycje i rola oraz Mocne i słabe strony mają `break-before: column`, żeby zaczynały kolejne kolumny. Kolejność w HTML jest kolumnami, zgodnie z ekranem.
- Decyzja właściciela: najpierw zamiana paneli, potem układ wierszami, a na końcu kolumny bez luk (wiersze zostawiały puste miejsca pod krótszymi kartami).
- Pułapka: `columns` układa karty w dół kolumn, więc kolejność w HTML musi odpowiadać kolumnom, a nie wierszom. Przy zmianie kolejności kart trzeba sprawdzić układ w obu widokach.
- Niezrobione: konsultacja z grafikiem (lista agentów nie została zatwierdzona); telefon i okno Treningu po ostatniej zmianie do sprawdzenia.
- Sprawdzono: `tests/assistantReport.test.mjs`, `tests/noAssistant.test.mjs`, `tests/trainingPlayerPanel.test.mjs`, `tests/core.test.mjs` (31 testów, bez błędów). Żaden test ani CSS nie przypisuje paneli do stałych miejsc.
- Pliki: src/ui/assistantReportView.js (funkcja `renderAssistantReport`), sw.js.
- Dopisek do wcześniejszej pracy (commit a9fd2d5, też bez zmiany wersji): wiersz pensji tygodniowej, pole, przyciski i suwak na jednej osi (od 1200 px). Niezatwierdzona karta premii i klauzuli została usunięta z drzewa roboczego i nie trafiła do repozytorium.
- Zostało: zrzuty PC i telefonu do sprawdzenia przez właściciela; decyzja o karcie premii (wariant A z konsultacji grafika) czeka na zgodę.

### Dec 7, 2026: suwak kwoty pensji w rozmowach o kontrakcie (bez zmiany wersji, v1.26.3 Beta)
- Co: pod polem „Pensja tygodniowa” w oknie rozmów suwak z 10 kwotami (100 zł, 500 zł, 1 tys., 2 tys., 5 tys., 10 tys., 50 tys., 100 tys., 0,5 mln zł, 1 mln zł). Kafelek z wybraną kwotą nad kciukiem; po lewej − i po prawej + zmieniają pensję tygodniowo o tę kwotę. Domyślnie 100 zł.
- Decyzja właściciela: wracają przyciski − i + (wcześniej ukryte, decyzja Dec 5, 2026, zapisana tylko w komentarzu kodu). Wersja bez zmiany numeru (wybór właściciela).
- Sprawdzono: testy `tests/negotiationView.test.mjs` (kwoty, zero jako dolna granica, DOM), zrzuty PC 1600 px i telefon 390 px (kafelek przy obu krawędziach nie wychodzi poza suwak).
- Pliki: src/ui/negotiationView.js (`WAGE_STEPS`, `wageStepHtml`, `syncWageStep`, akcja `ng-wage-step`), src/styles/negotiation.css, tests/negotiationView.test.mjs, docs/negocjacje.md, docs/funkcje.md.
- Pułapka: `ng.wageStep` jest tylko stanem okna (nie zapisuje się w grze); kwota zmienia się w `ng.draft` przy kliknięciu, z wpisanej wartości w polu.

### Dec 6, 2026: analiza odejść zawodników z klubu z IV ligi, dokument wdrożenia (bez zmian w grze)
- Co: zgłoszenie gracza (kariera od IV ligi, po 5 sezonach odeszło 3/4 składu). Pomiar odmów przedłużenia, budżetów, symulacja 5 sezonów (agent Opus) i raport eksperta piłkarskiego (agent Opus). Wynik: 3/4 kadry startowej odchodzi w każdym klubie (kontrakty 1-4 lata, koniec kariery); klub z IV ligi ma dodatkowo pensje z IV ligi (żądania 2-2,6 x przy przedłużeniu) i stały prestiż z danych.
- Decyzja właściciela: opcja 3, klauzula awansu w kontraktach zawodników i dynamiczny prestiż klubu (zasada A), podniesienie wersji. Liczby jeszcze niezatwierdzone: wdrażający profil pyta właściciela (lista w dokumencie, rozdz. 0).
- Dalej: wdrożenie według `docs/wdrozenie-awans-prestiz.md` przez inny profil Claude.
- Pliki: docs/wdrozenie-awans-prestiz.md (nowy), docs/kolejka.md, docs/dziennik.md.

### Dec 6, 2026: zasady kontekstu i tokenów w CLAUDE.md
- Co: nowy rozdział „Kontekst i tokeny” w `CLAUDE.md`: trzy poziomy kontekstu (niski, średni, wysoki) wybierane bez pytania, start od minimum, zapis ważnych decyzji w `docs/` przed kompresją, propozycja podniesienia progu kompresji przy dużych zadaniach. Właściciel ustawił autocompact na 1M tokenów.
- Pliki: CLAUDE.md, docs/dziennik.md.

### Dec 6, 2026: Edytor, pełny kontrakt zawodnika (v1.26.3 Beta)
- Co: w Edytorze zawodnik z klubem ma formularz kontraktu: koniec kontraktu (obowiązkowy, domyślnie najbliższy 30 czerwca co najmniej rok do przodu), status w drużynie (może być pusty), pensja, premia za podpis, za gola, za występ, klauzula (też tylko dla zagranicy), prowizja agenta, podwyżka %, obniżka po spadku %. Wolny zawodnik trafia do kadry przez kartę z wyborem klubu i kontraktem; nowy zawodnik może od razu dostać klub i kontrakt.
- Pliki: src/career/editor.js (`defaultUntil`, `untilOptions`, `contractValues`, `checkContract`, `applyContract`, `joinFromFree` z kontraktem, PACK_V 9), src/ui/editorView.js (`contractHtml`, `readContract`, `squadMoveHtml`, formularz nowego zawodnika), src/styles/editor.css, tests/editorContract.test.mjs, docs/edytor.md (wersja 9 pliku), docs/funkcje.md.
- Uwaga: datapack v9, pole `contract` tylko przy zawodniku z klubem; plik bez daty nie zmienia daty kontraktu.

## Dec 6, 2026, profil Claude (wdrożenie, Opus), prowizja agenta wg ekspertów i notatki namysłu wg redaktora (v1.26.3 Beta)
Zrobione:
- Prowizja (eksperci futbolu i transferów, Opus): 1. runda z niską prowizją to ostrzeżenie (`FEE_MOOD.warn`), potem kara (`low`), od 3. rundy uporu -4/rundę; rekin zrywa dopiero po ostrzeżeniu; przedłużenie x0,75-1,0 wg miesięcy do końca umowy (`renewFeeMul`).
- Naprawiona pętla (znaleziona przez ekspertów): dobre warunki i za niska prowizja dawały żądanie prowizji w nieskończoność; teraz ultimatum w ostatniej rundzie albo zerwanie.
- Notatki namysłu (redaktor tekstów, Sonnet): „rozmowa z rodziną” zastąpiona otoczeniem zawodnika (rodzinne strony za, daleko przeciw, neutralnie bez wpływu, brak przy klubie w tym samym regionie, maks. 2 na namysł); nowe brzmienia (`NOTES` w `proposals.js`); W toku pokazuje 2 ostatnie notatki (`x.notes`).
- Testy: `tests/signOn.test.mjs` (ostrzeżenie, brak pętli); `bitGolden` przeliczony. `npm test`: 1314/1315, jedyny błąd to znany test 210 meczów.
Decyzje i pułapki:
- Właściciel: AI nie dostaje rodziny ani rady agenta w namyśle.

## Dec 6, 2026, profil Claude (wdrożenie, Opus), negocjacje: wolny zawodnik, agent i premia za podpis (v1.26.3 Beta)
Zrobione:
- Premia za podpis: twarda blokada tylko gwiazda i rekin; u reszty niedobór to kara w wycenie (x1,25, chciwy x1,5, lojalny x1,0), do nadrobienia pensją; wolny zawodnik już nie jest mocnym powodem; wymóg maleje z dniami bez klubu (`SIGN_MIN.decay`, `decayHard`).
- Próg obrazy niższy dla długo bezrobotnych (`insultDrop`, do 14 pp, wg wieku).
- Prowizja agenta nie zmienia wyceny, tylko nastrój (`feeMood`); rekin może zerwać (`_feeWalk`); bez prowizji (poniżej 50 %, rekin 75 %) agent nie przyjmuje warunków i żąda prowizji; AI i domyślne pole formularza płacą prowizję wg typu agenta.
- Rekomendacja agenta w namyśle (`agentAdvice`, `THINK.agent` w `proposals.js`), rodzina i agent razem do +-0,5 (`talkShift`).
- Poprawki z QA (Opus): exploit prowizji 0, ujemna premia w żądaniu, dopłata premii z karą niedoboru (`signOnTopUp`), blokada po zerwaniu przez prowizję 14-60 dni, etykiety zerwania, stary zapis rozmowy (rekin twardy).
- Testy: `tests/signOn.test.mjs`; przeliczone skróty sezonu (`enginePipeline*.golden.json`, tylko hash sezonu, mecze bez zmian) i `bitGolden`; `tests/poach.test.mjs` szuka podebrania w 200 losowaniach (było 60, zmiana świata przesunęła trafienie).
Decyzje i pułapki:
- Liczby od znawcy rynku agentów [SZAC], dok. `negocjacje.md` rozdz. 19. Prowizja 0 w pierwszej ofercie mocno psuje nastrój (rekin od razu ultimatum): do potwierdzenia przez właściciela.
- `npm test`: tylko znane błędy (210 meczów, czas sezonu z pucharami).
Zostało / dalej:
- AI nie ma rodziny ani rekomendacji agenta w namyśle (asymetria jak dotąd); `buildCounter` dzieli premię bez uwzględnienia kary niedoboru (drobne).

## Dec 5, 2026, profil Claude (wdrożenie, Opus), rola z kadry: decyzje znawcy futbolu (v1.26.3 Beta)
Zrobione (commit w worktree na origin/main, bez pusha):
- Porównania ofert (bramka „czy chce rozmawiać”, propozycje, prekontrakty, zostać czy odejść): rola tym samym wzorem dla każdego klubu z kadrą, także AI (`compareRole` w `src/career/squadRole.js`; `playerMind.js`, `proposals.js` z `counterMove`, `preContracts.js`). Rozmowy AI (`aiNegotiate`) bez zmian. Wyłącznik `SQUAD_ROLE.compareAll`.
- Rola o 2 stopnie niższa: morale -2 względem zwykłego (+2 przy podpisie daje 0) i uraza w kontrakcie (`contract.roleGrudge`, 12 miesięcy): przy udziale minut poniżej 35 % ryzyko prośby o transfer x1,5 (`monthlyHazard` w `moveWish.js`), znika po 2 miesiącach z rzędu z 50 %+ minut (`grudgeMonth`).
- Miejsca w pierwszej 11 z formacji (`slotsFor`, `userFormation`, `formSlots`): klub gracza: najczęstsza w ostatnich 8 meczach (`game.scouting.log`), zmiana od 5 z 8 (`game.roleForm`), wcześniej 4-2-3-1; klub AI: `training.clubs[id].form`, bez niej stałe. Wyłącznik `SQUAD_ROLE.formSlots`.
- Złote skróty `tests/bitGolden.test.mjs` przeliczone od 2026-08 (kluby AI w porównaniach), także pole `season` w `tests/enginePipeline.golden.json`, `.step1`, `.step2` (krótki sezon; w step1 i step2 zmieniony tylko skrót); przy `SQUAD_ROLE.on = false` dawne skróty (sprawdzone). Testy `tests/squadRole.test.mjs` (20), docs `negocjacje.md` rozdz. 18.6, `funkcje.md`.
- Kalibracja bramki: odmowy zadowolonych spadły do 51 % (cel 55-70 %); `PM.stay.contractSR` 2,0 (tylko przy `compareAll`) daje 61 %. `tests/season.test.mjs`: wiadomości z wynikami sprawdzane, dopóki automat nie został zwolniony (zwolnienie zależy od ziarna, także przy wyłączonej zmianie).
Decyzje i pułapki:
- Pomiar (`rola/v3.mjs`): fałszywa przewaga klubu gracza w porównaniach +0,18..+0,40 stopnia (różne wzory) -> 0; zostaje różnica kadr (Widzew +0,04, Legia -0,80).
- Formacja 4-2-3-1 (domyślna, także AI) daje atak 1 miejsce: skrzydłowy SN rywalizuje z napastnikami (BP liczy się do pomocy). Do obserwacji.
- Formacja gracza bierze się z dziennika analizy rywali (tylko mecze o stawkę z ekranu meczu); bez wpisów domyślna 4-2-3-1.
- Czas sezonu (`npm run perf`, ten sam komputer, on i off) ok. +5 %.
Zostało / dalej:
- Etap 2: obietnice przy nowych rolach, rola z kadry w rozmowach AI, pomiar wielu sezonów.

## Dec 5, 2026, profil Claude (wdrożenie, Opus), rola z kadry klubu gracza: poprawki QA (v1.26.3 Beta)
Zrobione (commit w worktree po rebase na origin/main, bez pusha):
- Ego spoza kadry: zostaje miejsce z samooceną, bez dodatkowego stopnia (wcześniej ego 14 dawało rotację, a ego 15-18 rezerwowego); ego 15+ liczone jako min z samooceną, więc rola nie maleje, gdy ego rośnie (test monotoniczności).
- `mindLockSpan` dla powodu `role`: stała blokada 4 miesiące do okna (`SQUAD_ROLE.gap3.lockMonths`), niezależna od wyniku poprzedniej rundy i agenta.
- `freeDaysOf`: wolny bez `freeSince` liczony od startu kariery (`GAME_START`), zawodnik z kontraktem za granicą (pula) nie jest wolny; wyjątki „wolny po 90/180 dniach” działają dla wolnych od startu gry.
- OVR, który nie jest liczbą (zawodnik albo ktoś w kadrze): dawne `expectedRole`.
- Testy w `tests/squadRole.test.mjs` (17), `docs/negocjacje.md` rozdz. 18 poprawiony.
Decyzje i pułapki:
- Po poprawce ego zawyżone role w Widzewie wzmocnionym (ziarno 5) 6,7-7,1 % zamiast 5,5-5,6 % (ego 15+ spoza kadry wchodzi samooceną na ławkę); pozostałe kluby 4,0-4,6 %.
- Bez zmian, czekają na właściciela: porównanie ofert z AI, morale -1, miejsca z formacji.

## Dec 5, 2026, profil Claude (wdrożenie, Opus), oczekiwana rola z kadry klubu gracza, etap 1 (v1.26.3 Beta)
Zrobione (commit w worktree, bez pusha):
- Decyzja właściciela (Dec 5, 2026): w rozmowach z klubem gracza (podpis, transfer, przedłużenie, wykup po wypożyczeniu i pierwokup, bramka „czy chce rozmawiać”, porównanie ofert z ofertą klubu gracza, prekontrakty) oczekiwana rola liczona z prawdziwej kadry i pozycji: nowy `src/career/squadRole.js` (`SQUAD_ROLE` z liczbami [SZAC] i wyłącznikiem `on`, `squadRole`, `userRole`, `userRoleCtx`, `rolePenalty`).
- Podpięcie: `ui/negotiationView.js` `startNegotiation` (ctx.expectedRole i ctx.squadRole), `career/loans.js` (`exerciseOption`, `matchFirstRefusal`), `career/playerMind.js` `talkGate` (klub gracza), `career/offerFactors.js` (klocek roli czyta `o.roleExp`), `preContracts.js` i `proposals.js` (widoki ofert klubu gracza).
- Skutki w sesji z rolą z kadry (`d.sr`): kara 8 % za 1 stopień i 20 % za 2 stopnie (dawniej 7 % za stopień); o 2 stopnie zgoda tylko ego poniżej 14 albo wolny po 90 dniach (inaczej żąda roli), po podpisie morale -1; o 3 stopnie zerwanie rozmów (powód `role`, nowa kwestia `roleRefuse`), wyjątek wolny po 180 dniach albo 33+.
- Testy: `tests/squadRole.test.mjs` (przykłady właściciela, przedłużenie, uniwersalny, AI bez zmian, wyłącznik, bramka, kary i zgody). Dokumentacja: `docs/negocjacje.md` rozdz. 18, linia w `docs/funkcje.md`.
Decyzje i pułapki:
- Samoocena tylko w górę (`egoSelfDown: false`): wzór symetryczny dawał „ławka jako rotacja” 51-66 % w Widzewie (cel ponad 75 %). Ego 15+ razem z samooceną najwyżej +1 stopień od prawdziwego miejsca, spoza kadry nigdy.
- „Nastrój -1” wdrożony jako morale zawodnika -1 po podpisie roli o 2 stopnie niższej (nastrój rozmowy 0-100 i tak skacze o kilka punktów).
- Grupy i miejsca stałe (BR 1, ŚO 2, boczni 2, pomoc z BP 3, atak SN i NAP 3), bez formacji trenera. Przykład „napastnik 11 przy 13 i 12 = rotacja” działa, gdy w ataku jest trzeci lepszy (skrzydłowy); przy samych 13 i 12 napastnik 11 jest w pierwszej 11.
- Pomiar (scratchpad `rola/v2.mjs`, ziarna 5 i 7, wyniki w `negocjacje.md` 18.4): zawyżone role z 4-70 % do 2,3-5,6 % (Widzew wzmocniony, ziarno 5: 5,5-5,6 %, ponad cel 5 %), pierwsza 11 jako podstawowy/kluczowy 97-100 %, ławka jako rotacja 71-91 %, poza składem rezerwowy 90-99,6 %, pensja na OVR ±0,6 %.
- Kluby AI bez zmian: `tests/bitGolden.test.mjs` przechodzi przy `SQUAD_ROLE.on` true i false.
Zostało / dalej:
- Etap 2 do decyzji właściciela: rozliczanie obietnic przy nowych rolach, rola z kadry u klubów AI (pomiar wielu sezonów), kontuzje, reputacja gwiazdy, agent rekin.
- Wersja do decyzji właściciela (bez wpisu w changelog.js).

## Dec 5, 2026, profil główny, rok bez powrotu po każdym odejściu (v1.26.3 Beta)
- Decyzja właściciela: wakat dawnego klubu gracza zostaje widoczny w Rynku pracy, ale po każdym odejściu w trakcie umowy
  (odstępne, oferta, rozwiązanie umowy) gracz nie może tam wrócić przez rok (`switchClub`, `job.refused`, `JOB.ownClubCooldown`).
  Wcześniej po odstępnym blokady nie było. Test `tests/poach.test.mjs` poprawiony.

## Dec 5, 2026, profil Claude (wdrożenie), wakat latem i po odejściu trenera do innego klubu (v1.26.3 Beta)
Zrobione (commit w worktree, bez pusha):
- Decyzja właściciela: zmiana trenera po sezonie (przegląd 2 czerwca, nowy właściciel 1 lipca) i odejście gracza do innego klubu (odstępne, rozwiązanie umowy, oferta) dają w klubie AI trenera tymczasowego na dni z `MARKET.caretaker`, wakat w Rynku pracy z datą „Klub zdecyduje do”, aplikacje gracza (z klubem i bez); po terminie klub wybiera trenera. Klub, któremu podebrano trenera, czeka też latem (przegląd po sezonie go nie obsadza od razu).
- Latem termin najpóźniej 5 dni przed 1. meczem ligowym nowego sezonu (bez terminarza: 17 lipca), nie bliżej niż 3 dni (`summerCap`). Stałe i wyłącznik: `MARKET.vacancy` w `src/career/coachMarket.js` (off = jak dawniej).
- Wiadomości: karuzela po sezonie podaje trenera tymczasowego i termin; nowy trener osobną wiadomością. Karta klubu: „klub zdecyduje do ...”. Dokumentacja: `kariera-trenera.md` rozdz. 14, `trenerzy-i-wlasciciele.md` 4.4 i 4.6, linia w `funkcje.md`.
- Testy: nowy `tests/vacancyHold.test.mjs` (lato, termin przed 1. kolejką, podebrany trener, odejście gracza, oferta dla trenera bez klubu, wyłącznik); poprawione oczekiwania w `coachMarket.test.mjs` i `poach.test.mjs` (dawny klub gracza ma wakat zamiast od razu trenera).
- `tests/bitGolden.test.mjs`: skróty od 2027-07 przeliczone (zmiana po sezonie z wakatem); przy `MARKET.vacancy.on = false` wychodzą dawne skróty (sprawdzone).
Decyzje i pułapki:
- Wpisy wakatów po sezonie w `game.coachLog` mają `summer: true`: rynek dyrektorów liczy jak dawniej tylko zwolnienia w trakcie sezonu, limit 80 wpisów ich nie liczy (`trimCoachLog` w `coaches.js`). Bez tego dłuższy albo krótszy dziennik zmieniał grę już w trakcie sezonu.
- Pomiar autopilotem (Widzew, ziarno 4): 20 wakatów latem, 3-20 dni (średnio 12), ostatni wybór 10 lipca, każdy klub ma stałego trenera przed 1. kolejką; latem 3 podebrania za odstępne (dawniej 0). Korona, ziarno 11: 16 wakatów, 6-18 dni.
- Baraże w czerwcu prowadzi trener tymczasowy, jeśli klub zmienił trenera po sezonie. Gracz po przejściu za odstępne widzi wakat w dawnym klubie (bez blokady powrotu, decyzja Dec 4, 2026).
Zostało / dalej:
- Wersja do decyzji właściciela.

## Dec 5, 2026, profil Claude (grafik i wdrożenie), przycisk Raport asystenta i kompaktowy panel Akcent indywidualny (v1.26.3 Beta)
Zrobione (commit w worktree, bez pusha):
- Przycisk „Raport asystenta” (Trening, Zawodnicy, karta zawodnika): ikona notatnika (nowa ikona `raport` w `ICONS`, `ui/dom.js`), tekst bez zawijania, wysokość 44 px, zarys i lekki odcień akcentu (cichszy od wypełnionego „Pełny trening”), na telefonie pełna szerokość pod nazwiskiem, na PC obok. Otwarte okno: `aria-expanded="true"` i mocniejsze tło z paskiem u dołu (stan z `ui.trRep`). Bez asystenta: `aria-disabled`, ramka przerywana, ikona kłódki, powód pod spodem. Fokus: obrys 3 px.
- Panel „Akcent indywidualny” (tylko układ, treści bez skracania): kółka 24 px z cyfrą 13 px, ciaśniejsze odstępy, nagłówki grup 14 px, sekcje grup obok siebie, gdy kolumna ma co najmniej 560 px (container query na `.tr-pcol`), 3 kolumny atrybutów przy 400-559 px; na PC (pointer fine, od 900 px) kafle 32 px, na telefonie 44 px. Panel ma 1060 px zamiast 835 px wysokości (zawodnik z pola, PC).
- Akcent indywidualny i Nowa pozycja stoją na osobnej karcie (`.tr-pcard`: odcień, ramka i pasek u góry jak karty Treningu, kolor info), odciętej od lewej części.
- Testy: `tests/trainingPlayerPanel.test.mjs` (nowy znacznik przycisku, aria-expanded, karta).
Decyzje i pułapki:
- Tekst przycisku w kolorze tekstu, nie akcentu: w ciemnym motywie akcent (#2E8A4E) ma za mały kontrast na tle karty.
- Zrzuty: `scratchpad/raport-przycisk/` (przycisk: z-asystenta, bez-asystenta, okno-otwarte, fokus; panel: akcent-przed i akcent-po).
Zostało / dalej:
- Wersja do decyzji właściciela.

## Dec 5, 2026, profil główny, Skład i taktyka: układ przełącznika i bez plakietek rezerw (v1.26.3 Beta)
- Decyzje właściciela: przełącznik Stan, Sezon, Forma stoi tuż nad panelem Pierwszy skład (`.tac .tp-head { align-self: end }`,
  reszta układu bez zmian); bez legendy nad listami; żółte plakietki rezerw („23+: 5/5 meczów”) nie są pokazywane w listach
  składu w żadnym trybie (informacja zostaje w zakładce Rezerwy). Nazwiska jako „L. Wouters”.

## Dec 4, 2026, profil Claude (grafik i wdrożenie), skrócone nazwiska i nagłówki pełnymi słowami na listach składu (v1.26.3 Beta)
Zrobione (commit w worktree po b5d6a68, bez pusha):
- Decyzja właściciela: na listach Pierwszy skład, Ławka i Poza kadrą (wszystkie tryby) nazwisko to „R. Mertens” (`shortPlayerName` w `ui/tacticsView.js`: pola `first` i `last`, bez nich z `p.name`; jeden człon i nazwiska złożone bez zmian). Pełne imię i nazwisko w `title` oraz w ukrytym tekście `.sr` dla czytników ekranu. Boisko i inne widoki bez zmian.
- PC (od 1100 px): nagłówki kolumn pełnymi słowami: Mecze, Gole, Asysty, Śr. oraz Forma, Śr., OVR; telefon zostaje przy skrótach M, G, A, Śr (spany `.tp-hw` i `.tp-hs`). Kolumny na PC nieco szersze (30 i 36 px).
- Tryb Stan na PC ma nagłówki Świeżość, Morale, OVR nad listą (strzałka morale ma stałą kolumnę); na telefonie legenda jak dotąd.
- Testy: `tests/tacticsView.test.mjs` (skrócone nazwiska, nagłówek Stan).
Decyzje i pułapki:
- „Śr. ocena” się nie mieści w kolumnie średniej na Ławce, więc nagłówek to „Śr.” z pełną nazwą w `title`.
- Na telefonie kolumna OVR nadal ukryta w Sezonie i Formie.
Zostało / dalej:
- Wersja i changelog do decyzji właściciela.

## Dec 4, 2026, profil Claude (grafik i wdrożenie), Sezon i Forma w jednej linii z nazwiskiem (v1.26.3 Beta)
Zrobione (commit w worktree po a2ed60f, bez pusha):
- Uwaga właściciela: dane w drugiej linii były nieczytelne. Teraz w Sezonie i Formie wartości stoją w tej samej linii za nazwiskiem, w kolumnach o stałej szerokości (zmienne `--cw`, `--cw-avg`, `--spk-w`, `--ovr-w` w `app.css`), wyrównanych między wierszami; wiersz ma wysokość jak w Stanie.
- Nad każdą z trzech list nagłówek kolumn (`colHead`: M, G, A, Śr albo Forma, Śr, plus OVR, pełne nazwy w `title`); w komórkach same wartości (podpisy m, g, a, śr usunięte). Nazwisko skraca się wielokropkiem, pełne w `title`.
- Notka pozycji („ŚP, 85% na tej pozycji”) jest ukryta w Sezonie i Formie; powód niedostępności (kontuzja, zawieszenie) zostaje.
- Telefon: węższe kolumny i nazwisko 14 px, kolumna OVR ukryta w Sezonie i Formie (inaczej listy Ławka i Poza kadrą zostawiały nazwisku około 30 px).
Decyzje i pułapki:
- Nagłówki w Stanie nie dodane: komórka świeżości i morale jest za wąska na telefonie, legenda zostaje.
- Nagłówki to skróty (M, G, A, Śr) także na PC, bo ławka obok składu jest za wąska na pełne słowa.
## Dec 4, 2026, profil Claude (agent wdrożeniowy), Trening, Zawodnicy: akcent w grupach i Raport asystenta w oknie (v1.26.3 Beta)
Zrobione (commit w worktree, bez pusha):
- Projekt grafika wdrożony z rekomendacjami A: atrybuty akcentu w sekcjach grup z kółkami wartości (progi 10 i 15, tokeny `--val-*`, zielone w ciemnym motywie #247A43), przycisk „Raport asystenta” obok nazwiska, okno raportu (PC niemodalne i przesuwane, telefon arkusz modalny), bez asystenta przycisk nieaktywny z „Brak asystenta w sztabie”.
- Pliki: `ui/trainingView.js`, `ui/assistantReportView.js` (`reportWindowHtml`, `back: null`), `app.js` (`openTrRep`, `closeTrRep`, `mountTrRep`), style `training.css`, `assistant.css`, `tokens.css`. Test `tests/trainingPlayerPanel.test.mjs`.
Decyzje i pułapki:
- Akcja otwarcia to `tr-prep` (zamknięcie `tr-prepx`), bo `tr-arep` już oznacza wybór częstotliwości raportu o drużynie w Sztabie.
- Okno ma slot 2 (`cardPos(2)`), osobny od kart w Kadrze i Transferach; zamykają je zmiana zakładki Trening lub zawodnika i Esc.
- Bez podnoszenia wersji i bez wpisu w changelog.js.
Zostało / dalej:
- Wersja i changelog do decyzji właściciela.

## Dec 4, 2026, profil Claude (grafik i wdrożenie), Skład i taktyka: przełącznik kolumn list (v1.26.3 Beta)
Zrobione (commit w worktree, bez pusha):
- Pod legendą listy składu jest przełącznik „Kolumny list” (Stan, Sezon, Forma), jeden wybór dla Pierwszego składu, Ławki i Poza kadrą meczową. Stan: jak dotąd. Sezon: M, G, A, Śr z oficjalnych rozgrywek sezonu bez sparingów (`seasonLine`: suma grup `p.st` bez `T`, stare zapisy z `p.season`). Forma: mały wykres ocen (`formList` = `formHistory` bez comp `friendly`) i średnia; bez meczów tekst „brak meczów”.
- Wybór w `tUi.cols` (`src/app.js`), zapis w `localStorage` `lp27.tac.cols` (try/catch), akcja `tcols` w `dispatchAct`; `renderTactics(..., cols)`; `data-cols` na `.tac`.
- Układ: w Sezonie i Formie dane stoją w drugiej linii pod nazwiskiem z własnymi podpisami (m, g, a, śr), kolumna OVR zostaje. Wąskie listy PC (ławka obok składu) i telefon nie mieściłyby kolumn w jednej linii, więc podpisy w komórkach i legenda zastąpiły nagłówki kolumn. Struktura wiersza (uchwyt, przycisk wiersza, i, x) bez zmian, więc przeciąganie, menu, dwuklik i strzałki działają jak dotąd.
- Testy: 4 nowe w `tests/tacticsView.test.mjs` (tryby, sparingi poza Sezonem i Formą, brak meczów, zawodnik bez kontraktu i stary zapis). Okno Zmiany i taktyka w meczu bez zmian.
Decyzje i pułapki:
- Sezon liczy L, P, E, D (druga drużyna), R (reprezentacja); wyklucza tylko T (sparingi).
- Zmiana tylko wizualna, bez podnoszenia wersji i bez wpisu w changelog.js.
Zostało / dalej:
- Wersja i changelog do decyzji właściciela.

## Dec 4, 2026, profil Claude (agent wdrożeniowy), poprawki po paczce 1: decyzja B dla 33+, osłona trenera bez atrybutów (v1.26.3 Beta)
Zrobione (commit w worktree po 86fd6d6, bez pusha):
- Decyzja właściciela B: zawodnik 33+ dostaje przedłużenie tylko w ostatnich 12 miesiącach umowy (`OLD_RENEW`, `oldRenewBlock` w `career/negotiation.js`, sprawdzenie w `openNegotiation`, więc także kluby AI); karta kontraktu i menu zawodnika pokazują powód zarządu.
- Przy przedłużeniu zawodnik ocenia okres przedłużenia: `idealYears` = idealna długość umowy minus reszta obecnej. Dwa testy w `tests/negotiation.test.mjs` składają teraz ofertę z idealnym okresem.
- Okno przedłużenia: ostrzeżenie, gdy granica 5 lat nie pozwala przesunąć końca umowy; przedłużenie nigdy nie skraca umowy.
- W toku, „odchodzą od 1 lipca”: bez zawodników wypożyczonych do klubu gracza (`preOutList` w `ui/transferDealsView.js`).
- Osłona zapisu: `coachOf` uzupełnia trenera bez `a` (atrybuty, imię, wiek, styl z generatora); to był błąd „reading 'SKL'” na starych zapisach.
- Testy: `tests/renewExtension.test.mjs` (3 nowe), `tests/preContractLoan.test.mjs` (lista odchodzących), `tests/coachProfileGuard.test.mjs`. Złote skróty `tests/bitGolden.test.mjs` przeliczone (kluby AI przedłużają inaczej od 1 lipca).
Zostało / dalej:
- Wersja do decyzji właściciela.

## Dec 4, 2026, profil Claude (agent wdrożeniowy), paczka 1 błędów z „POPRAWKI december.txt” (v1.26.3 Beta)
Zrobione (commity 678904a..bdc196a i ten wpis w worktree, bez pusha):
- Trener bez klubu: karty klubów (także byłego) i profile zawodników otwierają się jako podgląd zamiast przekierowania na zamkniętą Kadrę i rynek pracy (akcje `club`, `extplayer` przez `userClubId`). Menu zawodnika bez klubu (`joblessItems`): profil, lista życzeń, stary raport; oferta, wypożyczenie, rozmowy i obserwacja wyłączone z powodem. Test `tests/joblessPreview.test.mjs`.
- Brak asystenta w sztabie: `hasAssistant` i `NO_ASSISTANT` w `career/staffMarket.js`. Nieaktywne z wyjaśnieniem: raport o zawodniku, raport o drużynie na prośbę, częstotliwość raportu, „Poproś asystenta” w Rozmowach, „Wyślij asystenta” na konferencji (przed salą i na sali), „Propozycja asystenta” przy karnych. Nie przychodzą: raport miesięczny o drużynie, okresowy raport asystenta; znika analiza rywala w studiu, zalecana przemowa, podpowiedzi tematów. Pominięta konferencja ma nagłówek bez asystenta. Opis `docs/sztab.md` rozdz. 8, test `tests/noAssistant.test.mjs`.
- Znacznik pozycji w Składzie i taktyce: pierwszy skład pokazuje pozycję i stronę miejsca (`slotText`, np. „ŚO L”), jak ławka; to samo w oknie meczu Zmiany i taktyka. Właściciel wskazał `playerTags.js`, ale błąd był w `ui/tacticsView.js` (plakietka uchwytu). Opis `docs/tagi-zawodnika.md`.
- Przedłużenie kontraktu: wybór to okres przedłużenia (`buildContract(..., { extendFrom })`, „Przedłużenie umowy: o 1 rok”, nowa data końca pod wyborem), limit zarządu z wieku to najdłuższe przedłużenie, sprawa kierownika „Przedłuż kontrakt” znika po przedłużeniu i po odmowie (`weeklyTodo`). Te same zasady dla AI. `docs/negocjacje.md` rozdz. 17, test `tests/renewExtension.test.mjs`.
- Umowa od 1 lipca przetrwa wypożyczenie (`completeTransfer` nie kasuje `preContract` przy wypożyczeniu); wypożyczenie takiego zawodnika tylko do końca sezonu, bez wykupu i pierwokupu (`loanBlockers`), 1 lipca przejście do klubu z umową; bez wcześniejszego transferu w trakcie wypożyczenia. `docs/wypozyczenia.md` rozdz. 4, test `tests/preContractLoan.test.mjs`.
- Punkt 6: (a) namysł zawodnika po przyjętej ofercie za zawodnika gracza działał (3-5 dni, ostatni dzień okna od razu), dodany test; (b) propozycje prekontraktów AI były hurtem 1. dnia miesiąca (1 stycznia 115 propozycji, 4 stycznia 29 podpisów), teraz każdy klub ma swój dzień miesiąca (`PRE.spreadDays`), zawodnik rozpatruje ofertę po `PRE.think` = 5 dniach: 1-3 stycznia 15 propozycji, podpisy w kolejne poniedziałki. `docs/transfery.md` rozdz. 2, test `tests/aiContractSpread.test.mjs`.
- Poprawki w ostatnim commicie: nieaktywna opcja „Wyślij asystenta” w oknie konferencji z ciągłą lewą krawędzią (`matchday.css`); `tests/strzalkiView.test.mjs` oczekuje etykiety żetonu z miejscem i stroną („BO L: ...”); `preOpensOn` z pamięcią wyników (codzienne `aiPreProposals`: ok. 5,6 ms na dzień styczeń-maj; `npm run perf`: system transfers +5 %, w granicach szumu).
Decyzje i pułapki:
- Złote skróty `tests/bitGolden.test.mjs` przeliczone trzy razy (przedłużenie liczone od końca umowy u AI, prekontrakt po wypożyczeniu, rozłożenie propozycji); opis w komentarzu testu. Test `transferDeals` „propozycje klubów AI w styczniu” liczy teraz 10 pierwszych dni stycznia.
- Stare zapisy z `scratchpad/kariera-wdrozenie` (v-ok, v-bez) wywalają widok przy dniu meczu („reading 'SKL'”, trener bez atrybutów): problem starego zapisu, nie tej paczki; do zrzutów meczu nowa kariera z przeglądarki.
- `aiPreProposals` działa teraz codziennie w styczniu-maju (wcześniej raz w miesiącu); dni 29-31 bez propozycji.
- `npm test`: 1271 testów, porażki tylko znane (złoty skrót „Pełny silnik: 210 meczów”, testy czasu „poniżej 10 ms na mecz” i „Pełny sezon z pucharami poniżej 15 s”; ten ostatni na tej maszynie nie przechodzi także na main: 15,5-15,9 s).
Zostało / dalej:
- Wersja do decyzji właściciela, changelog bez wpisu. Paczki 2 i 3 z „POPRAWKI december.txt” czekają.

## Dec 4, 2026, profil Claude (agent wdrożeniowy), poprawki po QA przesunięć między budżetami (v1.26.3 Beta)
Zrobione (commit w worktree, bez pusha, hash w raporcie agenta):
- Decyzja właściciela: przesunięcie płace -> transfery bez dodatkowego limitu dla gracza (tylko wolne miejsce w płacach i saldo); zapisane w `docs/finanse.md`.
- Zgłoszony wykup z opcji po wypożyczeniu (gracz i AI, `buyoutReserve` w `career/budgetShift.js`): odstępne w `pendingFees` (więc we wszystkich ścieżkach: oferty klub-klub, kontroferty, zagranica, umowy od 1 lipca, zgoda zawodnika, rejestracja), różnica pensji w `pendingWages`.
- Ocena prośby do zarządu i prośby o zmianę dyrektora liczy przesunięcia do płac z tego sezonu jako wydany budżet (`committedMoney` w `career/boardRequests.js`).
- Klub AI przesuwa dopiero przy zgodzie zawodnika (`aiShiftOnAccept` w `career/proposals.js`), a nie przy składaniu propozycji. Kariera skryptem: 13 przesunięć w 12 klubach, 13,4 mln zł, płatnych zakupów AI tyle samo co bez przesunięć (69).
- Testy: 4 nowe w `tests/budgetShift.test.mjs` (wykup a wolne płace, wykup a oferta klub-klub, prośba po przesunięciu, AI przy zgodzie). Złote skróty `tests/bitGolden.test.mjs` przeliczone ponownie (zmiana AI); przy `SHIFT.on = false` wychodzą skróty z main (sprawdzone). Skróty krótkiego sezonu bez zmian.
Zostało / dalej:
- Wersja do decyzji właściciela.

## Dec 4, 2026, profil Claude (agent wdrożeniowy), przesunięcia między budżetami bez prośby do zarządu (v1.26.3 Beta)
Zrobione (decyzja właściciela, opcja A; commit w worktree, bez pusha, hash w raporcie agenta):
- Klub, Finanse: panel „Przesunięcia między budżetami” pod kafelkami liczb. Suwak w obie strony (krok 10 400 zł = 100 zł tygodniowo), gotowe kwoty 25, 50 % i „najwięcej” w każdą stronę, podgląd (wolny budżet transferowy po, budżet płac po, płace do przychodów teraz i po), komunikat na granicy, „Przesuń”, „Ostatnie przesunięcia”. Suwak i gotowe kwoty odświeżają podgląd bez przerysowania widoku (listenery input i change w `app.js`, akcja `bs-preset`), zatwierdzenie `bs-apply`.
- Granice: płace przy pełnym budżecie płac najwyżej 80 % przychodów, do płac tylko wolny budżet transferowy, do transferów tylko wolne miejsce w budżecie płac; przelicznik 1 mln / 104 jak w dawnej prośbie, tam i z powrotem bez zysku.
- Kafel „Przesunięcie do budżetu płac” zniknął z okna próśb; stare wpisy w historii działają; `br-ask` z typem shift odsyła do Finansów.
- Rezerwacje (dodatkowy wymóg właściciela): odstępne z transakcji, propozycji i ofert w toku (`pendingFees`) i zgłoszone wykupy z opcji oraz pensje z transakcji i propozycji w toku (`pendingWages`) nie dają się przesunąć. Te same wolne kwoty w limitach rozmów (liczone na nowo przy każdej ofercie: `refreshMoneyLimits` w `ui/negotiationView.js`), poprawce propozycji, wypożyczeniu, wykupach, kafelkach budżetu w Transferach, Finansach i na Pulpicie.
- Kluby AI (`aiBuy`): gdy pensja wybranego zawodnika nie mieści się w wolnym budżecie płac, przesuwają brakującą kwotę (najwyżej 40 % pieniędzy po odstępnym, granica 80 %, raz na 30 dni). Kariera skryptem (Legia, ziarno 4, sezon): 22 przesunięcia w 17 klubach, 12,8 mln zł, płatnych zakupów AI 81 zamiast 69, salda i wskaźniki płac bez wybryków.
- Wszystkie liczby w `SHIFT` (`src/career/budgetShift.js`), wyłącznik `SHIFT.on`; przy false gra liczy jak przed zmianą (sprawdzone na złotych skrótach).
Decyzje i pułapki:
- Złote skróty przeliczone, bo zmienia się rynek AI: `tests/bitGolden.test.mjs` (Weszło), krótki sezon w `tests/enginePipeline.golden.json`, `enginePipeline.step1.golden.json`, `enginePipeline.step2.golden.json` (tylko pole season; mecze bez zmian). Przy `SHIFT.on = false` wychodzą stare skróty.
- Skrót krótkiego sezonu zależy od tego, co wcześniej liczono w tym samym procesie: nowy skrót licz testem (`node --test --test-name-pattern=...`), nie własnym skryptem z kilkoma przebiegami.
- `tests/matchday.test.mjs` (studio, miejsce przed meczem): test liczył tabelę z meczami tego dnia rozegranymi już w tle o późniejszej godzinie; gra słusznie używa `asOfKickoff`. Inne wyniki AI ujawniły ten błąd testu, test liczy teraz jak gra.
- Przedłużeń AI budżet płac nie ogranicza (tylko weto), więc tam przesunięcia nie ma.
- Przesunięcie nie zmienia salda, więc nie ma wpisu w księdze przychodów i kosztów (jak w dawnej prośbie); ślad w `c.shifts`.
Zostało / dalej:
- Kierunek płace -> transfery przy dużym wolnym budżecie płac daje duże kwoty (Widzew w październiku: do 44 mln zł, ograniczone saldem). Właściciel zdecydował: bez dodatkowego limitu (wpis wyżej).

## Dec 4, 2026, profil główny, wersja v1.26.3 Beta (decyzja właściciela)
Zrobione:
- Wersja v1.26.3 Beta (numer nadany przez właściciela, bez v1.26.2). Zawiera: widok Trener, aplikowanie z klubem i odstępne
  za trenera, paczkę Wygląd (poczta, prośba do zarządu w oknie, negocjacje w oknie, strzałki w meczu jak w Składzie,
  naprawa szerokości boiska na telefonie). Bez wpisu w `src/config/changelog.js` (okno Co nowego się nie pokaże).
Zostało / dalej:
- `POPRAWKI december.txt`: paczka 1 (błędy) i paczka 3 (logika i balans).

## Dec 4, 2026, profil Claude (agent wdrożeniowy), poprawki po QA paczki Wygląd (v1.26.1 Beta)
Zrobione:
- Mecz: przeciąganie zmian (`[data-sdrag]`) ignoruje prawy przycisk myszy, więc rysowanie strzałki nie zamienia pozycji zawodników. Podpowiedź pod boiskiem mówi, że prawy klik na zawodniku ze strzałką ją usuwa.
- Negocjacje: gdy rozmowa trwa (okno schowane), „Przedłuż” dla tego samego zawodnika otwiera istniejące okno, dla innego pokazuje „Najpierw zakończ rozmowę z X” (pasek „Wznów rozmowę” nad listą). Schowanie okna przełącza na Transfery (tam jest pasek) i oddaje fokus na „Wznów rozmowę”.
- Prośba do zarządu: pole własnej kwoty odświeża tylko podgląd skutków i zaznaczenie gotowych kwot (bez przerysowania okna), więc „Złóż prośbę” działa jednym kliknięciem.
Sprawdzone w przeglądarce (PC 1600 px): jedno kliknięcie składa prośbę z własną kwotą, ponowne „Przedłuż” po Esc nie zeruje rozmowy, prawe przeciągnięcie w meczu nie zamienia zawodników.

## Dec 4, 2026, profil Claude (agent wdrożeniowy), paczka Wygląd: poczta, prośby do zarządu, strzałki w meczu, negocjacje w oknie (v1.26.1 Beta)
Zrobione (projekt grafika zatwierdzony przez właściciela, wariant A; commity w worktree, bez pusha; hashe w raporcie agenta):
- Poczta: przeczytane i nieprzeczytane wyraźnie różne (jasna karta, zielona kropka, pasek kategorii, pogrubiony temat vs przygaszone), licznik, przełącznik „Wszystkie / Nieprzeczytane”, „Porządkuj” (`details`, Esc zamyka). Nowe tokeny pomocnicze w `tokens.css` (`--mail-*`, `--tile-*`, `--ok-*`, `--wait-*`, `--badge-bg`), plakietka w ciemnym motywie #1F6B3C. „Oznacz jako nieprzeczytaną”: nie teraz.
- Prośby do zarządu: panel z „Złóż prośbę” na stronie, okno w trzech krokach (kafle rodzajów z powodem i datą, kwoty z podglądem skutków, wynik). Zmiana dyrektora zamyka okno i otwiera rozmowę z prezesem. Logika próśb bez zmian. Krok 3 pokazuje prawdziwy wynik (zarząd odpowiada od razu), a nie „rozpatruje”: odpowiedź jest już policzona przez `askBoard`.
- Strzałki w oknie meczu: jeden wspólny kod ze Składem (`mountArrowDraw` z opcjami, `arrowMenuItems`), menu „Ruch w ataku”, bez trybu i kompasu. Osobny commit usuwa martwy kod kompasu i `state.tArrows` ze Składu.
- Błąd szerokości boiska w meczu na telefonie: przyczyna to `grid-template-columns: 1fr` (minimum auto) i nowrap-owe żetony zmian w stopce (`.mm-pend`), poprawka `minmax(0, 1fr)`. Przypuszczalna łatka z projektu (`contain`, `min-width` na boisku) nie działała.
- Negocjacje w jednym oknie (`dialog#ngDlg`): PC dwie kolumny, telefon zakładki, stopka z ofertą, potwierdzenie zakończenia tylko po złożonej ofercie, Esc i krzyżyk chowają okno, pasek „Wznów rozmowę” w Transferach. Logika negocjacji bez zmian.
Decyzje i odstępstwa od projektu:
- Pasek rundy bez „z 9”: liczba rund to ukryta część cierpliwości zawodnika (mechanika), więc pokazujemy „Runda N” i kreski za nami.
- Wersja gry bez zmian (v1.26.1 Beta), `changelog.js` nietknięty.
Pułapki:
- `render()` w `app.js` przepisuje cały `#app`, więc otwarte dialogi znikają: `renderHub` odtwarza okno rozmowy (`showNegDlg`), okno próśb odtwarzamy ręcznie po zapisie.
- Esc w oknach `#ngDlg` i `#brDlg` trzeba wyłączyć w globalnej obsłudze Esc (inaczej wraca menu startowe).
- Esc w formularzu próśb obsługuje `keydown` (samo `cancel` z `preventDefault` nie działa w Chrome bez gestu użytkownika).
Zostało / dalej:
- Pełny `npm test` i zrzuty (PC 1600 px, telefon 390 px, jasny i ciemny) w raporcie agenta.

## Dec 4, 2026, profil główny, scalenie widoku Trener i odstępnego za trenera (v1.26.1 Beta)
Zrobione:
- Scalone z main: widok Trener (e8c409b, 6ae7fcc), aplikowanie z klubem i odstępne (4822f3d, 0e1be19), wzorzec
  `tests/bitGolden.test.mjs` przeliczony po zmianie tekstów poczty.
Decyzje właściciela (Dec 4, 2026):
- Trener gracza nie ma prywatnych pieniędzy; droga b) to tylko reputacja i roczna blokada powrotu.
- Zasada 6 miesięcy (`canResign`) nie dotyczy drogi b): odejście do innego klubu możliwe w każdej chwili (opcja A).
- Wersja bez zmian (v1.26.1 Beta).
Pułapki:
- `npm test` na main: znane porażki to złoty skrót „Pełny silnik: 210 meczów” i testy czasu (<10 ms na mecz, sezon <15 s)
  pod obciążeniem; osobno przechodzą (poza złotym skrótem, który nie przechodzi od scalenia kroku 3a).
Zostało / dalej:
- Plik uwag właściciela `POPRAWKI december.txt`: paczka 1 (błędy), paczka 2 (wygląd), paczka 3 (logika) czekają.

## Dec 4, 2026, profil Claude (agent wdrożeniowy), odstępne: poprawki po kontroli QA (v1.26.1 Beta)
Zrobione:
- Wycofanie aplikacji, gdy czeka oferta z odstępnym, działa jak droga „zostaję” (zaufanie -3, decyzja w Poczcie zamknięta, kara tylko raz). W widoku Trener przy takiej ofercie zamiast „Wycofaj” jest „Decyzja w Poczcie” (otwiera wiadomość).
- Kara za samodzielne rozwiązanie umowy liczona w dniu oferty (`a.inSeason`, `refs.inSeason`): oferta z 29 czerwca obiecuje brak kary i decyzja 2 lipca (po przełomie sezonu) też jest bez kary.
- 2 nowe testy w `tests/poach.test.mjs` (razem 12).
Decyzje i pułapki:
- Zasady 6 miesięcy z `canResign` nie stosujemy do drogi „sam rozwiązuję umowę”: pytanie do właściciela.
Zostało / dalej:
- Commit lokalny, bez pusha, wersji nie podniesiono.

## Dec 4, 2026, profil Claude (agent wdrożeniowy), odstępne: aplikacja z klubem i podbieranie trenerów (v1.26.1 Beta)
Zrobione:
- Decyzje właściciela Dec 4, 2026 w `docs/kariera-trenera.md` rozdz. 13. Wszystkie liczby [SZAC] i wyłącznik w `JOB.poach` (`src/career/jobMarket.js`).
- Gracz z klubem aplikuje o wakat: zaufanie zarządu -2/-3/-4 (klub z wyższej, tej samej, niższej ligi), raz na aplikację, wiadomość od zarządu.
- Oferta dla trenera z umową: decyzja `poachOffer` w Poczcie (obsługa w `careerSystem.js`): odstępne płaci nowy klub (3-6 pensji trenera zależnie od umowy umownej, wpis `coachFee` w finansach obu klubów; klub bez pieniędzy, saldo poniżej 2 x odstępne, wycofuje ofertę),
  sam rozwiązujesz umowę (reputacja jak rezygnacja, rok bez powrotu, bez kary finansowej: trener nie ma prywatnych pieniędzy, decyzja właściciela), zostajesz (zaufanie -3; to samo, gdy oferta wygaśnie).
- `switchClub(game, id, date, { leaveWhy, inSeason })`: przy włączonym `JOB.poach` zamyka decyzje dawnego klubu i rozgrywa przez AI jego dzisiejszy nierozegrany mecz.
- Zwolnienie z aplikacjami w toku: aplikacje zostają, oferta z odstępnym staje się zwykłą ofertą pracy.
- Kluby AI: dawne podebranie trenera z niższej ligi tylko za odstępne, gdy klub stać, trener ma 180 dni stażu i jego klub nie gra dziś ani w 2 najbliższe dni (`aiPoachOk`, `aiPoachPay`).
- Widok Trener, Rynek pracy z klubem: „Aplikuj”, ramka ze skutkami, koszt zaufania przy wakacie, status oferty z odstępnym. Nowa kategoria finansów „Odstępne za trenera”.
- Testy `tests/poach.test.mjs` (10). Złoty skrót Weszło bez zmian przy włączonym i wyłączonym `JOB.poach`.
Decyzje i pułapki:
- Gra nie zapisuje umów trenerów: długość liczy `contractMonthsLeft` (do 30 czerwca sezonu po sezonie zatrudnienia, potem co rok).
- `finance.clubs[id].log` trzyma tylko 40 wpisów, a księga zeruje się z sezonem: do pomiarów odstępnego czytaj `ledger` w trakcie sezonu.
- Oferty niezamówione (agent) nadal bez odstępnego.
Zostało / dalej:
- Commit lokalny, bez pusha, wersji nie podniesiono, changelog bez wpisu.

## Dec 4, 2026, profil Claude (agent wdrożeniowy), poprawki po kontroli widoku Trener (v1.26.1 Beta)
Zrobione:
- Teksty poczty (wakaty, bez pracy, nowa odznaka) odsyłają do widoku Trener (karta Rynek pracy albo Kariera), nie do zakładki Klub.
- Zamknięte zakładki bez klubu: kolor `--text-muted` zamiast `opacity` (kontrast 4,6:1 jasny, 6,5:1 ciemny).
- Liczniki: odmiana przez `plural` z `career/postMatchReport.js` (1 wolna posada, 2 wolne posady, 5 wolnych posad, 12 wolnych posad; zawodnicy tak samo).
- `leaveFacts`: gdy rezygnacja niedostępna, „przez rok od odejścia” zamiast daty od dziś.
- Okno rezygnacji: „Zostaję w klubie” pierwszy w DOM, bez `column-reverse` (fokus zgodny z kolejnością na ekranie; na PC bezpieczny po lewej, czerwony po prawej).
- Usunięte martwe wpisy `k-resign-*` w `careerFocus`, poprawione stare komentarze i opis w `docs/kariera-trenera.md`.
Zostało / dalej:
- Commit lokalny, bez pusha, wersji nie podniesiono.

## Dec 4, 2026, profil Claude (agent wdrożeniowy), widok Trener: Kariera i Rynek pracy, odejście z klubu (v1.26.1 Beta)
Zrobione:
- Nowy widok Trener (`src/ui/coachView.js`, `src/styles/trener.css`): karty Kariera, Rynek pracy, Lista życzeń. Kariera wyszła z Klub (4 podzakładki).
  Wejścia: karta trenera w bocznym menu PC (rozwijana, localStorage w try/catch), awatar i arkusz dolny na telefonie (`sysMenu.js`),
  przycisk „Rynek pracy trenera” z licznikiem w Transferach, komunikat Transferów bez klubu z przyciskami, kłódki przy zamkniętych zakładkach.
- Odejście z klubu: sekcja na dole Kariery i okno potwierdzenia (natywny `dialog`, fokus startowy „Zostaję w klubie”), data blokady z `JOB.ownClubCooldown`.
- `careerView.js`: `renderJobMarket`, `leaveHtml`, `leaveDialogHtml`; `renderCareer` bez rynku pracy; kropki środkowe zastąpione przecinkami.
- Odnośniki `klub/kariera` (Pulpit bez klubu, Poczta) przekierowują do Trener (akcja `tab`, `mailLinks.js`).
- Naprawa: Escape w menu gry (`#sysDlg`) i w oknie rezygnacji nie wraca już na ekran startowy (wyjątek w globalnym keydown).
Decyzje i pułapki:
- Klasy `.coach`, `.tcard`, `.tr`, `.btn--danger` są już zajęte (menu.css, taktyka, trening): karta trenera to `.trk*`, widok `.cv*`; `.btn--danger` nadpisane tylko w `.leavedlg`.
- Akcje mają prefiks `co-` (`tr-tab` to Trening). Z klubem przycisk wakatu jest nieaktywny („Aplikacja po odejściu z klubu”), bo `applyJob` działa tylko bez pracy; logiki nie ruszano.
- Przycisk w nagłówku telefonu to awatar; przycisk „trzy kreski” zostaje tylko jako zapas w `sysHeaderBtn()` bez argumentu.
Zostało / dalej:
- Wersji nie podniesiono, changelog bez wpisu (polecenie właściciela). Commit lokalny, bez pusha.

## Nov 30, 2026, asystent AI (Copilot SDK w VS Code), Etap 3, krok 0: fundamenty silnika akcji (v1.26.1 Beta)
Zrobione:
- Nowy moduł `src/engine/actions/`:
  - `config.js`: wyłącznik `ACTIONS.on` (domyślnie `false`), `ACTIONS_OFF` zamrożony (testy A/B), `setActions()` —
    dokładnie ten sam wzorzec co `ENGINE2`/`ENGINE2_OFF`/`setEngine2` w `engine/engine2.js` i `TACTIX` w `engine/tactix.js`.
    Stałe `ACT` (krok całkowania 0,2 s, prędkości sprint/trucht, długość ciągu akcji) zebrane z komentarzami do
    rozdziałów `silnik-akcje.md` — krok 0 ich jeszcze nie czyta w logice meczu, tylko w narzędziu pomiaru.
  - `pitch.js`: geometria boiska 105x68 m (rozdz. 2.1), sektory 6 pasów x 5 korytarzy = 30 pól (rozdz. 2.2,
    granice korytarzy 13,84/26/42/54,16/68 m), `slotToMeters()` (przeliczenie slotu formacji 0-100 na metry:
    `ax = głębia x 1,05`, `ay = szerokość x 0,68`), `ZONE_OF_BAND` (zgodność pasa ze strefami potoku DEF/MID/ATT),
    `THREAT_TABLE` (tabela zagrożenia startowa [SZAC], 30 liczb, do dopasowania pomiarem dopiero w kroku B).
- Haki w silniku istniejącej gry (`src/engine/match/core.js`, `src/match/matchday.js`), wszystkie za wyłącznikiem
  albo z domyślną wartością bez wpływu na zachowanie:
  - `ctx.actions` (domyślnie `false` w `createMatch`, w `kickOff` ustawione na `ACTIONS.on`).
  - `M.phases` w `createMatch` — ta sama referencja co globalna `PHASES` (nie kopia, więc `registerPhase()` nadal
    mutuje jedną wspólną tablicę); `runPhases()` czyta teraz `M.phases ?? PHASES` zamiast globalnej stałej wprost.
  - `shot()` dostaje opcjonalny szósty parametr `forcedAssist = null` (wymuszony asystent) — wszystkie dzisiejsze
    wywołania `shot()` w `core.js` kończą się najwyżej na piątym parametrze (`forced`), więc `forcedAssist` jest
    zawsze `null` i dobór asystenta działa jak dotąd (wagami pozycji).
- Narzędzie pomiaru `tools/akcje-kalibracja.mjs` (nie część `npm test`, czasy zależą od komputera): metryki dzisiejszego
  silnika (gole, strzały, xG, posiadanie — rozdz. 1.4/4.1) jako punkt odniesienia, porównanie `ACTIONS.on` true/false
  (dziś musi wyjść identyczne poza czasem — tak wyszło), i **projekcja budżetu kroków całkowania ruchu** (rozdz. 2.8,
  3.7): `ACT.step` x długość meczu x 22 zawodników — potwierdza rząd wielkości z dziennika Etapu 2 (ok. 600 tys.
  kroków-zawodnik na mecz). Realny pomiar kosztu ruchu dopiero w kroku B, gdy ruch 2D będzie istnieć.
- Test `tests/actions.off.test.mjs`: wyłącznik domyślnie `false`, `M.phases` to ta sama referencja co `PHASES`,
  `ctx.actions` domyślnie `false`, geometria sektorów na granicach pasów/korytarzy, sloty formacji zawsze w granicach
  boiska po przeliczeniu, stałe `ACT` spójne wewnętrznie.
- `npm run sw` (lista plików offline zawiera nowy moduł).
- **Realny QA przed scaleniem** (podagent code-review, rola QA z zespołu): przejrzał diff `core.js`/`matchday.js`
  linia po linii pod kątem regresji (kolejność kluczy ctx, referencja `M.phases`, domyślność `forcedAssist`, wszystkie
  wywołania `shot()`), geometrię wobec rozdz. 2.1-2.2, i sam kod `pitch.js`/`config.js`/narzędzia. Wynik: brak
  krytycznych problemów, bezpieczne do scalenia.
- `npm test`: 1215/1222 przechodzi. Pozostałe 7 (złote skróty kroku 1/kroku 3a, mecze różne od złotych, siła drużyn,
  2 progi czasowe sezonu, "silnik szybki <10 ms") **zweryfikowane jako problem środowiska, niezwiązany z tym krokiem**:
  dokładnie te same 4 niezgodności złotych skrótów, z tymi samymi numerami meczów i tymi samymi hashami, występują
  identycznie na czystym `main` (commit `e9d4968`, bez żadnej zmiany z tego wpisu) — porównane bezpośrednio przez
  `git stash`/`git stash pop` i ponowne uruchomienie tych samych plików testowych. Pozostałe to progi czasowe (sezon
  pełny < 15 s, mecz < 10 ms) wrażliwe na obciążenie współdzielonej maszyny (środowisko nie jest odizolowane na ten
  czat). Żadna z tych 7 awarii nie dotyczy nowego kodu z tego wpisu.
- Branch `wip-etap3-krok0` (od `e9d4968`), scalona z `main`, gałąź usunięta zdalnie po scaleniu.
Decyzje i pułapki:
- Krok 0 celowo nie implementuje jeszcze ciągu akcji ani ruchu 2D (to krok A i B) — dodaje tylko fundamenty i
  narzędzie pomiaru, zgodnie z planem (rozdz. 5). `ACTIONS.on` zostaje `false` jako wartość domyślna w repozytorium;
  włączenie wymaga świadomej decyzji (test albo właściciel), bo kolejne kroki jeszcze nic sensownego pod tym
  wyłącznikiem nie robią.
- Pułapka z przekazania Etapu 2 (`registerPhase` mutuje globalną listę) zaadresowana wprost: `M.phases` to referencja,
  nie kopia — testy to sprawdzają (`assert.equal(M.phases, PHASES)`), żeby przyszły refaktor nie zamienił tego
  przypadkiem na spread/kopię i nie zepsuł `registerPhase()` używanego przez `coach.js` i `tests/pipelineGolden.mjs`.
- Jeśli któryś kolejny profil zobaczy w `npm test` te same 7 nazw testów co wyżej: to nie regresja tego kroku, tylko
  znany problem środowiska (prawdopodobnie wersja Node/V8 różna od tej, na której liczono złote skróty — do zbadania
  osobno, nie blokuje dalszej pracy nad silnikiem akcji).
Zostało / dalej:
- Krok A: ciąg akcji w ataku pozycyjnym w sektorach (`src/engine/actions/sectors.js`, `decide.js`, `resolve.js`,
  `chain.js`), najpierw jako „cień” (`ACTIONS.shadowPoz`, tylko pomiar, mecz bez zmian), potem na żywo
  (`ACTIONS.chainPoz`). Nowe złote skróty dopiero przy włączonym A.2.
- Rozbieżność złotych skrótów w tym środowisku (7 testów, patrz wyżej) zostaje do zbadania osobno — nie blokuje
  Etapu 3, ale warto sprawdzić wersję Node, na której były liczone oryginalne złote skróty.

## Nov 30, 2026, asystent AI (Copilot SDK w VS Code), Etap 2 silnika akcji: projekt ruchu i kontroli boiska (v1.26.1 Beta)
Zrobione:
- `docs/silnik-akcje.md` rozdz. 2.8 (ruch zawodnika: stan całkowany krok po kroku co 0,2 s, nie czysta funkcja na żądanie
  jak mówiła pierwsza wersja rozdz. 2.3 — poprawka po uwadze znawcy futbolu; prędkość maksymalna, przyspieszenie, promień
  skrętu zależny od prędkości `ω_max(v) = ω0 / (1 + v / v_ref)`, wzór czasu dotarcia do celu `t(d, v0)` z kinematyki ruchu
  jednostajnie przyspieszonego, opóźnienie reakcji 0,25-0,55 s, miękka separacja jako część stanu, ruch w locie podania,
  blok jako bryła — miękki cel, nie teleportacja, bramkarz, koszt obliczeń) i 2.9 (kontrola boiska: mapa wpływu drużyny
  przez czas dotarcia, publiczna technika analityki piłkarskiej, liczona na żądanie w punktach zapytania, nie pełna
  siatka całego boiska — świadoma różnica wobec FM2005 z powodu budżetu na telefon).
- Inspiracja ogólną obserwacją silnika FM2005 w Ghidrze (ruch z ograniczonym przyspieszeniem i skrętem, siatka stref),
  bez kodu i stałych FM2005 (decyzja właściciela Nov 30, 2026). Sprawdzone w Ghidrze: 51925 funkcji bez symboli (kod gry
  skompilowany bez debugowania), ale UI ma stringi `PITCH_ACTION_ZONES`/`MATCH_ACTION_ZONES_PANEL` potwierdzające istnienie
  koncepcji stref akcji; same wzory ruchu i kontroli boiska to własne, oryginalne formuły (kinematyka szkolna i publiczna
  metoda „czasu dotarcia” z analityki piłkarskiej), nie coś odczytane z kodu.
- Recenzja zrobiona od razu (agent recenzujący typu rubber-duck, rola znawcy futbolu + matematyka kalibracji), zanim
  dokument trafił do scalenia: znaleziony i poprawiony błąd rachunkowy x60 w koszcie obliczeń (pierwsza wersja liczyła
  475 kroków całkowania na mecz na zawodnika, poprawnie 28 500, do 627 000 kroków-zawodnik łącznie — realne ryzyko
  budżetu z rozdz. 3.7, dopisane do rozdz. 8 Ryzyka), niespójność `ω_max` przy pełnej prędkości (było 45°/s, poprawnie
  60°/s), niedoprecyzowane przypadki brzegowe wzoru `t(d, v0)` (ujemna/za duża prędkość początkowa, dzielenie przez
  zero), kontrola podania liczona tylko w punkcie końcowym zamiast wzdłuż całego toru piłki, niejasny opis wyboru celu
  pressingu, pusty zbiór kandydatów przy filtrze 30 m, sprzeczność „separacja tylko do rysowania” z realnym wpływem na
  stan. Wszystkie poprawione w tym samym dokumencie tego samego dnia; skrót recenzji w nowym rozdziale `silnik-akcje.md`
  „Przegląd ruchu i kontroli boiska”.
- Branch `wip-ruch-boiska` (commit 131c641), scalona z `main` (merge bez konfliktów, tylko `docs/silnik-akcje.md`),
  gałąź usunięta zdalnie po scaleniu.
Decyzje i pułapki:
- Dokument tylko projektowy (jak cała reszta `silnik-akcje.md`): kod gry bez zmian, żaden plik poza `docs/` nie dotknięty.
- Kontrola boiska celowo NIE jest pełną siatką całego boiska (jak podobno w FM2005, ok. 12 x 18 pól liczonych co klatkę):
  liczymy tylko zapytania w punktach, które akurat decydują o konkretnej akcji (budżet na telefon ok. 2 ms na minutę,
  rozdz. 3.7 tego samego dokumentu). Jeśli krok E (podgląd 2D) kiedyś będzie potrzebował pełnej mapy do rysowania, to
  osobna, tańsza siatka tylko dla tego widoku.
- Koszt obliczeń kinematyki ruchu to teraz jawnie oznaczone ryzyko (ok. 627 000 kroków-zawodnik na mecz w pierwszym
  szacunku), nie formalność: krok 0 (Etap 3) musi to zmierzyć jako pierwszą rzecz w `tools/akcje-kalibracja.mjs`, zanim
  powstanie reszta silnika akcji; jeśli zabraknie budżetu, do decyzji: dłuższy krok całkowania albo pomijanie kroków dla
  zawodników blisko celu.
Zostało / dalej:
- Decyzja właściciela przed Etapem 3: zatwierdzenie rozdz. 2.8-2.9 (albo poprawki, jeśli coś budzi wątpliwości).
- Etap 3 to krok 0 silnika akcji (fundamenty: `src/engine/actions/config.js`, `pitch.js`, `M.phases`, narzędzie pomiaru) —
  pierwszy krok, który dotyka kodu gry (ale bez zmiany wyników, wyłącznik domyślnie wyłączony).
- Zgodnie z decyzją właściciela (ten sam dzień): od Etapu 3 realnie odpalać podagentów (QA, znawca, matematyk itd.) dla
  kolejnych etapów, nie tylko dokumentować pracę jednej sesji.

## Nov 30, 2026, asystent AI (Copilot SDK w VS Code), krok 3a: poprawka B1 i scalenie z main (v1.26.1 Beta)
Zrobione:
- Branch `wip-krok3a` (commit 0678f7d): B1 = tak (decyzja właściciela). `tactix.js` `recompileRules` liczy fm/gm z nowej
  `defaultTraits()` (wektor planu domyślnego AI) zamiast z `poolMean()`; `poolMean()` zostaje tylko do poprawki fNeg/gNeg
  i strażników balansu. Dowód (kod i `tests/tactix.test.mjs`): każda z 7 reguł `RULES` ma teraz dokładnie zerowy efekt
  wobec planu domyślnego (nie tylko średnio zero w puli). Opis pełny: `docs/walka-taktyk.md` rozdz. 9.11.
- Poprawki z przekazania (bez pytania): docs 9.7 FIT zależny też od `TACTIX.rules`, nie tylko `zero`; komentarz w
  `pipeline.js` `brkSelf` -> `actSelf`; końce linii `tests/strzalki.test.mjs` przywrócone do CRLF (zostały tylko 3
  realne zmiany testu z Nov 29, 2026); `npm run sw`.
- Scalone z `main` (ten commit), `wip-krok3a` wypchnięta.
Decyzje i pułapki:
- Pomiar (posiadanie POS wobec planu domyślnego BAZ, te same ziarna): +0,275 pkt/mecz przed B1, +0,270 po B1. B1
  poprawnie zeruje `RULES` wobec planu domyślnego (sprawdzone), ale reszta przewagi POS pochodzi z `ZERO` (koszt stylu,
  osobny system, też liczony regresją na puli) i z mechaniki własnej planu w `counterBonusTx` (`FIT`), nie z `RULES`.
  Decyzja właściciela (Nov 30, 2026): zostaje na krok 3b, nie teraz.
- Pełny `npm test` po zmianie: 5 niepowiązanych usterek identyczne przed i po B1 (te same skróty): `tests/engine2.test.mjs`
  i `tests/tactix.test.mjs` złote skróty „bit w bit” (kilka meczów na ok. 200 różni się, prawdopodobnie zaokrąglenia
  zmiennoprzecinkowe między uruchomieniami), `tests/enginePipeline.test.mjs` dwa testy (skrót `teamRating`, część meczów
  pełnego silnika), test czasu UEFA pod obciążeniem. W pełnej równoległej suicie dodatkowo 3 znane niestabilności
  czasowe pod obciążeniem (`matchEngine.test.mjs` <10 ms/mecz, `season.test.mjs` czas sezonu, `weeklyTodo.test.mjs`
  <1 s): wszystkie progi czasowe, nie poprawność; bez związku z B1 (jak opisane w tym dzienniku dla innych maszyn/obciążeń).
  Żadna z tych usterek nie jest w zakresie B1 ani krok 3a: nie naprawiałem ich teraz.
- Wersja gry zostaje v1.26.1 Beta (tylko silnik i docs, bez wpisu w Co nowego).
Zostało / dalej:
- Krok 3b (siła reguł, `ZERO`, mecze w tle z planem AI) i krok 4 (plan AI): odłożone, równolegle z silnikiem akcji
  (decyzja właściciela Nov 30, 2026). Następny krok: Etap 2 silnika akcji (projekt ruchu i kontroli boiska, nowy
  rozdział `docs/silnik-akcje.md`), zgodnie z kolejnością etapów z wpisu niżej.

## Nov 30, 2026, profil główny (komputer z Ghidrą), decyzje właściciela i plan silnika akcji, tylko docs (v1.26.1 Beta)
Zrobione:
- Analiza silnika meczu 2D z FM2005 (Ghidra, poza repozytorium): pętla meczu, bieg zawodnika z ograniczonym skrętem
  i przyspieszeniem, czas dotarcia do celu, zmęczenie z biegu, siatka stref 12 x 18, generator losowy z ziarnem.
Decyzje i pułapki:
- Właściciel zmienia decyzję z Nov 29, 2026 (wpis niżej: „nie analizować zdekompilowanego kodu innych gier”):
  silnik FM2005 jest inspiracją dla silnika akcji (`docs/silnik-akcje.md`), ale nasz silnik ma być od niego dużo lepszy.
  Bierzemy tylko pomysły opisane własnymi słowami, bez przepisywania kodu i stałych FM2005.
- Do końca prac gra działa na obecnym silniku: tag `silnik-v1`, `ACTIONS` domyślnie wyłączone, `ctx.actions` false
  w `kickOff`, złote testy bit w bit. Nowy silnik najpierw tylko w podglądzie w Opcjach, dla gracza po decyzji właściciela.
- Kolejność (decyzja architekta za zgodą właściciela): najpierw domknięcie kroku 3a z B1 = tak, potem silnik akcji;
  kroki 3b, 4 i 5 Walki taktyk później, równolegle.
Zostało / dalej:
- Etapy: 0 tag i dziennik, 1 krok 3a, 2 projekt ruchu i kontroli boiska (nowy rozdział `silnik-akcje.md`), 3 krok 0,
  4 A.1, 5 B.1 i E (podgląd 2D), 6 B.2a i B.2b, 7 C i D, 8 F i G, 9 widok 2D dla gracza.

## Nov 29, 2026, profil główny, PRZEKAZANIE (koniec limitu), v1.26.1 Beta
Stan:
- Krok 3a Walki taktyk gotowy NA GAŁĘZI `wip-krok3a` (commity 778b62d, 4e04632, 3298e3f), NIE scalony z main.
  Opis: `docs/walka-taktyk.md` rozdz. 9 na tej gałęzi, `src/engine/tactix.js`, wyłączniki `TACTIX`.
- QA i znawca zrobione. Wspólne znalezisko: reguły wyśrodkowane na średniej puli planów, nie na planie domyślnym AI,
  więc posiadanie (krótkie podania) ma ok. +0,2 pkt/mecz na domyślny plan AI (`tactix.js` ok. 165-177, 298-320, fNeg).
Czeka na decyzję właściciela (zadane pytanie):
- B1: wyśrodkować reguły względem planu domyślnego AI przed scaleniem (zalecane: tak).
- Kolejność: a) krok 3b potem 4, b) krok 4 (plan AI) potem 3b (zalecane b, znawca).
- Krok 3b (uwagi znawcy): wzmocnić skrzydła/ofensywę/twardą grę, niski blok vs wolne posiadanie, nowe reguły:
  stałe fragmenty i gra w powietrzu, skrzydła vs wąska obrona, pressing słabnie po 70. min; skala lig per styl;
  wykonanie 0,6-1,4. Cel: trafny plan 41-42 wygrane na 100, para ≤ 0,45.
Do zrobienia przy scaleniu (bez pytania): FIT działa tylko przy `TACTIX.rules` (popraw docs 9.7-9.8),
komentarz `pipeline.js:130` (brkSelf -> actSelf), przywrócić końce linii w `tests/strzalki.test.mjs`,
`npm run sw`, pełny `npm test`, zapytać „podnieść wersję?”.
Dalej: silnik akcji (`docs/silnik-akcje.md`, decyzje właściciela przyjęte). Właściciel nie chce, by Claude analizował
zdekompilowany kod innych gier; budujemy z własnego projektu i obserwacji.

## Nov 29, 2026, agent wdrożenia (worktree), Walka taktyk krok 3a: cechy planu, reguły kontr, zerowanie efektów głównych (v1.26.1 Beta, bez zmiany wersji)
Zrobione:
- `src/engine/tactix.js` (nowy, wszystkie liczby kroku): wektor 9 cech planu (LIN, ZAP, PRS, KON, TEK, SZR, TMP, BEZ, FIZ) z geometrii
  slotów ustawienia (nie z nazwy formacji; pod własne taktyki `tactics.slots`), instrukcji drużyny, instrukcji indywidualnych i strzałek;
  7 reguł kontr jako dane (`RULES`), wyśrodkowanych w puli wszystkich 58 320 planów, z wykonaniem z atrybutów zawodników (`EXEC`)
  i skalą techniki kadry (`SCALE`: Ekstraklasa i 1 Liga 1,0, 2 Liga 0,9, III liga 0,85, IV liga 0,8); koszt stylu (`ZERO`) po połowie na
  obie strony; mecze w tle z tymi samymi regułami, gdy obie drużyny mają taktykę (`quickEdge`).
- Potok: etap plan (`tactixTraits`, `tactixZero`), etap matchup (`tactixRules`, `tactixMix`), `counters` bez dawnych par stylów
  (`counterBonusTx`), `typeWeights` bez `konVsAttack`, `core.js` `phaseAction` (koszt stylu). Wyłączniki `TACTIX = { rules, zero, quick }`.
- Strażnik `tests/tactix.test.mjs`, narzędzie `tools/tactix-matrix.mjs` (macierz stylów na wątkach). Dokumentacja `docs/walka-taktyk.md`
  rozdz. 9 (macierz przed i po, efekty główne opcji i osi, kalibracja, puchary, bierna gra, wydajność, cofnięcie, własne taktyki).
- Macierz stylów (Widzew, 3000 meczów na parę): przed ranking (posiadanie +0,42 pkt/mecz wobec średniej, długa piłka -0,31, najsilniejsza
  para 0,75), po efekty główne od -0,05 do +0,06, trafny plan +0,23 pkt/mecz (39,8 % wygranych wobec 36 % w lustrze), najsilniejsza para 0,38.
Decyzje i pułapki:
- Wszystkie `TACTIX` false = bit w bit jak przed krokiem 3a (`tests/enginePipeline.step2.golden.json`, nie zmieniać). Złote skróty kroku 1
  w `tests/engine2.test.mjs` i `tests/playerInstr.test.mjs` liczone z `TACTIX` wyłączonym. Nowe `tests/enginePipeline.golden.json`.
  `tests/bitGolden.test.mjs` bez zmian.
- Mecze w tle, tabele i puchary UEFA bit w bit bez zmian (kluby AI w tle nie mają taktyki); pełny silnik AI-AI w granicach szumu.
- Szerokość przy dośrodkowaniach zostaje w mechanice własnej planu (bez niej strzałki „szeroko” traciły zysk). Próg testu strzałek
  ŚP na zewnątrz 0,2 -> 0,15 (300 ziaren, szum); OP:fo i OP:o mają zysk na 1500 meczach, zwolnienie w teście zostaje; SN:b zwolniony
  z kosztu jak OP:b (koszt jest na 1500 meczach). `aiCoach.test.mjs`: próg zdejmowania pressingu 70 -> 65 % (80 ziaren: 76 % z TACTIX, 84 % bez).
- Bierna gra: 2 Liga -13,1 -> -14,4, III liga -16,7 -> -12,4 pkt na sezon wobec AI (w granicach błędu ok. 4). Wydajność sezonu bez
  zmian (-0,6 %), pełny silnik (mecz gracza) ok. +0,3 ms na mecz (+5 do +10 %).
- Trener AI (`aiPlan.js`) bez zmian: jego „dobry plan” (krótkie podania) nie daje już przewagi zawsze; plan AI to krok 4.
Zostało / dalej:
- QA (Opus), przegląd znawcy futbolu (pakiet poza repozytorium: `scratchpad/krok3a/review.md`), decyzja właściciela, scalenie z `main`.
- Krok 3b: siła reguł (trafny plan na dolnej granicy celu), mecze w tle z planem klubów AI; krok 4: plan AI.

## Nov 29, 2026, projektant silnika (agent), projekt silnika akcji (v1.26.1 Beta, bez zmiany wersji, tylko docs)
Zrobione:
- `docs/silnik-akcje.md`: projekt rozbudowy pełnego silnika meczu gracza o ciąg akcji w każdej minucie (droga „a” właściciela):
  dzisiejsza minuta i co zostaje, model danych (boisko 105 x 68 m, sektory 6 x 5 zgodne ze strefami potoku, pozycje z modelu bloku,
  piłka, rekord akcji, oś czasu z klatkami kluczowymi, format i zapis gry), decyzje i rozstrzyganie z atrybutów, rejestr modyfikatorów
  w akcjach, taktyka, liczba akcji, budżet obliczeń, spójność z meczami w tle, kroki 0, A-G z wyłącznikami, związek z Walką taktyk 3-5,
  pytania do właściciela.
- Pomiar punktu odniesienia (Node, Ekstraklasa AI-AI): pełny mecz 6,5 ms, 610 zdarzeń, 847 podań, 24 strzały, 38 akcji ataku na mecz.
- Linia „Silnik akcji (projekt)” w `docs/funkcje.md` (4.1).
Decyzje i pułapki:
- Kod gry bez zmian. Mecze w tle bez zmian (decyzja właściciela). Silnik akcji tylko dla meczu gracza, wyłącznik `ACTIONS`,
  przy wyłączniku bit w bit jak dziś.
- Zalecenie: najpierw krok 3a Walki taktyk (wektor cech, macierz styli jako dane), macierz staje się umową dla silnika akcji.
Zostało / dalej:
- Przegląd znawcy futbolu (Sonnet) i odpowiedzi właściciela na 9 pytań z rozdz. 7. Bez zgody nie zaczynać kroku 0.

## Nov 29, 2026, profil główny, niepowtarzalne mecze (v1.26.1 Beta, bez zmiany wersji)
Zrobione:
- `src/config/randomness.js` (`LIVE_RNG`, `liveSalt`): w przeglądarce ziarno meczu gracza (`matchday.js` kickOff, zapisane
  w `S.liveSalt`, spójne w trakcie meczu), meczów w tle (`season.js` system `matchday`), meczów po odejściu z klubu
  (`jobMarket.js`) i starego `playMyMatch` (`app.js`) dostaje losowy dopisek. W Node bez dopisku (złote testy bez zmian).
- Model IV ligi w tle (`fourthLeague.js`) i nadrabianie UEFA (`europe.js`) zostają na stałym ziarnie.
- Pełny `npm test` 1207/1208 (test czasu `uefa.test.mjs` pod obciążeniem; osobno 10/10).
Zostało / dalej:
- Cofnięcie: `LIVE_RNG.on = false`.

## Nov 29, 2026, profil główny, przekazanie (handover), stan v1.26.1 Beta, `main` = GitHub
Zrobione:
- Przegląd dokumentacji ostatnich wdrożeń: `docs/PRZEKAZANIE.md` rozdz. 5 (W toku: gdzie czytać) i 7 (nowe pułapki),
  `docs/walka-taktyk.md` rozdz. 8 (stan po kroku 2, decyzje, kroki 3-5), `docs/iv-liga.md` (etapy 2 i 3 scalone),
  `docs/funkcje.md` (IV liga od v1.25.3, wyjątek edytora dla własnego klubu).
Decyzje i pułapki:
- Wersje: v1.25.2 (silnik krok 2), v1.25.3 (grywalna IV liga), v1.26 (własny klub, okno Co nowego), v1.26.1 (edycja
  kadry własnego klubu i nowy wygląd kreatora, bez wpisu w Co nowego).
Zostało / dalej:
- Czekać na testy właściciela (bierna gra, IV liga, własny klub). Potem krok 3 Walki taktyk (`docs/walka-taktyk.md` rozdz. 8),
  pomysły IV ligi w `docs/kolejka.md`. Nic nie jest w toku na gałęziach agentów.

## Nov 29, 2026, grafik UI (worktree), kreator Nowej kariery: własny klub, grupa wojewódzka, pytanie o Edytor (v1.26.1 Beta, bez zmiany wersji)
Zrobione:
- Baner „Własny klub” w zakładce IV liga (zielona murawa w pasy, herb-zarys, żółty przycisk „Stwórz własny klub”); przy wczytanym datapacku
  przycisk jest nieaktywny, a obok stoi „Usuń datapack” z wyjaśnieniem.
- Panel „Grupa wojewódzka”: biała (jasny) lub jaśniejsza zielona (ciemny) karta z ramką, ikoną, dużym polem wyboru i opisem zasad (nadal `select#nc-voiv`, listener `change` bez zmian).
- Formularz własnego klubu: wskaźnik kroków (1 Dane klubu, 2 Miejsce w lidze), główny przycisk „Dalej” na końcu formularza, ramka kroku 2 nad listą klubów,
  przycisk „Dalej” także pod listą klubów i w dolnym pasku. Przycisk w stanie oczekiwania (`aria-disabled`, kreskowana ramka, nadal klikalny i pokazujący błędy)
  mówi, czego brakuje („Dalej: uzupełnij dane klubu”, „Dalej: wybierz klub do zastąpienia”, „Dalej: <nazwa klubu>”).
- Pytanie „Chcesz edytować kadrę i sztab?” jest nad umową, jako dwie duże karty „Tak, edytuję po podpisaniu” / „Nie, od razu gram”; przycisk podpisu przy wyborze Tak
  brzmi „Podpisz kontrakt i otwórz Edytor”.
- Pliki: `src/ui/menuView.js` (ownBox, ownEditAsk, stepClub, stepContract), `src/styles/menu.css` (tokeny `--pnl-*`), `sw.js`.
Decyzje i pułapki:
- Zgłoszenie „po naciśnięciu TAK nic się nie otwiera”: to nie błąd logiki. Edytor otwiera się po „Podpisz kontrakt” (sprawdzone w przeglądarce, zrzut w raporcie); stara etykieta
  „Tak, otwórz Edytor” obiecywała natychmiastowe otwarcie. Zmieniono etykiety i tekst przycisku podpisu.
- Grupa wojewódzka zostaje polem wyboru w panelu (16 pozycji; siatka 16 kafelków zajęłaby ok. 400 px na telefonie, a natywna lista jest na telefonie szybsza).
- Zmiana tylko wyglądu i tekstów widoku, bez zmian logiki: testy `ownClub`, `ownClubPool`, `sysMenu`, `core`, `fourthLeaguePlay`, `slotNames`.
Zostało / dalej:
- Pytanie „podnieść wersję?” do właściciela.

## Nov 29, 2026, profil główny, wersja v1.26.1 Beta (edycja kadry własnego klubu, bez wpisu w Co nowego)
Zrobione:
- Scalone: edycja kadry i sztabu własnego klubu z pulą punktów (80e7a76, 3ecb277, `docs/iv-liga.md` F5-F7).
- Wersja v1.26.1 Beta bez wpisu w `src/config/changelog.js` (decyzja właściciela). Okno Co nowego pokazuje się teraz
  tylko przy nowej liście zmian (klucz `CHANGELOG[0].ver`, nie `GAME_VERSION`), więc 1.26.1 go nie pokazuje ponownie.

## Nov 29, 2026, agent wdrożenia (worktree), edycja kadry i sztabu własnego klubu z pulą punktów F5-F7 (v1.26 Beta, bez zmiany wersji)
Zrobione:
- Krok kontraktu „Chcesz edytować kadrę i sztab?” (Tak otwiera Edytor na własnym klubie po podpisaniu), pula punktów atrybutów `game.customClub.attrPool`
  (zawodnicy; sztab, trener, prezes), blokady potencjału, kontuzji, dodawania i zwalniania zawodników, import datapacku z tymi samymi blokadami.
- Nowe: `src/career/ownPool.js`, `tests/ownClubPool.test.mjs`; zmiany w `editor.js`, `editorView.js`, `menuView.js`, `app.js`, style `menu.css`, `editor.css`.
Decyzje i pułapki:
- Pula to licznik z edytora (start 0, tylko przesuwanie punktów), niezależny od sumy kadry; finanse własnego klubu zablokowane. Jedna wspólna pula dla sztabu, trenera i prezesa.
- Trener własnego klubu to gracz (brak formularza trenera).
- Opis w `docs/iv-liga.md` (F5-F7). Wpisu w `changelog.js` nie dodano (tekst zatwierdza właściciel).
Zostało / dalej:
- Zatwierdzenie tekstu changelogu i pytanie „podnieść wersję?”.

## Nov 29, 2026, profil główny, okno Co nowego i wersja v1.26 Beta
Zrobione:
- Scalone z main: grywalna IV liga (etap 2) z poprawkami po QA, własny klub w IV lidze (etap 3), `docs/iv-liga.md`.
- Wersja v1.26 Beta (decyzja właściciela). Okno „Co nowego”: `src/config/changelog.js` (tekst zatwierdzony przez
  właściciela; w sekcji silnika tylko „Kalibracja silnika meczowego”), samo raz w menu startowym po zmianie wersji,
  potem menu startowe i Opcje. Nie pokazuje się w testach przeglądarki (`navigator.webdriver`).
Decyzje i pułapki:
- Przy każdej nowej wersji: dopisać wpis na górze `CHANGELOG` i dać tekst właścicielowi do zatwierdzenia.
Zostało / dalej:
- Testy właściciela (bierna gra, IV liga, własny klub), potem krok 3 Walki taktyk.

## Nov 28, 2026, agent wdrożenia IV ligi (worktree, gałąź worktree-agent-a9667ffa6cbe85c0a), poprawki po kontroli jakości i decyzje E5-E9, commit po 9ae6715, bez pusha (v1.25.2 Beta, bez zmiany wersji)
Zrobione:
- Kontrola jakości etapu 2: spadek z III ligi do IV ligi tego samego województwa (np. po zmianie pracy z grupy) to
  zwolnienie (`userTier === 5` w `rolloverSeason`); dane finansowe IV ligi i premia trenera za poziom 5 tylko z grywalną
  grupą (menu: jawna flaga `previewL5`); `squadTierMax()` zamiast 4 w zwolnieniach trenerów AI, prośbach zawodników,
  ofertach z zagranicy, dyrektorach sportowych, negocjacjach, pensjach rezerw i edytora, filtrze „Liga” na rynku;
  klub z poziomu 6 rozwiązywany regułą `DISSOLVE5` także przy zmianie pracy; strefa spadku grupy w odprawie i prasie;
  spadek z IV ligi w odtworzeniu kariery z archiwum (`l4.d6`); pamięć podręczna finansów IV ligi z pojemnością w kluczu.
- Studio a Tabela: system dnia rozgrywa w tle o świcie także mecze o późniejszej godzinie niż mecz gracza. Do meczu
  gracza widoki pokazują je jako nierozegrane (`asOfKickoff`, wszystkie ligi, tylko widok); studio przed pierwszym
  meczem drużyny bez miejsca (jak Pulpit).
- Decyzje E5-E9 (`docs/iv-liga.md`): obniżona L po awansie (`leagueState.lOff`, `liftOffset`), E6 bez zmian w silniku,
  `DISSOLVE5` 32 lata i 7,3, hojny sponsor (`src/career/sponsor5.js`, `SPONSOR5`), odznaka `mp_4liga` i wakaty w grupie.
- Wygląd: terminarz na Pulpicie „Dziś, 1 lip” i znacznik „Następne mecze”, przecinek w liczbach (średni wiek, średnie
  ocen, wykres formy, `fmtDec` w `ui/dom.js`), „Rezerwowi (9)” i zanikanie listy rozmów, telefon: podtytuł nagłówka
  w 2 liniach, zanikanie prawej krawędzi chipów i paska kroków, krótsze etykiety w pasku dnia meczowego, chipy
  i małe przyciski 44 px, pełne tło paska akcji.
- Test `tests/bitGolden.test.mjs`: Weszło Warszawa (ziarno 4) przez pełny sezon z rolloverem ma te same skróty co 98f5db4.
- Pomysły znawcy na później w `docs/kolejka.md` (bez wdrażania).
Decyzje i pułapki:
- `bitGolden` pęknie po każdej zamierzonej zmianie logiki dla wszystkich karier: wtedy przeliczyć (`BIT_PRINT=1`).
- Odznak jest 21 (gablota „0/21”).
- Etykiety tagów tabeli AWANS, BARAŻE, SPADEK (od v1.25) są wielkimi literami: do decyzji, nie zmieniane tutaj.
Zostało / dalej:
- Scalenie z `main`, pytanie „podnieść wersję?”.

## Nov 28, 2026, agent wdrożenia IV ligi (worktree, gałąź worktree-agent-a9667ffa6cbe85c0a), etap 2 grywalnej IV ligi, commit pośredni d74978c i commit końcowy, bez pusha (v1.25.2 Beta, bez zmiany wersji)
Zrobione:
- Grywalna grupa IV ligi (części 1-9 planu, decyzje E1-E4): Nowa kariera ma zakładkę IV liga z wyborem grupy wojewódzkiej
  i klubu; tylko ta grupa ma kadry, finanse, sztab, trenerów, infrastrukturę, kibiców i cele zarządu, pozostałe 15 grup
  gra modelem etapu 1. Opis, tabela zmian, wyłącznik i cofnięcie: `docs/iv-liga.md` rozdz. „Etap 2”.
- Stan `leagueState.l4play`, rozgrywki `liga4` (terminarz z modelu grupy, wyniki przepisywane do `season.l4`), E3 w
  `createCup`, E1 i E2 w `rolloverSeason` i `dissolveDropped`, E4 przez siłę L klubów grupy - 0,6.
- Przegląd 29 plików z granicą „liga z kadrami do 4” (wynik w `docs/iv-liga.md`), `squadTierMax()` zamiast stałej 4 w
  systemach klubów; liczby poziomu 5 [SZAC] w `src/config/fourthLeaguePlay.js` (`L5`).
- Testy `tests/fourthLeaguePlay.test.mjs` (7), `tests/season.test.mjs` pomija `liga4` w karierze bez grywalnej IV ligi.
- Pomiary: zapis nowej gry +0,86 MB (7,22 MB), sezon kariery w IV lidze +11 % czasu, kariera bez IV ligi bez zmian;
  grupa z kadrami 2,8-2,9 gola, 25-27 % remisów (jak III liga z kadrami; model etapu 1: 3,2 gola, 20 % remisów).
Decyzje i pułapki:
- E2: przy rozwiązaniu grupy do wolnych tylko zawodnicy poniżej 30 lat z OVR od 7,5 (`DISSOLVE5`), reszta usunięta.
- Wyłącznik `IV2.on` dotyczy nowych karier; kariera z `l4play` gra dalej według E1 i E2 (inaczej klub gracza znikałby).
- Poziom 5 w mapach (`TIER_WAGE`, finanse, właściciele) działa tylko przy grywalnej grupie: klub gracza po spadku do
  IV ligi w karierze bez grupy liczy się jak dawniej.
- Pułapka: wcześniej `pickNationality(5)` brał mieszankę Ekstraklasy (52 % Polaków); dodany `FOREIGN_MIX[5]`.
Zostało / dalej:
- Kontrola jakości (Opus), przegląd znawcy futbolu (liczby `L5`), scalenie z main, pytanie „podnieść wersję?”.
- Pytania do właściciela: gole i remisy w niższych ligach z kadrami (silnik), odznaka „Mistrz IV ligi”, wakaty w grupie.

## Nov 28, 2026, profil główny, plan grywalnej IV ligi (etap 2), tylko dokumentacja (v1.25.2 Beta)
Zrobione:
- Analiza i ocena zakresu grywalnej grupy IV ligi, decyzje właściciela E1-E4 i plan agentów: `docs/iv-liga.md`,
  rozdział „Etap 2: grywalna grupa IV ligi (PLAN)”. Kod bez zmian.
Decyzje i pułapki:
- E1 spadek klubu gracza do IV ligi (albo z IV ligi na poziom 6) = zwolnienie; E2 po awansie gracza IV liga znów tylko
  do odczytu; E3 klub gracza zawsze w Pucharze Polski zamiast losowej drużyny IV ligi; E4 kadry słabsze niż III liga.
- Największe ryzyko: 29 plików z granicą poziomu ligi do 4 (lista w planie).
Zostało / dalej:
- Właściciel zatwierdza listę agentów, potem wdrożenie na osobnej gałęzi, QA, znawca, wygląd, scalenie.
- Nadal czekamy na wynik testów właściciela po kroku 2 silnika (bierna gra).

## Nov 28, 2026, profil główny, scalenie kroku 2 Walki taktyk (d393224, ffffdee) z main (v1.25.1 Beta)
Zrobione:
- Krok 2 (stan zawodnika, warunki meczu, mecze w tle jak pełny silnik) i poprawki po QA i znawcy scalone z main.
Decyzje właściciela (Nov 28, 2026):
- Bierna gra po poprawkach: 2 Liga ok. -13, III liga ok. -17 pkt na sezon (runda 3 zakładała ok. -20). Zostaje tak
  na czas testów właściciela. Właściciel da znać po testach; możliwa poprawka: mnożnik ligi tylko dla kar psychiki.
- Ogon wyników (6+ goli ok. 6 % meczów Ekstraklasy zamiast ok. 4 %): zostaje bez zmian.
- Test czasu sezonu z pucharami (`tests/uefa.test.mjs`, limit 15 s) na granicy na wolnym komputerze: limit bez zmian.
Zostało / dalej:
- Czekać na wynik testów właściciela (bierna gra, odczucie meczów). Potem krok 3 Walki taktyk (`docs/walka-taktyk.md`).

## Nov 28, 2026, agent silnika meczu (worktree, gałąź worktree-agent-a2dcc9ec768a8e3bf), poprawki po QA i znawcy, jeden commit bez pusha (v1.25.1 Beta, bez zmiany wersji)
Zrobione:
- Poprawki kroku 2 Walki taktyk po kontroli jakości i przeglądzie znawcy (`docs/walka-taktyk.md` rozdz. 7.12, tabela zmian
  z wartościami kroku 2 i instrukcją cofnięcia). Nowy wyłącznik `ENGINE2.balance` i stałe `BAL` w `src/engine/engine2.js`;
  zmiany stanu i warunków w `STATE` i `COND` z wartością kroku 2 w komentarzu. Wszystkie wyłączniki false: nadal bit w bit
  krok 1 (`ENGINE2_OFF`, `tests/engine2.test.mjs`).
- Derby bez podwójnej rangi (`COND.derby.rankOff`), nowe liczby derbów (faule +6 %, żółte +20 % wobec meczu rangi 0,
  faworyt -0,10..-0,13 pkt/mecz, remisy równych drużyn +1 pp), mniej sytuacji w derbach także w tle.
- Gra z urazem -0,30, psychika +0,6 / -0,9, mnożnik ligi tylko na ciało i aklimatyzację (także bez mnożnika stawki x WAZ).
- Kartki: żółte ok. +20 % w obu silnikach (pełny 4,0-4,2 na mecz), czerwone w tle z drugimi żółtymi jak w pełnym silniku.
- Ogon wyników u źródła: krótszy doliczony czas, słabszy przyrost akcji w końcówce, mocniejsze rozluźnienie przy
  prowadzeniu 2+, przegrywający mocniej goni (więcej wyrównań). Ekstraklasa (pełny silnik): gole 2,84 -> 2,68-2,75,
  6+ goli 7,1 -> 5,6-6,2 %, remisy 25,1 -> 26,3-27,1 %.
- Zmęczenie w tle i w pełnym silniku bliżej siebie (świeżość 70: pełny -0,37 -> -0,28, w tle -0,20 -> -0,25 pkt/mecz).
- Rdza po kontuzji zamiast ostrości 30, wygasa co 14 dni bez meczu (poniedziałki), nie powstaje bez `state`; `rustOf`
  przy n = 0. Widok Trening pokazuje spójność startową 85. Frekwencja bez NaN, `TIER_MUL[6]`, `slotFit` z `inMatch`.
- Wydajność: sezon +1,8 % wobec 12a5134 (było +7,6 %), matchday +6,8 % (było +16 %): pętle rejestru na wpisach
  jednego kształtu, pamięć warunków meczu w tle i odległości, flagi wpisów stanu przy kompilacji listy.
- Testy: stawka x WAZ i OPA (presja, granica, mnożnik), pewność z tabeli wyłączona przy unify, rdza (wygasanie, brak przy
  state false, n = 0), derby bez podwójnej rangi, balance. Złote skróty kroku 2 zapisane od nowa (`tools/golden-save.mjs`).
Decyzje i pułapki:
- `BAL.qsGoals` 0,985 (mniej goli w tle) poprawiało polskie kluby w pucharach (ćwierćfinał w 37,5 % sezonów zamiast 25 %,
  `tests/euroStrength.test.mjs`): zostaje 1.
- Cel ogona 4 % nieosiągalny bez sztucznego sufitu przy średniej 2,75 (Poisson daje 6,1 %): decyzja właściciela.
- Atut boiska przy małej frekwencji: QA zmierzyło szum (600 meczów); na 5000 różnica silników do 0,03, bez zmiany.
- Test czasu `tests/uefa.test.mjs` (15 s na sezon) pada pod obciążeniem `npm test` także dla kodu sprzed kroku 2; osobno
  na granicy (13,6-15,9 s).
- Bierna gra: bierny gracz traci mniej (2 Liga -13,0, III liga -17,0 pkt/sezon wobec -15,1 i -23,6 w kroku 2):
  psychika bez mnożnika ligi. Cel rundy 3 (ok. -20) na granicy, do decyzji właściciela.
Zostało / dalej:
- Decyzje właściciela: ogon wyników, żółte w tle (do 4?), gospodarze 41,5-43,4 %. Pakiet dla znawcy:
  `scratchpad/krok2/review/przeglad-krok2b.md` (poza repozytorium). Test strzałek `OP:fo`, `OP:o` wraca w kroku 3.

## Nov 28, 2026, agent silnika meczu (worktree, gałąź worktree-agent-a2dcc9ec768a8e3bf), jeden commit bez pusha (v1.25.1 Beta, bez zmiany wersji)
Zrobione:
- Krok 2 projektu Walka taktyk (`docs/walka-taktyk.md` rozdz. 7), cztery wyłączniki w `src/engine/engine2.js`
  (`ENGINE2 = { pipeFix, state, conditions, unify }`); wszystkie false = bit w bit krok 1 (`tests/engine2.test.mjs`
  na złotych skrótach kroku 1 w `tests/enginePipeline.step1.golden.json`).
- pipeFix: tryb wpisów w etapach match i slot, filtr po jednym kanale (strefy, act.*), etap match czyta sumę kanału
  (nowy wpis warunków bez zmian w `core.js`), pamięci `M.mx`, `x.mxPos`, `T.mu` zależne od wersji rejestru, neutralne
  strefy po wyłączeniu `zoneRatings`, kara lekkiego urazu w `M.ledger` (`knockInMatch`).
- state: pule stanu (psychika +0,7 / -0,8 z nowym „na gazie”, ciało 0 / -1,5 ze świeżością, mocniejszą ostrością i
  „rdzą” po kontuzji `p.rust`, aklimatyzacja 0 / -0,6, suma +1,0 / -2,0, x1,00-1,20 wg ligi, wpis `statePool`), gra
  z urazem i lekki uraz w meczu w punktach, kondycja na start meczu `startCond` (zmęczenie sprzed meczu w puli ciała),
  zgranie liczone raz (start spójności 85).
- conditions: atut boiska jako wartość terenu (frekwencja, podróż gości z odległości województw, murawa), derby
  (`fans.js` rivalry), murawa w grze, stawka x WAZ i opanowanie z presją tabeli w ostatnich 6 kolejkach; nowy
  `src/season/conditions.js` (`fixtureConditions`) dla `kickOff` i `playQuick`.
- unify: mecze w tle biorą atut boiska z tego samego wpisu `terrain`, sędziego przez karne i kanały kartek, stawkę x WAZ;
  pewność z tabeli wyłączona (dublowała psychikę). Bramkarz z pola: zmierzone, bez zmian.
- Kalibracja [SYM] (6 sezonów, próbki pełnego silnika na każdym meczu ligowym): gole na mecz bez zmian (Ekstraklasa pełny silnik 2,84,
  w tle 2,82), gospodarze 43-45 %, remisy 24,6-25,8 %, żółte +0,05 do +0,12 na mecz; tabele Ekstraklasy węższe
  (mistrz 71,0 zamiast 76,8 pkt, odchylenie punktów 12,3 zamiast 15,3).
- Puchary: polskie kluby 1,37 pkt/mecz wobec 1,36 przed (bez poprawy). Bierna gra: 2 Liga -15,1 pkt/sezon (przed -17,4), III liga -23,6 (przed -22,4),
  w granicach błędu ok. 2,5. Wydajność: sezon +3,5 % (limit 5 %), mecze w tle +12 %.
- Złote skróty: nowe `tests/enginePipeline.golden.json` (`node tools/golden-save.mjs`): zmienione wszystkie 210 meczów, siła drużyn,
  mecze w tle i krótki sezon (celowo: stan, warunki, atut boiska); skróty kroku 1 w `tests/enginePipeline.step1.golden.json`.
Decyzje i pułapki:
- Zmęczenie sprzed meczu: dawniej kondycja startowała od świeżości bez granicy (drużyna ze świeżością 70: -1,19 pkt/mecz
  w pełnym silniku, w tle -0,12); teraz -0,37 i -0,16. `tests/fatigue.test.mjs` sprawdza stary wariant
  z `state: false` i nowy osobno.
- Wpis `statePool` czyta wkłady wcześniejszych wpisów (`needsParts`); `channel` i `channelTerms` liczą wtedy przez `evaluate`.
- `tests/modifiers.test.mjs`: liczby kroku 1 (WAZ 0,24, pewność z tabeli) sprawdzane z wyłącznikami false (`step1`).
- Testy dopasowane do kroku 2: `tests/training.test.mjs` (zgranie: start spójności stały), `tests/friendlyUi.test.mjs`
  (druga jedenastka pomija zmianę za kontuzjowanego), `tests/playerInstr.test.mjs` (złoty test z wyłącznikami false),
  `tests/strzalki.test.mjs` (OP:fo i OP:o bez progu zysku: w szumie także w kroku 1, liczby w komentarzu).
- `npm test`: przechodzi wszystko poza testem czasu „Pełny sezon z pucharami ... poniżej 15 s” przy równoległym
  `npm test` na tym komputerze; ten sam test nie przechodzi też na kodzie sprzed kroku 2 (15,7 s), osobno przechodzi (37,8 s na 3 sezony).
- Pakiet dla znawcy futbolu poza repozytorium: `scratchpad/krok2/review/przeglad-krok2.md`.
Zostało / dalej:
- Przegląd znawcy futbolu (pakiet), poprawki liczb `STATE` i `COND`, potem scalenie i krok 3 (cechy taktyki).
- Tabele Ekstraklasy węższe niż przed krokiem 2 (mistrz 71 zamiast 77 pkt, 6 sezonów): obserwować na większej próbie.

## Nov 27, 2026, agent silnika meczu (worktree, gałąź worktree-agent-a02ef62888482cf43), jeden commit bez pusha (v1.25 Beta, bez zmiany wersji)
Zrobione:
- Krok 1 projektu Walka taktyk (`docs/walka-taktyk.md`): rejestr `engine/modifiers.js` to potok etapów attr, slot, player,
  live, team, plan, matchup, match, rng z kanałami (sumy i iloczyny), wpisy z label, group, range, when, mode, order.
  Wbudowane wpisy silnika w nowym `engine/pipeline.js` (wzory w `engine/match/factors.js`): wagi stref, pozycja i błędy,
  dyspozycja dnia, WAZ, zaangażowanie, kondycja, osłabienie, spójność, kilku z bólem, kapitan, głód goli, pewność z tabeli,
  decyzje trenera w tle, niepełny skład w tle, rodzaje akcji i kontry (matchup), pogoda, sędzia, ranga, kibice.
- Silnik czyta gotowe wartości (`M.mx`, `x.mxPos`, `x.live`, `T.tTerms`, pamięć `T.mu`); `M.ledger` i `ledgerSummary`
  (zrealizowany wkład wpisów, bez wpływu na wynik); `setModifierEnabled` jako wyłącznik.
- Dla gracza nic się nie zmienia: test bit w bit `tests/enginePipeline.test.mjs` (210 meczów pełnego silnika, 126 kadr
  teamRating i lineupRating, 120 meczów w tle, krótki sezon z dwoma dniami meczowymi): wszystkie skróty równe złotym
  sprzed zmian. Nowy `tests/modifiers.test.mjs`. `npm test` zielony, `npm run perf` +1,7 % (w szumie).
Decyzje i pułapki:
- Kolejność działań zmiennoprzecinkowych: wkłady dodawane po kolei (`channelTerms`), mnożniki warunków w tych samych
  miejscach wzorów; dyspozycja dnia i WAZ na końcu sumy etapu player (order 90, 91). Rejestr nie losuje.
- Plan (tacticParams, instrukcje indywidualne), kara lekkiego urazu w meczu, bramkarz z pola i model meczów w tle (atut
  boiska, sędzia, kapitan) zostały poza potokiem: lista i powody w `docs/walka-taktyk.md` rozdz. 3.3.
- Zmiana liczb silnika zmienia skróty w `tests/enginePipeline.golden.json`: zapisuj nowe świadomie (rozdz. 3.4).
Zostało / dalej:
- Krok 2: niespójności z `docs/walka-taktyk.md` rozdz. 5 (granice stanu, świeżość, gra z urazem w procentach ovr,
  kondycja bez granicy, atut boiska i sędzia w meczach w tle, wybór składu bez potoku).
## Nov 27, 2026, profil B (sesja chmurowa), bierna gra w niższych ligach, runda 3 (v1.25.1 Beta)
Zrobione:
- Analiza wideo rywala ma losowy wynik (zysk, bez efektu, strata) zamiast pewnej premii: nowy `training/prep.js`.
  Zajęcia dodane przez gracza: szanse z doświadczenia (mecze w karierze), z planu asystenta: z asystenta (TAK),
  trener AI: z SKL. Trener AI zawsze sam ogląda rywala (`cohesion.js` `aiPrepToday`).
- Przewaga AI w analizie rywala gracza X x U^2 (X: 1 Liga 0,08, 2 Liga i niżej 0,21, Ekstraklasa 0), wyjątek w `CLAUDE.md`.
- Kontrplan trenera AI na stały schemat gracza (+0,1) i analiza trenera AI bez analityka (`scouting.js`), `edgeMax` 0,5.
- Autorytet trenera waży więcej w niższych ligach (`authority.js` `AUTH.dep`).
- Wszystko za wyłącznikiem `PASSIVE.r3` (`training/scouting.js`): false przywraca stare liczenie. Opis każdej zmiany
  i instrukcja cofnięcia: `docs/bierna-gra.md` rozdz. 10.
- Pomiar [SYM] (skrypt klikający jak interfejs, 32 kluby, ziarna 1-2): bierny gracz wobec AI przed: 2 Liga -9,3,
  III liga -10,4 pkt na sezon; po (z 2 Ligą 0,18 i x1,5): 2 Liga -15,8, III liga -22,4. Potem 2 Liga podkręcona
  na prośbę właściciela (przewaga 0,21, autorytet x1,6), wynik w rozdz. 10.5.
Decyzje i pułapki:
- Stary skrypt biernej gry bez odpraw i konferencji zaniżał stratę (autorytet nie spadał). Mierzyć tylko skryptem
  zgodnym z interfejsem (odprawy z zalecanym tonem, „Dalej” rozlicza pominiętą konferencję).
- Gracza aktywnego i Ekstraklasy po zmianach nie zmierzono.
Zostało / dalej:
- Pomiar gracza aktywnego (cel: na poziomie AI) i Ekstraklasy (cel: ok. -12 do -15).
- Kontrplan jako prawdziwa zmiana instrukcji AI w silniku (dziś premia), po teście, które kontry działają.

## Nov 29, 2026, agent wdrożenia (worktree, gałąź agenta), własny klub w IV lidze, etap 3, bez pusha (v1.25.3 Beta, bez zmiany wersji)
Zrobione:
- Nowa kariera, zakładka IV liga: przycisk „Własny klub” z formularzem (nazwa, skrót, miasto, stadion, pojemność 300-5000, 2 barwy, poziom finansów, herb z barw albo wgrany), potem grupa i klub do zastąpienia.
- `game.customClub` (identyfikator zastąpionego klubu plus tożsamość i poziom), nakładane odwracalnie: siła w `applyLeagueState`, tożsamość w `applyPack` (`applyOwnClub`), przywracanie w `restoreOriginals`.
- F1/F2: poziomy = waga 2/3/4: budżet ok. 0,49 / 0,62 / 0,74 mln zł na sezon, L 6,4 / 6,65 / 6,9, E4 zachowane.
- Test `tests/ownClub.test.mjs` (8 testów), `npm run sw`, zrzuty w scratchpadzie agenta. Opis: `docs/iv-liga.md` rozdział „Etap 3”.
Decyzje i pułapki:
- Początkowe 0,6 / 0,9 / 1,3 mln zł przekraczało największy klub grupy (0,87), więc dopasowane do `L5`.
- Własny klub nie łączy się z datapackiem. Region własnego klubu jest unikalny (bez derbów lokalnych).
Zostało / dalej:
- Scalenie z `main`, pytanie „podnieść wersję?”.

## Nov 26, 2026, profil A (komputer domowy), tagi pewnych rozstrzygnięć także na Pulpicie (v1.25 Beta)
Zrobione: wspólne `leagueClinch(game, comp, rows)` w `ui/competitionsView.js` (Rozgrywki i Pulpit), tagi w `dashTable` (`app.js`),
style `.tbl-tag` dla `.dash-t__cl`, długa nazwa klubu skraca się z wielokropkiem. Sprawdzone w przeglądarce (PC 1366/1600, telefon).

## Nov 26, 2026, profil A (komputer domowy), tagi pewnych rozstrzygnięć w tabelach (v1.25 Beta)
Zrobione: `clinchTags` (`season/standings.js`): mistrz (gwiazdka, tylko Ekstraklasa), awans, baraże, spadek, gdy pewne
matematycznie (same punkty, remis punktowy = najgorszy przypadek, rezerwy bez awansu jak w barażach `season.js`), po sezonie
z końcowej kolejności. Tagi w `ui/competitionsView.js` i `ui/fourthLeagueView.js` (`clinchTagHtml`), style `.tbl-tag` w app.css.
Pulpit (mini tabela) bez tagów. Test `tests/clinchTags.test.mjs`. Sprawdzone w przeglądarce (PC i telefon).

## Nov 26, 2026, profil A (komputer domowy), studio pomeczowe: prawdziwe miejsce w tabeli (v1.25 Beta)
Zrobione: `applyResultToTable` (`match/studio.js`) czytał punkty z pola `pts`, a `standings` ma `points`, więc „miejsce w tabeli”
w studiu szło z bilansu bramek. Teraz `finishMatchday` liczy tabelę ligi po meczu (`tableAfter`, z meczami bezpośrednimi)
i studio bierze miejsce przed i po z tabeli ligi; zapasowe liczenie czyta `points`. Test w `tests/matchday.test.mjs`.

## Nov 26, 2026, profil A (komputer domowy), Pulpit: odbyta rozmowa znika z listy (v1.25 Beta)
Zrobione: podpis pamięci podręcznej `buildWeeklyTodo` (`career/weeklyTodo.js` `signature`) brał tylko długość dziennika rozmów
(limit 20) i datę pierwszego wpisu, więc przy pełnym dzienniku druga rozmowa tego samego dnia nie odświeżała listy.
Teraz także zawodnik i rodzaj ostatniej rozmowy. Test w `tests/weeklyTodo.test.mjs`.

## Nov 26, 2026, profil A (komputer domowy), kontuzjowany lider nie jest pominięty (v1.25 Beta)
Zrobione: `captainWeek` (`career/captaincy.js`) pomija kontuzjowanych przy wyborze naturalnego lidera, więc kontuzjowany
nie traci morale za brak opaski, a jego niezadowolenie z tego powodu znika. Test w `tests/captain.test.mjs`.

## Nov 26, 2026, profil A (komputer domowy), weta zarządu wygasają (v1.25 Beta)
Zrobione: weta w Klub, Zarząd wisiały na zawsze (`recordVeto` bez wygasania). Teraz `vetoExpired` w `career/boardRequests.js`:
po zamknięciu okna, poza oknem po 30 dniach, od razu gdy zawodnika nie ma w grze; `ensureRequests` czyści listę (stare zapisy też).
Test w `tests/boardRequests.test.mjs`.

## Nov 26, 2026, profil A (komputer domowy), edytor: barwy klubów lig 1-4 (v1.25 Beta)
Zrobione: formularz klubu w edytorze ma barwy 1-4 (`colorFieldsHtml` wspólne z IV ligą, `readClubForm`, `clubValues.colors`),
zapis i datapack przez istniejące `editClub`/`editDataField`. Testy w `tests/editor.test.mjs`. Sprawdzone w przeglądarce.

## Nov 26, 2026, profil A (komputer domowy), edytor: kluby IV ligi i barwy 3-4 (v1.25 Beta)
Zrobione (wdrożenie Sonnet medium, barwy 3-4: ja; sprawdzone):
- Edytor: filtr „IV liga” (kluby 16 grup, w karierze z IV ligą też awansowane z poziomu 6), formularz tylko barwy, stadion,
  pojemność (`editL4Club`, `checkColors`, `l4Form`), zapis w `game.editor.clubs[id] = { colors?, stadium?, cap? }`,
  datapack wersja 8 (`PACK_V` 8, `MIGRATE[7]`), stare paczki bez zmian. Test `tests/editorL4.test.mjs`.
- Barwy: 2 wymagane i 2 opcjonalne (3. i 4. na później, gra ich jeszcze nie używa); generator bierze 3. barwę z list
  właściciela (III i IV liga, 126 klubów z 3 barwami).

## Nov 26, 2026, profil A (komputer domowy), IV liga: potwierdzone nazwy 6 klubów (v1.25 Beta)
Zrobione: `RENAME4` i `ALIAS4` w `tools/build-lower-leagues.mjs` (identyfikatory bez zmian); barwy wszystkich 276 klubów,
stadiony 57. KP Piast Iłowa, Radomyślanka Radomyśl Wielki, Iskierka Śmierdnica, GKS Leśnik Manowo.

## Nov 26, 2026, profil A (komputer domowy), IV liga, etap 1: podgląd 16 grup (v1.25 Beta)
Zrobione (architekt Opus high; wdrożenie Opus high; sprawdzone):
- Nowa kariera: 16 grup IV ligi (14/16/18 drużyn) read only w `game.season.l4` (wyniki z siły, Poisson; ok. 76 ms na sezon,
  25 KB zapisu), terminarz na siatce III ligi, baraże wicemistrzów w makroregionach (9 i 13 czerwca), prawdziwe awanse
  (4 mistrzów zawsze, 5. miejsce dla zwycięzcy baraży, reszta przez utrzymania/dodatkowe spadki; III liga zawsze 72),
  spadki do właściwego województwa (`src/data/voivodeships.js`), poziom 6 („V liga” albo „klasa okręgowa”) z plików
  właściciela `src/data/V liga PL/*.txt` czytanych przy starcie (`src/data/level6.js`, offline w sw.js); beniaminek w
  `leagueState.extra`. Zakładka Rozgrywki, IV liga (Tabela, Kolejki, Baraże, karta klubu bez zawodników), 2 listy na sezon,
  archiwum mistrzów i ruchów. Stare zapisy bez IV ligi (jak dawniej). Barwy 270 klubów i 56 stadionów z listy właściciela.
- Kod: `src/season/fourthLeague.js`, `src/ui/fourthLeagueView.js`; opis `docs/iv-liga.md`; test `tests/fourthLeague.test.mjs`.
Zostało / dalej:
- etap 2 (grywalna grupa, przejęcie klubu z IV ligi) do dyskusji z właścicielem; 6 nazw z listy bez dopasowania
  (GKS/Cement Raciborowice, KP Piast Iłowa, Termalica II, Radomyślanka, Iskierka, Manowo) do potwierdzenia.

## Nov 26, 2026, profil A (komputer domowy), kluby AI: sprzedaż w długach, stałe dopłaty z rzadkimi tarapatami (v1.25 Beta)
Zrobione (decyzje właściciela):
- `distressSale` w `src/career/arrears.js`: klub AI w zaległościach wystawia co miesiąc do 2 najdroższych zawodników taniej
  o 10-20 % (`DEBT.sale`). Symulacja 4 sezonów: rozwiązań kontraktów z winy klubu 243 -> 194.
- Dopłaty do długów klubów AI stałe (bez limitu 3 sezonów); losowa odmowa właściciela po sezonie z dopłatą (`DEBT.bail`:
  0,8 % + 5 % x ciężkie sezony, maks. 15 %), ok. 1 klub AI w tarapatach na 3-6 sezonów. Opis: `docs/wlasciciele-i-dlugi.md`.
Zostało / dalej:
- POPRAWKI.txt (NIE PILNE 6): rozsądniejsze wydatki klubów AI, potem ograniczenie ukrytych dopłat.

## Nov 26, 2026, profil A (komputer domowy), właściciele i długi (v1.25 Beta)
Zrobione (eksperci finansów i prawa sportowego Sonnet medium; wdrożenie Opus high; sprawdzone):
- Nowe `src/career/ownership.js` (odejście właściciela na koniec sezonu: typ, cechy, x1,15 po słabych latach, mnożnik ligi;
  nowy właściciel losowy albo miasto; wycofanie miasta; `game.ownerOverride`, `ownerHist`, `ownerLog`) i
  `src/career/arrears.js` (zaległości w pensjach, wezwania, rozwiązania z winy klubu, zakaz transferów, -3 pkt co 2 mies.,
  licencja 31 marca / 30 czerwca, awaryjna kadra: rezerwy -2 klasy, juniorzy -3; `game.debt`), `src/ui/ownerDebtView.js`.
- Ujemne punkty w tabelach (`setPointDeductions`), licencja przed ruchami lig, media, panel w Klub, Finanse.
- Opis: `docs/wlasciciele-i-dlugi.md` (przepisy [DO SPRAWDZENIA]). Testy: `ownership`, `arrears`; `multiseason.test` dostosowany.
Zostało / dalej (do decyzji właściciela):
- symulacja 3 x 5 sezonów: zmian właściciela 6,1 na sezon (Ekstraklasa+1 Liga 2,5, cel 3-4), przejęć przez miasto 0,6
  (cel 1-2), wycofań miasta 3,1 (cel 0-1, głównie III liga), rozwiązań kontraktów 7-136 na sezon.
- kluby AI dalej z dopłatami do długów (najwyżej 3 ciężkie sezony), klub gracza bez nich; brak sprawdzenia w przeglądarce.

## Nov 25, 2026, profil A (komputer domowy), premia za podpis jako warunek (v1.25 Beta)
Zrobione (ekspert od kontraktów Sonnet medium; wdrożenie: ja):
- `SIGN_MIN`, `signOnMin`, `_signMin` w `src/career/negotiation.js`: zawodnik z powodem (twardy agent, wolny transfer,
  gwiazda, konkurencja, chciwość, ostatni duży kontrakt, chciwy młody talent) wymaga minimalnej premii za podpis
  (Ekstraklasa 4-15 pensji tygodniowych, niżej mniej, III/IV liga bez wymogu); 0 = kontroferta i spadek nastroju, drugi raz
  zerwanie. Klub AI dokłada premię. Pomiar: Ekstraklasa 58 %, 1 Liga 35 %, 2 Liga 16 %. Opis: `docs/negocjacje.md`.
- Testy: `tests/signOn.test.mjs`; w 4 starszych plikach testów negocjacji `SIGN_MIN.on = false`.

## Nov 25, 2026, profil A (komputer domowy), wersja v1.25 Beta
Właściciel zatwierdził v1.25 Beta. Lista zmian v1.25 (od wejścia v1.24 Beta):
- Nowość: raport obserwatora (skaut obserwuje zawodnika innej drużyny, raport z wykresami i rekomendacją).
- Nowość: oferty za zawodników innych klubów jak w rzeczywistości (zapytanie o cenę, raty, premie, procent od sprzedaży, namysł klubu).
- Nowość: zawodnik sam decyduje o transferze (czy chce rozmawiać, negocjacje, namysł, zamknięcie rozmów).
- Nowość: rola kapitana (spokój w meczach o stawkę, morale drużyny).
- Usprawniono mecz: brak zmian kosztuje (zmęczenie), nasycenie golami przy wysokim prowadzeniu, okrzyk „Nie odpuszczamy!”.
- Usprawniono balans: mniej kontuzji w meczach w tle, mniej żółtych kartek.
- Poprawiono: obietnice roli, menu zawodnika w Rozgrywkach i raporcie meczu, nastawienie zawodnika jako ocena dyrektora.

## Nov 25, 2026, profil A (komputer domowy), rola kapitana (v1.24 Beta)
Zrobione (ekspert psychologii sportu Sonnet medium; wdrożenie Opus high; sprawdzone):
- Nowe `src/engine/captain.js` (siła B z LID, OPA, PRF, KON, doświadczenia i persony; forma psychiczna M z morale, prośby
  o transfer, niezadowolenia, złamanej obietnicy, formy; E od -0,5 do 1) i `src/career/captaincy.js` (`game.captainLog`,
  `captainWeek`, `withClubCaptain`). W meczu przy stawce (derby, rywal, ranga, puchar, końcówka na styku): mniej fauli
  i kartek, strat, nerwów, szybszy powrót po straconym golu, wicekapitan x0,6; głód goli H + 0,08 E (zamiast premii LID).
  Morale: porażka x(1 - 0,1 E), dryf 0,3 + 0,1 E (zamiast `hasLeader`), seria porażek; pominięty lider traci morale,
  młody kapitan, częste zmiany opaski. Mecz w tle: lekki przechył przy stawce. Komunikaty w raporcie asystenta i odprawie.
- Pomiar: derby E 0,9 wobec 0,2: +0,033 pkt/mecz, faule -6,8 %, kartki -9,2 %; zwykłe mecze w szumie; morale po 4 porażkach
  +1,17. Opis: `docs/kapitan.md`. Test `tests/captain.test.mjs`.
Zostało / dalej:
- `f.derby` nie jest ustawiane w terminarzu, więc dawna premia derbowa morale w `afterMatchDelta` nie działa (kapitan
  używa nowej flagi `rival`); do decyzji właściciela.
- `tests/strzalki.test.mjs`: koszt strzałki `OP:b` niemierzalny (także na starym kodzie), sprawdzenie pominięte z komentarzem.

## Nov 25, 2026, profil A (komputer domowy), nasycenie golami (v1.24 Beta)
Zrobione (ekspert futbolu Sonnet medium; wdrożenie: ja):
- `SAT`, `hungerOf`, `teamHunger`, `satAct`, `satXg`: przy prowadzeniu 2+ drużyna rzadziej atakuje i słabiej wykańcza,
  zależnie od głodu goli zawodników na boisku (PRA, ambicja, profesjonalizm, LID, ego, KON, lider, los); nowy okrzyk
  „Nie odpuszczamy!” (też AI), „Więcej walki!” podnosi głód. Pomiar: +2 1,78 -> 1,59, +3 2,31 -> 1,81 gola/90.
  Opis w `docs/balans.md`.
- Progi dwóch testów A/B instrukcji poluzowane (na granicy szumu), wzorce złotego testu przeliczone.
Zostało / dalej:
- rola kapitana (projekt eksperta w scratchpad `nasycenie/kapitan.md`, zatwierdzone przez właściciela): wdrożenie.

## Nov 25, 2026, profil A (komputer domowy), krycie zmęczonej obrony przy stałych fragmentach (v1.24 Beta)
Zrobione (decyzja właściciela, propozycja eksperta):
- `spLapse` w `src/engine/match/core.js` (`FATIGUE.sp*`): od 70. min przy średniej kondycji obrony < 80 rośnie szansa na strzał
  po rożnym i xG po stałych fragmentach (4 % za punkt, maks. 30 %). Efekt mały (+0,005 straconego gola po 60. min bez zmian).
  Przeliczone wzorce złotego testu.

## Nov 25, 2026, profil A (komputer domowy), brak zmian w meczu kosztuje (v1.24 Beta)
Zrobione (ekspert futbolu i programista silnika: Sonnet medium; wdrożenie: ja):
- Nieliniowa kara kondycji z tolerancją zawodnika (`condPenalty`, `fatigueTolerance`, `FATIGUE.penQuad/tol`), w silniku,
  przy strzałach i w wyborze zmiennika AI; podpowiedź zmian w `matchdayView.js` z tą samą krzywą. Pomiar: drużyna bez
  zmian 1,562 pkt wobec 1,629 ze zmianami AI (było 1,642 wobec 1,597). Opis: `docs/zmeczenie.md`.
Zostało / dalej:
- stracone gole po 60. min nadal nie rosną przy braku zmian (pogoń AI otwiera grę); ewentualnie koncentracja przy stałych
  fragmentach po 70. min (propozycja eksperta, scratchpad `zmiany/`).

## Nov 25, 2026, profil A (komputer domowy), obietnice roli i żółte kartki (v1.24 Beta)
Zrobione:
- Obietnica roli: błąd, sparingi liczyły się do meczów klubu (`clubGames` w `moveWish.js`), więc grający dużo dostawali
  ostrzeżenia w lipcu i zimą; mecze opuszczone przez kontuzję lub pauzę nie liczą się (`p.season.miss`); próg z charakteru
  i losu (`promiseTolerance` w `negotiation.js`). Opis w `docs/negocjacje.md`.
- Żółte kartki -15 % (decyzja właściciela): pełny silnik `yellowPerFoul` 0,101, `otherYellowTick` 0,0024, `tacFoulYellow`
  0,72 (3,76 -> 3,13 na mecz), mecze w tle `YELLOW_H/A` 1,16 / 1,49 (3,31 -> 2,80). Testy: zakres kalibracji 2,7-3,7,
  przeliczone wzorce złotego testu (`playerInstr.test`), ziarno scenariusza w `situations.test` (rywal strzelał karnego).

## Nov 25, 2026, profil A (komputer domowy), mniej kontuzji w meczach w tle (v1.24 Beta)
Zrobione (decyzja właściciela):
- `QS.INJ` w `src/engine/quickSim.js`: 0,45 -> 0,19 kontuzji na drużynę w meczach w tle (liga i puchary). Pomiar: 0,373 na mecz
  (było ok. 0,9), średnio 25 dni. Pełny silnik bez zmian (ok. 0,52 na mecz). Opis w `docs/taktyka-i-urazy.md`.

## Nov 25, 2026, profil A (komputer domowy), nastawienie zawodnika jako ocena dyrektora (v1.24 Beta)
Zrobione (decyzja właściciela, opcja 2):
- `directorTalkView` i `DIR_VIEW` w `src/career/playerMind.js`: kafelek „Nastawienie” i kolumny list w Transferach pokazują
  bramkę rozmów z błędem dyrektora (RYN), stałym w oknie; `willWord` w `src/ui/transfersView.js`. Test w `playerMind.test`.

## Nov 25, 2026, profil A (komputer domowy), oferty, część 2: decyzja zawodnika (v1.24 Beta)
Zrobione (wdrożenie Opus high, sprawdzone):
- Nowy `src/career/playerMind.js` (`talkGate`, `timingValue`, `mindAccept`, `mindLockSpan`, `lockState`, `aiGate`):
  czy zawodnik chce rozmawiać (chętny / otwarty / do przekonania / niechętny / odmawia, szum z ziarna na okno),
  czynnik `timing` w `offerFactors.js`, adapter rund w `NegotiationSession` (`MIND`), namysł 3-5 dni (wolny 2-4) z ukrytą
  datą, zdarzenia (rodzina, konkurencja, morale, kontrakcja obecnego klubu), 2 ostatnie szanse, blokady 3-12 mies.
  (do otwarcia okna) i wcześniejsze otwarcie, uraza -0,3, `coSpurned`. Kluby AI: `aiGate` i pętla do 4 rund.
- Kalibracja: dyrektor wycenia zakup od Res (sprzeciw przy kluczowych 31 % -> 14 %), weto zarządu max(2 x wartość x skala,
  1,3 x Res) (16 % -> 7 %). 1 Liga 0,63: to wykupy umów od 1 lipca w średniej, ceny bez zmian.
- Test `tests/playerMind.test.mjs`, opis `docs/negocjacje.md` (Decyzja zawodnika przy transferze). `history.test`: próg
  zwolnionego trenera 15 meczów.
Zostało / dalej:
- kafelek „Nastawienie” na karcie pokazuje stary wskaźnik (może być „chętny” przy odmowie rozmów): decyzja właściciela.
- ziarno 7: prośby o transfer 209 -> 109 (ziarno 8: 182 -> 192), niepotwierdzone.

## Nov 25, 2026, profil A (komputer domowy), oferty klub-klub, część 1 (v1.24 Beta)
Zrobione (eksperci od transferów i psychologii zawodnika: Sonnet medium; wdrożenie Opus high; sprawdzone):
- Nowe `src/career/clubOffers.js` (`CO`, `inquire`, `importance`, `reservePrice`, `packageValue`, `resolveClubOffer`,
  `clubOffersDay`, `aiClubOffer`, `aiLoop`, `agreementOf`) i `src/ui/clubOffersView.js`: zapytanie o cenę w dowolnym
  momencie (odpowiedź stała 30 dni), „nie na sprzedaż” z indeksu ważności (>= 60, wyjątek 2,2 x Res z p = 25 %), cena
  wyjściowa 1,05-1,25 x Res, pakiet (raty 1-3, premie, procent od sprzedaży, termin przejścia), namysł klubu 3-7 dni
  bez daty, progi r = E/Res, 3 oferty gracza i 2 kontroferty, zerwanie 21-90 dni, porozumienie z 14 dniami na rozmowy
  z zawodnikiem (istniejący `tf-negotiate`), transakcja odroczona do okna ze zdarzeniami przed rejestracją.
- Kluby AI: pętla 1-4 rund (`aiLoop`), tylko gotówka i tylko w oknie; oferty AI za zawodników gracza bez zmian.
- Poprawki: sprzeciw dyrektora z jego wyceny przy złożeniu oferty (nie zdradza progu), `clauseAmount` (liczba albo obiekt).
- Test `tests/clubOffers.test.mjs`, opis `docs/transfery.md` (Oferty klub-klub). Projekty ekspertów: scratchpad `oferty/`.
Zostało / dalej:
- CZĘŚĆ 2 (zatwierdzona): mind flow zawodnika (czy rozmawia, rundy 3-4, namysł ze zdarzeniami i kontrakcją klubu,
  2 ostatnie szanse, zamknięcie 3-12 mies.), ukrycie daty decyzji zawodnika. Punkty styku: `agreementOf`, `tf-negotiate`,
  `proposals.accept`, `transferDeals.preRegistration`, `aiAfterAgreement`.
- Uwaga: uczciwa cena dyrektora liczona starym wzorem 1,45, a Res dla kluczowych zawodników dochodzi do 2-3 x wartości,
  więc sprzeciw i weto zarządu częstsze; 1 Liga: odstępne/wartość spadło z 0,95 do 0,63 (do kalibracji).

## Nov 25, 2026, profil A (komputer domowy), raport obserwatora: menu w raporcie meczu i stan w karcie (v1.24 Beta)
Zrobione:
- Okno raportu meczu: `data-pid` w ocenach i zdarzeniach (`ui/matchReportView.js`), menu zawodnika w oknie (`app.js`,
  `bindContextTrigger`: `container: dlg`, wybór zamyka okno).
- Mała karta zawodnika w okienku (`transferCardHtml`): „Obserwacja” albo „Raport z ...” (`obsFact`).
- Testy w `tests/matchReport.test.mjs` i `tests/observerReport.test.mjs`.

## Nov 25, 2026, profil A (komputer domowy), raport obserwatora: zagranica i wolni tylko przez okres (v1.24 Beta)
Zrobione (decyzja właściciela):
- `periodOnly` w `src/career/observerReport.js`: zawodnik za granicą albo wolny ma tylko tryb „Okres”; usunięte wymyślone
  mecze (`syntheticGame`, `OBS.synth`). Raport bez meczów, ocen i osi czasu, forma jednym zdaniem (`form.noMatches`).
- Właściciel zostawił błąd oceny w klubach AI (`OBS.ai.on`).

## Nov 25, 2026, profil A (komputer domowy), raport obserwatora (v1.24 Beta)
Zrobione (ekspert skautingu, redaktor tekstów i grafik: Sonnet medium; wdrożenie Opus high; sprawdzone):
- Nowe `src/career/observerReport.js` (`OBS`, system dnia `observe`), `src/ui/observerView.js`, `src/styles/observer.css`:
  zlecenie obserwacji zawodnika innej drużyny (1 mecz, 2-5 meczów, okres 2-6 tygodni), obserwuje wolny skaut, bez niego
  asystent; dokładność A = 0,45 OCE + 0,30 R + 0,15 DOS + 0,10 DAN, przedziały cech, wspólny błąd raportu, charakter od
  3 meczów / 4 tygodni. Raport z wykresami (przedziały, porównanie z naszym, forma, profil, werdykt, rekomendacja, rynek),
  ważny 60 dni, list w Poczcie, panel Obserwacje w Transfery, Skauting. Koszt zagranicą 3 000 zł za mecz, 8 000 zł za tydzień.
- Menu pod prawym przyciskiem na zawodniku innej drużyny także w Rozgrywkach i Poczcie (widok `club` w `menuView`).
- Kluby AI: `aiSeenOvr` w `aiBuy` (`transfers.js`), błąd oceny z ich sztabu (wyłącznik `OBS.ai.on`).
- Test `tests/observerReport.test.mjs`, opis `docs/raport-obserwatora.md`. Projekt i makieta: ekspert, redaktor, grafik.
Zostało / dalej:
- menu w oknie raportu meczu (nazwiska bez `data-pid`); stan obserwacji w małej karcie zawodnika w okienku.

## Nov 24, 2026, profil A (komputer domowy), wersja v1.24 Beta
Właściciel zatwierdził v1.24 Beta (`src/config/version.js`). Lista zmian v1.24 (wszystko od wejścia v1.23 Beta, Nov 21, 2026):
- Poprawiono: nagłówek „bohater meczu” po porażce, liczenie czystych kont bramkarzy, okno „Gra wstrzymana” na tablecie i telefonie.
- Usprawniono sparingi: więcej rywali z Polski i z zagranicy, rywale na obozach za granicą, pełna ławka do rotacji.
- Usprawniono mecz: oceny na żywo w oknie zmian i taktyki.
- Usprawniono transfery: oferty za zawodników z listy zależne od ceny, lista życzeń, rozmowy z wolnymi zawodnikami po zamknięciu okna.
- Usprawniono zachowanie zawodników: aklimatyzacja nowych, prośby o odejście dopiero po roku, rozliczanie obietnic z kontraktu.
- Usprawniono finanse: zmienne pieniądze właściciela co sezon, wypłata premii z kontraktów.
- Karta zawodnika pokazuje lepszą nogę i premie w sezonie.
- Nowość: dyrektor sportowy w każdym klubie (atrybuty, podpowiedzi w rozmowach, sprzeciw przy przepłacie lub zbyt taniej sprzedaży, odejścia i zwolnienia).
- Nowość: rozmowa z prezesem o zmianie dyrektora sportowego; w Klub, Zarząd karta właściciela i dyrektora.
- Usprawniono zarząd: rozliczenie warunku z końca sezonu z wyczuciem.
- Usprawniono zachowanie zawodników: pamięć odrzuconych ofert i podwyżek, rzadsze prośby o transfer w niższych ligach.
- Usprawniono obsługę: menu pod prawym przyciskiem i profil w okienku w Pulpicie i Treningu.

## Nov 24, 2026, profil A (komputer domowy), premie domyślne w kontraktach (v1.23 Beta)
Zrobione (na prośbę właściciela):
- `DEFAULT_BONUS` i `contractBonusOf` w `src/career/contractBonus.js`: kontrakt bez `contract.bonus` (kadry z generatora,
  kontrakty bez negocjacji premii) ma premie domyślne z pensji tygodniowej (gol 10/6/4 %, asysta 4/4/2 %, czyste konto
  BR 4 %, obrońca 3 %, występ 2 %), liczone w locie, bez migracji zapisu. Wypłata i karta zawodnika używają tej funkcji.

## Nov 24, 2026, profil A (komputer domowy), wypłata premii z kontraktów (v1.23 Beta)
Zrobione (ekspert Sonnet medium, wdrożenie Sonnet medium, sprawdzone):
- Nowy `src/career/contractBonus.js` (`CONTRACT_BONUS`, `bonusMultiplier`, `bonusContext`, `bonusFor`, `accrueBonus`), hak w
  `applyResult` (`src/season/season.js`): po meczu o stawkę (bez sparingów i drugich drużyn) premie z `contract.bonus`
  (gol, asysta, występ: pełna od 45 min, połowa krócej; czyste konto BR/ŚO/BO/WB od 45 min w 90 minutach), mnożniki
  UEFA 1,5 / faza pucharowa 2, finał PP 1,5. Należność `finance.clubs[id].bonusDue`, wypłata 1. dnia miesiąca jako
  „Premie zawodników” (`financeDay`), przechodzi przez zmianę sezonu. Płaci klub meczu (wypożyczony: klub biorący).
- `p.season.bonus` i wiersz „Premie w sezonie” na karcie zawodnika (`squadView.js`). Test `tests/contractBonus.test.mjs`.
Zostało / dalej:
- zawodnicy startowi (z generatora) nie mają premii w kontraktach, mają je tylko kontrakty negocjowane w grze
  (Ekstraklasa ok. 0,3 % pensji w sezonie; gdyby wszyscy mieli premie domyślne: ok. 1,7 %).

## Nov 24, 2026, profil A (komputer domowy), wolni poza oknem: wyższe szanse AI i pensje w budżecie (v1.23 Beta)
Zrobione (na prośbę właściciela):
- `LATE_JOIN.chance` w `src/career/lateJoins.js`: 12/20/20/12 % (Ekstraklasa, 1 Liga, 2 Liga, III liga), długa kontuzja
  w cienkiej grupie od 28 dni. Symulacja (ziarno 5, sezon): 9 podpisów AI poza oknem (Ekstraklasa 6, 1 Liga 3).
- Pensje zawodników czekających na dołączenie odliczone od wolnego budżetu płac: `finance.clubs[id].joinWages`
  (`syncJoinWages` przy rezerwacji, zerwaniu i codziennie w `ensureJoins`), odejmowane w `wageRoom` (`finance.js`).
Zostało / dalej:
- 2 Liga i III liga prawie bez podpisów poza oknem (kadry rzadko mają braki).

## Nov 24, 2026, profil A (komputer domowy), wolni zawodnicy poza oknem (v1.23 Beta)
Zrobione (ekspert Sonnet medium, wdrożenie Opus high, sprawdzone):
- Nowy `src/career/lateJoins.js`: wolny po zamknięciu okna (`lateFree`, przeniesione z UI) nie jest blokowany do rozmów;
  zgoda zawodnika (`accept` w `proposals.js`) daje umowę z dołączeniem w dniu otwarcia okna (`game.market.joins`,
  `p.joinOn`): bez klubu, bez gry i pensji, zajęty dla innych, liczy się do limitu kadry (`squadCount`).
  `joinsDay` w dniu dołączenia: limit kadry, kontuzja > 90 dni, testy medyczne 3 % (po 32. r.ż. 6 %), inaczej `completeTransfer`.
- Kluby AI poza oknem (`aiLateWeek`, poniedziałki): tylko przy potrzebie (mniej niż 2 zdrowych bramkarzy, brak w kadrze,
  kontuzje: poniżej minimum na mecz albo ponad 42 dni i poniżej minimum kadry), szanse wg ligi 3/8/7/3,5 %, bramkarz 40 %.
  Zwykły wolny dołącza od razu, wolny po zamknięciu okna w dniu otwarcia. Symulacja (ziarno 5, sezon): 4 propozycje AI.
- `retireFreeAgents` i zmiana sezonu oszczędzają zawodników z umową. Listy do gracza, status na karcie, panel w W toku.
- Test `tests/lateFree.test.mjs`, opis `docs/transfery.md` (Wolni zawodnicy poza oknem).
Zostało / dalej:
- pensje zarezerwowanych nie wchodzą do ogólnego `wageRoom` gracza (tylko w logice AI); podpisy AI poza oknem nie trafiają do listu „Transfery tygodnia”.

## Nov 24, 2026, profil A (komputer domowy), rotacja ławki przed sparingiem (v1.23 Beta)
Zrobione (agent Sonnet medium, sprawdzone):
- Przed sparingiem ławka w Skład i taktyka ma 14 miejsc, a dobrani przez grę rezerwowi są zwykłą ławką gracza (przesuwanie,
  zamiany z jedenastką, usuwanie, dodawanie). Wcześniej były tylko do podglądu (wiersze „dobrany na sparing”).
- `syncFriendlyBench` (`src/match/matchday.js`): raz na sparing (`tactics.friendlyFor`) dopisuje dobranych (`tactics.friendlyExtra`);
  przed meczem o stawkę ci zawodnicy schodzą pierwsi, ławka wraca do limitu ligi, zmiany gracza zostają.
  `benchSizeFor` w `src/app.js` daje 14 przed sparingiem (`leagueBenchSizeFor` to limit ligi). `matchTacticsFor` nie dopełnia
  już ławki ustawionej przez gracza (zdjęci z ławki nie wracają w meczu).
- Testy `tests/friendlyUi.test.mjs`, opis `docs/sparingi-i-karne.md`.

## Nov 24, 2026, profil A (komputer domowy), zmienne pieniądze właściciela na sezon (v1.23 Beta)
Zrobione:
- Nowy `src/career/ownerFunding.js` (`OWNER_FUND`, `seasonVerdict`, `ownerSeasonMul`): od 2. sezonu dopłata = baza z danych
  x mnożnik (nastrój z pamięcią, wynik wobec oczekiwań, awans, spadek, puchary, ambicja, zacisk, sufit zasobności),
  skarbiec o połowę zmiany. Konsultacja z ekspertem (Sonnet medium).
- `initClub` (`src/career/finance.js`) przyjmuje `opts.ownerMul`; `src/season/rollover.js` liczy mnożnik (`ownerFundingFor`)
  i wysyła graczowi list (`ownerFundingMessage`). Nastrój w `game.ownerMood` (stare zapisy: brak pola = 0).
- Test `tests/ownerFunding.test.mjs`, opis `docs/finanse.md` (Pieniądze właściciela na sezon).
Zostało / dalej:
- propozycje eksperta bez wdrożenia: zmiana właściciela, kryzys właściciela jako zdarzenie.

## Nov 24, 2026, profil A (komputer domowy), sprawdzenie finansów właścicieli (v1.23 Beta)
Zrobione (bez zmian w grze):
- `POPRAWKI.txt`: czy pieniądze właściciela dla klubu są sztywne. Wynik (agent Haiku low, zweryfikowane): kwoty są
  sztywne. Dopłata i skarbiec to stałe z `src/data/finanse_klubow.js` (`own(typ, kto, doplata, skarbiec)`), w planie
  sezonu `clubPlan` (`src/career/finance.js`), dopłata co miesiąc 1/12, skarbiec na start sezonu; zasobność wyliczana
  z tych kwot (`ownerWealth`, `src/career/owners.js`). Los tylko w decyzjach: prośby do zarządu (+-5 pkt), częściowa
  wypłata przy warunku (szansa z cierpliwości i temperamentu, 35-65 % kwoty), zgoda zarządu i miasta na inwestycje.
  Brak cech „hojność”, „rozrzutność” i zmienności kwot z sezonu na sezon.
Zostało / dalej:
- propozycja do decyzji właściciela: dopłata i skarbiec na sezon = kwota z danych x los zależny od cech właściciela
  (ambicja, temperament) i wyników klubu.

## Nov 24, 2026, profil A (komputer domowy), rywale na obozie za granicą (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt` (do sprawdzenia: brak rywali na obozie zimowym w 4. sezonie): przyczyną nie był kalendarz kolejnych
  sezonów (pomiar 2026-2029 poprawny), tylko obóz za granicą (bez polskich klubów, z zagranicy tylko kraj obozu).
  Teraz polskie kluby na obozie i goście z całej Europy, głównie podobnego i niższego poziomu, rzadko silniejszy
  (`campGuests` w `src/training/friendlies.js`, `FRIENDLY` w `src/training/config.js`, testy `tests/friendlyPartners.test.mjs`,
  `tests/camps.test.mjs`, opis `docs/sparingi-i-karne.md`). Bez agenta (profil A, Opus), za zgodą właściciela.
Decyzje i pułapki:
- Właściciel: na obozach bywają drużyny z całej Europy (np. San Marino, Luksemburg): słabszy klub dostaje niższą półkę,
  silniejszy rywal tylko czasem.
Zostało / dalej:
- sprawdzenie finansów właścicieli (Haiku low), premie z kontraktów, oferty za zawodników innych klubów, menu obserwatora.

## Nov 24, 2026, profil A (komputer domowy), okno „Gra wstrzymana” w meczu (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`: okno z propozycjami asystenta po czerwonej kartce i urazie mieści się na tablecie i telefonie
  (`position: fixed`, limit wysokości, przewijana treść) i nie pojawia się bez asystenta w sztabie
  (`src/ui/matchdayView.js` `haltMode`, `hasAssistant`; `src/styles/matchday.css`; test w `tests/matchLiveUi.test.mjs`;
  opis `docs/odprawy-studio.md`). Zrzuty z prawdziwego meczu: tablet pion i poziom, telefon, z asystentem i bez.
- Model: Sonnet, wysiłek medium (zgoda właściciela); sprawdzenie i zrzuty: profil A.
Decyzje i pułapki:
- Zdarzenia zatrzymujące mecz (czerwona kartka, uraz) nie wymagają decyzji: silnik gra dalej, więc bez asystenta okna
  nie ma. Jedyna sytuacja decyzyjna to przypomnienie o bramkarzu przed karnymi (okno bez propozycji).
Zostało / dalej:
- sprawdzenie finansów właścicieli (Haiku low); później obozy zimowe w kolejnych sezonach, premie z kontraktów,
  oferty za zawodników innych klubów i menu obserwatora (większe).

## Nov 24, 2026, profil A (komputer domowy), więcej rywali do sparingów (v1.23 Beta)
Zrobione:
- Prośba właściciela (spoza `POPRAWKI.txt`): dłuższa lista rywali do sparingów: do 16 polskich (także o ligę wyżej,
  wyżej tylko z regionu, kilka z niższych lig) i do 8 zagranicznych (więcej krajów, bez Białorusi, tylko dla
  Ekstraklasy i 1 Ligi poza obozem), grupy Polska i Zagranica w widoku (`src/training/friendlies.js`,
  `src/training/config.js`, `src/ui/trainingView.js`, `src/styles/training.css`, test `tests/friendlyPartners.test.mjs`,
  opis `docs/sparingi-i-karne.md`). Bez agenta (profil A, Opus), za zgodą właściciela.
Zostało / dalej:
- okno sugestii zmian w meczu na tablecie i bez asystenta (Sonnet medium), sprawdzenie finansów właścicieli (Haiku low).

## Nov 24, 2026, profil A (komputer domowy), czyste konta bramkarzy (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`: czyste konta bramkarzy były zawsze 0, bo nic ich nie liczyło. Teraz liczone po meczu o punkty
  (bramkarz 60+ minut, drużyna bez straconego gola), w Kadrze i w kolumnie „CK” karty bramkarza
  (`src/season/season.js`, `src/season/history.js`, `src/ui/playerStatsView.js`, test `tests/cleanSheets.test.mjs`,
  opis `docs/historia-i-statystyki.md`). Bez agenta (profil A, Opus), za zgodą właściciela.
Decyzje i pułapki:
- Właściciel: przy błędach „widok nie pokazuje” najpierw sprawdzić, czy dane w ogóle są liczone.
- Premie z kontraktów (`contract.bonus`) nie są wypłacane nigdzie; dopisane do `POPRAWKI.txt` jako nowa pozycja.
Zostało / dalej:
- okno sugestii zmian na tablecie i bez asystenta (Sonnet medium), sprawdzenie finansów właścicieli (Haiku low).

## Nov 24, 2026, profil A (komputer domowy), oceny w oknie Zmiany i taktyka (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`: w oknie Zmiany i taktyka (także w przerwie) przy każdym zawodniku ocena na żywo jak na liście składu
  (`managePanel` w `src/ui/matchdayView.js`, kolumna w `src/styles/matchday.css`, test `tests/manageRatings.test.mjs`).
  Zrzuty PC i telefon z prawdziwego meczu (strona testowa z `mountMatchday`, bez zapisu gry).
- Model: Haiku, wysiłek low (zgoda właściciela); sprawdzenie i zrzuty: profil A.
Decyzje i pułapki:
- Żetony na boisku bez oceny (za małe), ocena w liście zawodników okna.
- Podgląd ekranu meczu bez kariery: strona z `mountMatchday(app, { game, fixture, save: () => {}, ... })`,
  potem toBriefing, speech:pre, kickoff, skip (wynik do przerwy), dlg:manage.
Zostało / dalej:
- czyste konta bramkarzy (Sonnet medium), okno sugestii zmian na tablecie i bez asystenta (Sonnet medium),
  sprawdzenie finansów właścicieli (Haiku low).

## Nov 24, 2026, profil A (komputer domowy), nagłówek o bohaterze po porażce (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`: zawodnik gracza nie dostaje już nagłówka „Gol w końcówce! … bohaterem” po przegranym meczu
  (bramka decydująca tylko zwycięzcy, `src/match/studio.js`, test w `tests/briefings.test.mjs`, opis w
  `docs/odprawy-studio.md`). Bez agenta (profil A, Opus), za zgodą właściciela.
- Pozycje zrobione w `POPRAWKI.txt` (plik lokalny właściciela, poza repozytorium) są przekreślone `~~…~~` z dopiskiem
  „ZROBIONE Nov 24, 2026”.
Decyzje i pułapki:
- Właściciel: duże zadania (oferty za zawodników innych klubów) później, najpierw mniejsze z listy.
Zostało / dalej (kolejność uzgodniona z właścicielem, modele do zgody przy każdym zadaniu):
- oceny w przerwie w oknie zmian i taktyki (Haiku low), czyste konta bramkarzy (Sonnet medium), okno sugestii zmian
  na tablecie i bez asystenta (Sonnet medium), sprawdzenie finansów właścicieli (Haiku low).

## Nov 24, 2026, profil A (komputer domowy), lista życzeń (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`, zadanie 5: lista życzeń gracza dla dowolnych zawodników spoza kadry (`src/career/wishlist.js`,
  `src/ui/transfersView.js`, `src/ui/playerMenus.js`, `src/ui/squadView.js`, `src/app.js`, `src/styles/transfers.css`,
  test `tests/wishlist.test.mjs`, opis `docs/transfery.md` „Lista życzeń gracza”).
- Model: Sonnet, wysiłek medium (zgoda właściciela); poprawki i zrzuty: profil A (bez kolumny „Dodano” i z przyciskiem ×,
  żeby tabela mieściła się na PC bez przewijania; własny zawodnik wypożyczony do innego klubu nie trafia na listę).
Decyzje i pułapki:
- Lista życzeń jest wyborem na liście Rynku (obok Wyszukaj), nie szóstą podzakładką: test Skautingu wymaga 5 podzakładek.
- Menu zawodnika innego klubu ma o jedną pozycję więcej (test `contextMenu` poprawiony).
Zostało / dalej:
- Zadanie 6 z `POPRAWKI.txt`: oferty za zawodników innych klubów (nie tylko z listy transferowej).

## Nov 24, 2026, profil A (komputer domowy), lepsza noga w karcie w okienku (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`, zadanie 4: fakt „Noga” (Lewa, Prawa, Obie, jak w profilu) w karcie zawodnika w okienku:
  Skład i taktyka (`src/ui/tacticsView.js`), mecz (`src/ui/matchdayView.js`), Transfery (`src/ui/transfersView.js`);
  `footLabel` eksportowany z `src/ui/squadView.js`. Zrzuty PC i telefon sprawdzone.
- Model: Haiku, wysiłek low (zgoda właściciela); sprawdzenie i zrzuty: profil A.
Decyzje i pułapki:
- Noga widoczna także w karcie kandydata skauta (jak w profilu zawodnika innego klubu).
Zostało / dalej:
- Zadanie 5 z `POPRAWKI.txt`: lista życzeń gracza (zawodnicy obserwowani).

## Nov 24, 2026, profil A (komputer domowy), okres aklimatyzacji nowego zawodnika (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`, zadanie 3: okres aklimatyzacji po zmianie klubu, po decyzji właściciela co najmniej rok
  (12-16 miesięcy): nowy zawodnik nie prosi o transfer, chyba że klub złamie obietnicę roli z kontraktu (obietnica
  rozliczana co miesiąc od Nov 24, 2026, wcześniej `applyPromiseCheck` nie był wywoływany); kluby AI rzadziej składają
  oferty za świeżo kupionego (`ACCLIM`, `acclimUntil` w `src/career/wishMemory.js`, `src/career/moveWish.js`, `src/career/transfers.js`,
  test `tests/acclimatization.test.mjs`, opis `docs/transfery.md` „Okres aklimatyzacji nowego zawodnika”).
- Modele (zgoda właściciela): ekspert piłkarski Sonnet medium (burza mózgów), wdrożenie Opus (profil A).
Decyzje i pułapki:
- Pomiar: przed poprawką świeżo kupieni prosili po odrzuconej ofercie częściej niż zawodnicy z długim stażem (82 wobec 75 na 160).
- Pierwsza wersja (3-8 miesięcy) poprawiona tego samego dnia na prośbę właściciela: „co najmniej po roku, chyba że trener
  obiecał skład i nie daje grać”.
- Propozycje eksperta niewdrożone (wykup z wypożyczenia, zwolniony trener) w `docs/transfery.md`.
Zostało / dalej:
- Zadanie 4 z `POPRAWKI.txt`: w karcie zawodnika w okienku brakuje lepszej nogi.

## Nov 24, 2026, profil A (komputer domowy), ławka sparingu w Skład i taktyka (v1.23 Beta)
Zrobione:
- `POPRAWKI.txt`, zadanie 2: Skład i taktyka przed sparingiem pokazuje całą ławkę sparingu (do 14), dobranych przez
  grę z podpisem „dobrany na sparing”, licznik „x z 14” (`src/ui/tacticsView.js`, `src/app.js`, `src/styles/app.css`,
  test w `tests/tacticsView.test.mjs`, opis `docs/sparingi-i-karne.md`).
- Model: Sonnet, wysiłek medium (zgoda właściciela), sprawdzenie i poprawki wyglądu: profil A.
Decyzje i pułapki:
- Właściciel zatwierdza model do każdego zadania przed startem (podać model i wysiłek, czekać na zgodę).
- Agent zamienił końce linii w `src/ui/tacticsView.js` (CRLF na LF, diff 663 linii); przywrócone CRLF. Po pracy agenta
  sprawdzać `git diff --stat` i format końców linii.
- Edytować da się nadal tylko miejsca ławki gracza; dobranych na sparing gracz nie zmienia (zasady bez zmian).
- Wiersz dobranego na sparing ma puste miejsce w kolumnie × (`tp-row__x--none`), żeby kolumny ławki były wyrównane
  (uwaga właściciela ze zrzutu ekranu).
Zostało / dalej:
- Zadanie 3 z `POPRAWKI.txt`: nowo podpisany zawodnik zbyt szybko chce odchodzić (okres aklimatyzacji + RNG).

## Nov 24, 2026, profil A (komputer domowy), oferty za zawodników z listy transferowej (v1.23 Beta)
Zrobione:
- Lista poprawek właściciela `POPRAWKI.txt` (lokalnie w katalogu repo, robione po jednym zadaniu), zadanie 1:
  kluby AI składają oferty za zawodników z listy transferowej gracza zależnie od ceny wobec wartości, wieku,
  kontraktu, budżetu płac i potrzeb kupca (`USER_OFFERS` w `src/career/transfers.js`, opis `docs/transfery.md`,
  test `tests/userOffers.test.mjs`). Kalibracja z ekspertem od rynku transferowego (agent Sonnet, medium).
Decyzje i pułapki:
- Właściciel: logikę transferów i futbolu konsultować z ekspertem (burza mózgów), model dobierać do zadania.
- Wcześniej wystawiony zawodnik mógł nie być w ogóle rozpatrzony (losowa ósemka kadry).
- Kupcy z zagranicy (`foreignMarket.js`) nie zmienieni: przy cenie 130 % dają ok. połowę ofert.
Zostało / dalej:
- Kolejne zadania z `POPRAWKI.txt` (następne: ławka w sparingach pokazuje tylko 9 rezerwowych).

## Nov 22, 2026, profil A (chmura), rozmowa z prezesem waży więcej (v1.23 Beta)
Zrobione:
- Scalony panel Zarządu, quiz prezesa, sztab do 12 (2480dd1).
- Rozmowa z prezesem waży więcej: S = punktacja + 1,5 Q (było 0,8) i działa jak sito: Q <= -6 najwyżej zgoda
  warunkowa, Q <= -10 zawsze odmowa, Q >= 8 podnosi odmowę do zgody warunkowej (gdy S >= 0). Opis w
  `docs/dyrektor-sportowy.md`, test w `tests/presidentQuiz.test.mjs`.
Decyzje i pułapki:
- Właściciel: „podrasuj trochę”; wcześniej przy zaufaniu 99 zarząd zgadzał się nawet po słabej rozmowie.
- Commity zostają z adresem jacekborucz@gmail.com mimo komunikatu hooka o „Unverified” (decyzja właściciela).
Zostało / dalej:
- Do decyzji: przeliczenie starego sztabu x 11/16 zamiast samego przycięcia do 12.

## Nov 22, 2026, agent (worktree, gałąź do scalenia), Zarząd klubu, rozmowa z prezesem, sztab 1-12 (v1.23 Beta)
Zrobione:
- Klub, Zarząd: panel „Zarząd klubu” na wolnym miejscu pod oceną zarządu (PC: cała szerokość pod Kibicami i Karierą,
  telefon: po Karierze): karta właściciela i prezesa (typ, opis, 5 cech z paskami) i dyrektora (jakość, umowa, pensja,
  staż, 4 atrybuty), tylko podgląd (`boardPeoplePanel` w `src/ui/boardRequestsView.js`, `boardView(game, { extra })`).
- Prośba „Poproś o zmianę dyrektora”, przycisk „Poproś o zmianę” otwiera rozmowę z prezesem (`src/career/presidentQuiz.js`,
  okno `src/ui/presidentQuizView.js`, `<dialog id="pqDlg">` w `app.js`, akcje `pq-*`): 4-5 pytań z `src/data/prezesQuiz.js`,
  dane z 6-12 miesięcy (wyniki, przepłaty, sprzeciwy, wypożyczenia), ton z cech, reakcje, kłamstwo kosztuje. Decyzja:
  S + 0,8 Q, zgoda od 10, warunkowa od 6 (ocena po 182 dniach, `reviewDirector`, `R.dirReview`), odmowa; Q <= -6: -1
  zaufania. Esc przed decyzją = prośba niezłożona. Teksty redaktora poprawione (odmiana, nazwiska w mianowniku, `reactionElse`).
- Sztab 1-12 (wszystkie role poza fizjoterapeutą i dyrektorem): generowanie, lista wolnych, wolni skauci, rozwój, migracja
  (`game.staff.attrs = 3`), edytor i datapack v7 (`MIGRATE[6]`). Efekty, progi i pensje na skali 1-20 przez `staffEff`
  (12 = dawne 17), widok `game.training.staff` na skali efektów (`qs` do pokazania). Pomiar: `docs/sztab.md` rozdz. 7.
- Wartości sztabu w liczbach całkowitych (Trening, Sztab: jakość roli i „Atrybuty roli”, raport drużyny, edytor; karta
  trenera AI w widoku klubu już bez ułamków).
- Testy: `tests/presidentQuiz.test.mjs` (9), `tests/staffCap.test.mjs` (6), poprawki w staffMarket, staffAttrs, scoutOps,
  editor, director, weeklyTodo.
Decyzje i pułapki:
- Prośba „przytnij do 12” wdrożona jako przeliczenie x 11/16 z przycięciem (samo przycięcie dałoby 12 prawie całej
  Ekstraklasie i zmieniłoby efekty); do potwierdzenia przez właściciela.
- Kod ról sztabu czytający osoby (`p.q`, `p.a`) jest na skali 1-12, a widok i efekty na 1-20: nowy kod liczący efekt
  z osoby musi użyć `staffEff(rola, wartość)`.
- `staffMarket.js` i `tests/staffMarket.test.mjs` nadal CRLF, `tests/editor.test.mjs` mieszane końce linii.
Zostało / dalej:
- Do decyzji: przeliczenie zamiast przycięcia; progi decyzji po rozmowie (10 / 6, 0,8 Q) bez symulacji wielu próśb.

## Nov 21, 2026, agent (worktree, gałąź do scalenia), sprzeciw i rotacja dyrektorów sportowych (v1.23 Beta)
Zrobione:
- Sprzeciw dyrektora klubu gracza (`docs/dyrektor-sportowy.md` rozdz. 9): kupno z odstępnym (przepłata od 25 % wobec
  wyceny dyrektora z błędem RYN) i sprzedaż (od 25 % poniżej wartości), szansa z różnicy i KAD, jeden rzut na
  zawodnika w pół sezonu, bez cudzych ofert, weto zarządu ma pierwszeństwo. Decyzje: wycofuję się, renegocjacja
  (NEG, 5-15 %, porażka: druga strona przy swojej kwocie, 8 % zrywa), nalegam (zaufanie -1/-2/-3, historia
  `game.board.requests.dirLog`, panel w Klub, Zarząd). Okno w karcie zawodnika i w Ofertach (`tf-dir`), list z decyzją
  przy ofercie z poczty (`dirObjection` w `careerSystem.js`). Kod: `director.js`, `transfers.js` (`answerDirector`).
- Rotacja (`src/career/directorRotation.js`, rozdz. 10): podebrania przez kluby AI (zasady sztabu, blokada zarządu 50 %),
  rezygnacje 2,5 %, zwolnienia przez właściciela 2 % na klub w sezonie, listy do gracza, liczniki `game.staff.dirRot`.
  Na sezon średnio 4,3 podebrania, 3,1 rezygnacji, 3,2 zwolnienia (rozdz. 11).
- Wakat w klubie AI (`aiDirectorWeek`): dyrektor na poziomie ligi (ponad średnią + 1 bez przewagi).
- Testy: `tests/directorObjection.test.mjs` (8); `tests/transferDeals.test.mjs`: oferta z zagranicy z `dirOk`.
Decyzje i pułapki:
- W październiku okno jest zamknięte: sprzeciw przy kupnie sprawdzony w przeglądarce na zapisie z lutego.
- `staffMarket.js` nadal CRLF; nowe eksporty: `toPool`, `removePerson`, `dropDirector`, `aiWage`, `poachBlocker`,
  `ownerLetter`, `closeHist`, `logDirectorMove`.
Zostało / dalej (do decyzji właściciela):
- Sprzeciw przy bardzo drogim kontrakcie (pensja) niewdrożony; Negocjacje dyrektorów Ekstraklasy +0,9 po 3 sezonach.

## Nov 21, 2026, profil A (chmura), dyrektor sportowy i warunek zarządu (v1.23 Beta)
Zrobione:
- Scalony dyrektor sportowy (27f2aae): opis w `docs/dyrektor-sportowy.md`.
- Błąd: spełniony warunek budżetu płac (1. miejsce) dawał list „Bez podwyżki” z karą -1, gdy płace przekraczały 80 %
  przychodów, a właściciel nie dopłacił. Teraz reakcja zarządu zależy od wyniku i właściciela (`condFinal`, opis
  w `docs/finanse.md`): cel = pieniądze w granicach finansów albo uczciwe wyjaśnienie bez kary; blisko celu = część
  kwoty albo wyrozumiałość (cechy właściciela, zaufanie, los); daleko = bez pieniędzy.
Zostało / dalej:
- Do decyzji z raportu dyrektora: NEG dyrektora gracza bez efektu dla gracza, podbieranie dyrektorów przez AI.

## Nov 21, 2026, agent (worktree, gałąź do scalenia), dyrektor sportowy w sztabie (v1.23 Beta)
Zrobione:
- Dyrektor sportowy jako osoba w każdym klubie z kadrą (gracz i AI): rola `dyrektor`, osobny slot poza limitem
  osób, pensja w budżecie sztabu, 4 atrybuty NEG, RYN, SIE, KAD (`ROLE_ATTRS.dyrektor`). Stan w `game.staff`
  (`dir`, `dirPool`, `dirInit`, `dirYear`, `dirIntro`), wpływ atrybutów w nowym `src/career/director.js`.
- Migracja: NEG = dawny `game.clubNeg[klub].n` (rozkład dokładnie dawny), `clubNegotiation` czyta dyrektora (wakat 5),
  `staffBase` += pensja dyrektora (pierwszy dzień neutralny). `negSeason` woła `directorSeason` (zmiany przez osoby,
  dawne szanse i limit 3 na ligę, zwolniony na listę wolnych), lista 12-16 wolnych dyrektorów.
- Efekty: RYN błąd wyceny AI (`askingPrice`, `aiBuy`) i widełki pensji w rozmowach gracza (`hidden.minOwn`, pokrycie
  ok. 90 %); SIE wypożyczenia gracza i kolejność AI w `marketWeek` (waga 0,025 po kalibracji); KAD spór z trenerem
  rezerw i `feeMul` w `aiNegotiate` (zakupy, oferty, przedłużenia AI z NEG).
- Decyzja właściciela w trakcie pracy: o dyrektorze klubu gracza decyduje zarząd. Gracz tylko prosi o zmianę
  (nowa prośba `director` w `boardRequests.js`, `directorScore`, opcjonalny kandydat, list z powodem odmowy).
  Karta w Trening, Sztab tylko do podglądu; rynek dyrektorów do podglądu; zarząd zmienia dyrektora 1 lipca jak AI
  i sam obsadza wakat (list).
- Listy „Dyrektor sportowy” podpisane imieniem dyrektora (wakat: Zarząd), `registerMailHook` w `gameLoop.js`.
- Datapack v6 (rola `dyrektor` w `staff`), edytor, `tools/check-datapack.mjs`; `tools/negocjacje-fair.mjs` z tabelami
  NEG, KAD, SIE, razem i RYN; `tools/transfery-kalibracja.mjs` pokazuje NEG dyrektorów wg ligi.
- Testy: `tests/director.test.mjs` (12), poprawki w offerFactors, staffMarket, staffView, staffAttrs, reserves,
  boardRequests, scoutOps. Dokumentacja: `docs/dyrektor-sportowy.md` (kalibracja w rozdz. 7).
Decyzje i pułapki:
- `src/career/staffMarket.js` ma końce linii CRLF (zachowane).
- Cykl importów `clubNegotiation` <-> `staffMarket` (tylko wywołania w funkcjach); `negSeason` nie woła `ensureStaff`,
  bo w czasie rollover `staffNewSeason` jeszcze nie przeszedł.
- Widełki: obcięcie b do ±x z planu dawałoby prawie 100 % pokrycia, więc sd = x / 1,645 i obcięcie ±1,5x.
Zostało / dalej (do decyzji właściciela):
- NEG dyrektora gracza nic graczowi nie daje; błąd wyceny przy RYN 10 to 12,9 %; kluby AI nie podbierają dyrektorów;
  progi prośby o zmianę dyrektora (S 10, kandydat 75 %) bez symulacji wielu sezonów.

## Nov 21, 2026, profil A (chmura), prośby o transfer w niższych ligach (v1.23 Beta)
Zrobione:
- Scalona pamięć prośby o transfer (`src/career/wishMemory.js`, 7c7eb19).
- Osobna baza ryzyka prośby dla 1 Ligi i niżej (`WISH.baseLow` 0,0008, Ekstraklasa 0,0012): średnio 73 prośby
  na sezon we wszystkich ligach (cel właściciela 60-85), Ekstraklasa bez zmian.
Decyzje i pułapki:
- Właściciel: kluby AI zostają przy uspokojeniu podwyżką ok. 30 %; wersja zostaje v1.23 Beta.
Zostało / dalej:
- Brak.

## Nov 21, 2026, agent (worktree, gałąź do scalenia), pamięć prośby o transfer (v1.23 Beta)
Zrobione:
- Koniec pętli „przedłużenie z podwyżką, oferta, prośba, podwyżka”: zawodnik pamięta odrzucone oferty i podwyżki
  (`p.wishMemory`, nowy moduł `src/career/wishMemory.js`). Odrzucona oferta to jeden rzut najwyżej raz na 30 dni:
  cicha prośba, rozczarowany (zostaje, morale -2, bez listu) albo spokojny (4-8 miesięcy, kolejne oferty x0,5).
- Czas spokoju po nowym kontrakcie (D z lojalności, cierpliwości, ambicji; po podwyżce wymuszonej prośbą D x q),
  pamięć odmów w 12 miesiącach, skok reputacji, „poczekam do lata” (ostatnie 10 dni okna), oferta marzeń z urazą,
  gaśnięcie rozczarowania co miesiąc. Ryzyko miesięczne mnoży fSpokój i fPamięć.
- Podwyżka przy prośbie uspokaja z szansą 0,1-0,85 (druga w 12 miesiącach x0,5); rozmowa ma częściowy sukces
  (cicha prośba zamienia się w rozczarowanie) i +0,1 do 60 dni po podwyżce; obietnica wygasa bez kary po oknie bez
  oferty (zawodnik rozczarowany, list). Kluby AI: ten sam rzut przy podwyżce, porażka = lista transferowa.
- UI: linia „Plany” w profilu, panel „Plany zawodnika” w karcie transferowej, znacznik „?” w Kadrze, rozczarowani
  na liście próśb w W toku, wynik rozmów mówi, czy podwyżka przekonała, odpowiedź po odrzuceniu oferty mówi o stanie.
- Kalibracja: WISH.base 0,0008 -> 0,0012 (Ekstraklasa śr. 18,8 prośby na sezon), tabela w `transfery.md` rozdz. 4.
  Testy `tests/wishMemory.test.mjs` (12).
Decyzje i pułapki:
- `applyOutcome(player, out, { seed })`: przedłużenie woła `noteRenewal` (nie kasuje już prośby bez rzutu).
- Czas spokoju liczy też kontrakty z datą podpisu (przedłużenia AI, transfery), kontrakty startowe nie.
- Dawny człon -0,15 za świeży kontrakt usunięty z `rejectTriggerP` (zastąpił go fSpokój). Usunięte -2 morale dla
  „Ambitny” przy odrzuceniu oferty w `transfers.js` (zastąpił je stan rozczarowany).
- Eskalacja w 30 dniach: tylko rozczarowany przechodzi w cichą prośbę; spokojny zostaje spokojny.
Zostało / dalej:
- Do decyzji: w klubach AI podwyżka uspokaja ok. 30 % (wg wzoru), reszta trafia na listę; prośby w niższych ligach
  wzrosły (base 0,0012). Ewentualnie osobny base dla lig 2-4.

## Nov 21, 2026, profil A (chmura), menu zawodnika w Treningu (v1.23 Beta)
Zrobione:
- Trening > Zawodnicy: prawy przycisk działa na całym panelu zawodnika (wcześniej tylko na nazwisku).
- „Profil zawodnika” z menu w Treningu otwiera kartę w okienku (ta sama co w Transferach: atrybuty, pozycje,
  statystyki, kontrakt), bez przejścia do Kadry. Akcja `pcard` w `src/app.js`, `NAV.pcard` w `playerMenus.js`.
- Okienko karty działa w Transferach i Treningu; zmiana zakładki je zamyka.
Zostało / dalej:
- Pulpit: „Profil zawodnika” z menu też w okienku (prośba właściciela). Skład i taktyka ma kartę „Atrybuty” na ekranie.

## Nov 21, 2026, profil A (chmura), wersja v1.23 Beta
Zrobione:
- Wersja v1.23 Beta (decyzja właściciela): poprawki warunku zarządu po zmianie sezonu i akademii z datapacku.
Decyzje i pułapki:
- Akademia z datapacku: tylko nowa kariera, bez migracji trwających karier (decyzja właściciela).
Zostało / dalej:
- Otwarte pytania o negocjacje AI: szansa poprawki w ciemno (0,35), „chce wrócić do domu” w samych rozmowach.

## Nov 21, 2026, profil A (chmura), datapack: dorośli w akademii (v1.22 Beta)
Zrobione:
- Błąd: datapack zmienia dane zawodnika, a nie jego miejsce w klubie, więc prawdziwy 32-latek wpisany na miejsce
  juniora (`<klub>-a1` ... `-a7`) zostawał w akademii. Teraz po wczytaniu zawodnik od 19 lat przechodzi do pierwszej
  drużyny (kontrakt rynkowy 3 lata, 30+ 2, 33+ 1), przy pełnej kadrze (32) do wolnych (`fixAcademyAges`).
- Podsumowanie importu podaje liczbę przeniesionych; `tools/check-datapack.mjs` ostrzega; opis w `docs/edytor.md`,
  `docs/datapack/agenci.md`, `docs/funkcje.md`. Test w `tests/editor.test.mjs`.
Decyzje i pułapki:
- Granica 19 lat jak na koniec sezonu (`processAcademy` w rollover.js).
Zostało / dalej:
- Już wczytane kariery: poprawka działa przy kolejnym wczytaniu datapacku (nowa kariera); w trwającej karierze 19+ z akademii wyjdą 1 lipca.

## Nov 21, 2026, profil A (chmura), warunek zarządu po zmianie sezonu (v1.22 Beta)
Zrobione:
- Błąd: warunek zarządu (np. budżet płac za 1. miejsce) z terminem po 1 lipca rozliczał się z nowej, pustej tabeli,
  więc mistrz dostawał „drużyna jest na 15. miejscu”. Teraz warunek z poprzedniego sezonu bierze miejsce na koniec
  sezonu z archiwum (`lastSeasonPos` w `src/career/board.js`), a w nowym sezonie rozliczenie czeka do 4 meczów.
- Teksty: „Bez podwyżki od zarządu” / „Zarząd dotrzymuje słowa”, „umawialiśmy się na 1. miejsce, a drużyna
  zakończyła sezon na X. miejscu”; bez „co najwyżej” i bez „1. miejsce lub wyżej”. Warunek ma pole `season`.
- Test regresji w `tests/boardRequests.test.mjs`.
Decyzje i pułapki:
- Sprawdzone pozostałe miejsca z tabelą na starcie sezonu (ocena zarządu, kibice, sponsorzy, presja, cel w trakcie
  sezonu, historia trenera): mają próg meczów albo archiwum.
Zostało / dalej:
- Do decyzji właściciela: v1.23 czy w v1.22.

## Nov 21, 2026, agent (worktree, gałąź do scalenia), negocjacje klubów AI i klocki decyzji zawodnika (v1.21.1 Beta)
Zrobione:
- Ukryty atrybut klubu AI „Negocjacje” 1-20 (`src/career/clubNegotiation.js`, zapis `game.clubNeg`, leniwe losowanie):
  średnia wg ligi (11,5 / 10,5 / 9 / 8), prestiż ±1, 1 lipca powrót do średniej i zmiany dyrektorów (najwyżej 3 na ligę,
  częściej po zwolnieniu trenera i spadku), wiadomość w Mediach tylko z ligi gracza, bez wartości. Nigdzie w UI.
- `aiNegotiate(..., neg)`: pierwsza oferta, podwyżka w 2. rundzie i limit poprawki w ciemno z atrybutu (skala 0,6 po
  kalibracji); zakupy AI i oferty AI za zawodników gracza. Podwyżka w 2. rundzie teraz też w progach zarządu.
- Licytacja w ciemno (`proposals.js`): po cudzej propozycji klub AI raz poprawia swoją (4-12 %, bez znajomości kwoty),
  gracz dostaje list agenta i w W toku przyciski „Pensja +4/8/12 %” (raz, limity jak w rozmowach). Pensja w wierszu
  propozycji dokładnie (`formatZl`).
- Kara licytacji w `aiBuy` losowa: `max(0; 0,8 - 0,05 (N - 10) + N(0; 0,6))` OVR zamiast 1,2.
- Klocki decyzji zawodnika (`src/career/offerFactors.js`): dawny wzór bez zmian liczb (test regresji) plus miasto
  i rodzina, stabilność klubu, pierwszeństwo oferty (każdy ±0,3). Szum wyboru 0,107 (11 000 vs 10 000 zł: ok. 73 %),
  `THINK.accept` 0,787.
- Pomiar `tools/negocjacje-fair.mjs`: N 1-5 47,9 %, N 9-11 50,3 %, N 16-20 52,4 % wygranych licytacji z przeciętnym
  negocjatorem, różnica przepłat do 1,33 pp. OVR top14 Ekstraklasy: dryf najwyżej 0,05. Perf: sezon 9,8 s (przed 11,3 s).
- Testy: `tests/offerFactors.test.mjs` (12), poprawiony test „chce zmian” w `tests/proposals.test.mjs`.
  Docs: negocjacje.md rozdz. 9, 14, nowe 15 i 16; transfery.md rozdz. 10; funkcje.md (3 nowe linie, 1 poprawiona).
Decyzje i pułapki:
- Później wejdzie dyrektor sportowy w sztabie (gracz i AI) z co najmniej 4 atrybutami, w tym Negocjacje; jego atrybut
  zastąpi ukryty atrybut przez jedną funkcję `clubNegotiation(game, clubId)` (docs/kolejka.md).
- Stabilność klubu liczona względem mediany wszystkich klubów w danym dniu: stała granica (3,5 miesiąca) przesuwała
  ocenę w dół w drugiej połowie sezonu i zmniejszała liczbę prekontraktów o ok. 14 %.
- `negotiation.js` (otwarcie rozmów) nadal czyta nieistniejące `player.homeRegion`: nastawienie „Chce wrócić do domu”
  działa w ocenie ofert, ale nie w samych rozmowach (do decyzji właściciela).
Zostało / dalej:
- Do decyzji: skala 0,6, szansa poprawki AI (0,35 + 0,3 przy braku), „wybrał inny klub” prawie 2 razy częściej niż
  przed zmianą (licytacje częstsze przy niższej karze i większym szumie).

## Nov 20, 2026, profil A (chmura), plan: negocjacje AI i dyrektor sportowy (v1.21.1 Beta)
Zrobione:
- Decyzja właściciela: kluby AI dostaną ukryty, losowy atrybut „Negocjacje” (1-20, losowany co jakiś czas),
  który udaje dyrektora sportowego. Gracz negocjuje sam, AI ma los plus atrybut. Oferty są tajne (zna je tylko zawodnik).
- Czynniki decyzji zawodnika jako klocki do łatwej rozbudowy (początek pakietu „Psychika zawodnika”).
- W `docs/kolejka.md` nowa pozycja: prawdziwy dyrektor sportowy w sztabie, co najmniej 4 atrybuty, w tym Negocjacje.
Decyzje i pułapki:
- AI ma mieć równe szanse z graczem, najwyżej ledwo odczuwalnie większe.
Zostało / dalej:
- Burza mózgów 4 ekspertów (transfery, dyrektor sportowy Ekstraklasy, psycholog, matematyk), plan, wdrożenie (Opus).

## Nov 20, 2026, profil A (chmura), wersja v1.21.1 Beta
Zrobione:
- Właściciel ustalił wersję v1.21.1 Beta (`src/config/version.js`). Zawiera: okno do 9 września, ranking UEFA
  z prawdziwych danych, spis funkcji `docs/funkcje.md`, namysł zawodnika przed podpisem.
Decyzje i pułapki:
- Trzecia liczba wersji tylko na prośbę właściciela; zwykła zasada podnoszenia (v1.22 itd.) bez zmian.
Zostało / dalej:
- Do decyzji: szansa zgody przy namyśle, OVR Ekstraklasy w 3. sezonie (-0,1), kara 1,2 OVR za licytację tylko dla AI.

## Nov 20, 2026, agent (worktree, gałąź do scalenia), namysł zawodnika przed podpisem (v1.21 Beta)
Zrobione:
- Nowy moduł `src/career/proposals.js` (stan `game.market.pending`): udane rozmowy gracza i klubów AI to propozycja,
  nie podpis. Zawodnik namyśla się 2-5 dni (3 + RNG od -1 do +2, ziarno: seed, zawodnik, klub, data), zawodnik
  z klubem najpóźniej do ostatniego dnia okna. W tym czasie inne kluby (gracz i AI, jedna propozycja na klub) mogą
  złożyć własne; w dniu decyzji porównuje wszystkie wzorem `offerUtility` z prekontraktów.
- Odpowiedzi w liście (klucz `namysl:`, odnośniki w `mailLinks.js`): zgoda (transakcja od testów medycznych), odmowa
  (blokada 14 dni bez urazy), wybrał inny klub, chce zmian (ostatnia runda rozmów do 2 dni: ultimatum, porozumienie
  to podpis od razu, słabsza oferta to fiasko). Klub AI przy „chce zmian”: pensja +10 % w budżecie albo rezygnacja.
- Kluby AI (`aiBuy`) i przyjęcie oferty klubu AI za zawodnika gracza (`answerIncoming`) też przez propozycje.
  Odstępne propozycji w toku zarezerwowane (`pendingFees`). Klub AI czeka na odpowiedź przed kolejnym zakupem,
  zawodnika w namyśle ocenia o 1,2 OVR niżej za każdą propozycję, po odmowie albo przegranej szuka dalej w tym tygodniu.
- UI: ekran rozmów „Propozycja złożona, zawodnik odpowie ok. <data>” i tryb ostatniej rundy (`tf-lastround`),
  W toku: „Propozycje czekają na odpowiedź” (wycofanie, ostatnia runda) i „Ostatnie odpowiedzi zawodników”, karta
  transferowa i okienko karty („Status: Rozważa oferty, odpowie do ...”), kwadrat TR z obrysem w Kadrze, znacznik
  w Kontraktach, sprawa w „Do zrobienia”.
- Testy: `tests/proposals.test.mjs` (12), poprawione `tests/career.test.mjs` i `tests/transferDeals.test.mjs`.
  Docs: transfery.md rozdz. 10 (z kalibracją), negocjacje.md rozdz. 9, 10, 13 i nowy 14.
Decyzje i pułapki:
- Poprawka przy okazji: `applyOutcome` zapisuje nowy kontrakt tylko przy przedłużeniu. Wcześniej porozumienie przy
  podpisaniu (także prekontrakt) od razu nadpisywało obecny kontrakt zawodnika w starym klubie.
- Decyzja w ostatnim dniu okna zapada od razu po akcji gracza (`resolveNow`), bo systemy dnia już się wykonały.
- Prekontrakty, przedłużenia, wypożyczenia, prawo pierwokupu, limit kadry (zarząd) i sprzedaż za granicę bez namysłu.
- Kalibracja 5 ziaren: OVR top14 Ekstraklasy po 1. i 2. sezonie bez zmian (11,63 i 11,77 wobec 11,63 i 11,79),
  po 3. sezonie 11,73 wobec 11,84 (we wszystkich ziarnach niżej o ok. 0,1). Perf: sezon 11,1 s (przed 11,5 s).
Zostało / dalej:
- Do decyzji właściciela: progi szansy zgody (0,78 + 0,4 x różnica, 0,5-0,92), „chce zmian” 60 %, pensja +8-18 %,
  termin 2 dni, blokada po odmowie 14 dni [SZAC]; obserwować trzeci sezon Ekstraklasy (OVR ok. 0,1 niżej).

## Nov 20, 2026, profil A (chmura), spis funkcji gry (v1.21 Beta)
Zrobione:
- Nowy `docs/funkcje.md` (13 działów, ok. 195 pozycji): co robi, gdzie w grze, plik kodu, dokument.
- Reguła w `CLAUDE.md` i w zasadach dziennika: najpierw spis funkcji, potem kod; nowa funkcja dopisuje swoją linię.
- `docs/transfery.md` rozdz. 5: aktualne daty letniego okna (1 lipca - 9 września).
Decyzje i pułapki:
- Prośba właściciela: dokumentacja ma pozwalać sprawdzić, czy funkcja istnieje, bez szukania w kodzie.
Zostało / dalej:
- Namysł zawodnika przed podpisem (2-5 dni, wybór najlepszej oferty): agent w toku.

## Nov 20, 2026, profil B, ranking UEFA: prawdziwe współczynniki 5 sezonów (v1.21 Beta)
Zrobione:
- Dane: `tools/uefa-ranking-gen.mjs` czyta plik właściciela `tools/data/ranking_uefa_2026_27.txt` (55 federacji, 415 klubów,
  sprawdza sumy i progi) i zapisuje `src/data/ranking_uefa.json`. 165 klubów gry połączonych z rankingiem (155 ze 156
  zagranicznych i 10 polskich); bez wpisu: Dniepr Mohylew. Aliasy nazw w `ALIASES` (opis w docs/kluby_uefa.md).
- `src/season/uefaCoef.js`: współczynnik klubu = max(punkty własne z 5 sezonów, 20 % kraju), kraj = suma 5 sezonów,
  punkty sezonu z rozgrywek w grze (eliminacje połową tylko dla kraju, stałe punkty odpadłych w eliminacjach, premie LM 6,
  miejsca 1-8, 1/4, 1/2, finał [SZAC]). Zapis `game.uefaCoef` (okno 5 sezonów + `prev`), migracja starych zapisów.
- Koniec sezonu (rollover): sezon z gry do okna, przesunięcie okna, `game.countryCoef` = suma 5 sezonów. Lista dostępu jak
  w UEFA: ranking po sezonie N-2 (pierwszy raz Polska 12. po 2025/26). Rozstawienia (`coefOf`): ranking po poprzednim
  sezonie; w 2026/27 dane startowe z kluby_uefa.json. Wiadomość i Historia: miejsce po sezonie i miejsce do przydziału.
- Widok: Rozgrywki > LM/LE/LK > „Ranking UEFA” z przełącznikiem Kluby i Kraje (5 sezonów, punkty własne, próg 20 %,
  współczynnik, zmiana od początku sezonu, filtr kraju, polskie wiersze wyróżnione, setka klubów i „Pokaż wszystkie”).
- Testy: `tests/uefaCoef.test.mjs` (nowy), asercje w `tests/multiseason.test.mjs`; `tools/multiseason.mjs` pokazuje ranking.
Decyzje i pułapki:
- Gra symuluje ok. 160 klubów zamiast ok. 230: dzielnik kraju to prawdziwa liczba klubów z pliku, brakujące liczone po 1 pkt
  [SZAC]. Bez tego kraj z jednym klubem w grze (Islandia) dostawał 11,5 za sezon i rósł w rankingu.
- Reputacja: `POL_COEF_BASE` 35 -> 45,725 (Polska na start gry), bo `game.countryCoef` ma teraz prawdziwą sumę 5 sezonów
  (test infrastruktury zaktualizowany).
- Symulacja 5 sezonów (`node tools/multiseason.mjs widzew 5 5`): Polska 12.-15., bez błędów.
- `reputation.js`, `uefa.js`, `app.css` mają końce linii CRLF (app.css miesza CRLF i LF): edytować bez ich zmiany.
Zostało / dalej:
- Premie za fazę ligową i pucharową to dopasowanie do 2024/25 [SZAC]; warto sprawdzić w regulaminie UEFA.

## Nov 20, 2026, profil A (chmura), okno transferowe 9 września (v1.21 Beta)
Zrobione:
- Letnie okno transferowe co roku stałe: 1 lipca do 9 września (`src/config/calendar2026.js`: BASE i `setSeasonYear`;
  `src/career/scoutOps.js`: termin dołączenia zawodnika z klubu w następnym oknie).
- Infrastruktura: klub AI ponawia wniosek licencyjny 1 lipca przed rozliczeniem kary (`infraSeason`). Wcześniej po
  odmowie zarządu w czerwcu kara wpadała, zanim AI mogło złożyć nowy wniosek; gracz może go złożyć od razu.
- Testy dat okna: gameLoop, negotiationView, weeklyTodo, transferDeals.
Decyzje i pułapki:
- Właściciel: data 9 września sztywno co roku (ruchomy kalendarz nie przesuwa końca okna).
- Błąd licencji AI wyszedł przy innej ścieżce RNG (multiseason, Resovia w 1 Lidze z saldem -376 tys.).
Zostało / dalej:
- Spis funkcji gry w docs (prośba właściciela: najpierw dokumentacja, potem kod).


## Nov 20, 2026, profil B, kluby zagraniczne z nazwami (v1.21 Beta)
Zrobione:
- Nowy plik `src/data/kluby_swiat.js`: ok. 950 prawdziwych klubów w 95 krajach (ligi kupców, rynki KSA i USA, kraje puli i skautingu), siła L i prestiż [SZAC], nazwy z ogólnej wiedzy (niezweryfikowane).
- `pickBuyer` (foreignMarket.js) i `pickClub` (foreignPool.js): zawsze prawdziwy klub, okno siły rozszerzane (kupiec -0,8/+2,5 potem -1,5/+3,5, pula -1,2/+1,8 potem -2,2/+3), na końcu najbliższy L. Opis „klub z ligi ...” tylko dla kraju bez klubów. Usunięto 25 % szansy na opis.
- Testy: `tests/foreignClubs.test.mjs` (nowy), `tests/foreignPool.test.mjs` (pula ma zawsze klub z id) i migawka puli w `tests/scoutOps.test.mjs` (nowy skrót 1960701819, determinizm sprawdzony drugim przebiegiem).
Decyzje i pułapki:
- Zapisy: zawodnicy już za granicą zachowują zapisane nazwy, bez migracji.
- Pula z tego samego ziarna zmienia się względem v1.20 (inne kluby, kolejne losowania), ale nadal jest deterministyczna.
- `foreignMarket.js` ma końce linii CRLF, edytować bez ich psucia.
Zostało / dalej:
- Siły klubów to szacunki, warto je skalibrować, gdy pojawią się dane.


## Nov 20, 2026, profil B, koniec kariery: ogłoszenie 1 marca i prawdziwe minuty (v1.21 Beta)
Zrobione:
- `src/career/retirement.js`: 1 marca zawodnicy od 31 lat z kontraktem do końca sezonu decydują (0/1) i ogłaszają koniec
  kariery; klub gracza dostaje wiadomość „po sezonie kończy karierę”. Ogłoszony: brak przedłużenia (gracz i AI), brak
  umowy od 1 lipca, odejście 1 lipca. Kto 1 marca zdecydował grać dalej, nie losuje drugi raz na koniec sezonu.
- Czynnik „mało gry” liczony z prawdziwych minut (wobec najczęściej grającego w kadrze); wcześniej stała 0,5, a statystyki
  były zerowane przed decyzją. Test: `tests/retirement.test.mjs`.
Do sprawdzenia (było już przed tą zmianą na main):
- `tests/camps.test.mjs` „Przerwa zimowa”: trener autopilota był zwolniony 1 sty 2027 (bez klubu brak przypomnień o obozie); test trzyma zaufanie zarządu, gra bez zmian.

## Nov 20, 2026, profil B, skauting: wolny albo z klubem losowo, cena zamiast wartości (v1.21 Beta)
Zrobione (decyzje właściciela):
- Zlecenie skauta ma instrukcję: tylko wolni, tylko z klubem albo obojętnie; przy „obojętnie” każdy wyjazd losuje własną
  proporcję wolnych (od 0 do 100 %, bez sztywnego podziału); polecenie agenta zawsze z klubem. Cena zawodnika z klubem jak dotąd: z kraju (`priceMulFor`) + RNG.
- Wolny kandydat skauta dołącza w każdej chwili (`lateFree` pomija `p.scout`); z klubem tylko w oknie transferowym.
- U ukrytego kandydata zamiast wartości rynkowej (zdradzała poziom) „Cena wg skauta: od do” (`valueOrScoutPrice`).

## Nov 20, 2026, profil B, kontrola jakości skautingu, wydajność, ukryta ocena kandydatów, commity 9acbd87..e3eab2c (v1.21 Beta)
Zrobione:
- Wersja gry v1.21 Beta (decyzja właściciela). Wchodzą do niej: skauting zagraniczny (Transfery, Skauting), ukryta
  ocena kandydatów skauta (lornetka), poprawki wydajności, poprawki ekranu startowego i wyboru klubu (przycisk
  Wczytaj zapisaną karierę, kolory Przewidywanego celu, żółty przycisk Wczytaj datapack, bez etykiet siły).
- Wydajność (9acbd87, df14ed6), przebieg gry identyczny (skrót całego stanu po sezonie Lech, Jagiellonia, Raków,
  Lechia, Weszło taki sam jak przed zmianą): `nextSeasonNeeds` bez przeglądu wszystkich zawodników dla każdego klubu
  (ok. 0,8 s na sezon), recovery, acclim i leagueNews bez `Object.values` na 4200 zawodnikach co dzień (for-in;
  leagueNews najpierw sprawdza kadry i akademie klubów w zasięgu), `lossStreakOf` w jednym przejściu bez sortowania,
  `coachPressure` z meczami ligi z `tablesFor`, `pickXI` liczy ocenę zawodnika raz na wybór składu, kontekst odprawy
  AI raz na mecz. Test UEFA „poniżej 15 s” sam: Lech przed 15,4-15,8 s, po 12,7-13,7 s (pierwsza maszyna); na drugiej,
  wolniejszej maszynie stary kod 16,9-17,4 s, nowy 13,7-14,9 s. `npm run perf` (Widzew): 14,8 s przed, 12,8-13,0 s po.
- Ukryta ocena (decyzja właściciela): kandydat skautingu klubu gracza w Transferach bez OVR i atrybutów, tylko ikona
  lornetki (`src/ui/scoutMask.js`, `scoutHidden` w `scoutOps.js`): listy rynku, karta transferowa, porównanie z kadrą,
  karta w okienku, Profil i statystyki, menu zawodnika, nagłówek rozmów. Ocena tylko jako zdanie skauta
  (`scoutOpinion`) w raporcie w poczcie i na karcie kandydata. Po podpisaniu wszystko widać. Opis: `docs/skauting.md`
  rozdz. 7. Testy: `tests/scoutHidden.test.mjs`.
- Kontrola jakości w Chromium (1600 i 390 px, jasny i ciemny): zlecenia (wycena na żywo, pensja tygodniowa), Dalej do
  powrotu, zdarzenia, raport w poczcie, kandydaci, obserwowanie, karta i okienko, lista Z zagranicy, zwolnienie skauta
  z pytaniem, zatrudnienie, odwołanie, wygasanie (45/35/20), edytor (skaut z 5 cechami), eksport v5 z regionami,
  wczytanie datapacku v4, stary zapis. Bez błędów konsoli, bez poziomego przewijania, bez „undefined” i „NaN”.
- Poprawki: odnośnik z raportu skauta w poczcie otwiera zakładkę Kandydaci (było Skauci i misje), tekst odwołania
  wyjazdu zgodny z zasadą (w pierwszych 2 dniach wraca połowa kosztów; UI mówił, że nic nie wraca), karta „Wolne
  miejsce” mówi o pełnym sztabie (było „limit pozwala na jeszcze 2 skautów”, a zatrudnić się nie dało), pytanie
  „Zwolnić skauta (imię)?”, raport w poczcie nie obiecuje listy obserwowanych.
- sw.js miał znaczniki konfliktu scalania od 85a4f32 / f021d91 (błąd składni: service worker nie działał, telefony nie
  dostawały zmian). Usunięte w 96ff881; nowy test w `tests/core.test.mjs` sprawdza, że sw.js się kompiluje.
Decyzje i pułapki:
- Test „Pełny sezon ... poniżej 15 s” w pełnym `npm test` (pliki równolegle na 4 rdzeniach) dalej bywa ponad 15 s;
  sam przechodzi. Dalsze przyspieszenie wymaga pracy w silniku (pickXI, trening AI, recovery).
- Do decyzji właściciela: wartość rynkowa kandydata dalej widoczna (zdradza poziom); wolny kandydat znaleziony poza
  oknem może podpisać dopiero w następnym oknie (`lateFree`), choć raport pisze „podpisze bez odstępnego”.
Zostało / dalej:
- Na później (projekt): obserwowanie dowolnego zawodnika, misje cykliczne, raport porównawczy, misje krajowe.

## Nov 20, 2026, profil B, skauting zagraniczny: logika (gałąź robocza agenta, do scalenia z widokiem) (v1.20 Beta)
Zrobione:
- Kolejka, punkt 4 (skauci i skauting zagraniczny), część logiki według zatwierdzonego projektu (burza mózgów):
  `src/career/scoutOps.js` (stan `game.scoutOps`, system dnia `scoutOps` 52.5), `src/career/scoutRegions.js`
  (12 regionów `SCOUT_REGIONS`). Opis, wzory, kalibracja i API widoku: `docs/skauting.md`.
- Skaut ma 5 atrybutów (DOS, OCE, RYN, SIE, CHA) zamiast 3 (migracja w `ensureStaff`, `game.staff.attrs = 2`,
  jakość bez zmian) i regiony `p.reg`; premia regionu do pensji; `scoutLine` czyta OCE i RYN.
- Lista ok. 50 wolnych skautów (1 lipca i 1 stycznia, nierówny miks regionów), praca na stałe (oferta sztabu)
  albo na zlecenie (opłata i prowizja 3-8 %, ryczałt przy wolnym), misje 1-6 tygodni z kosztem w finansach
  (kategoria `scouts`), nieobecność skauta w sztabie (`syncStaff`), zdarzenia tygodni, 0-7 kandydatów z błędem
  raportu (wydmuszki), wyłączność 14 dni, wygasanie 45/35/20, poczta (`scout-*`, `refs.kind = 'scoutReport'`),
  misje klubów AI (te same wzory) i zakup kandydatów przez `aiBuy`.
- `foreignPool.js`: `genPoolPlayerFor` (pula z tego samego ziarna identyczna, test skrótu), `topUpPool` i
  `poolCandidates` z kandydatami skautów; wyłączność także w zakupach wolnych (`aiBuy`), `fillSquad` i rotacji wolnych.
- Pule imion dla 22 krajów regionów (osobno od `NATIONALITIES`), datapack v5 (`MIGRATE[4]`, regiony skauta),
  blok akcji `sk-*` w `src/app.js`, odnośniki poczty do Transfery, Skauting, `tools/scoutsim.mjs` (siatka i sezon).
- Testy: `tests/scoutOps.test.mjs` (19); `tests/staffAttrs.test.mjs`: skaut ma 5 atrybutów.
Decyzje i pułapki:
- Widok (Transfery, zakładka Skauting, `state.skOrder`, `state.skMsg`) buduje osobny agent; przy scalaniu
  `npm run sw` jeszcze raz (konflikt w `sw.js`). Pensja w zleceniu (`maxWage`) i w raporcie jest tygodniowa.
- Skuteczność `s`: wagi 0,30 DOS + 0,40 region + 0,15 SIE + 0,15 OCE (projekt 0,30/0,30/0,25/0,15), bo przy
  wagach z projektu skaut z siecią 18 w obcym regionie był prawie równy ekspertowi. Kalibracja: `docs/skauting.md` rozdz. 9.
- Karta zawodnika w Transferach pokazuje prawdziwy OVR wszystkich zawodników rynku, więc błąd raportu widać
  głównie w potencjale, cenie, chęci i adaptacji (do decyzji właściciela).
- Liczba skautów na starcie gry bez zmian (plan sztabu jak dotąd). Rosja pominięta w regionach.
- Kod plików z CRLF (staffMarket, editor, assistantReport, foreignPool i in.): zmieniać z zachowaniem końców linii.
Zostało / dalej:
- Scalenie z widokiem i sprawdzenie w przeglądarce (PC 1600 px, telefon 390 px).
- Na później (projekt, LATER): obserwowanie dowolnego zawodnika, misje cykliczne, raport porównawczy, misje krajowe.

## Nov 20, 2026, profil B, wersja v1.20 Beta
Zrobione:
- Wersja gry podniesiona do v1.20 Beta (zgoda właściciela). Wchodzą do niej: karta zawodnika w okienku w Transferach,
  odnośniki w Poczcie, poczta tylko z ligi gracza i media o innych klubach, kariera trenera (Klub > Kariera, plakietki,
  reputacja, popularność, rynek pracy bez klubu).
Zostało / dalej:
- Decyzja właściciela (Nov 20, 2026): oferty dla bezrobotnego trenera zostają jak są (test: reputacja 47, po 60 dniach
  oferta Wisły Płock). Na później: mały RNG terminu oferty (czasem szybciej, czasem później).

## Nov 20, 2026, profil B, kontrola jakości kariery trenera (v1.19 Beta)
Zrobione:
- Sprawdzenie w Chromium (1600 i 390 px): rezygnacja, wszystkie zakładki bez klubu, Dalej przez 60 i 120 dni,
  aplikacja i wycofanie, oferta agenta i przyjęcie (powrót zwykłych widoków), odznaka z prawdziwego zdarzenia
  (trener miesiąca 1 kwietnia), okno raz, Do gabloty, ponowne wczytanie; stare zapisy bez kariery.
- Poprawki: daty w rekordach po polsku (było 2026-07-26), zasięg bez ułamka, liczba sezonów w nagłówku i tabeli
  liczy sezony, nie wiersze (zmiana klubu w sezonie), odejście z klubu zamyka decyzje dawnego klubu w Poczcie
  (oferty za zawodników, sztab, sponsorzy: blokowały Dalej albo pozwalały decydować za AI), wycofanie aplikacji
  nie kasuje oferty agenta z kilkoma klubami, Pulpit bez klubu: karencja zamiast szansy przy dawnym klubie, przycisk
  oferty bez podwójnego „Oferta pracy”, komunikat zakładki Klub znika po zmianie zakładki. Test w `tests/jobMarket.test.mjs`.
Decyzje i pułapki:
- `docs/kariera-trenera.md` rozdz. 8: wynik akcji w `state.kMsg`, potwierdzenie rezygnacji `state.crResign`
  (dawne `jobMsg`, `jobConfirm` nie istnieją).
- `save-feb.json` w scratchpadzie ma 241 nierozegranych meczów z przeszłości (sztuczny zapis), nie błąd kariery.
Zostało / dalej:
- Balans do decyzji właściciela: trener z reputacją 47 po rezygnacji z Widzewa dostaje od razu wysoką szansę
  w klubach Ekstraklasy (zasięg 78) i ofertę agenta z Ekstraklasy po 60 dniach.

## Nov 20, 2026, profil B, kariera trenera: logika (gałąź robocza, bez scalenia z main), commity 5ff18cf..(ten) (v1.19 Beta)
Zrobione:
- `src/career/coachCareer.js`: reputacja z wydarzeń (punkty x nasycenie x próg ligi, kary, forma miesiąca zamiast
  starego wzoru z zaufania zarządu, zanik do 0,6 szczytu, minimum 5), popularność (kibice, media), historia sezonów,
  trofea (zasada 12 meczów), rekordy, okresy pracy, blizny (tylko tekst), 20 odznak z licznikami, migracja starych
  zapisów (`ensureCareerHistory`, bez podwójnego liczenia), reputacja trenerów AI (start, koniec sezonu, zatrudnianie).
- `src/career/jobMarket.js`: trener bez klubu, wakaty, aplikacje (3 aktywne, co 3 dni, 90 dni karencji), rozmowa
  i decyzja klubu (los z ziarna), oferty gwarantowane po 60 i 120 dniach, oferty po sezonie i w trakcie sezonu,
  rezygnacja, kara za masowe aplikowanie, oferty klubów po przeglądzie 2 czerwca.
- `src/core/gameLoop.js`: bez pracy `processDay` ustawia `game.clubId = null` na czas systemów dnia (ostatni klub
  prowadzi AI), `clubMatchOn` zwraca null; `isUnemployed`, `userClubId`.
- Zarząd: zaufanie na start z reputacji, cierpliwość względem klubu, próg zwolnienia z popularności, zwolnienie po
  6 meczach nowego trenera, cel „poprawa” dla trenera przyjętego w kryzysie. Prasa: ton z popularności w mediach.
- `src/app.js`: tryb bez klubu (informacja zamiast Kadry, Transferów, Treningu i Klubu poza Karierą, Pulpit z rynkiem
  pracy, nagłówek), akcje `job-apply`, `job-withdraw`, `job-resign`, `career-unlocks-seen` (wynik w `state.jobMsg`).
- Testy: `tests/coachCareer.test.mjs` (13), `tests/jobMarket.test.mjs` (6); `tests/career.test.mjs` po nowemu
  (zwolnienie = bez pracy). Pełny `npm test`: 878/878. Kalibracja: `tools/kariera-kalibracja.mjs`. Opis:
  `docs/kariera-trenera.md` (zasady, liczby, model danych, kontrakt API, wyniki kalibracji).
Decyzje i pułapki:
- Widoki Kariery, odznak i rynku pracy (careerView.js, badges.js, jobsView.js, kariera.css, podzakładka Klub)
  buduje osobny agent w innym worktree; przy scalaniu uruchomić `npm run sw` jeszcze raz (konflikt w `sw.js`).
- Bez pracy `game.clubId` w zapisie i widokach to ostatni klub; w systemach dnia jest null. Nowe systemy dnia muszą
  znieść `game.clubId === null` (wzór: `competitionCalendar`, `careerSystem`, `rollover`).
- Kalibracja nie osiąga celów projektu (rozdz. 11): autopilot w III lidze jest często zwalniany przez dawny model
  zarządu i nie dostaje ofert z 1 Ligi. Do decyzji właściciela.
- Nie sprawdzono w przeglądarce (środowisko odmówiło uruchomienia serwera HTTP); zrobić po scaleniu z widokami.
Zostało / dalej:
- Sprawdzenie w przeglądarce trybu bez klubu (PC 1600 px, telefon 390 px) po scaleniu z widokami.
- Decyzja o balansie zarządu w III lidze i o deflacji reputacji trenerów AI.

## Nov 20, 2026, profil B, poczta tylko z ligi gracza i wiadomości z mediów (v1.19 Beta)
Zrobione:
- Filtr skrzynki `src/core/mailFilter.js` (pętla dnia): wiadomości o rozgrywkach tylko z ligi gracza; z innych lig
  i pucharów tylko bardzo ważne (półfinał i finał PP, polski klub od ćwierćfinału w Europie albo z trofeum); gracz
  z Ekstraklasy dostaje wszystkie wiadomości o polskich klubach w Europie. Sprawy klubu gracza i reprezentacja zawsze.
- Media `src/career/leagueNews.js`: duże transfery (próg ligi, z wyższej ligi podwójny), ciężkie kontuzje (od 120 dni,
  z wyższych lig reputacja od 60), kłopoty finansowe i zagrożenie licencji (raz na sezon). Liga gracza i wyższe,
  w III lidze tylko własna grupa. Zwolnienia trenerów już były (coachMarket.js, ta sama zasada).
- Testy: `tests/leagueNews.test.mjs`. Symulacja sezonu: ok. 6-9 wiadomości o transferach i ok. 18 o kontuzjach.
Decyzje i pułapki:
- W grze nie ma mechanizmu bankructwa; wiadomość o długach jest tylko informacją.
- Symulacja z automatycznymi decyzjami potrafi przyjąć ofertę pracy w innym klubie (zmiana ligi w trakcie testu).

## Nov 20, 2026, profil B, odnośniki w Poczcie (v1.19 Beta)
Zrobione:
- Wiadomość w Poczcie ma pod treścią przyciski „Przejdź do:” do ekranu, którego dotyczy: profil, rozmowa i karta
  zawodnika (gdy klucz wiadomości zawiera id zawodnika), kontrakty, rynek, oferty, W toku, wypożyczenia, sponsorzy,
  zarząd, infrastruktura, sztab, obozy, sparingi, rozmowy, rezerwy, rozgrywki, Puchar Polski, reprezentacje.
  Ten sam mechanizm kroków co „Ten tydzień” (`runMenuItem`). Kod: `src/ui/mailLinks.js`, test `tests/mailLinks.test.mjs`.
Decyzje i pułapki:
- Rodzaj wiadomości rozpoznawany z początku klucza (`m.key`); nowe rodzaje wiadomości dopisz do `BY_KIND`.
- Na zapisie z października 56 ze 143 wiadomości ma odnośniki.

## Nov 20, 2026, profil B, karta zawodnika w okienku w Transferach (v1.19 Beta)
Zrobione:
- Nazwisko w Transferach jak link: karta zawodnika w okienku (to samo okno co w Skład i taktyka), cena i skrót do oferty.
  Opis: `docs/transfery.md`, rozdział „Karta zawodnika w okienku”. Pozycja 5 zdjęta z `docs/kolejka.md`.
Decyzje i pułapki:
- Globalny Escape w `src/app.js` wraca na ekran startowy: własne obsługi Escape muszą robić `stopPropagation()`.
- Wersja gry bez zmiany (v1.19 Beta), pytanie do właściciela o podniesienie.
Zostało / dalej:
- Odnośniki w Poczcie: zrobione (wpis wyżej).


## Nov 19, 2026, profil A (przekazanie), commity 9b4403e..8564f53 (v1.11 Beta -> v1.19 Beta)

Okres Nov 15-19, 2026, ok. 125 commitów. Szczegóły w historii git i w plikach `docs/` podanych przy punktach.

Zrobione (najważniejsze dla gracza):
- Pulpit: panel „Ten tydzień” i lista „Do zrobienia w tym tygodniu” (`src/career/weeklyTodo.js`), przyklejony
  nagłówek i boczne menu, tempo upływu dni w Opcjach.
- Raport ogólny drużyny (asystent i analityk, archiwum 3 raportów): `docs/raport-druzyny.md`.
- Reputacja zawodników i klubów zmienna co miesiąc: `docs/reputacja.md`.
- Sędziowie: pula 136 fikcyjnych sędziów na 4 listach w każdym polskim meczu: `docs/sedziowie.md`.
- Sztab: rynek sztabu (ok. 100 wolnych, podbieranie, limity, pensje), kilka osób w roli: `docs/sztab.md`.
  Nov 19: każda osoba ma 3 atrybuty roli napędzające efekty w grze: `docs/sztab-atrybuty.md`.
- Rezerwy: delegowanie do rezerw i powołania z rezerw (przepisy PZPN), zakładka Kadra > Rezerwy: `docs/rezerwy.md`.
- Mecz: raport meczu po kliknięciu wyniku, mniej kartek, menu zawodnika w oknie zmian, instrukcje indywidualne
  (`docs/instrukcje-indywidualne.md`), strzałki ruchu (`docs/strzalki-ruchu.md`), analiza pomeczowa
  (`docs/analiza-pomeczowa.md`).
- Infrastruktura: zgoda zarządu i miasta, baza treningowa i akademia w skali światowej (w Polsce najwyżej 5 i 6):
  `docs/infrastruktura.md`.
- Fikcyjne nazwy i herby klubów Ekstraklasy, 1 i 2 Ligi oraz rezerw (prawdziwe zostają w danych do testów,
  `src/data/clubNames.js`); trwające kariery zostają przy nazwach, z którymi je rozpoczęto (`game.names`),
  Ctrl+Alt+P na pulpicie przełącza nazwy prawdziwe i fikcyjne.
- Edytor i datapack (`docs/edytor.md`, tabela wersji): herb klubu, trener, sztab, właściciel, pozycje dodatkowe,
  kontuzja, przeniesienia 21-32, nowi wolni zawodnicy (210 narodowości), sędziowie, atrybuty sztabu, najwięksi rywale.
  Wersja pliku `PACK_V` 4, import każdej od 1 (migracje `MIGRATE`). Jeden eksport: pełny datapack.
  Nowa kariera może wystartować z datapackiem. Gra z datapackiem pokazuje tarcze w barwach klubów.
- Datapack z prawdziwymi danymi zbieranymi przez agentów AI: `docs/datapack/agenci.md` (zasady i 3 prompty),
  złoty wzorzec `docs/datapack/wzor.json`, kontrola pliku `node tools/check-datapack.mjs plik.json`.
- Historia morale (trend, wykres w karcie, ostrzeżenia, skutek rozmowy): `docs/historia-morale.md`.
- Wypożyczony do klubu gracza nie pyta o kontrakt, przed końcem wypożyczenia mówi, czy chce zostać:
  `docs/wypozyczenia.md`.
- Lista zapisów pokazuje nazwę i herb klubu z kariery (datapack), także w starych zapisach (`src/core/store.js`).
- Wszystkie 27 państw UE liczone jako UE (`p.eu`), wybór pliku na Androidzie bez filtra typu.

Decyzje i pułapki:
- Wersja gry stoi na v1.19 Beta: właściciel kazał nie podnosić wersji („nie podnsc wersji”). Przed podniesieniem
  zapytaj (CLAUDE.md).
- Właściciel: „Nie zadawaj mi pytań i wybieraj opcje najbliższe realiom futbolu”, na koniec tylko changelog,
  odpowiedzi krótkie, bez kodu w odpowiedzi.
- Zawsze `npm run sw` po zmianie plików gry, inaczej `tests/core.test.mjs` nie przechodzi, a telefony nie dostaną zmian.
- Znane niestabilne testy czasu (ignorować, gdy reszta przechodzi): „poniżej 10 ms”, „Pełny sezon”, „poniżej 15 s”,
  „100 przeliczeń”, „instrukcje prawie nie spowalniają”, „cały świat w poniżej 400 ms”.
- Nowe pole datapacku = nowa wersja `PACK_V` i pozycja `MIGRATE[v]` (stare pliki muszą się wczytywać), wpis w tabeli
  wersji `docs/edytor.md`, aktualizacja `docs/datapack/wzor.json` i `docs/datapack/agenci.md`.
- Sprawdzanie wyglądu bez zapisu gry: tymczasowa strona `zz-podglad-*.html` w katalogu repo renderująca widok z modułów
  (serwer `python -m http.server 8137 --bind 127.0.0.1`, w Playwright wyczyścić service worker i cache przez CDP,
  przy ERR_CONNECTION_REFUSED ponowić wczytanie). Stronę usunąć przed commitem. Nie dotykać zapisów właściciela.
- Folder `nowe-herby/` (źródłowe PNG nowych herbów, ok. 7 MB) jest w repozytorium od Nov 19, 2026 (decyzja właściciela).
  Nie trafia do service workera (`tools/sw-list.cjs` bierze tylko `src/` i `assets/`); gra używa `assets/crests/f`.
- Atrybuty sztabu w widoku roli są zapisane jako odchylenia `d` od jakości (`staffA` = q + d), bo testy i wakaty
  ustawiają samą jakość.

Zostało (kolejka `docs/kolejka.md`, tylko na prośbę właściciela):
1. Historia morale: dalsze kroki (dziennik przyczyn, wpływ na balans po burzy mózgów).
2. Rozbudowa psychiki zawodnika, z nową rolą psychologa sportowego w sztabie.
3. Limit zawodników spoza UE w 1, 2 i 3 Lidze.
4. Skauci i skauting zagraniczny (wyprawy, 0-7 kandydatów, regiony).
5. Karta zawodnika w okienku po kliknięciu nazwiska, tylko w Transferach i na liście transferowej.
- Drobne: obsada sędziów i raport pomeczowy wykrywają derby tylko po regionie (nie widzą rywali z edytora).
