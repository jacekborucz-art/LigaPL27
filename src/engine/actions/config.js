// Silnik akcji (Etap 3, krok 0 — fundamenty, docs/silnik-akcje.md rozdz. 5 "Krok 0"). Wyłącznik główny ACTIONS.on:
// przy false mecz liczy się dokładnie jak dziś (M.phases = dzisiejsza PHASES z core.js, ctx.actions = false,
// shot() bez wymuszonego asystenta) — złote skróty (tests/*.golden.json) i bitGolden muszą przejść bez zmian.
// Konwencja jak ENGINE2 (src/engine/engine2.js) i TACTIX (src/engine/tactix.js): obiekt wyłączników, wersja "wszystko
// wyłączone" zamrożona do testów A/B, funkcja ustawiająca dla porównań.
// shadowPoz (krok A.1, docs/plan-krok-a1.md): cień ataku pozycyjnego, liczony obok dzisiejszego rzutu tylko do pomiaru
// (M.shadow), działa razem z ctx.actions; domyślnie wyłączony; w ACTIONS_OFF
// także wyłączony (zgoda właściciela Dec 1, 2026 na zmianę testu kroku 0, tests/actions.off.test.mjs).
export const ACTIONS = { on: false, shadowPoz: false };
export const ACTIONS_OFF = Object.freeze({ on: false, shadowPoz: false });

/** Zmiana wyłączników silnika akcji (testy, porównania A/B), analogicznie do setEngine2/setTactix. */
export function setActions(flags) {
  Object.assign(ACTIONS, flags);
}

/**
 * Stałe silnika akcji [SZAC]. Krok 0 ich jeszcze nie czyta w logice meczu (tylko w narzędziu pomiaru,
 * tools/akcje-kalibracja.mjs) — zebrane tu wcześniej, żeby kolejne kroki (A i dalej) miały jedno miejsce
 * odniesienia z komentarzem do rozdziału dokumentacji, zamiast rozsianych magicznych liczb.
 */
export const ACT = {
  // Krok całkowania ruchu w sekundach (rozdz. 2.8 i 3.7). Ryzyko budżetu: krok 0 musi to zmierzyć jako pierwszą
  // rzecz (tools/akcje-kalibracja.mjs), zanim powstanie reszta silnika akcji (rozdz. 8, Ryzyka).
  step: 0.2,
  // Prędkość z SZY x kondycja (rozdz. 2.3), m/s.
  speed: { sprint: [6.5, 8.5], jog: [3.5, 4.5] },
  // Liczba akcji w ciągu ataku pozycyjnego (rozdz. "Krok A"); górna granica 8 do dobrania kalibracją. [SZAC]
  chainLen: [2, 8],

  // ---- Krok A.1: cień ataku pozycyjnego (docs/plan-krok-a1.md, rozdz. 2.3, 3.2, 3.3). Wszystko [SZAC] do kalibracji.
  // Kształt bloku w sektorach (rozdz. 2.3, uproszczony: bez ruchu 2D). Drużyna przy piłce: linia obrony w ax 36 m,
  // od linii obrony do linii ataku 48 m (rozdz. 2.3: 40-55 m). [SZAC]
  attAnchor: 36, attDepth: 48,
  // Szerokość przy piłce: mnożnik szerokości slotu 0,9 + 0,1 x W formacji (rozdz. 2.3: 45-62 m). [SZAC]
  attWidth0: 0.9, attWidthW: 0.1,
  // Przesunięcie roli przy piłce (rozdz. 2.3: boczny obrońca 8-20 m, wahadłowy 15-30 m do przodu). [SZAC]
  rolePush: { BO: 10, WB: 18 },
  // Drużyna bez piłki: wysokość linii obrony od własnej bramki wg instrukcji "Linia obrony" (rozdz. 2.3: niska 20-30,
  // średnia 28-40, wysoka 36-50 m), od linii obrony do linii ataku 30 m (28-35 m), szerokość x0,8 (38-45 m). [SZAC]
  defLine: { low: 24, mid: 32, high: 42 }, defDepth: 30, defWidth: 0.8,
  // Przesunięcia bloku z piłką w trakcie ciągu: atak idzie za piłką 0,5 m na 1 m piłki, obrona cofa się 0,3 m;
  // w poprzek do piłki: bez piłki 35 %, przy piłce 15 % (rozdz. 2.3). [SZAC]
  attPush: 0.5, defDrop: 0.3, defSlide: 0.35, attSlide: 0.15,
  // Obrońcy, którzy na starcie ciągu byli między piłką a bramką, zostają co najmniej 2 m za piłką (bliżej bramki),
  // nie głębiej niż 4 m od linii końcowej (powrót za akcją, uproszczenie bez ruchu 2D). [SZAC]
  goalSide: 2, goalSideMax: 4,
  // Doskok: obrońca skraca odległość do zawodnika z piłką o 2 m, zanim liczy się presja i bliskość rywala
  // (linii podania nie skraca). [SZAC]
  closeM: 2,
  // Presja (rozdz. 3.2): rywale w 6 m, jakość PRA 0,4 SZY 0,3 ODB 0,3 (średnia / pressQ), pressing drużyny niski x0,85,
  // wysoki x1,15, wynik w granicach 0-2. [SZAC]
  pressR: 6, pressQ: 15, pressMax: 2, pressMul: { low: 0.85, mid: 1, high: 1.15 },
  // Rozstrzyganie (rozdz. 3.3): p = sig(b_k + c x (S_atak - S_obrona) - trudność); c na punkt atrybutu. [SZAC]
  // Kalibracja kroku A.1 (Dec 1, 2026, docs/kalibracja-a1.md): c, b, riskK, shotMaxLast, xg0, xgDist, xgThrough,
  // offsideShare dobrane narzędziem tools/akcje-a1-kalibracja.mjs do dzisiejszego ataku pozycyjnego.
  c: 0.24,
  b: { short: 3.0, long: 3.4, carry: 2.6, dribble: 1.6, cross: -0.4, aerial: 0, cutback: 0.8 },
  // Kanały taktyczne (rozdz. 3.4): przesunięcie b każdego rozstrzygnięcia ciągu = chanK x (A.P.brk + kontry taktyczne
  // matchupBrk POZ + murawa M.mx.brk.POZ - chanD x D.P.D), te same składniki co dzisiejsze przełamanie POZ (D.P.D
  // działa dziś przez delta x K.kBreak 0,15); chanK < 1, bo ciąg ma kilka rozstrzygnięć zamiast jednego. [SZAC]
  chanK: 0.5, chanD: 0.15,
  // Trudności (rozdz. 3.3): długość podania 0,25 na 10 m, zasłonięta linia (rywal w 2 m od linii) +0,8, presja na
  // podającym +0,6 x presja, prostopadłe +0,3, wyjście bramkarza (WYJ) 0,05 na punkt ponad 10 przy podaniu w pole
  // karne, asekuracja drugiego obrońcy przy dryblingu +0,5, rywal blisko przy prowadzeniu do +0,6. [SZAC]
  dLen: 0.025, dBlocked: 0.8, blockR: 2, dPress: 0.6, dThrough: 0.3, dGkOut: 0.05, dCover: 0.5, coverR: 8, dCarryNear: 0.6,
  // Opcje (rozdz. 3.2): podanie krótkie do 6 partnerów w 25 m, długie dalej niż 20 m (do 3 celów), prostopadłe do
  // 2 biegnących (bieg 6 m za linię obrony), prowadzenie 8 m przy wolnym polu (brak rywala w 4 m), drybling 6 m przy
  // rywalu w 4 m (sektory zamiast 2D: próg szerszy niż 3 m z tabeli), strzał do 30 m (w ostatniej akcji do 36 m). [SZAC]
  shortMax: 25, shortN: 6, longMin: 20, longN: 3, thruN: 2, runAhead: 6, carryM: 8, carryFree: 4, dribM: 6,
  dribNear: 4, shotMax: 30, shotMaxLast: 36,
  // Kierunki prowadzenia i dryblingu: prosto oraz po skosie 35 stopni do środka i do linii bocznej. [SZAC]
  moveAng: 35,
  // Prowadzenie i drybling w środku boiska (do 12 m od osi) najwyżej do 10 m przed linią końcową; przy skrzydle do linii. [SZAC]
  carryMidY: 12, carryMaxMid: 10,
  // Dośrodkowanie i wycofanie (rozdz. 3.2): ze skrzydła od ax 70 m, do partnerów od ax 60 m (wbiegają w pole karne);
  // punkt główki: bliższy słupek 6 m od linii końcowej i 3 m od środka, dalszy słupek 7 m i 5 m; wycofanie z ax od
  // 88 m na punkt 12 m od linii końcowej, 2 m od środka. [SZAC]
  crossFrom: 70, boxRunFrom: 60, crossNear: [6, 3], crossFar: [7, 5], cutbackFrom: 88, cutbackPt: [12, 2],
  // Decyzja (rozdz. 3.2): softmax z tau = tau0 x (1,4 - 0,04 x DEC_ef), pod presją x (1 + 0,5 x presja x (1 - OPA_ef / 20)),
  // nie mniej niż 0,2 x tau0; ryzyko straty = wartość posiadania rywala w miejscu straty x riskK. Wartość posiadania
  // w punkcie w skali xG (zagrożenie sektora przeliczone na oczekiwane xG kolejnych akcji): vXg x xG z miejsca + vTab x
  // tabela zagrożenia (pitch.js), w tej samej skali co xG strzału, dośrodkowania i wycofania. [SZAC, do kalibracji;
  // riskK 15 z pierwszej kalibracji dotyczył starej skali zagrożenia]
  // Zmiana logiki Dec 1, 2026 (kierunki prowadzenia, powrót obrońców, zasłonięcie strzału, kanały taktyczne): b.long
  // 3,4, b.dribble 1,6, dribNear 4, tau0 0,02, riskK 4, vXg 0,4 to tymczasowy punkt startu do ponownej kalibracji.
  tau0: 0.02, riskK: 4, vXg: 0.4, vTab: 0.1,
  // Styl (rozdz. 3.5): instrukcja "Podania" krótkie/długie premiuje swój rodzaj podań; stan meczu od 65. min:
  // prowadzący waży ryzyko x1,3, przegrywający x0,8 (zachowanie wobec bieżącego wyniku, bez wiedzy o przyszłości). [SZAC]
  style: 0.003, riskLead: 1.3, riskTrail: 0.8, gsFrom: 65,
  // Waga roli przy wyborze zawodnika, od którego zaczyna się ciąg w środkowej tercji (rozdz. "Krok A"). [SZAC]
  startW: { BR: 0, ŚO: 0.5, BO: 0.8, WB: 1, DP: 1.2, ŚP: 1.5, OP: 1.3, BP: 1, SN: 0.8, NAP: 0.4 },
  // Start ciągu w środkowej tercji (pasy 3-4, ax 35-70 m). [SZAC]
  startAx: [36, 68],
  // xG z miejsca (rozdz. 3.3, tabela "strzał"): 0,85 x e^(-0,15 x odległość), kąt: x e^(-0,04 x boczne odchylenie
  // poza słupek), presja: x (1 - 0,2 x presja), głowa x0,6, po prostopadłym x1,0; granice 0,01-0,95. [SZAC]
  xg0: 0.85, xgDist: 0.15, xgAngle: 0.04, xgPress: 0.2, xgHead: 0.6, xgThrough: 1.0, xgMin: 0.01, xgMax: 0.95,
  // Zasłonięcie strzału (rozdz. 3.3): każdy obrońca bliżej bramki niż piłka i do 1,5 m od linii strzału x0,75, nie mniej
  // niż x0,4. Po prostopadłym: doskok wracających obrońców +0,6 presji i wyjście bramkarza x (1 - 0,03 x (WYJ_ef - 10)),
  // nie mniej niż x0,7. [SZAC]
  blockLane: 1.5, xgBlock: 0.25, xgBlockMin: 0.4, thruPress: 0.6, xgGkOut: 0.03, xgGkOutMin: 0.7,
  // Końce ciągu: nieudane dośrodkowanie, wycofanie albo inna nieudana akcja z piłką lub celem w tercji ataku
  // (ax >= cornerFrom 70 m) kończy się rożnym w 60 %,
  // nieudane prostopadłe spalonym w 20 % (mniej przy dobrym RUC biegnącego, 0,04 na punkt), nieudany drybling
  // w polu karnym protestem o karnego w 15 %. [SZAC]
  cornerFrom: 70, cornerShare: 0.6, offsideShare: 0.2, offsideRuc: 0.04, boxFoul: 0.15,
};
