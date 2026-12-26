# Stroje klubu w grze

Stan: Dec 26, 2026, przed zatwierdzeniem przez właściciela. Stroje są tylko do oglądania. Barwy zmienia wyłącznie Edytor.
Wymiary w cm i progi barw to [SZAC].

## 1. Gdzie to widać

| Miejsce | Co widać |
|---|---|
| Klub, Sponsorzy | koszulka 3D, przełącznik sześciu kompletów: główny, wyjazdowy i alternatywny z pola oraz trzy bramkarskie; obok lista stref z umowami (na telefonie pod koszulką) |
| Kadra, Zawodnicy | płaska miniatura kompletu głównego z odnośnikiem do umów |

Klik w strefę na liście obraca strój i zaznacza ją ramką. Klik w strefę na koszulce otwiera szczegóły umowy. „Pokaż na koszulce” przy
umowie działa w drugą stronę. Zwinięcie szczegółów pokazuje cały strój.
Na telefonie strój stoi pod nagłówkiem, a lista przewija się pod nim (`klub.css`). Kliknięty wiersz zostaje w miejscu (`app.js`, `sp-zone`).

## 2. Moduły

| Plik | Rola |
|---|---|
| `src/career/kits.js` | komplety z barw, kontrast, strefy, nadruki; bez DOM i importów; jedno źródło dla gry i dema |
| `src/ui/kitView.js` | wstawia widok w kontenery `[data-kit-mount]`, herb, logo, pamięć podglądu 3D |
| `src/ui/kitSvg.js` | płaska koszulka: miniatura, obraz na czas wczytywania i przy braku WebGL, miniatury dema |
| `src/ui/kitPanel.js`, `src/ui/sponsorsView.js` | układ panelu, lista stref, akcje `sp-kit` i `sp-zone` (część grafika) |
| `src/ui/sponsorLogos.js` | wspólne logo stadionu i strojów (część architekta stadionu i grafika) |
| `tools/stroje/kit3d.js`, `kitgeo.js`, `kitpaint.js` | model 3D, wspólny z demem |
| `tools/stroje/kitdata.js` | tylko dane dema, resztę bierze z `kits.js` |

API: `kitForClub(club)` daje `{ main, away, alt, gk: { main, away, alt }, missing }`. `kitBySet(kits, 'home' | 'away' | 'third' | 'gk' | 'gkAway' | 'gkThird')`,
`kitZones(contracts, date)`, `zonePrints(zones, { logos })`, `kitPlayer(game, gk)`, `resolvePrint(kit)`.

Kontener: `data-kit-mount="full"` albo `"mini"`, `data-kit` (komplet), `data-zone` (zaznaczona strefa). `mountKits` wołane jest
w `renderHub` (`src/app.js`) po każdym przerysowaniu.

## 3. Komplety

Główny: pierwsza barwa z wykończeniami w drugiej. Wyjazdowy: barwy odwrócone, a gdy obie są ciemne albo obie jasne, biel albo grafit.
Alternatywny: ciemny albo stonowany wariant ze skosem. Bramkarz: trzy kolory najdalsze od strojów z pola. Przełącznik pokazuje wszystkie trzy
(decyzja z Dec 26, 2026). Zapis gry się nie zmienia, komplety liczą się przy każdym wyświetleniu.

- Brak barw: domyślne `#1E6B3A` i `#F3F6F1` (jak tarcza w `crest.js`), `missing: true` i informacja przy koszulce. Miniatury wtedy nie ma.
- Jedna barwa: druga to biel albo czerń, zależnie od kontrastu.
- `club.homePattern` (np. `vstripes`) działa, ale dane klubów gry tego pola nie mają. Pasy ma tylko demo.
- Na plecach jest najlepszy zawodnik z numerem z `game.shirts`. Kontrakt nie jest potrzebny. Bez numerów: sam numer 9 albo 1.
- Kropki w Składzie i taktyce biorą kolor z `kitColors` w `shirts.js`, który zamienia zieleń zlewającą się z murawą. Klub z zieloną
  koszulką ma więc na boisku drugą barwę.

## 4. Strefy i umowy

| Strefa | Umowa | Największy nadruk (cm) |
|---|---|---|
| Pierś | `main` | 25 x 10 |
| Plecy nad numerem | `partners` | 8 x 3 |
| Plecy pod numerem | `sleeve` | 20 x 6 |
| Lewy rękaw | `sleeve` | 9 x 7 |
| Spodenki przód | `partners` | 8 x 5 |
| Spodenki tył | `partners` | 8 x 5 |
| Getry (opcjonalnie) | `partners` | 6 x 3 |
| Producent (poza listą stref) | `kit` | 8 x 3,4 |

Spodenki z tyłu należą do pakietu partnerów (decyzja z Dec 26, 2026); kwota pakietu się nie zmienia.

Stany: brak umowy (`free`, puste miejsce), umowa trwa (`active`, nadruk), po dacie końca (`expired`, bez nadruku). Gra usuwa wygasłą
umowę 1 lipca, więc `expired` widać najwyżej przez chwilę. Prawy rękaw nosi naszywkę ligi (poziomy 1 do 3).

## 5. Logo

Decyzja właściciela (Dec 26, 2026): logo pojawiają się na koszulkach. Wyłącznik `KIT_LOGOS` w `kits.js` (domyślnie `true`); `false` daje
same nazwy. Firma bez pliku ma nazwę tekstem, do trzech wierszy. Tylko fikcyjne firmy.

Pakiet partnerów pokazuje do 3 logo obok siebie (`PACK_LOGOS`). Umowa na pakiet nie ma listy firm, więc logo pochodzą z trwających umów
„Partner dodatkowy” (`extra`): mały partner w trakcie sezonu albo oferta po trofeum i pucharach. Kolejność od najwyższej kwoty. Jedna firma ma pełne logo; dwie i trzy same znaki graficzne
(lewe 29 % pliku), bo trzy napisy w polu 8 cm byłyby nieczytelne.
Nowa gra nie ma takich umów. Dopóki klub nie zdobędzie partnera, strefy noszą neutralny znak (trzy sylwetki, `packLogo` w `kitView.js`).
Logo od pierwszego dnia wymaga listy firm w umowie na pakiet, czyli zmiany w `sponsors.js`.

Pliki: `assets/sponsors/<slug>.webp` (moduł przyjmuje też `.svg` i `.png`). Slug: małe litery ASCII, polskie znaki zamienione, reszta na
myślnik, np. „Bank Regionalny Północ” to `bank-regionalny-polnoc.webp`. Adres podaje `sponsorMark(nazwa).url`, a spis plików to
`LOGO_FILES` w `sponsorLogos.js`. Logo ma 39 firm z `FIRMS`; 6 producentów z `KIT` nie ma plików, więc na piersi jest ich nazwa. Generator: `tools/sponsor-logos.mjs`.

Wymagania: przezroczyste tło, jeden kolor, ok. 480 x 192 px; w SVG `width` i `height`, bez zewnętrznych czcionek i obrazów. Koszulka
bierze z pliku sam kształt, przycina puste marginesy i nadaje mu kolor nadruku. Dzięki temu działa zasada z `kitpaint.js`: 3:1 na
jednolitym tle, 4,5:1 na wzorze, a gdy żaden kolor tego nie daje, jasna płytka. Plik z pełnym tłem jest pomijany (zostaje nazwa).

### Lista plików logo (`assets/sponsors/`)

| Firma | Plik |
|---|---|
| Bank Regionalny Północ | `bank-regionalny-polnoc.webp` |
| Bank Kupiecki Warta | `bank-kupiecki-warta.webp` |
| Bank Inwestycyjny Horyzont | `bank-inwestycyjny-horyzont.webp` |
| Bank Rodzinny Dolina | `bank-rodzinny-dolina.webp` |
| Bank Pomorski Kotwica | `bank-pomorski-kotwica.webp` |
| Towarzystwo Ubezpieczeń Tarcza | `towarzystwo-ubezpieczen-tarcza.webp` |
| Ubezpieczenia Spokojna Głowa | `ubezpieczenia-spokojna-glowa.webp` |
| Grupa Ubezpieczeniowa Opoka | `grupa-ubezpieczeniowa-opoka.webp` |
| Grupa Energetyczna Iskra | `grupa-energetyczna-iskra.webp` |
| Zielona Moc Energia | `zielona-moc-energia.webp` |
| Elektrownie Wschodnie | `elektrownie-wschodnie.webp` |
| Ciepłownie Miejskie Żar | `cieplownie-miejskie-zar.webp` |
| Paliwa Bałtyckie | `paliwa-baltyckie.webp` |
| Stacje Paliw Szlak | `stacje-paliw-szlak.webp` |
| Rafineria Nadodrzańska | `rafineria-nadodrzanska.webp` |
| Telekom Fala | `telekom-fala.webp` |
| Sieć Komórkowa Zasięg | `siec-komorkowa-zasieg.webp` |
| Światłowody Puls | `swiatlowody-puls.webp` |
| Grupa Budowlana Fundament | `grupa-budowlana-fundament.webp` |
| Mosty i Drogi Granit | `mosty-i-drogi-granit.webp` |
| Osiedla Słoneczne Deweloper | `osiedla-sloneczne-deweloper.webp` |
| Trafny Typ Zakłady | `trafny-typ-zaklady.webp` |
| Złoty Strzał Bukmacher | `zloty-strzal-bukmacher.webp` |
| Kursownik Zakłady | `kursownik-zaklady.webp` |
| Kodex Systemy IT | `kodex-systemy-it.webp` |
| Chmura Danych Nimbus | `chmura-danych-nimbus.webp` |
| Programiści Północy | `programisci-polnocy.webp` |
| Spedycja Karawana | `spedycja-karawana.webp` |
| Logistyka Szeroki Tor | `logistyka-szeroki-tor.webp` |
| Transport Szybka Paczka | `transport-szybka-paczka.webp` |
| Sieć Sklepów Koszyk | `siec-sklepow-koszyk.webp` |
| Markety Swojskie | `markety-swojskie.webp` |
| Hurtownia Spiżarnia | `hurtownia-spizarnia.webp` |
| Salony Aut Rondo | `salony-aut-rondo.webp` |
| Opony Przyczepność | `opony-przyczepnosc.webp` |
| Warsztaty Tłok | `warsztaty-tlok.webp` |
| Mleczarnia Biała Łąka | `mleczarnia-biala-laka.webp` |
| Piekarnie Złoty Kłos | `piekarnie-zloty-klos.webp` |
| Wody Źródlane Kaskada | `wody-zrodlane-kaskada.webp` |

## 6. Rozmiar i pamięć

Start gry nie pobiera modelu 3D. Wczytuje się przy pierwszym wejściu do Sponsorów: three.js 674 KB (167 KB po gzip) i kod strojów
ok. 90 KB (30 KB po gzip). Te pliki są już w trybie offline. `three.module.min.js` w `tools/stroje/vendor` i `tools/stadion/vendor` to
ten sam plik.

Jest jeden podgląd na całą grę. Przerysowanie ekranu przenosi go do nowego kontenera, a 20 s po wyjściu z zakładki zwalnia pamięć
karty graficznej. Na telefonie palec w pionie przewija stronę, a w poziomie obraca strój.

## 7. Testy

`tests/kits.test.mjs`: komplety i bramkarze wszystkich klubów z danych, brak barw, wspólna funkcja z demem, strefy i stany umów, zgodność
z listą w Sponsorach, wyłącznik logo, kontrast, zawodnik bez kontraktu, brak zmian w zapisie. Wygląd: przeglądarka 1600 i 390 px.
