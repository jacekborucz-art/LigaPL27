# Przekazanie: silnik meczowy 2D (dla profilu Claude bez komputera właściciela)

Stan Dec 3, 2026. Dla profilu Claude, który pracuje w przeglądarce (claude.ai/code albo czat z dostępem do GitHub),
bez lokalnej kopii, bez Ghidry i bez pamięci poprzednich rozmów. Wszystko, co trzeba wiedzieć, jest w repozytorium
`github.com/jacekborucz-art/LigaPL27`. Ten plik mówi, od czego zacząć.

## 1. Najważniejsze zasady (właściciel)

1. Gra działa na obecnym silniku. **Nic nie trafia do `main`** do końca prac nad silnikiem 2D, testów końcowych
   i wyraźnej zgody właściciela.
2. Cała praca na gałęzi `silnik-2d`. Każdy krok najpierw na gałęzi roboczej `wip-<krok>`; do `silnik-2d` scala się
   dopiero po przeglądzie i po „tak” właściciela.
3. Przed każdą zmianą kodu: krótki plan (pliki, miejsce, powód) i zgoda właściciela. Bez zmiany formatowania
   i bez „przy okazji” optymalizacji istniejącego kodu.
4. Silnik nie zna wyniku przed symulacją: wynik z losowań, atrybutów, taktyki; bez sztucznych sufitów i korekt
   „pod wynik” (`docs/silnik-akcje.md`, zasady nadrzędne, punkt 9).
5. Nic nie może zginąć: każda decyzja zawodnika i każda sprawa odłożona jest w `docs/decyzje-zawodnika.md`.
6. Raporty dla właściciela: bardzo krótko, prostymi słowami, bez żargonu, na końcu „co dalej”. Właściciel pisze
   po polsku, często bez polskich znaków.
7. Commity: `git -c user.name="Jacek Borucz" -c user.email=jacekborucz@gmail.com commit ...`, wiadomość po polsku
   (jedno zdanie o efekcie). Commituj każdy zrobiony punkt od razu (limity API przerywają pracę).
8. FM2005 (inspiracja): tylko z dokumentu `docs/fm2005-analiza.md` (Ghidra jest tylko na komputerze właściciela).
   Bierzemy pomysły własnymi słowami, nigdy kodu ani liczb.

## 2. Co czytać (w tej kolejności)

1. `docs/dziennik.md`: najnowsze wpisy na górze (co zrobiono, decyzje, pułapki).
2. `docs/silnik-akcje.md`: „Zasady nadrzędne projektu” na początku, „Krok M” w rozdz. 5, rozdz. 10 (zespół agentów).
3. `docs/decyzje-zawodnika.md`: mapa wszystkich decyzji i zaległości.
4. Plan bieżącego kroku: `docs/plan-krok-m4.md`, przegląd QA: `docs/przeglad-qa-m4.md` (na gałęzi `wip-m4`).
5. `docs/fm2005-analiza.md` (sesje 1 i 2), gdy brakuje pomysłu.

## 3. Gdzie jesteśmy

Drabinka silnika (piaskownica ruchu, wszystko poza grą):
- zrobione i scalone do `silnik-2d`: krok 0 (fundamenty), A.1 (cień ataku pozycyjnego), M1 (ruch jednego zawodnika),
  M2 (pojedynek 1 na 1), M3 (2 na 2: podania, przechwyty, gra bez piłki);
- **w toku: M4 (bramkarz) na gałęzi `wip-m4`**, ostatni commit `a3a1888` (wersja robocza);
- dalej: M5 (2 na 2 z bramkarzem: strzał jako decyzja, sam na sam, spalony, zderzenia, samobój, bramkarz poza polem,
  ręka, podkręcenie; propozycja podziału M5a/M5b), M6 (stałe fragmenty: rożne, wolne, mur), potem kroki B, C, D,
  E, F, G (`docs/silnik-akcje.md` rozdz. 5).

### Krok M4: co zostało przed scaleniem

Z przeglądu QA (`docs/przeglad-qa-m4.md`), stan na `a3a1888`:
- W1 (piłka za linią bramkową w scenie luźnej piłki): **zrobione** (`33786eb`).
- W2 (`planShot` bez lobu przy nieosiągalnej wysokości): **zrobione** (`953a0ca`).
- W4 (`scatterShot`, strzał z linii końcowej nie do tyłu): **zrobione** (`93c9490`).
- W3 (testy zabijające 17 przeżytych mutacji): **w połowie** (`a3a1888`, wersja robocza). Nie przechodzi test
  „QA: kara za ruch w złą stronę, ZWI na zasięg rzutu, SKO na wysoką piłkę” w `tests/keeper.m4.test.mjs`. Sprawdź,
  czy to błąd testu, czy brak mechanizmu, i dokończ resztę listy z raportu QA.
- Niskie (odbicie od słupka z kąta toru, liczby do `ACT`, komentarz `ooShootAt`, dublowany napis „błąd bramkarza”
  i nachodzące etykiety w podglądzie): **do zrobienia**.
Potem: kalibracja kontrolna (`node tools/bramkarz-m4-kalibracja.mjs 2000`), ponowny przegląd QA, pokaz właścicielowi,
scalenie `wip-m4` do `silnik-2d` po jego „tak”, wpis w dzienniku i w `docs/decyzje-zawodnika.md`.

## 4. Jak pracować bez komputera właściciela

- Najlepiej **Claude Code w przeglądarce (claude.ai/code)** z podłączonym repozytorium GitHub: klonuje repozytorium
  w chmurze, uruchamia `node`, robi commity i push na gałęzie. Zwykły czat z dostępem do GitHub może tylko czytać
  pliki i pisać plany, bez uruchamiania testów.
- Gałęzie zamiast osobnych katalogów roboczych: `git switch wip-m4` (worktree są tylko na komputerze właściciela).
- **Pilnowanie, że gra się nie zmieniła.** Na komputerze właściciela działa `node tools/wzorzec-lokalny.mjs` ze wzorcem
  `tools/wzorzec-lokalny/win32-x64-node24.13.1.json`. W chmurze (Linux, inna wersja Node) najpierw zapisz własny wzorzec
  z kodu `main`: `git worktree add /tmp/main-kopia main` (albo `git archive main | tar -x -C /tmp/main-kopia`),
  w tamtym katalogu `node tools/wzorzec-lokalny.mjs --zapisz`, plik ze wzorcem skopiuj do
  `tools/wzorzec-lokalny/` na swojej gałęzi i commituj. Potem po każdej zmianie: `node tools/wzorzec-lokalny.mjs`
  musi pisać „obecna gra bez zmian”. W chmurze mogą też przechodzić stare złote testy (`npm test`), bo tam je liczono.
- Testy silnika 2D (ok. 3 min): `node --test tests/keeper.m4.test.mjs tests/m3.test.mjs tests/duel.m2.test.mjs
  tests/motion.m1.test.mjs tests/core.test.mjs tests/actions.off.test.mjs tests/actions.shadow.test.mjs`.
- Po dodaniu lub zmianie pliku w `src/`: `npm run sw` (lista plików offline), inaczej `tests/core.test.mjs` nie przejdzie.
- Scenariusze starszych kroków muszą zostać bajt w bajt: `node tools/ruch-m1.mjs`, `node tools/pojedynki-m2.mjs`,
  `node tools/gra-m3.mjs`, potem `git diff --stat` puste.
- Podgląd 2D (`tools/podglad-ruchu.html`) właściciel ogląda na swoim komputerze. Z chmury nie da się go pokazać;
  zamiast tego opisz właścicielowi, co zobaczy, a pokaz zrobi profil na komputerze właściciela.
- Ghidra niedostępna: jeśli potrzebna nowa analiza FM2005, zapisz pytania w dzienniku dla profilu na komputerze
  właściciela.

## 5. Zespół agentów

Skład w `docs/silnik-akcje.md` rozdz. 10 (programista, kontrola jakości i matematyk na Opusie; znawca, trener,
sędzia, fizjoterapeuta, grafik na Sonnecie). Przed uruchomieniem agentów pokaż właścicielowi listę (model, wysiłek,
zadanie) i czekaj na zgodę (`CLAUDE.md`). Agenci Opus właściciela mieli tygodniowy limit do Dec 8, 4:00; jeśli
w Twoim profilu też brak Opusa, zapytaj właściciela: programista Sonnet teraz i kontrola jakości Opus po limicie,
czekanie, albo tylko dokumentacja (plany M5 i M6).

## 6. Po każdej pracy

Wpis na górze `docs/dziennik.md` (co zrobione, decyzje, pułapki, co dalej), aktualizacja `docs/decyzje-zawodnika.md`,
commit i push na gałąź. Nigdy na `main`.
