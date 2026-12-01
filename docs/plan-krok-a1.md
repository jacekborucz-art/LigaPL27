# Plan kroku A.1: silnik akcji jako „cień” (do zgody właściciela)

Stan Dec 1, 2026, gałąź `silnik-2d`. **Czeka na zgodę właściciela. Kodu jeszcze nie zmieniono.**
Podstawa: `docs/silnik-akcje.md` rozdz. 3.2-3.3, 5 „Krok A”, 10 (zespół).

## Po co (prosto)

Dziś, gdy drużyna rusza z atakiem pozycyjnym, gra rzuca jedną kostką „udało się albo nie”. W kroku A.1 obok tego rzutu
policzymy po cichu, jak ta sama akcja potoczyłaby się podanie po podaniu: konkretni zawodnicy, ich umiejętności,
konkretny obrońca naprzeciwko. **Wynik meczu się nie zmienia**: nowy silnik tylko zapisuje, co by się stało, żeby
porównać to z obecną grą i dobrać liczby, zanim w kroku A.2 przejmie te akcje.

## Co powstanie

1. `src/engine/actions/sectors.js`: kto z obrony rywala pilnuje którego sektora boiska (z ustawienia formacji,
   np. lewy pomocnik gospodarzy na prawego obrońcę gości), presja w sektorze.
2. `src/engine/actions/resolve.js`: szansa powodzenia podania, prowadzenia, dryblingu i strzału z umiejętności obu
   zawodników (wzór i wagi z rozdz. 3.3, liczby [SZAC] w `ACT`).
3. `src/engine/actions/chain.js`: ciąg 2-6 akcji od środka boiska do strzału albo straty; zapis wyniku w `M.shadow`
   (długość ciągu, czy był strzał, xG z miejsca, strzelec, asystent, kto odebrał piłkę).
4. `src/engine/actions/config.js`: nowy wyłącznik `ACTIONS.shadowPoz` (domyślnie wyłączony) i stałe kroku A.
5. Cień ma własny generator losowy (`seed + ':akcje'`), nie zmienia stanu zawodników ani drużyn: tylko czyta.
6. Narzędzie `tools/akcje-kalibracja.mjs`: pomiar cienia na 3000 meczach (strzały na akcję, xG na strzał, czułość
   na różnicę siły, udział goli według pozycji) obok obecnej gry.
7. Test `tests/actions.shadow.test.mjs`: z włączonym cieniem mecz identyczny jak bez niego; cień powtarzalny.
8. Drobne poprawki po kroku 0 (zatwierdzone usterki z dziennika Dec 1, 2026): porównanie w narzędziu, które dziś nic
   nie sprawdza, i niezgodny komentarz w `createMatch`.

## Jedyne zmiany w istniejącym kodzie gry

Plik `src/engine/match/core.js`, dwa miejsca. Przy wyłączonym cieniu nic się nie zmienia.

### Miejsce 1: import (nowa linia po linii 14)

Powyżej (linie 9-14):
```js
import { registryVersion } from '../modifiers.js';
import { ENGINE2, STATE, BAL } from '../engine2.js';
import { TACTIX, teamSide } from '../tactix.js';
import { CAPTAIN } from '../captain.js';
import { matchRules, unlimitedSubs, UNLIMITED } from './rules.js';
import { ACTIONS } from '../actions/config.js';
```
Wstawka:
```js
import { shadowPoz } from '../actions/chain.js'; // krok A.1: cień ataku pozycyjnego (tylko pomiar)
```
Poniżej (linie 15-20):
```js

// Haki trenera (src/engine/match/coach.js rejestruje się przy imporcie). Silnik nie zna AI,
// ale gdy drużyna prowadzona przez AI lub asystenta traci bramkarza, trener decyduje od razu.
const HOOKS = {};
export function setCoachHooks(h) { Object.assign(HOOKS, h); }

```

### Miejsce 2: `phaseAction`, między linią 390 a 391

Powyżej (linie 385-390):
```js
  if (M.rng.next() < K.penPerAction * D.P.penMul * M.mx.refPen * dribblePen(A) * (1 - CAPTAIN.foul * D.capES)) { // faul w polu karnym: kapitan przy stawce
    awardPenalty(M, ai);
    return;
  }
  const cb = matchupBrk(A, D, type); // etap matchup: kontry taktyczne (pipeline.js), gotowe na czas stanu drużyn
  ledgerAction(M, ai, type, cb);
```
Wstawka:
```js
  // Krok A.1 (silnik akcji, cień): ten sam atak pozycyjny liczony akcja po akcji na osobnym generatorze losowym,
  // zapis tylko do M.shadow; nie zmienia M.rng, zawodników ani wyniku (docs/plan-krok-a1.md)
  if (type === 'POZ' && M.ctx.actions && ACTIONS.shadowPoz) shadowPoz(M, ai, A, D, delta);
```
Poniżej (linie 391-396):
```js
  const brk = K.brkBase[type] + K.kBreak * delta + A.P.brk + cb + M.mx.brk[type]; // murawa (krok 2): technika i walka wg rodzaju akcji
  if (M.rng.next() < sig(brk)) {
    if (type === 'KON' && tacticalFoul(M, A, D)) return;
    A.threat += 3;
    const header = type === 'SKR' && M.rng.next() < 0.45;
    shot(M, ai, drawXg(M, K.xg[type]) * (type === 'DYS' ? M.mx.wDys : 1), type, header);
```

## Jak sprawdzimy, że gra się nie zmieniła

- `node tools/wzorzec-lokalny.mjs` = „obecna gra bez zmian” (wyłącznik wyłączony).
- Nowy test: ten sam mecz z cieniem włączonym i wyłączonym daje identyczny przebieg i wynik.
- Silnik nie zna wyniku (zasada 9 w `docs/silnik-akcje.md`): cień liczy akcję w chwili, gdy powstaje, tylko
  z atrybutów, ustawienia i losowania; nie czyta przyszłych minut ani wyniku końcowego. Test: ciąg akcji w danej
  minucie jest taki sam przy liczeniu minuta po minucie i od razu do końca; w pomiarze słabsza drużyna strzela
  część goli (nieprzewidywalność jak dziś).
- Pełny `npm test`: te same wyniki co przed krokiem (znane 4 złote testy z chmury i progi czasowe bez zmian).

## Kto pracuje (rozdz. 10, do zgody przed uruchomieniem)

| Kolejność | Agent | Model, wysiłek | Zadanie |
|---|---|---|---|
| 1 | Programista silnika | Opus, high | pliki z listy wyżej, w osobnym worktree od `silnik-2d` |
| 2 | Matematyk, kalibracja | Opus, high | pomiar cienia na 3000 meczach, propozycja liczb [SZAC] |
| 3 | Znawca futbolu | Sonnet, medium | czy ciągi akcji wyglądają jak prawdziwa piłka (kto strzela, kto odbiera, ile podań) |
| na końcu | Kontrola jakości | Opus, high | przegląd zmian przed scaleniem do `silnik-2d` |

Scalenie do `silnik-2d` po drugim „tak” właściciela. Do `main` nic nie trafia.

## Ryzyka

- Cień mógłby przypadkiem zmienić stan meczu (np. licznik zawodnika). Ochrona: cień tylko czyta, test identyczności
  i wzorzec lokalny.
- Czas meczu wzrośnie tylko przy włączonym cieniu (pomiar w narzędziu); w grze cień jest wyłączony.
- Szacunek: 5-7 dni pracy agentów [SZAC].
