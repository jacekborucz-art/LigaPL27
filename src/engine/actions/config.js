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
  // Kalibracja kroku A.1 (Dec 1, 2026, docs/kalibracja-a1.md, rundy 1 i 2): c, b, kanały, trudności, opcje, decyzja,
  // xG i końce ciągu dobrane narzędziem tools/akcje-a1-kalibracja.mjs do dzisiejszego ataku pozycyjnego.
  c: 0.10,
  b: { short: 4.0, long: 3.4, carry: 3.5, dribble: 2.5, cross: -0.6, aerial: 0, cutback: 0.8 },
  // Kanały taktyczne (rozdz. 3.4): przesunięcie b każdego rozstrzygnięcia ciągu = chanK x (A.P.brk + kontry taktyczne
  // matchupBrk POZ + murawa M.mx.brk.POZ - chanD x D.P.D), te same składniki co dzisiejsze przełamanie POZ (D.P.D
  // działa dziś przez delta x K.kBreak 0,15); chanK < 1, bo ciąg ma kilka rozstrzygnięć zamiast jednego. [SZAC]
  chanK: 0.55, chanD: 0.15,
  // Trudności (rozdz. 3.3): długość podania 0,25 na 10 m, zasłonięta linia (rywal w 2 m od linii) +0,8, presja na
  // podającym +0,6 x presja, prostopadłe +0,9, wyjście bramkarza (WYJ) 0,05 na punkt ponad 10 przy podaniu w pole
  // karne, asekuracja drugiego obrońcy przy dryblingu +0,5, rywal blisko przy prowadzeniu do +0,6. [SZAC]
  dLen: 0.025, dBlocked: 0.8, blockR: 2, dPress: 0.6, dThrough: 0.9, dGkOut: 0.05, dCover: 0.5, coverR: 8, dCarryNear: 0.6,
  // Opcje (rozdz. 3.2): podanie krótkie do 6 partnerów w 25 m, długie dalej niż 20 m (do 3 celów), prostopadłe do
  // 3 biegnących (bieg 5 m za linię obrony), prowadzenie 8 m przy wolnym polu (brak rywala w 4 m), drybling 6 m przy
  // rywalu w 4 m (sektory zamiast 2D: próg szerszy niż 3 m z tabeli), strzał do 29 m (w ostatniej akcji do 38 m). [SZAC]
  shortMax: 25, shortN: 6, longMin: 20, longN: 3, thruN: 3, runAhead: 5, carryM: 8, carryFree: 4, dribM: 6,
  dribNear: 4, shotMax: 29, shotMaxLast: 38,
  // Kierunki prowadzenia i dryblingu: prosto oraz po skosie 35 stopni do środka i do linii bocznej. [SZAC]
  moveAng: 35,
  // Prowadzenie i drybling w środku boiska (do 12 m od osi) najwyżej do 3,5 m przed linią końcową; przy skrzydle do linii. [SZAC]
  carryMidY: 12, carryMaxMid: 3.5,
  // Dośrodkowanie i wycofanie (rozdz. 3.2): ze skrzydła od ax 70 m, do partnerów od ax 60 m (wbiegają w pole karne);
  // punkt główki: bliższy słupek 6 m od linii końcowej i 3 m od środka, dalszy słupek 7 m i 5 m; wycofanie z ax od
  // 88 m na punkt 12 m od linii końcowej, 2 m od środka. [SZAC]
  crossFrom: 70, boxRunFrom: 60, crossNear: [6, 3], crossFar: [7, 5], cutbackFrom: 88, cutbackPt: [12, 2],
  // Decyzja (rozdz. 3.2): softmax z tau = tau0 x (1,4 - 0,04 x DEC_ef), pod presją x (1 + 0,5 x presja x (1 - OPA_ef / 20)),
  // nie mniej niż 0,2 x tau0; ryzyko straty = wartość posiadania rywala w miejscu straty x riskK. Wartość posiadania
  // w punkcie w skali xG (zagrożenie sektora przeliczone na oczekiwane xG kolejnych akcji): vXg x xG z miejsca + vTab x
  // tabela zagrożenia (pitch.js), w tej samej skali co xG strzału, dośrodkowania i wycofania. [SZAC, do kalibracji;
  // runda 2 kalibracji: tau0 0,011, riskK 13, vXg 0,23]
  // Zmiana logiki Dec 1, 2026 (kierunki prowadzenia, powrót obrońców, zasłonięcie strzału, kanały taktyczne); liczby
  // po rundzie 2 kalibracji (docs/kalibracja-a1.md, sekcja "Runda 2").
  tau0: 0.011, riskK: 13, vXg: 0.23, vTab: 0.1,
  // Styl (rozdz. 3.5): instrukcja "Podania" krótkie/długie premiuje swój rodzaj podań; stan meczu od 65. min:
  // prowadzący waży ryzyko x1,3, przegrywający x0,8 (zachowanie wobec bieżącego wyniku, bez wiedzy o przyszłości). [SZAC]
  style: 0.003, riskLead: 1.3, riskTrail: 0.8, gsFrom: 65,
  // Waga roli przy wyborze zawodnika, od którego zaczyna się ciąg w środkowej tercji (rozdz. "Krok A"). [SZAC]
  startW: { BR: 0, ŚO: 0.5, BO: 0.8, WB: 1, DP: 1.2, ŚP: 1.5, OP: 1.3, BP: 1, SN: 0.8, NAP: 0.4 },
  // Start ciągu w środkowej tercji (pasy 3-4, ax 35-70 m). [SZAC]
  startAx: [36, 68],
  // xG z miejsca (rozdz. 3.3, tabela "strzał"): 1,1 x e^(-0,144 x odległość), kąt: x e^(-0,04 x boczne odchylenie
  // poza słupek), presja: x (1 - 0,06 x presja), głowa x0,6, po prostopadłym x1,0; granice 0,01-0,95. [SZAC]
  xg0: 1.1, xgDist: 0.144, xgAngle: 0.04, xgPress: 0.06, xgHead: 0.6, xgThrough: 1.0, xgMin: 0.01, xgMax: 0.95,
  // Zasłonięcie strzału (rozdz. 3.3): każdy obrońca bliżej bramki niż piłka i do 1,5 m od linii strzału x0,76, nie mniej
  // niż x0,4. Po prostopadłym: doskok wracających obrońców +1,2 presji i wyjście bramkarza x (1 - 0,03 x (WYJ_ef - 10)),
  // nie mniej niż x0,7. [SZAC]
  blockLane: 1.5, xgBlock: 0.24, xgBlockMin: 0.4, thruPress: 1.2, xgGkOut: 0.03, xgGkOutMin: 0.7,
  // Końce ciągu: nieudane dośrodkowanie, wycofanie albo inna nieudana akcja z piłką lub celem w tercji ataku
  // (ax >= cornerFrom 70 m) kończy się rożnym w 45 %,
  // nieudane prostopadłe spalonym w 17 % (mniej przy dobrym RUC biegnącego, 0,04 na punkt), nieudany drybling
  // w polu karnym protestem o karnego w 15 %. [SZAC]
  cornerFrom: 70, cornerShare: 0.45, offsideShare: 0.17, offsideRuc: 0.04, boxFoul: 0.15,
};

// ---- Krok M1: ruch jednego zawodnika na pustym boisku (docs/plan-krok-m1.md, rozdz. 2.8; src/engine/actions/motion.js).
// Dopisane za zgodą właściciela (Dec 1, 2026). Wszystkie liczby [SZAC], do kalibracji (matematyk, fizjoterapeuta).
// Atrybuty w skali 1-20, wartość odniesienia 10; "na punkt" = na punkt atrybutu ponad lub poniżej 10.
ACT.move = {
  // Sprint m/s: 8,4 przy SZY 10 (pierwsza wersja 7,8), 0,12 na punkt SZY, granice 6,0-9,6. ODSTĘPSTWO od rozdz. 2.8 (tam
  // clamp(6,5 + (SZY - 10) / 10, 6,5, 8,5), czyli 6,5 m/s przy SZY 10 i 7,5 m/s przy SZY 20, a SZY 1-10 bez różnicy):
  // z przyspieszeniem z rozdz. 2.8 (3 m/s2) przeciętny sprint 30 m z miejsca trwał ok. 5,7 s, poza realnym zakresem
  // 4,0-4,8 s z planu M1 (czasy 30 m piłkarzy ok. 4,0-4,6 s, szczytowe prędkości 8-9,5 m/s). ACT.speed (rozdz. 2.3)
  // bez zmian, ruch M1 czyta tylko ACT.move.
  // Kalibracja matematyka (Dec 1, 2026, docs/kalibracja-m1.md, tools/ruch-m1-kalibracja.mjs): sprint0 7,8 -> 8,4,
  // sprintMax 9,0 -> 9,6. Mediana SZY z pola w Ekstraklasie to 12 (generateWorld), a przy 7,8 m/s dawała 8,0 m/s
  // (29 km/h), poniżej typowych szczytów zawodowców ok. 8,5-9,0 m/s (31-32 km/h) [SZAC]. Teraz (profile z narzędzia,
  // 30 m z miejsca): SZY 12 8,64 m/s i 4,25 s, SZY 18 (najszybsi w świecie) 9,36 m/s i 3,98 s, SZY 7 (wolny ŚO,
  // mediana III ligi) 8,04 m/s i 4,49-4,53 s, wszystkie atrybuty 1 7,32 m/s i 4,93 s, SZY 20 9,6 m/s (granica, bez
  // ucięcia SZY 19-20). [SZAC]
  sprint0: 8.4, sprintSzy: 0.12, sprintMin: 6.0, sprintMax: 9.6,
  // Trucht m/s: 3,5 przy SZY 10, 0,05 na punkt, granice 3,0-4,5. ODSTĘPSTWO od rozdz. 2.8 (tam dolna granica 3,5, czyli
  // SZY 1-10 truchtają tak samo): dolna granica 3,0, żeby słabszy szybkościowo zawodnik truchtał trochę wolniej (SZY 1
  // ok. 3,05 m/s), tak jak sprint różnicuje SZY poniżej 10; przy SZY 10 i wyżej bez zmian. Bieg pośredni w połowie
  // między truchtem a sprintem; marsz 1,5 m/s. Cztery poziomy prędkości jak w obserwacji FM2005 (S2.1), bez losowania poziomu. [SZAC]
  jog0: 3.5, jogSzy: 0.05, jogMin: 3.0, jogMax: 4.5, runK: 0.5, walk: 1.5,
  // Przyspieszenie m/s2 (gra nie ma atrybutu przyspieszenia): 5,5 przy atrybutach 10; SZY 0,06, ZWI 0,03, SIL 0,02
  // na punkt; granice 4,0-7,0. ODSTĘPSTWO od rozdz. 2.8 (tam clamp(3,0 + (SIL + WYT - 20) / 20 x 1,5, 2,5, 4,5) z SIL
  // i WYT): atrybuty wg planu M1 (SZY, ZWI, SIL: start to szybkość i zwinność, WYT działa przez zmęczenie), a wartość
  // wyższa, bo model ma stałe przyspieszenie do v_max (prawdziwy start słabnie z prędkością; średnio na 30 m daje to
  // ok. 5-6 m/s2, przy 3 m/s2 czasy 30 m byłyby za długie, patrz sprint wyżej). Hamowanie 1,5 raza szybsze niż
  // rozpędzanie (rozdz. 2.8). [SZAC]
  acc0: 5.5, accSzy: 0.06, accZwi: 0.03, accSil: 0.02, accMin: 4.0, accMax: 7.0, brakeK: 1.5,
  // Obrót: omega0 270 st./s w miejscu przy ZWI 10, ZWI 3 % na punkt, mnożnik w granicach 0,6-1,5;
  // omega_max(v) = omega0 / (1 + v / vRef), vRef 1,3 m/s (przy sprincie 8,6 m/s ok. 35 st./s, w truchcie ok. 73 st./s).
  // Kalibracja matematyka (Dec 1, 2026, docs/kalibracja-m1.md): ODSTĘPSTWO od rozdz. 2.8 (tam omega0 180 st./s,
  // vRef 4 m/s). Przyspieszenie boczne v x omega_max(v) dąży do omega0 x vRef: przy 180 st./s i 4 m/s było to ok.
  // 9 m/s2 w sprincie (łuk o promieniu ok. 7 m przy 8,6 m/s), za dużo jak na bieg bez dużej straty prędkości (realnie
  // kilka m/s2, ok. 5-6 m/s2 [SZAC]); teraz ok. 6 m/s2 i promień ok. 12 m w sprincie. Obrót ciała o 180 st.
  // w miejscu ok. 0,67 s (w kroku 0,2 s: 4 kroki, 0,8 s) zamiast 1 s (piłkarz odwraca się realnie w ok. 0,5-0,7 s [SZAC]);
  // bramkarz x1,4 w 3 krokach (przy 300 st./s obaj w 3 krokach, bez różnicy w kroku 0,2 s). [SZAC]
  omega0Deg: 270, omegaZwi: 0.03, omegaMin: 0.6, omegaMax: 1.5, vRef: 1.3,
  // Bramkarz (rozdz. 2.8): obraca się 1,4 raza szybciej, sprint x0,92. [SZAC]
  gkOmega: 1.4, gkSprint: 0.92,
  // Pogoda: [mnożnik prędkości, mnożnik przyspieszenia]; deszcz trochę wolniej, śnieg bardziej. Typy pogody z gry
  // ('deszcz', 'snieg', playerInstr.js weatherKind) mapowane na klucze. [SZAC]
  weather: { rain: [0.97, 0.94], snow: [0.94, 0.88] }, weatherAlias: { deszcz: 'rain', snieg: 'snow' },
  // Ustawienie ciała osobno od kierunku biegu: bez kary do 10 st. różnicy, potem rośnie liniowo do -35 % prędkości
  // bokiem (90 st.) i -50 % tyłem (180 st.) przy ZWI 10; ZWI zmniejsza karę o 2,5 % na punkt (mnożnik 0,5-1,5). [SZAC]
  penFreeDeg: 10, sideK: 0.35, backK: 0.5, penZwi: 0.025, penMin: 0.5, penMax: 1.5,
  // Zakręt: limit prędkości x (1 - turnSlow x kąt, który zostaje do obrócenia / 180 st.), nie mniej niż 0: 45 st.
  // x0,625, 90 st. x0,25, od 120 st. x0 (najpierw wyhamuj); plus limit promienia skrętu, żeby zawodnik nie krążył
  // wokół bliskiego celu. Kalibracja matematyka (Dec 1, 2026): 1 -> 1,5; przy wolniejszym skręcie w sprincie (vRef
  // wyżej) turnSlow 1 dawał zwrot o 180 st. ze sprintu szerokim łukiem w ok. 2,8 s; 1,5 każe najpierw mocniej
  // hamować: ok. 2,0 s i wybieg ok. 4 m (realnie wyhamowanie ok. 1-1,3 s, obrót i ruszenie [SZAC]). [SZAC]
  turnSlow: 1.5,
  // Dobieganie: hamowanie przed celem z zapasem 0,9 x hamowania; w 0,1 m od celu staje; dotarcie = 0,3 m od celu
  // i prędkość do 0,05 m/s (poniżej tej prędkości zawodnik stoi, kierunek biegu dowolny); bieg przez punkt bez
  // zatrzymania kończy się 1 m od niego. [SZAC]
  arriveK: 0.9, stopR: 0.1, arriveR: 0.3, passR: 1, vStill: 0.05, distEps: 1e-6,
  // Zmęczenie chwilowe 0-1: przyrost 0,018 na s przy pełnym sprincie (kwadrat intensywności ponad trucht, x (1 - zmęczenie)),
  // WYT zmienia przyrost o 6 % na punkt (mnożnik 0,5-1,5); powrót 0,023 na s w marszu (połowa zmęczenia wraca po
  // ok. 30 s, do 10 % po ok. 100 s), 30 % tego w truchcie, zanika do 0 w połowie drogi od truchtu do sprintu;
  // zmęczenie 1 obniża sprint o 12 %, trucht o 5 %.
  // Kalibracja matematyka z uwagami fizjoterapeuty (Dec 1, 2026, docs/kalibracja-m1.md, docs/przeglad-fizjo-m1.md):
  // effRec 0,05 -> 0,023 (połowa powrotu po 14 s była ok. 2 razy za szybka, realnie ok. 30 s, pełny powrót 2-3 min),
  // effGain 0,03 -> 0,018 i fatSprint 0,15 -> 0,12 (spadek szczytu po 10 sprintach 30 m bez przerwy ok. 3,7 % przy
  // atrybutach 10 zamiast 6,1 %; cel 3-4 %), effWyt 0,03 -> 0,06 (WYT 18 ok. 2,2 %, WYT 5 ok. 4,5 %; cel 2 % i 5-6 %;
  // 5-6 % przy WYT 5 nieosiągalne liniowym mnożnikiem przyrostu w granicach 0,5-1,5; WYT działa
  // też w powrocie (effRecWyt niżej)). [SZAC]
  effGain: 0.018, effWyt: 0.06, effWytMin: 0.5, effWytMax: 1.5, effRec: 0.023, effRecJog: 0.3, effRecFade: 2,
  fatSprint: 0.12, fatJog: 0.05,
  // WYT przyspiesza powrót sił: mnożnik effRec 1 + 0,04 na punkt WYT, granice 0,6-1,4 (WYT 18 połowa po ok. 23 s,
  // WYT 5 po ok. 38 s, WYT 1 po ok. 47 s). [SZAC]
  effRecWyt: 0.04, effRecWytMin: 0.6, effRecWytMax: 1.4,
  // Zmęczenie chwilowe poniżej 1e-6 liczy się jako 0, powyżej 1 - 1e-6 jako 1 (zabezpieczenie rachunku, nie kalibracja).
  fatEps: 1e-6,
  // Zapamiętany kąt kierunku biegu (stan head): poprawka kierunku z szeregu asin, gdy sinus kąta poprawki poniżej 1e-3
  // (błąd poniżej 1e-16 rad); większa poprawka liczona atan2 (zabezpieczenie rachunku, nie kalibracja).
  headEps: 1e-3,
  // Prędkość wejściowa stepMotion przycięta do 3 x sprint zawodnika (zabezpieczenie przed ogromnymi wartościami
  // z zewnątrz, nie kalibracja); bieg „na sucho” w timeToReachFrom najwyżej 30 s (dłużej: 30 s plus wzór).
  vInMaxK: 3, ttrMaxT: 30,
  // Opóźnienie reakcji na nowy cel (rozdz. 2.8): 0,5 - 0,2 x (DEC + PRA - 20) / 20, granice 0,25-0,55 s. Liczone
  // w parametrach, stosuje je wywołujący przy zmianie celu (krok M2 i dalej), nie sam krok ruchu. [SZAC]
  react0: 0.5, reactK: 0.2, reactSpan: 20, reactMin: 0.25, reactMax: 0.55,
  // Zakresy wejścia: atrybut 1-20 (brak = 10), kondycja 0-100 (brak = 100), krok całkowania do 1 s, odległość
  // w timeToReach do 1000 m, symulacja w simulateRun do 600 s.
  attrMin: 1, attrMax: 20, attrDef: 10, condMax: 100, dtMax: 1, distMax: 1000, simMax: 600,
};

// ---- Krok M2: piłka na ziemi i pojedynek 1 na 1 (docs/plan-krok-m2.md; src/engine/actions/ball.js, duel.js).
// Dopisane za zgodą właściciela (Dec 1, 2026, zgoda na plan M2). Wszystkie liczby [SZAC], do kalibracji (matematyk,
// znawca futbolu, sędzia). Atrybuty w skali 1-20, wartość odniesienia 10.
ACT.ball = {
  // Toczenie po ziemi: dv/dt = -roll - drag x v. Sucha murawa średniej jakości: 1,0 m/s2 i 0,08 1/s; piłka puszczona
  // 10 m/s staje po ok. 33 m i 7,3 s, 20 m/s po ok. 100 m (mocne podanie po ziemi). [SZAC]
  roll: 1.0, drag: 0.08, rollMin: 0.2,
  // Pogoda: mnożnik hamowania; mokra trawa (deszcz) przyspiesza piłkę, śnieg mocno ją hamuje. Typy pogody z gry
  // jak w ACT.move ('deszcz', 'snieg'). [SZAC]
  weather: { rain: 0.8, snow: 2.0 }, weatherAlias: { deszcz: 'rain', snieg: 'snow' },
  // Murawa: dobra trochę szybsza, słaba (nierówna, wysoka trawa) wolniejsza; liczba = jawny mnożnik w granicach 0,5-2. [SZAC]
  pitch: { good: 0.9, normal: 1, poor: 1.25 }, pitchMin: 0.5, pitchMax: 2,
  // Zabezpieczenia rachunku (nie kalibracja): najwyższa prędkość piłki 35 m/s, droga do 200 m, 40 kroków połowienia,
  // krok do 1 s, prędkość do 1e-9 m/s = piłka stoi, odczyt pozycji najwyżej 60 s naprzód.
  maxSpeed: 35, distMax: 200, solveIter: 40, eps: 1e-9, dtMax: 1, tMax: 60,
};

ACT.duel = {
  // Wagi z tabeli rozdz. 3.3: odbiór i wślizg obrońcy (ODB 0,5 UST 0,2 SIL 0,2 SZY 0,1) kontra prowadzący (DRY 0,4
  // TEC 0,3 SIL 0,3); panowanie nad piłką przy prowadzeniu TEC 0,5 DRY 0,5. [SZAC]
  wTackleD: ['ODB', 0.5, 'UST', 0.2, 'SIL', 0.2, 'SZY', 0.1], wTackleA: ['DRY', 0.4, 'TEC', 0.3, 'SIL', 0.3],
  wTouch: ['TEC', 0.5, 'DRY', 0.5],
  // Zapas czasu dotarcia do piłki w decyzji doskoku przycięty do +-1 s; strona wybicia piłki losowana pół na pół. [SZAC]
  marginDef: 1, pokeSideP: 0.5,
  // Ustawienie startowe: napastnik w x 45 m biegnie truchtem 4 m/s na bramkę (x 105, y 34), obrońca 17 m przed nim
  // stoi przodem do niego; do linii pola karnego (x 88,5) napastnik ma 43,5 m. Limit 15 s (dłużej nie trwa żaden
  // pojedynek z rozbiegu), górna granica opcji maxT 120 s; po rozstrzygnięciu 1 s dobiegu do podglądu. [SZAC]
  start: { att: { x: 45, y: 34, face: 0, v: 4 }, def: { x: 62, y: 34, face: Math.PI, v: 0 } },
  maxT: 15, maxTCap: 120, tailT: 1,
  // Rozrzut startu przy pozycjach domyślnych: +-2 m wzdłuż i +-1,5 m w poprzek boiska dla każdego zawodnika, z generatora
  // pojedynku (płynność odsetków z atrybutami, przegląd QA M2). [SZAC]
  startJit: [2, 1.5],
  // Atrybut efektywny w piaskownicy: -2,5 punktu przy pełnym zmęczeniu chwilowym, -0,1 punktu za punkt kondycji poniżej
  // 85 (kondycja 60: -2,5), nie mniej niż 1. [SZAC]
  efFat: 2.5, efCond: 0.1, efCondFrom: 85, efMin: 1,
  // Czułość na różnicę S w pojedynku (na punkt), trochę większa niż ACT.c 0,10 w ciągu akcji, bo tu jedno starcie
  // rozstrzyga o wyniku, a nie kilka rozstrzygnięć ciągu. Kalibracja matematyka (Dec 1, 2026, docs/kalibracja-m2.md,
  // tools/pojedynki-m2-kalibracja.mjs, 2 x 2000 pojedynków na parę): 0,15 -> 0,11; przy 0,15 różnice atrybutów działały
  // za mocno (DRY 18 na ODB 8 82 % minięć, cel 68-74 %; ODB 18 na DRY 8 22 %, cel 25-35 %), teraz ok. 72 % i 27 %. [SZAC]
  c: 0.11,
  // Odbiór (rozdz. 3.3): b bloku 1,1 i wślizgu 0,35; trudność: piłka przy samej nodze +1,2 (maleje do 0 przy odskoku
  // 1,2 m), wejście z tyłu +0,6, szybki prowadzący +0,23 na m/s ponad 4 m/s, wślizg +0,4, osłona piłki +0,5, przejrzany
  // zwód -0,6. Kalibracja matematyka (Dec 1, 2026, docs/kalibracja-m2.md, tools/pojedynki-m2-kalibracja.mjs, 2 x 2000
  // pojedynków na parę): bStand 0,6 -> 1,1 i bSlide 0,2 -> 0,35 (udane odbiory równych 49 % prób, cel 55-65 %, teraz
  // ok. 56 %), dSpeed 0,08 -> 0,23 (prowadzący sprintem 8 m/s +0,92; przy 0,08 piłka dalej od nogi szybkiego
  // prowadzącego ułatwiała odbiór: szybki skrzydłowy na wolnego ŚO 55 % udanych odbiorów, teraz ok. 46 %, cel 35-45 %;
  // przy 0,3 znikała przewaga odbioru piłki daleko od nogi, test M2). [SZAC]
  bStand: 1.1, bSlide: 0.35, dNear: 1.2, looseSep: 1.2, dBehind: 0.6, dSpeed: 0.23, speedRef: 4, dSlide: 0.4,
  dShield: 0.5, dRead: 0.6,
  // Prędkość prowadzącego w trudności przycięta do 0-15 m/s (zabezpieczenie rachunku, nie kalibracja).
  speedMax: 15,
  // Faul przy próbie odbioru: sig(-2,5 + 0,09 na punkt AGR ponad 10 + 1,4 z tyłu + 0,5 wślizg + 0,8 x zmęczenie
  // chwilowe obrońcy); przy AGR 10 z przodu ok. 8 %, z tyłu ok. 25 %, wślizgiem z tyłu ok. 35 %. Opis „z tyłu” w
  // zdarzeniu od kąta wejścia 0,6. Kalibracja matematyka (Dec 1, 2026, docs/kalibracja-m2.md,
  // tools/pojedynki-m2-kalibracja.mjs, 2 x 2000 pojedynków na parę): fAgr 0,12 -> 0,09 (AGR 18 21,5 fauli na 100 prób,
  // cel 15-18, teraz ok. 19,5; AGR 4 ok. 7,7, cel 6-8; jeden liniowy współczynnik nie trafia w oba cele naraz przy
  // warunku testu AGR 18 ponad 2 razy AGR 4, docs/kalibracja-m2.md), fSlide 0,8 -> 0,5 (więcej wślizgów po zmianie
  // uSlide; równi ok. 11 fauli na 100 prób, cel 11-15; wślizg nadal fauluje częściej niż blok). [SZAC]
  // Zmiana logiki po kalibracji (programista, Dec 1, 2026): dwa nachylenia agresji, fAgr 0,06 na punkt ponad 10
  // i fAgrLow 0,11 na punkt poniżej 10 (wartości startowe z docs/kalibracja-m2.md, otwarta sprawa 1). [SZAC]
  f0: -2.5, fAgr: 0.06, fAgrLow: 0.11, fBehind: 1.4, fSlide: 0.5, fFat: 0.8, behindTxt: 0.6,
  // Zwód (drybling, rozdz. 3.3): b -0,3; obrońca ustawiony (stoi albo cofa się wolno) +0,4, wbiegający szybko -0,4
  // (prędkość odniesienia 4 m/s). Kalibracja wstępna (Dec 1, 2026, tools/pojedynki-m2.mjs, programista): równi zawodnicy
  // z atrybutami 10 mijają obrońcę w ok. 48-50 % rozstrzygniętych pojedynków (cel 45-55 %). [SZAC]
  bDrib: -0.3, dSet: 0.4, dRush: 0.4, rushV: 4,
  // Mnożnik ryzyka urazu od zmęczenia chwilowego przy sprincie i wślizgu (docs/przeglad-fizjo-m1.md):
  // 1 + 0,8 x max(0, f - 0,5)^2; tylko zapis, bez losowania urazu (krok D). [SZAC]
  riskK: 0.8, riskF0: 0.5,
  // Decyzje: softmax z tau = 0,12 x max(0,2, 1,4 - 0,04 x DEC_ef) (jak decide.js, skala użyteczności pojedynku ok. 0-1). [SZAC]
  tau0: 0.12, tauA: 1.4, tauB: 0.04, tauMin: 0.2,
  // Prowadzenie: dotknięcie co (0,35 + 0,07 x prędkość) s, technika (TEC 0,5, DRY 0,5) skraca o 2 % na punkt (0,8-1,2):
  // trucht 4 m/s ok. 0,63 s, sprint z piłką ok. 0,85 s. Odskok piłki od nogi (ponad footR 0,45 m) do (0,1 + 0,028 x v^2) m,
  // technika zmniejsza o 5 % na punkt (mnożnik 0,6-1,6): trucht ok. 0,55 m, 7 m/s ok. 1,5 m, słaba technika ok. 2 m;
  // nie więcej niż 0,9 x v x T / PI (piłka nie cofa się do nogi); przy osłonie 0,05 m. Piłka luźna (szansa obrońcy),
  // gdy odskok ponad looseSep. Pomysł: FM2005 ball_at_feet_offsets.mdt (docs/fm2005-analiza.md S2.10), wzór własny. [SZAC]
  touch0: 0.35, touchV: 0.07, touchTec: 0.02, touchMulMin: 0.8, touchMulMax: 1.2,
  lead0: 0.1, leadV2: 0.028, leadTec: 0.05, leadMulMin: 0.6, leadMulMax: 1.6, leadCap: 0.9, shieldLead: 0.05, footR: 0.45,
  // Z piłką zawodnik biega o 10 % wolniej niż bez niej. [SZAC]
  carryK: 0.9,
  // Rytm decyzji 0,4 s (obrońca także co krok, gdy piłka w zasięgu wślizgu); pościg za luźną piłką: punkt przechwytu
  // co 0,4 s, przegląd toru najwyżej 40 kroków (8 s). Zmiana kierunku napastnika o ponad 20 st. uruchamia opóźnienie
  // reakcji obrońcy (moveParams.reaction z M1). [SZAC]
  decideInt: 0.4, chaseInt: 0.4, chaseSteps: 40, dirChange: 20,
  // Rozrzut rytmu decyzji +-50 % (0,2-0,6 s): zawodnicy nie decydują w takt, a zachowanie zmienia się płynnie
  // z atrybutami (bez rozrzutu skok między SZY 10 i 11, docs/kalibracja-m2.md, otwarta sprawa 2). [SZAC]
  decideJit: 0.5,
  // Zasięgi (od środka zawodnika do piłki): blok 1,3 m, wślizg 2,6 m, przejęcie luźnej piłki 0,7 m. [SZAC]
  standR: 1.3, slideR: 2.6, pickR: 0.7,
  // Blok luźnej piłki przechodzącej obok (wykrok z wyciągniętą nogą): 1,6 m. [SZAC]
  blockR: 1.6,
  // Luźna piłka szybsza niż 3 m/s w zasięgu bloku: próba zablokowania zamiast przejęcia; faul przy niej tylko, gdy
  // napastnik jest do 1,5 m od piłki. [SZAC]
  trapV: 3, contactR: 1.5,
  // Czasy: kolejna próba odbioru po 0,6 s; chybiony blok 0,6 s straty, po nieudanym wślizgu 1,4 s na ziemi; zmylony
  // zwodem 0,6 s; przejrzany zwód 0,8 s; zwód trwa 0,6 s, osłona 0,8 s (krok 0,5 m). [SZAC]
  tackleCd: 0.6, missLag: 0.6, groundT: 1.4, feintLag: 0.6, readT: 0.8, feintT: 0.6, shieldT: 0.8, shieldStep: 0.5,
  // Udany odbiór: czysty (piłka u obrońcy) w 60 % bloków i 30 % wślizgów, inaczej piłka wybita w bok: 90 st. od kierunku
  // biegu napastnika (strona losowana) +- 40 st., siła 3-8 m/s. [SZAC]
  cleanStand: 0.6, cleanSlide: 0.3, pokeSide: 90, pokeSpread: 40, pokeV: [3, 8],
  // Zagrożenie po minięciu (do decyzji obrońcy): 0,6 + 0,8 x bliskość pola karnego (od 18 m od bramki, w zakresie 30 m);
  // pilność doskoku: bliskość w zakresie 25 m. [SZAC]
  dang0: 0.6, dangGoal: 0.8, boxDist: 18, dangRange: 30, urgRange: 25,
  // Użyteczności napastnika: prowadzenie (wolne pole w 10 m), przyspieszenie z piłką obok obrońcy (obrońca 3-8 m
  // przed nim, cel 3 m za obrońcą i 3 m w bok, sprint przez 0,8 s; zapas czasu dotarcia do celu do +-1,5 s, oceniany
  // z błędem +-0,25 s x (1,4 - 0,04 x DEC)), zwód (obrońca do 3,5 m), osłona (do 1,8 m, SIL), zejście do środka (dalej
  // niż 10 m od osi, zostaje połowa odległości). Prowadzenie: cel 10 m naprzód, 3 m w bok od obrońcy, trucht gdy obrońca
  // bliżej niż 1,5 x 3,5 m. Zwód: zmiana kierunku o 50 st. [SZAC]
  aCarry: 0, aCarrySpace: 0.3, spaceRange: 10, feintR: 3.5, slowK: 1.5, aimLen: 10, carrySide: 3,
  paceMin: 3, paceMax: 8, paceBehind: 3, laneW: 3, paceT: 0.8, aPace: -0.2, aPaceK: 1.5, marginCap: 1.5, judgeErr: 0.25,
  // Wypuszczenie piłki obok obrońcy i wyścig (przegląd znawcy M2): przy przewadze sprintu od knockPace - knockRamp
  // (szansa rośnie do 1 przy knockPace; w skali prędkości M1 SZY 18 kontra SZY 7 to 9,36 wobec 8,04 m/s, czyli 1,32 m/s),
  // obrońca 3-9 m przed napastnikiem, za obrońcą co najmniej 10 m do linii pola karnego; punkt 5 m za obrońcą i 4 m
  // w bok, piłka toczy się 2 m dalej i co najmniej 3 m/s szybciej niż biegnie napastnik; napastnik zbiera ją po 0,8 czasu
  // toczenia do punktu (najwyżej 2 s); rozrzut kierunku +-6 st. przy technice 10, 5 % na punkt (mnożnik 0,5-1,5). [SZAC]
  knockPace: 1.8, knockMin: 3, knockMax: 9, knockSpace: 10, knockBehind: 5, knockLane: 4, knockOver: 2, knockDv: 3,
  knockLockK: 0.8, knockLockMax: 2, knockDir: 6, knockErrTec: 0.05, knockErrMin: 0.5, knockErrMax: 1.5,
  // Kalibracja matematyka (Dec 1, 2026, docs/kalibracja-m2.md, tools/pojedynki-m2-kalibracja.mjs, 2 x 2000
  // pojedynków na parę): aKnockK 1,5 -> 0,6; przy trudniejszym odbiorze szybkiego prowadzącego (dSpeed) wypuszczenie
  // z ostrą oceną zapasu czasu wypierało przyspieszenie z piłką; teraz SZY 18 na SZY 7 mija szybkością w ok. 9,5 %
  // pojedynków (cel 8-15 %). [SZAC]
  // Wypuszczenie (zmiana logiki po kalibracji, programista Dec 2, 2026): ocena wyścigu także w punkcie toru piłki
  // najbliższym obrońcy (blok po drodze); obrońca trzymający dystans reaguje na wypuszczoną piłkę po 0,5 czasu reakcji
  // z M1 (patrzy na piłkę i spodziewa się wypuszczenia). [SZAC]
  knockReactK: 0.5,
  // Łagodne przejście (przegląd QA M2, W1): szansa rozważenia wypuszczenia rośnie liniowo od 0 przy przewadze
  // knockPace - knockRamp = 0,2 m/s do 1 przy knockPace 1,8 m/s (rampa 1,6 m/s: krok SZY o 1 punkt to ok. 0,12 m/s,
  // ok. 7,5 % rampy, odsetek wypuszczeń zmienia się o mniej niż 5 p.p. na punkt); przy SZY 18 na SZY 7 (1,32 m/s)
  // szansa ok. 70 %. Rampy 1,2 m/s od 0,3 m/s dawały 5,2-5,6 p.p. na punkt. [SZAC]
  knockRamp: 1.6,
  aKnock: 0, aKnockK: 0.6,
  aFeint: 0.1, aFeintK: 1.0, cutDeg: 50, shieldR: 1.8, aShield: -0.4, aShieldSil: 0.5,
  cutY: 10, aCut: -0.1, aCutK: 0.3, cutRange: 20, cutKeep: 0.5,
  // Użyteczności obrońcy: trzymanie dystansu (premia 0,1 na m/s przewagi szybkości rywala, ujemna przy szybszym
  // obrońcy, różnica do +-2 m/s; kara za pilność), doskok (szansa odbioru, ryzyko minięcia razy zagrożenie i przewaga
  // szybkości rywala, zapas czasu dotarcia do piłki z timeToReachFrom), blok i wślizg (szansa, koszt minięcia, koszt
  // faulu; po wślizgu minięcie kosztuje więcej). Wskazówki trenera (przegląd znawcy M2): dystans +0,2 x bliskość pola
  // karnego i +0,1, gdy napastnik biegnie przodem na bramkę; doskok +0,3 przy luźnej piłce i do +0,4, gdy napastnik stoi
  // tyłem do bramki; wejście od tyłu -0,3 x kąt x (DEC + UST) / 40 (rozważny obrońca rzadziej). Wślizg tylko, gdy
  // napastnik ucieka: nie dalej niż 1,5 m przed obrońcą w kierunku bramki albo bliżej luźnej piłki.
  // Kalibracja matematyka (Dec 1, 2026, docs/kalibracja-m2.md, tools/pojedynki-m2-kalibracja.mjs, 2 x 2000 pojedynków
  // na parę): uJockPace 0,4 -> 0,1 (szybki skrzydłowy na wolnego ŚO: dystans 88 % decyzji, cel 70-85 %, teraz ok. 84 %; 0,05
  // dawało za małą różnicę dystansu wolnego i szybkiego obrońcy, test M2), uSlide -0,2 -> 0,03 (wślizg 2-5 % prób w
  // większości par, cel 8-15 %, teraz 7-25 % zależnie od pary; slideGap 1,5 i slideR 2,6 bez zmian: przy większym
  // slideGap wślizgi skakały z ok. 13 % przy SZY 10 obu do ok. 3 % przy SZY 11, docs/kalibracja-m2.md). [SZAC]
  uJock: 0.1, uJockPace: 0.1, paceCap: 2, uJockGoal: 0.2, uJockFwd: 0.1, uEngLoose: 0.3, uEngBack: 0.4,
  uBehindCare: 0.3, slideGap: 1.5,
  // Agresja w decyzji obrońcy: +0,3 x (AGR - 10) / 10 do użyteczności doskoku i wślizgu (docs/kalibracja-m2.md,
  // otwarta sprawa 4; start 0,15, dobrane narzędziem kalibracji spośród 0,15, 0,3, 0,5, 0,8: wyższe dają agresywnemu
  // za dużo minięć, bo częściej wchodzi i bywa minięty). [SZAC]
  // Szybszy obrońca chętniej doskakuje (+0,2 na m/s przewagi swojego sprintu, zdąży wrócić); zmęczony rzadziej
  // wchodzi wślizgiem (-0,3 x zmęczenie chwilowe). Zmiana logiki programisty Dec 2, 2026. [SZAC]
  uEngRecover: 0.2, uSlideFat: 0.3,
  uAgr: 0.3, uEng: 0, uEngP: 1, uEngRisk: 0.3, paceRisk: 1, uMargin: 0.3,
  uTackle: 0, missCost: 0.6, foulCost: 0.5, uSlide: 0.03, slideCost: 1.0,
  // Ruch obrońcy: doskok sprintem dalej niż 4 m od piłki, bliżej biegiem; cel 0,7 m przed przewidywanym miejscem
  // piłki (do 0,8 s naprzód). Trzymanie dystansu: 3 m przed piłką (+0,8 m na m/s przewagi szybkości rywala),
  // z wyprzedzeniem 0,3 s; dalej niż 3 + 4 m podchodzi truchtem po 1 m, bliżej czeka ustawiony, a gdy rywal wejdzie
  // w 3 m, cofa się; ciało półbokiem (60 st. od kierunku na piłkę, punkt patrzenia 5 m). [SZAC]
  engSprintR: 4, lookMax: 0.8, leadK: 1, engStop: 0.7, hold0: 3, holdPace: 0.8, jockStep: 1, jockNear: 4, jockLook: 0.3,
  jockTurn: 60, faceLen: 5,
  // Minięcie: napastnik z piłką 2 m przed obrońcą w kierunku bramki. Cele ruchu co najmniej 1 m od linii boiska. [SZAC]
  beatGap: 2, edge: 1,
  // Ciała zawodników: cel ruchu omija rywala stojącego na drodze (bliżej niż 0,8 m od prostej do celu, w zasięgu 3 m). [SZAC]
  bodyR: 0.8, bodyLook: 3,
};

// ---- Krok M3: 2 na 2, podanie, lot górą, przechwyt, gra bez piłki (docs/plan-krok-m3.md; src/engine/actions/ball.js
// (lot górą), pass.js, offball.js, play2v2.js). Dopisane za zgodą właściciela (Dec 2, 2026, zgoda na plan M3).
// Wszystkie liczby [SZAC], do kalibracji (znawca futbolu, matematyk). Atrybuty w skali 1-20, wartość odniesienia 10.
ACT.pass = {
  // Lot górą (ball.js): grawitacja 9,81 m/s2, opór powietrza w poziomie 0,1 1/s (liniowy, uproszczenie), odbicie:
  // zostaje 50 % prędkości pionowej i 70 % poziomej, poniżej 1,5 m/s w pionie piłka toczy się; najwyżej 4 odbicia;
  // kąt wykopu 5-60 st., prędkość pionowa do 25 m/s. [SZAC]
  air: { g: 9.81, drag: 0.1, rest: 0.5, keep: 0.7, vzRoll: 1.5, maxBounce: 4, angMin: 5 * Math.PI / 180,
    angMax: 60 * Math.PI / 180, vzMax: 25 },
  // Wagi z tabeli rozdz. 3.3: podanie krótkie POD 0,5 TEC 0,2 DEC 0,15 OPA 0,15 kontra UST 0,6 SZY 0,2 DEC 0,2; długie,
  // prostopadłe i górą POD 0,4 WIZ 0,35 TEC 0,25 kontra UST 0,5 SZY 0,3 SKO 0,2; przyjęcie TEC 0,6 ZWI 0,2 OPA 0,2,
  // naciskający przy przyjęciu PRA 0,3 SZY 0,3 AGR 0,2 ODB 0,2. Przechwyt (opanowanie piłki przez obrońcę): UST 0,5
  // DEC 0,2 PRA 0,1 z tabeli 3.3 bez SZY (szybkość działa już w czasie dotarcia z M1). Ocena podania i błąd oceny:
  // WIZ 0,5 DEC 0,5. Podanie dłuższe niż 25 m liczy się jako długie. [SZAC]
  wShort: ['POD', 0.5, 'TEC', 0.2, 'DEC', 0.15, 'OPA', 0.15], wShortD: ['UST', 0.6, 'SZY', 0.2, 'DEC', 0.2],
  wLong: ['POD', 0.4, 'WIZ', 0.35, 'TEC', 0.25], wLongD: ['UST', 0.5, 'SZY', 0.3, 'SKO', 0.2],
  wRecv: ['TEC', 0.6, 'ZWI', 0.2, 'OPA', 0.2], wRecvD: ['PRA', 0.3, 'SZY', 0.3, 'AGR', 0.2, 'ODB', 0.2],
  wInt: ['UST', 0.5, 'DEC', 0.2, 'PRA', 0.1], wVision: ['WIZ', 0.5, 'DEC', 0.5], longLen: 25,
  // Siła podania po ziemi: piłka dochodzi do celu z prędkością 9 + 0,1 m/s na metr (do 13 m/s; 15 m ok. 10,5 m/s,
  // start ok. 12,6 m/s, lot ok. 1,3 s), start 6-26 m/s. Kalibracja programisty (Dec 2, 2026, serie 2 na 2): przy
  // 5 + 0,1 podania były za wolne (15 m w 2 s) i obrońcy przecinali je zbyt łatwo.
  // Górą: kąt 20 st. + 0,4 st. na metr (do 40 st.), pierwsze odbicie w celu. [SZAC]
  arrive0: 9, arriveLen: 0.1, arriveMax: 13, vMin: 6, vMax: 26, loftDeg0: 20, loftDegLen: 0.4, loftDegMax: 40,
  // Rozrzut kierunku (odchylenie standardowe): 2 st. x (1 + 0,03 na metr + 0,2 na metr ponad 25 m) x umiejętność
  // (5 % na punkt, mnożnik 0,4-1,8) x (1 + 0,3 x presja) x (1 + 0,6 x zmęczenie chwilowe), górą x 2,4; siła: 8 % x te
  // same mnożniki; losowanie przycięte do +-2,5 odchylenia. Kalibracja programisty (Dec 2, 2026, tools/gra-m3.mjs):
  // składnik ponad 25 m i mnożnik górą dobrane do celności długich ok. 50-65 % przy krótkich 80-88 %. [SZAC]
  dir0: 2, dirLen: 0.03, dirLong: 0.5, dirSkill: 0.05, skillMin: 0.4, skillMax: 1.8, dirPress: 0.3, dirFat: 0.6,
  // Kalibracja matematyka (Dec 2, 2026, docs/kalibracja-m3.md, tools/gra-m3-kalibracja.mjs, 2 x 3000 akcji
  // na zestaw): dirLong 0,2 -> 0,5; długie podania po ziemi były celne w ok. 71 %, a całe długie
  // ok. 66 % (cel 48-57 %); większy rozrzut ponad 25 m daje też więcej autów (cel 4-7 % akcji). [SZAC]
  loftErr: 2.4,
  speedErr: 0.08, errCap: 2.5,
  // Odczyt toru przez rywala: czas reakcji z M1 x (1 - 0,04 na punkt umiejętności przechwytu, granice 0,4-1,6), maskowanie
  // podającego +0,02 s na punkt, błąd oceny jednostajny +-0,25 s x (1,4 - 0,04 x S). [SZAC]
  read0: 1, readS: 0.04, readMin: 0.4, readMax: 1.6, disguise: 0.02, readErr: 0.25,
  // Zasięgi: odbiorca 0,9 m, przechwyt (wyciągnięta noga) 1,0 m; piłka do przyjęcia do 1,9 m wysokości (klatka
  // piersiowa), obrońca sięga głową do 2,5 m; stopa do 0,5 m. Ostatni dotykający bez kontaktu przez 0,3 s po kopnięciu
  // i 0,25 s po odbiciu. [SZAC]
  recvR: 0.9, intR: 1.0, ctrlZ: 1.9, headZ: 2.5, zFoot: 0.5, kickExcl: 0.3, touchExcl: 0.25,
  // Obrońca przed odczytaniem toru sięga piłki tylko odruchowo, do 0,45 m (piłka przechodzi tuż obok nogi). [SZAC]
  // Decyzja architekta (Dec 2, 2026, docs/przeglad-qa-m3.md): obejście tymczasowe, zostaje z tym opisem; przyczyna
  // (zawyżony czas dotarcia do koła 0,3 m w M1 na bardzo krótkim dystansie) do poprawy w kroku B, wtedy usunąć.
  reflexR: 0.45,
  // Przyjęcie: p = sig(3,4 + 0,15 x (S - 10) - trudność); trudność: 0,15 na m/s ponad 12 m/s, 0,6 na metr wysokości
  // ponad stopę, +1,4 piłka w locie, 0,5 x presja, 0,8 zza pleców, 0,8 x wyciągnięcie nogi. Przechwyt: b 1,0. [SZAC]
  bRecv: 3.4, cRecv: 0.15, vComf: 12, kSpeed: 0.15, kHeight: 0.6, kAir: 1.4, kPress: 0.5, kBack: 0.8, kStretch: 0.8,
  // Kalibracja matematyka (Dec 2, 2026, docs/kalibracja-m3.md, tools/gra-m3-kalibracja.mjs, 2 x 3000 akcji
  // na zestaw): kAir 1,0 -> 1,4 (piłka górą trudniejsza do przyjęcia: złe przyjęcia
  // podań górą ok. 20 %, znawca 12-18 %; przy 2,2 było ok. 31 %), bInt 1,2 -> 1,0 (rzadziej czysty przechwyt, częściej
  // trącenie: przy częstszych podaniach przechwyty w celu 9-13 % akcji). [SZAC]
  bInt: 1.0,
  // Zabezpieczenia rachunku (nie kalibracja): prędkość piłki w trudności przyjęcia przycięta do 52 m/s, wysokość
  // do 5 m. [SZAC]
  vCap: 52, zCap: 5,
  // Niecelne podanie trudniej przyjąć: +0,8 x (|błąd kierunku| / 8 st. + |błąd siły| / 20 %), do 0,8. [SZAC]
  kOff: 0.8, offDeg: 8, offV: 0.2,
  // Ocena podania (decyzja): punkty co 12,5 % drogi (gęściej niż 25 % z rozdz. 2.9: przy 25 % przy szybkiej piłce
  // obrońca między punktami bywał niewidoczny, przechwyty ok. 2 razy częstsze od oceny), ryzyko sig(-zapas / 0,25 s),
  // kontrola miejsca odbioru skala 0,7 s (rozdz. 2.9), błąd oceny 0,3 s x (1,4 - 0,04 x WIZ/DEC), piłka zatrzymana przed celem: ryzyko 0,9; presja w szacunku
  // przyjęcia 1,0 x (1 - kontrola). Zysk miejsca: wartość exp(-odległość od bramki / 15 m) x 3. [SZAC]
  // Punkty sprawdzenia blokady tuż przy podającym: 1,5 i 3 m. [SZAC]
  // Błąd oceny maleje przy samym podającym: mnożnik odległość punktu / 10 m, nie mniej niż 0,2. [SZAC]
  errDist: 10, errNear: 0.2,
  nearQuery: [1.5, 3], query: [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1], riskScale: 0.25, ctrlScale: 0.7,
  estErr: 0.3, stopRisk: 0.9, pressEst: 1,
  // Błąd oceny podania: x (1 + estLong x (długość - estLen0) / 25 m) ponad estLen0 m; mnożnik wzroku 1 - visK x (S_WIZ/DEC - 10)
  // w granicach visMin-visMax (docs/kalibracja-m3.md, zmiany logiki 2 i 3). [SZAC]
  estLong: 1.5, estLen0: 15, visK: 0.08, visMin: 0.2, visMax: 2,
  // Udział wspólnego dla całego toru błędu oceny rywala (reszta niezależna w punktach). Próby programisty (Dec 2, 2026,
  // 2 x 1000 akcji): 0,3-0,8 dawało więcej przechwytów (ok. 17 %) i większą odchyłkę od celów, więc 0. [SZAC]
  errShared: 0,
  valueLen: 15, gainK: 3,
  // Przegląd toru przy szukaniu punktu przechwytu: co 0,1 s, najwyżej 8 s. Podanie na wolne pole: punkt 4-16 m przed
  // biegnącym co 1 m, odbiorca najwyżej 0,2 s po piłce; cele co najmniej 1 m od linii. [SZAC]
  scanDt: 0.1, scanMax: 8, leadMin: 4, leadMax: 16, leadStep: 1, leadSlack: 0.2, edge: 1,
  // Prostopadłe: piłka dochodzi do celu z prędkością 5 + 0,1 m/s na metr (gaśnie przed biegnącym), cel co najmniej
  // 4 m od linii. [SZAC]
  arriveSpace0: 5, spaceEdge: 4,
};

ACT.offball = {
  // Ustawienie startowe: nosiciel piłki w x 45 m truchtem na bramkę, partner 16 m w bok i 3 m dalej, obrońcy 17-20 m
  // przed nimi; rozrzut startu +-2 m wzdłuż i +-1,5 m w poprzek dla każdego. Limit 25 s, górna granica 120 s. [SZAC]
  start: {
    a1: { x: 45, y: 28, face: 0, v: 4 }, a2: { x: 48, y: 44, face: 0, v: 4 },
    d1: { x: 62, y: 30, face: Math.PI, v: 0 }, d2: { x: 66, y: 41, face: Math.PI, v: 0 },
  },
  startJit: [2, 1.5], maxT: 25, maxTCap: 120,
  // Odstęp dotknięć przy prowadzeniu przed pierwszym dotknięciem (nadpisywany przy przyjęciu piłki, ACT.duel). [SZAC]
  carryT0: 0.5,
  // Pozycja strzelecka (koniec akcji, tylko zapis): do 20 m od środka bramki i do 14 m w bok od osi. [SZAC]
  shotDist: 20, shotHalfW: 14,
  // Decyzja nosiciela: prowadzenie 0 + przestrzeń (ACT.duel) + zysk miejsca 5 m dalej - 0,6 x presja; podania: stała
  // rodzaju (do nogi 0, prostopadłe +0,05, górą -0,15) + zysk miejsca x szansa powodzenia - 1,5 x (1 - szansa);
  // partner w 6-40 m, górą od 14 m; partner „biegnie”, gdy szybciej niż 3 m/s; do nogi z wyprzedzeniem ruchu partnera
  // o czas lotu piłki (13 m/s), do 1,2 s. Asekuracja utrudnia zwód o 0,5 x jakość asekuracji. tau pod presją
  // x (1 + 0,5 x presja x (1 - OPA / 20)) (rozdz. 3.2). [SZAC]
  // Kalibracja matematyka (Dec 2, 2026, docs/kalibracja-m3.md, tools/gra-m3-kalibracja.mjs, 2 x 3000 akcji
  // na zestaw): aCarry 0 -> -0,3, aCarryPress 0,6 -> 0,8; nosiciel podawał za rzadko
  // (ok. 0,84 podania na akcję), więc akcje kończyły się pojedynkiem: odbiór 45 % i faul 13 % akcji (cele 32-40 % i
  // 6-9 %), przechwyt 6 % (cel 9-13 %); teraz ok. 2 podania na akcję, odbiór ok. 40 %, przechwyt ok. 13 %, faul ok.
  // 10 % (reszta wymaga zmiany logiki, docs/kalibracja-m3.md). [SZAC]
  aCarry: -0.3, carryLook: 5, aCarryPress: 0.8, uPass: { feet: 0, space: 0.05, loft: -0.15 }, lossK: 1.5,
  passMin: 6, passMax: 40, loftMin: 14, runV: 3, feetLead: 1.2, laneV: 13, dCover: 0.5, tauPress: 0.5,
  // tau wyboru nosiciela: 1 - tauVis x (WIZ/DEC - 10), nie mniej niż tauMin (docs/kalibracja-m3.md, zmiana logiki 3). [SZAC]
  tauVis: 0.08,
  // Po przyjęciu pierwsza decyzja po 0,3 s (z rozrzutem); odbiorca reaguje na podanie po 0,1 s. [SZAC]
  recvSettle: 0.3, recvRead: 0.1,
  // Odbiorca biegnie do punktu toru, do którego zdąży z zapasem 0,2 s, celując 0,4 m od linii piłki. [SZAC]
  recvMargin: 0.2, recvAim: 0.4,
  // Piłka przechodząca do 0,7 m od odbiorcy: odbiorca czeka w miejscu (krok w bok; bieg „na sucho” z M1 zakłada obrót
  // ciała i na bardzo krótkim dystansie zawyża czas). [SZAC] Decyzja architekta (Dec 2, 2026, docs/przeglad-qa-m3.md):
  // obejście tymczasowe; przyczyna w M1 do poprawy w kroku B, wtedy usunąć.
  recvStay: 0.7,
  // Kontrola boiska (rozdz. 2.9): skala 0,7 s; bezpieczeństwo linii: punkty co 25 %, piłka średnio 13 m/s, skala 0,35 s.
  // [SZAC]
  ctrlScale: 0.7, laneQuery: [0.25, 0.5, 0.75, 1], laneScale: 0.35,
  // Szukanie wolnego miejsca: okręgi 5 i 10 m, 8 kierunków, przy biegu do przodu kierunki do 60 st. od osi boiska;
  // ocena: kontrola x 1 + linia x 1 + zysk miejsca x 3 - 0,3 na 10 m poza 8-25 m od piłki + 0,6 x wysunięcie przed
  // piłkę (do 15 m, z tyłu ujemne) - 0,2 na 10 m drogi; błąd oceny 0,3 x (1,4 - 0,04 x RUC). Rytm decyzji 0,6 s
  // x (1 - 0,03 na punkt RUC, mnożnik 0,6-1,4). [SZAC]
  spaceRing: [5, 10], spaceDirs: 8, fwdCos: 0.5, wCtrl: 1, wLane: 1, wGain: 3, wDist: 0.3, wMove: 0.2,
  prefMin: 8, prefMax: 25, noise0: 0.3, wFwd: 0.6, fwdLen: 15, edge: 2, offInt: 0.6, offRuc: 0.03, offMin: 0.6, offMax: 1.4,
  // Podaj i biegnij: sig(-0,6 + 0,15 x (RUC - 10) + 0,05 x (WYT - 10)) (RUC 10 ok. 35 %), bieg 2,5 s. [SZAC]
  pm0: -0.6, pmRuc: 0.15, pmWyt: 0.05, pmT: 2.5,
  // Ruch bez piłki: sprint dalej niż 6 m od celu, bieg dalej niż 2 m, inaczej trucht; ciało do piłki bliżej niż 6 m. [SZAC]
  offSprint: 6, supportSprint: 6, supportRun: 2, faceBallR: 6,
  // Obrońcy: zmiana naciskającego, gdy drugi dobiegnie szybciej o 0,3 s; krycie człowieka 1,5 m (+0,8 m na m/s przewagi szybkości
  // rywala) przed rywalem od strony bramki, 10 % odległości w stronę piłki (do 2 m; przy 15 % i 3 m kryjący stawał w
  // linii podania i celność krótkich przy kryciu człowieka spadała do 73 %); asekuracja strefą 7 m za piłką na linii do bramki, 50 % ciągnięcia
  // do drugiego atakującego (rozdz. 2.3); jakość asekuracji: głębokość 3-12 m i dotarcie
  // za plecy naciskającego najwyżej w 2,5 s (szacunek z M1), „dobra” od 0,5.
  // Naciskający przy dobrej asekuracji: doskok +0,4 x jakość, zagrożenie po minięciu x (1 - 0,4 x jakość). [SZAC]
  // Kryjący widzi rywala z opóźnieniem: czas reakcji x (1 + 0,06 x (RUC rywala - 10) - 0,04 x (UST - 10)), mnożnik
  // 0,4-2,5; pamięć 20 klatek (4 s). [SZAC]
  markLagRuc: 0.06, markLagUst: 0.04, markLagMin: 0.4, markLagMax: 2.5, histN: 20,
  // Asekuracja strefą zamyka linię podania: przesunięcie o 0,5 w stronę odcinka piłka-drugi atakujący (do 0,7 jego
  // długości). Wybieg za plecy najbliższego obrońcy: punkt 4 m za nim i 4 m w bok. [SZAC]
  coverLane: 0.5, laneMaxU: 0.7, behindDepth: 4, behindLat: 4,
  // Rywal za plecami obrońcy (poza polem widzenia) widziany z opóźnieniem x (1 + 1,0 x stopień „za plecami”); atakujący
  // dostrzega tę przewagę przy RUC od 6 (nic) do 16 (pełna). [SZAC]
  blindLag: 1.0, blindRuc0: 6, blindSpan: 10,
  switchT: 0.3, markDist: 1.5, markPace: 0.8, markBall: 0.1, markBallMax: 2, coverDepth: 7, zonePull: 0.5,
  coverMin: 3, coverMax: 12, coverTime: 2.5, coverOk: 0.5, uCoverEng: 0.4, coverDanger: 0.4,
  // Przy asekuracji składniki szybkości rywala z M2 (dystans, odstęp, ryzyko doskoku) x (1 - 0,7 x jakość). [SZAC]
  // Decyzja architekta (Dec 2, 2026, docs/przeglad-qa-m3.md): zostaje, to mechanizm piłkarski (asekurujący zabiera
  // napastnikowi miejsce na wyprzedzenie), nie korekta wyniku; działa tylko przy realnej asekuracji (jakość z czasu dotarcia).
  coverPace: 0.7,
  // Przy podaniu w locie: obrońca rusza na przechwyt, gdy zdąży nie później niż 0,3 s po odbiorcy; naciskający staje
  // 1,5 m przed miejscem przyjęcia od strony bramki. [SZAC]
  intSlack: 0.3, pressStop: 1.5,
  // Odbicia: złe przyjęcie +-60 st., 25-60 % prędkości; trącenie przez obrońcę +-80 st., 30-70 %; najmniej 2 m/s;
  // wybicie głową +-40 st. od bramki, 8-14 m/s, 30 st. w górę. [SZAC]
  badDeg: 60, badV: [0.25, 0.6], defDeg: 80, defV: [0.3, 0.7], deflMin: 2, headDeg: 40, headV: [8, 14], headUp: 30,
  // Wolne miejsce (statystyka testów): najbliższy obrońca co najmniej 5 m, bezpieczeństwo linii od piłki co najmniej 0,7.
  // [SZAC]
  freeDist: 5, freeLane: 0.7,
  // Jeden-dwa: udane podanie zwrotne do podającego przyjęte w ciągu 3 s od jego podania, liczone na podanie
  // (przegląd znawcy M3, docs/przeglad-znawca-m3.md). [SZAC]
  oneTwoT: 3,
};

// ---- Krok M4: bramka, strzał i bramkarz (docs/plan-krok-m4.md; src/engine/actions/goal.js, shots.js, keeper.js).
// Dopisane za zgodą właściciela (Dec 2, 2026, zgoda na plan M4). Wszystkie liczby [SZAC], do kalibracji (znawca futbolu
// i trener bramkarzy, matematyk). Atrybuty w skali 1-20, wartość odniesienia 10; "na punkt" = na punkt ponad lub poniżej 10.
ACT.goal = {
  // Bramka: poprzeczka 2,44 m (dolna krawędź); słupek i poprzeczka jako walce o promieniu 0,06 m, piłka 0,11 m; odbicie
  // od obramowania: zostaje 50 % prędkości wzdłuż normalnej; punkt odbicia 0,05 m przed linią. Siatka 1,8 m za linią,
  // piłka obok bramki pokazywana do 3 m za linią (tylko podgląd). Zabezpieczenia rachunku: eps, wysokość do 0,02 m = ziemia.
  height: 2.44, postR: 0.06, ballR: 0.11, postRest: 0.5, barRest: 0.5, backOff: 0.05, netDepth: 1.8, outShow: 3,
  eps: 1e-9, zEps: 0.02,
  // Strzał (shots.js): prędkość 5-34 m/s, cel do 6 m wysokości, kąt wzniesienia do 40 st. (40 kroków połowienia);
  // poniżej 0,15 m na linii strzał w powietrzu przycięty do 0,15 m. Umiejętność: bliski WYK 0,5 TEC 0,3 OPA 0,2,
  // z daleka (od 18 m, przejście w pasie 6 m) DYS 0,5 TEC 0,3 WYK 0,2. Rozrzut: kąt 2,5 st. x (1 + odległość / 20 m),
  // wysokość 0,35 m x to samo, siła 6 %; mnożnik umiejętności 1 - 0,05 na punkt (0,4-1,6), presja +30 % na jednostkę,
  // każdy m/s ponad 22 m/s +3 %; losowania przycięte do 2,5 odchylenia.
  shot: {
    vMin: 5, vMax: 34, zMax: 6, thMax: 40, solveIter: 40, zLow: 0.15,
    wNear: ['WYK', 0.5, 'TEC', 0.3, 'OPA', 0.2], wFar: ['DYS', 0.5, 'TEC', 0.3, 'WYK', 0.2], longFrom: 18, blendM: 6,
    sdDeg: 2.5, sdDist: 20, sdZ: 0.35, sdV: 0.06, sdSkill: 0.05, sdMin: 0.4, sdMax: 1.6, sdPress: 0.3, sdPow: 0.03,
    vRef: 22, errCap: 2.5,
    // Punkt strzału bez współrzędnych (nie-liczba): 16 m przed bramką na jej osi (zabezpieczenie wejścia).
    defDist: 16,
    // Kierunek lotu po rozrzucie uznany za przecinający linię bramkową, gdy rzut na oś boiska ponad 1e-6 m (rachunek).
    dirEps: 1e-6,
    // Strefy celowania w bramce: [przesunięcie od środka w poprzek (ułamek połowy szerokości, ujemne = słupek y0),
    // wysokość m]: róg dolny 0,85 i 0,25 m, róg górny 0,85 i 2,05 m, bok 0,7 i 1,1 m, środek 0,4 m i 1,9 m, po ziemi 0,75. [SZAC]
    zones: {
      'rog-dol-L': [-0.85, 0.25], 'rog-dol-P': [0.85, 0.25], 'rog-gora-L': [-0.85, 2.05], 'rog-gora-P': [0.85, 2.05],
      'bok-L': [-0.7, 1.1], 'bok-P': [0.7, 1.1], 'srodek-nisko': [0, 0.4], 'srodek-wysoko': [0, 1.9],
      'po-ziemi-L': [-0.75, 0], 'po-ziemi-P': [0.75, 0],
    },
    // Mieszanka meczowa do serii: odległość 6-11 m (25 %), 11-18 m (40 %), 18-30 m (35 %); przesunięcie w bok do 0,6 x
    // odległość (najwyżej 14 m); 55 % w róg (0,6-0,95 połowy szerokości od środka; 30 % z nich wysoko 1,6-2,3 m, reszta
    // 0,1-0,5 m), inaczej do połowy szerokości od środka na 0,2-1,8 m; siła bliżej niż 18 m 17-28 m/s, dalej 20-30 m/s.
    mix: {
      dist: [[6, 11], [11, 18], [18, 30]], distW: [0.25, 0.4, 0.35], latMax: 14, latK: 0.6, aimCorner: 0.55,
      aimHigh: 0.3, cornerIn: [0.6, 0.95], zHigh: [1.6, 2.3], zLow: [0.1, 0.5], midIn: 0.5, zMid: [0.2, 1.8],
      vFar: 18, vNear: [17, 28], vLong: [20, 30],
    },
  },
};

ACT.keeper = {
  // Kalibracja matematyka (Dec 3, 2026, docs/kalibracja-m4.md, tools/bramkarz-m4-kalibracja.mjs, 2 x 2000 prób na
  // komórkę): rozstęp profili świetny (16) - słaby (6) 29,4 p.p. przy celu znawcy 8-10, więc słabszy wpływ atrybutów
  // na reakcję i zasięg (reactRef 0,01 -> 0,003, diveZwi 0,05 -> 0,01, diveSko 0,01 -> 0,002, tauZwi 0,005 -> 0,001,
  // dive0 1,9 -> 1,85), chwytanie (c0 1,2 -> 0,8, cChw 0,12 -> 0,08, f0 0 -> 0,3, pcChw 0,15 -> 0,13), ustawianie
  // (posErrUst 0,05 -> 0,03), błąd (errB -5,8 -> -6), scena sam na sam (ooShootAt 11 -> 12,5, potem 10 przy nowym
  // warunku strzału zależnym od bramkarza, ooShootGap 9, programista Dec 3, 2026; ooAim 0,7 -> 0,63)
  // i wyjście (ooFrac0 0,3 -> 0,36: przy strzale z dalszej odległości bramkarz ma być dalej od linii, test M4).
  // Odchyłka od celów 166,8 -> 16,1; rozstęp 14,4 p.p. Szczegóły i warunki testów w dokumencie. [SZAC]
  // Reakcja na strzał: 0,26 s przy REF 10, 0,003 s mniej na punkt REF, granice 0,15-0,42 s. [SZAC]
  react0: 0.26, reactRef: 0.003, reactMin: 0.15, reactMax: 0.42,
  // Rzut: zasięg ponad ciało 1,85 m przy ZWI 10 (+0,01 m na punkt ZWI, +0,002 m na punkt SKO; 1,3-2,5 m), narasta
  // 1 - exp(-t / tau), tau 0,33 s (-0,001 s na punkt ZWI, -0,004 s na punkt REF; 0,2-0,4 s). Zasięg ciała i rąk bez
  // rzutu 1,0 m (postawa wyjściowa z rozłożonymi rękami, także blok z bliska; wcześniej 0,6 m plus osobny blok 0,7 m
  // tylko bliżej niż 9 m od strzelca, co dawało więcej obron z 6 m niż z 10 m). Początek reakcji płynny: czas od końca
  // reakcji wygładzony softplus o szerokości 0,1 s (od -1 s), najwyżej 10 s. Przy długim czasie przestawienie się
  // krokiem 2 m/s po 0,45 s (przejście płynne w ok. 0,1 s). [SZAC]
  dive0: 1.85, diveZwi: 0.01, diveSko: 0.002, diveMin: 1.3, diveMaxM: 2.5,
  tau0: 0.33, tauZwi: 0.001, tauRef: 0.004, tauMin: 0.2, tauMax: 0.4, rBody: 1.0, shuffleV: 2.0, shuffleFrom: 0.45,
  shuffleW: 0.1, onsetW: 0.1, onsetCut: 1, tauCap: 10,
  // Wysokość: środek zasięgu 1,0 m; odległość w górę x 1,1 (-0,02 na punkt SKO; 0,8-1,4), w dół x 0,5 (rzut przy ziemi); ręce sięgają
  // 2,75 m (+0,03 m na punkt SKO; 2,4-3,1 m), wyżej piłka poza zasięgiem. [SZAC]
  zc: 1.0, loK: 0.5, hiK0: 1.1, hiSko: 0.02, hiMin: 0.8, hiMax: 1.4, zTop0: 2.75, zTopSko: 0.03, zTopMin: 2.4, zTopMax: 3.1,
  // Ustawienie: waga dwusiecznej (reszta: prosta do środka bramki) 0,85 przy UST 10, +0,03 na punkt (0,4-1). Głębokość
  // z kompromisu: kąt zakryty zasięgiem 2 m z miejsca, ryzyko lobu i minięcia 0,14 x dep^2 / L (L: odległość od piłki), mnożnik 1 - 0,03 na punkt WYJ
  // i 0,01 na punkt UST (0,5-1,5); głębokość 0,5 m do 6 m (+0,3 m na punkt WYJ; 4-9 m) i najwyżej 0,2 x odległość piłki
  // (przy 0,3 bramkarz przy strzale z 6 m stał względnie bliżej piłki niż przy 10 m i bronił częściej);
  // siatka 16 punktów, potem 20 kroków złotego podziału. Piłka bliżej linii niż 1 m: bramkarz 0,5 m przed linią przy bliższym słupku (0,3 m
  // od słupka do środka). Nie bliżej piłki niż 1,5 m. [SZAC]
  q0: 0.85, qUst: 0.03, qMin: 0.4, covR: 2.0, lobK: 0.14, lobWyj: 0.03, lobUst: 0.01, lobMin: 0.5, lobMax: 1.5,
  depMax0: 6, depMaxWyj: 0.3, depMaxMin: 4, depMaxMax: 9, depFrac: 0.2, gridN: 16, goldenN: 20, lineMin: 0.5, nearLine: 1.0,
  postIn: 0.3, ballGap: 1.5,
  // Błąd oceny ustawienia (losowany raz na scenę, rozkład trójkątny): odchylenie 0,5 m w poprzek prostej od piłki przy
  // UST 10, mnożnik 1 - 0,03 na punkt UST (0,2-2), najwyżej 1,5 m. [SZAC]
  posErr0: 0.5, posErrUst: 0.03, posErrMin: 0.2, posErrMax: 2, posErrCap: 1.5,
  // Odczyt położenia piłki przy ustawianiu się z opóźnieniem 0,3 s przy UST 10, 0,03 s mniej na punkt UST (0,05-0,6 s):
  // przy ruchu piłki (sam na sam, wolna piłka, dośrodkowanie) słabo ustawiający się bramkarz dochodzi na pozycję później. [SZAC]
  lag0: 0.3, lagUst: 0.03, lagMin: 0.05, lagMax: 0.6,
  // Bramkarz w biegu w chwili strzału najpierw się ustawia: 0,03 s straty na każdy m/s prędkości (oprócz kary za ruch
  // w złą stronę). Bez tego spóźniony bramkarz, który jeszcze biegł do piłki, bronił częściej niż ustawiony. [SZAC]
  unsetK: 0.03,
  // Asekuracja za obroną (rozdz. 2.3: 3-12 m od linii): 0,2 m głębokości na metr odległości piłki ponad 30 m, do 9 m;
  // mnożnik 1 + 0,05 na punkt WYJ (0,5-1,5). [SZAC]
  sweepK: 0.2, sweepFrom: 30, sweepCap: 9, sweepWyj: 0.05, sweepMin: 0.5, sweepMax: 1.5,
  // Sam na sam: piłka do 25 m od bramki, nikt w pasie 2 m od prostej piłka-bramka; bramkarz staje 5 m przed piłką
  // (-0,1 m na punkt JNJ; 3-7 m), wychodzi stopniowo o 0,36 m na metr zbliżenia piłki od 25 m (+0,006 na punkt JNJ;
  // 0,15-0,5), najwyżej 11 m od linii (+0,2 m na punkt JNJ; 7-16 m), biegnie sprintem; zwykłe ustawianie: trucht do 3 m,
  // dalej bieg pośredni. WYJ (decyzja architekta Dec 3, 2026) nie wysuwa dalej (ooWyj, setWyj, ooFracWyj 0: wysunięcie
  // obniżało obrony), tylko zmniejsza błąd oceny głębokości: ułamek wyjścia +- błąd losowany raz na scenę, odchylenie
  // 0,12 x (1 - 0,05 x (WYJ - 10)) (mnożnik 0,1-2), najwyżej +-0,4. Optimum głębokości wynika ze sceny (lob nad
  // wysuniętym, bliższy strzał przy cofniętym) i leży przy ok. 0,36. [SZAC]
  ooDist: 25, ooLane: 2.0, set0: 5, setJnj: 0.1, setWyj: 0, setMin: 3, setMax: 7,
  ooMax0: 11, ooWyj: 0.2, ooJnj: 0.2, ooMin: 7, ooMaxM: 16, runFrom: 3,
  ooFrac0: 0.36, ooFracWyj: 0, ooFracJnj: 0.006, ooFracMin: 0.15, ooFracMax: 0.5,
  ooErr0: 0.12, ooErrWyj: 0.05, ooErrMin: 0.1, ooErrMax: 2, ooErrCap: 0.4,
  // Wyjście w sam na sam zależne od czasu (plan docs/plan-bramkarz-wyjscie.md, Dec 8, 2026; keeper.js ooExitDepth):
  // bramkarz wychodzi do najdalszego punktu na prostej od piłki, do którego dobiegnie sprintem (timeToReachFrom, M1)
  // przed napastnikiem (napastnik do miejsca setDist m przed punktem) z zapasem 0,4 s (zatrzymanie i ustawienie przed
  // strzałem), 0,015 s mniej na punkt WYJ (odwaga; 0,1-0,8 s); WYJ wydłuża też zasięg wyjścia (ooWyj 0,2 m na punkt,
  // poprzednio 0). Błąd oceny ooErr (wyżej) jest teraz błędem zapasu w sekundach (odchylenie 0,12 s przy WYJ 10, do
  // +-0,4 s). Prędkość napastnika bramkarz odczytuje z opóźnionego obrazu piłki z błędem względnym losowanym raz na
  // scenę: odchylenie 0,1 x (1 - 0,05 x (UST - 10)) (mnożnik 0,1-2), najwyżej +-0,3; nie mniej niż 4 m/s. Szukanie:
  // siatka 12 punktów od najdalszego, potem 8 kroków bisekcji. ooFrac zostaje tylko ograniczeniem dolnym. [SZAC]
  ooMarg0: 0.4, ooMargWyj: 0.015, ooMargMin: 0.1, ooMargMax: 0.8,
  ooRead0: 0.1, ooReadUst: 0.05, ooReadMin: 0.1, ooReadMax: 2, ooReadCap: 0.3, ooVMin: 4, ooGridN: 12, ooBisN: 8,
  // Rozpoznanie sam na sam do decyzji wyjścia (Dec 8, 2026, uwaga właściciela: wyjście na 11-15 m): bramkarz rusza, gdy
  // widzi napastnika samego z piłką do 40 m od środka bramki (wyjście za linię obrony), a nie dopiero od ooDist 25 m.
  // Jak daleko wyjdzie, decyduje wyścig czasu (ooExitDepth) i zasięg ooMax; ooDist zostaje granicą sam na sam
  // w pozostałych miejscach (ułamek ooFrac, scena luźnej piłki). [SZAC]
  ooSee: 40,
  // Czytanie strzelca (JNJ): w sam na sam od początku sytuacji, bez progu odległości (decyzja architekta Dec 3, 2026: przy
  // strzale z 12,5 m próg 9 m prawie wyłączał JNJ); przy zwykłym strzale płynnie, gdy strzelec bliżej niż 9 m (pełne
  // od 5 m). Reakcja krótsza o 0,003 s na punkt JNJ (nie mniej niż 0,1 s), blok szerszy o 0,01 m na punkt JNJ
  // (węższy przy słabym JNJ, nie mniej niż -rBody / 2; przy JNJ 10 bez zmian). JNJ 18 kontra 4 w sam na sam ok.
  // +12 p.p. obron (cel architekta 8-12). [SZAC]
  closeD: 9, closeSpan: 4, reactFloor: 0.1, jnjReact: 0.003, spread0: 0, spreadJnj: 0.01,
  // Zasłona: zawodnik do 0,8 m od linii wzroku bramkarz-piłka (wygaszanie 1,5 m przy strzelcu i bramkarzu); opóźnienie
  // reakcji = 0,5 x całka stopnia zasłony po czasie lotu do zasłony (16 kroków). Pierwsza wersja (0,8 x cały czas lotu do
  // zasłony) dawała 25 % obron przy zasłonie 9 m przed bramką; teraz ok. 52 % (bez zasłony ok. 75 %). [SZAC]
  screenR: 0.8, screenEdge: 1.5, seeK: 0.5, screenN: 16,
  // Przegląd toru: 60 punktów do linii (najwyżej 3 s); piłka mijająca bramkę o ponad 0,4 m puszczona. Liczby losowane
  // na strzał: 10 (stała liczba). [SZAC]
  scanN: 60, scanMax: 3, leaveM: 0.4, draws: 10,
  // Sięgnięcie: sig(zapas / 0,15 m). Pewny kontakt (inaczej muśnięcie): sig(2,0 + 2,5 x zapas - 0,06 x (v - 20 m/s)
  // + 0,05 x (REF - 10) - mokro); zapas przycięty do +-1,5 m. [SZAC]
  mSoft: 0.15, mCap: 1.5, s0: 2.0, sM: 2.5, sV: 0.06, sRef: 0.05, vRef: 20,
  // Złapanie: sig(0,8 + 0,08 x (CHW - 10) + 0,03 x (OPA - 10) + 1,0 x zapas - 0,12 x (v - 20) - 1,5 x wyciągnięcie
  // - 0,5 x |z - 1 m| - mokro). Pogoda [kara pewnego kontaktu, kara chwytania]: deszcz [0,2, 0,5], śnieg [0,15, 0,35]. [SZAC]
  c0: 0.8, cChw: 0.08, cOpa: 0.03, cM: 1.0, cV: 0.12, cStr: 1.5, cH: 0.5,
  wet: { rain: [0.2, 0.5], snow: [0.15, 0.35] },
  // Odbicie (wagi wykładnicze): przed siebie 0,3 - 0,1 x (CHW - 10) - 1,0 x wyciągnięcie + 0,4 x (v - 20) / 10; do boku
  // 0,3 + 0,5 x wyciągnięcie; na zewnątrz (nad poprzeczkę lub obok słupka) 0 + 1,0 x wyciągnięcie, razy max(wysoko,
  // blisko słupka): wysoko od 1,5 m (pełne od 2,3 m), blisko słupka do 1,5 m od niego. [SZAC]
  f0: 0.3, fChw: 0.1, fStr: 1.0, fV: 0.4, w0: 0.3, wStr: 0.5, o0: 0, oStr: 1.0, highZ0: 1.5, highSpan: 0.8, postNear: 1.5,
  // Kierunki i siły po odbiciu: przed siebie +-35 st., 20-40 % prędkości, 0,5-3 m/s w górę; do boku 55-85 st. od kierunku
  // w pole, 25-45 %, 0,5-2,5 m/s; nad poprzeczkę do 15 st. w bok, 30-50 %, 4-7 m/s w górę; obok słupka 25-50 st. na
  // zewnątrz, 30-50 %, do 2 m/s; muśnięcie: odchylenie 6-22 st. na zewnątrz, 60-85 % prędkości, wysoka piłka do 3 m/s
  // w górę. [SZAC]
  frontDeg: 35, frontV: [0.2, 0.4], frontVz: [0.5, 3], wideDeg: [55, 85], wideV: [0.25, 0.45], wideVz: [0.5, 2.5],
  overDeg: 15, overV: [0.3, 0.5], overVz: [4, 7], aroundDeg: [25, 50], aroundV: [0.3, 0.5], aroundVz: 2,
  tipDeg: [6, 22], tipV: [0.6, 0.85], tipUp: 3, tipUpLo: 0.5,
  // Kontrola odbicia (przegląd znawcy M4: CHW ma wpływać na odsetek obron mechanizmem): prędkość po odbiciu = ctl x
  // zamierzona + (1 - ctl) x 0,5 x prędkość przed kontaktem; ctl = sig(1,0 + 0,13 x (CHW - 10) + 1,0 x zapas - 0,5 x
  // (v - 20) / 10 - mokro) +- 0,15 (losowane). Słabo kontrolowane odbicie leci dalej i może wpaść do bramki: CHW 6
  // kontra 18 ok. 2,7 p.p. obron w mieszance (cel znawcy 2-4 p.p.). [SZAC]
  pc0: 1.0, pcChw: 0.13, pcM: 1.0, pcV: 0.5, pcJit: 0.3, pcKeep: 0.5,
  // Błąd bramkarza (decyzja właściciela Dec 2, 2026): przy pewnym kontakcie piłka wyślizguje się z rąk albo przechodzi
  // pod ręką: sig(-6 - 0,2 x (CHW - 10) - 0,12 x (OPA - 10) + 1,5 x zmęczenie chwilowe + 0,5 x (v - 20) / 10 + pogoda
  // (deszcz 0,6, śnieg 0,4) + 1,2 x kozioł tuż przed bramkarzem (do 0,3 s po odbiciu od murawy) + 0,8 x rotacja (0-1)
  // + 0,5 x stawka (0-1)). Pod ręką przy piłce do 0,5 m (80-95 % prędkości, kierunek prawie bez zmian, do 4 st.), inaczej
  // wypuszczenie (25-55 % prędkości, +-30 st.). Szansa razy zapas zasięgu / 0,3 m (0 na granicy zasięgu, pełna od 0,3 m):
  // błąd dotyczy piłek w zasięgu, nie rozpaczliwych rzutów. [SZAC]
  errB: -6, errChw: 0.2, errOpa: 0.12, errFat: 1.5, errV: 0.5, errWet: { rain: 0.6, snow: 0.4 }, errBounce: 1.2,
  errBounceT: 0.3, errSpin: 0.8, errStake: 0.5, underZ: 0.5, underV: [0.8, 0.95], underDeg: 4, spillV: [0.25, 0.55],
  // Niedobór CHW i OPA poniżej 10 nasycony: errSat x (1 - exp(-niedobór / errSat)), errSat 7 (decyzja architekta Dec 3,
  // 2026: CHW/OPA 4 sucho ok. 1 % zamiast 1,7 %, przeciętny bez zmian). [SZAC]
  spillDeg: 30, errMFull: 0.3, errSat: 7,
  // Wyjście do luźnej piłki: ręce 1,0 m (piłka do 2,6 m), noga rywala 0,5 m (do 1,0 m); szansa sig(-1,0 + 4 x różnica
  // czasów + 0,12 x (WYJ - 10)), różnica przycięta do +-3 s. Zebranie piłki: sig(2,5 + 0,12 x (CHW - 10) - 0,15 x
  // (v - 5 m/s) - 1,0 przy rywalu bliżej niż 1,5 m - mokro). [SZAC]
  claimR: 1.0, claimZ: 2.6, footR: 0.5, footZ: 1.0, diffCap: 3, rushB: -1.0, rushK: 4, rushWyj: 0.12,
  clB: 2.5, clChw: 0.12, clV: 0.15, clVref: 5, clPress: 1.0, pressR: 1.5,
  // Dośrodkowanie: punkt do 11 m od linii w polu karnym, głowa rywala 0,8 m (piłka do 2,6 m), tłok w promieniu 2,5 m;
  // wyjście sig(-0,5 + 3 x różnica czasów + 0,12 x (WYJ - 10) + 0,05 x (DEC - 10)); chybienie sig(-3 - 0,1 x (WYJ - 10)
  // + 0,3 x tłok); złapanie sig(1,5 + 0,12 x (CHW - 10) - 0,5 x tłok - mokro), inaczej piąstkowanie 12-18 m/s, 30 st. [SZAC]
  crossDepth: 11, headR: 0.8, headZ: 2.6, crowdR: 2.5, crB: -0.5, crK: 3, crWyj: 0.12, crDec: 0.05,
  cmB: -3, cmWyj: 0.1, cmCrowd: 0.3, ccB: 1.5, ccChw: 0.12, ccCrowd: 0.5, punchV: [12, 18], punchUp: 30,
  // Scena (runKeeperScene, serie i podgląd): rozrzut startu strzału +-0,3 m, bramkarza +-0,6 m; ustawianie 1 s przed
  // strzałem; sam na sam (zastępczo do decyzji strzału w M5): strzał, gdy bramkarz bliżej piłki niż 5 m (wcześniej 9 m; Dec 8, 2026: znawca M4, bramkarz
  // ustawiony 4-6 m od piłki, przy wcześniejszym wyjściu napastnik strzelał zanim bramkarz się ustawił), najpóźniej
  // z 10 m od linii (obie granice +- 1 m losowane na starcie), nisko (0,3 m) przy słupku (0,63 połowy szerokości od środka) z siłą 20 m/s (strzał plasowany), róg z większą luką obok bramkarza z szansą
  // sig(różnica luk / 0,8 m) (zastępczo do decyzji strzału w M5), zawsze z rozrzutem wykonania, piłka 0,8 m przed napastnikiem; najwyżej
  // 60 kroków; domyślny strzał 24 m/s; rzut rysowany od 0,3 m; po zdarzeniu 1,0 s (1,6 s z dalszym lotem); piłka
  // w rękach 0,6 m nad ziemią; 6 kroków po zebraniu piłki. [SZAC]
  // Lob nad wysuniętym bramkarzem: szansa sig((głębokość bramkarza x lobMul - 4 m) / 0,8 m) x sig((setDist - odstęp
  // bramkarza od piłki) / 0,8 m) (przegląd QA Q1, Dec 8, 2026: sama głębokość dawała lob prawie zawsze), 12 m/s, pod poprzeczkę (2,2 m)
  // w 0,4 połowy szerokości od środka po stronie większej luki. [SZAC]
  // Lob z dalszej odległości (Dec 8, 2026, wcześniejsze wyjście bramkarza): gdy przy 12 m/s piłka nie doleci górą pod
  // poprzeczkę, najmniejsza siła, przy której doleci (12 kroków połowienia do vMax strzału). [SZAC]
  chipDep: 4, chipSoft: 0.8, chipAim: 0.4, chipZ: 2.2, chipV: 12, chipBisN: 12,
  jitShot: 0.3, jitK: 0.6, preT: 1.0, ooShootAt: 10, ooShootGap: 5, ooShootJit: 1, ooAim: 0.63, ooAimZ: 0.3, ooShotV: 20, aimSoft: 0.8, dribbleLead: 0.8, sceneMaxSteps: 60, shotV: 24,
  diveMinShow: 0.3, postT: 1.0, postT2: 1.6, holdZ: 0.6, postSteps: 6,
  // Scena luźnej piłki: domyślnie piłka z (82, 34) toczy się 9 m/s w stronę bramki. [SZAC]
  looseDef: { x: 82, y: 34, vx: 9, vy: 0 },
  // Domyślne ustawienia scen (tylko narzędzia i podgląd): strzał z x 89 na wysokość 0,5 m, napastnik sam na sam z x 70,
  // dośrodkowanie z (88, 6) na 6 m przed bramkę pod 25 st., napastnik w polu karnym (96, 33), obrońca 0,8 m bliżej bramki
  // niż cel dośrodkowania; po zebraniu bramkarz patrzy 5 m w pole, wypuszczona piłka 1,5 m przed nim; piąstkowanie w bok
  // 0,6 (składowa kierunku); piłka w rękach przy dośrodkowaniu 1,2 m. [SZAC]
  scene: {
    shotX: 89, shotZ: 0.5, attX: 70, attackers: [{ x: 96, y: 33 }], crossX: 88, crossY: 6, crossDepth: 6, crossAngle: 25,
    markOff: 0.8, lookAhead: 5, spillBack: 1.5, punchSide: 0.6, crossHoldZ: 1.2,
  },
};

// Prototyp pełnego meczu 2D (etap 1, docs/plan-prototyp-mecz.md; src/engine/match2d/match.js) z regułami zespołu AI
// (docs/zespol-ai-2d.md na wip-mecz-2, rozdz. 10 MUST, taktyka średnia). Tylko narzędzia i testy silnika 2D, gra tego
// nie czyta. Wszystkie liczby [SZAC] z rozdz. 7-8 spec zespołu albo własne programisty (oznaczone „prog.”), kalibracja
// w etapie 4.
ACT.match2d = {
  // Czas: połowa 45 min + stałe 2 min doliczone w każdej połowie (s). Przerwy po zdarzeniach (s, spec 6: 3-8 s).
  halfT: 2700, addT: 120,
  // Rzut karny: przerwa penalty s (ustawienie zawodników poza polem karnym, bramkarz na linii). [SZAC]
  // Rytm meczu (diagnoza B4, piłka w grze 93 %): przerwy jak w Ekstraklasie (aut ok. 13 s, od bramki ok. 22 s, rożny
  // ok. 30 s, wolny ok. 22 s, spalony 18 s, gol z radością ok. 50 s, bramkarz z piłką w rękach ok. 6 s), wcześniej 2-15 s.
  // Średnio ok. 20 s na przerwę, jak w lidze (czas efektywny ok. 55-60 min). [SZAC]
  // Zespół 2D: mecz 2D nie ma kartek, opatrywania kontuzji, zmian ani sprawdzania VAR (w lidze razem ok. 8-10 min przerw):
  // kartki i opatrywanie są po faulach, więc rzut wolny średnio 32 s (było 22), VAR sprawdza każdego gola, więc gol 65 s
  // (było 50); zmiany (ok. 5 okienek po ok. 35 s) przy autach, od bramki i rożnych: aut 15 s, od bramki 25 s, rożny 33 s. [SZAC]
  deadT: { throw: 15, goalKick: 25, corner: 33, free: 32, goal: 65, kickoff: 2, gk: 6, offside: 18, penalty: 10 }, deadMax: 4,
  // B2: po przerwie piłka donoszona na miejsce wznowienia z prędkością deadBallV m/s po deadWait s (bez skoku). [SZAC]
  deadBallV: 9, deadWait: 1,
  // Wykonawca autu z bocznych obrońców i BP tylko w takerR m od piłki (A3: wolniejszy ruch odsłonił bieg 70 m i skok). [SZAC]
  takerR: 20,
  // Decyzje co decideInt s, min. czas z piłką minBall s, maks. prowadzenie carryMax s (spec 4, 7).
  decideInt: 0.4, minBall: 0.8, carryMax: 3.5,
  // Wolny zawodnik (brak rywala w freeR m) trzyma piłkę dłużej o freeExtra s (spec 4: czas z piłką rośnie, prog.).
  freeR: 5, freeExtra: 0.8,
  // Stany drużyny (spec 2.4): PO_STRACIE i PO_ODBIORZE trwają transT s; piłka wolna po freeT s bez właściciela.
  transT: 5, freeT: 1, counterT: 12,
  // Linia obrony L (spec 2.1-2.2, średnia): OBRONA piłka na połowie rywala ball - 30 w 28-42, na naszej ball - 25
  // w 22-35; ATAK ball - 32 w 30-56; zmiana najwyżej lineV m/s.
  lineDef: [30, 28, 42], lineDefOwn: [25, 16, 35], lineAtt: [34, 24, 56], lineV: 3,
  // Linia nie wyżej niż piłka - lineBehind (najniżej lineFloor), cofanie do lineVBack m/s (prog., spec 1.3: bez strzału z pola karnego).
  lineBehind: 4, lineFloor: 6, lineVBack: 6,
  // Wysokość ról nad L bez piłki (spec 1.3-1.9): DP +14, ŚP +20, OP +28, BP +18, SN +32, NAP 50 (najwyżej L + 38).
  // Zespół 2D (tłok OP-NAP w 4-2-3-1): bez piłki OP L + 25 (było 28), czyli 4-4-1-1: OP 9 m za NAP i 11 m przed DP,
  // nie w punkcie napastnika. (Wyższy NAP L + 37 dawał gole 6,1 na mecz: dziura przed blokiem). [SZAC]
  defUp: { 'ŚO': 0, BO: 0, WB: 2, DP: 14, 'ŚP': 20, OP: 25, BP: 18, SN: 32, NAP: 34 }, napMin: 50, defLen: 38, attLen: 50,
  // Przesunięcie boczne k (spec 2.3): [OBRONA, ATAK]; skrzydłowi [strona piłki, strona dalsza].
  kSide: { 'ŚO': [0.35, 0.3], BO: [0.55, 0.4], WB: [0.55, 0.4], DP: [0.5, 0.35], 'ŚP': [0.45, 0.35], OP: [0.4, 0.3], NAP: [0.25, 0.2] },
  // Z piłką OP między liniami: najwyżej opGap m pod linią spalonego (wcześniej przy wysokiej linii stał w punkcie NAP);
  // pomocnicy (DP, ŚP, OP) wychodzą do podania najwyżej do supMidGap m pod linią spalonego. [SZAC]
  // NAP wychodzi do podania najwyżej napBack m do tyłu od swojej kotwicy (trzyma ostatnią linię). [SZAC]
  // NAP z piłką napLine m pod linią spalonego, na ramieniu ostatniego obrońcy (było 1 m). [SZAC]
  opGap: 7, supMidGap: 5, napBack: 3, napLine: 0.5,
  kWing: { def: [0.55, 0.3], att: [0.2, 0] }, ayMin: 4, ayMax: 64, defNarrow: 0.85, wingWide: [8, 60],
  // Rozstaw z piłką: ay = 34 + (ay slotu - 34) x attSpread; boczny obrońca przy piłce na swojej stronie fbWide m od linii.
  attSpread: 1.1, fbWide: 6,
  // A3 (ruch „start-stop”, docs/diagnoza-mecz2d.md): cel trzymany, dopóki punkt odniesienia piłki jest w tej samej strefie
  // zoneW x zoneH m (histereza zoneHys m) i faza drużyny ta sama, chyba że nowy cel odszedł o więcej niż tgtHyst m.
  // Prędkość v = odległość / arriveT s (najwyżej bieg); sprint w biegu za linię i przy powrocie zawodnika stojącego
  // ponad recoverAhead m przed piłką, gdy dojście biegiem trwa ponad recoverT s. Twarzą do piłki bliżej niż spdMid m.
  // Separacja partnerów (spec 1.1 p. 3) na celu wyliczonym: sepMin m, przesunięcie sepPush / 2 m. [SZAC] (prog.)
  // Zespół 2D: sepMin 4 -> 5 (zapas nad progiem tłoku 4 m; dwóch partnerów w 5 m da się minąć jednym podaniem). [SZAC]
  // Kalibracja Dec 11: sepMin 5 -> 6 (tłok crowd4 ok. 7,5 % -> poniżej 7 %; partnerzy w lidze trzymają 10-15 m). [SZAC]
  zoneW: 15, zoneH: 17, zoneHys: 2, tgtHyst: 3, arriveT: 2, recoverAhead: 5, recoverT: 4, spdMid: 4, sepMin: 6, sepPush: 2, sepIter: 2,
  // B1: przydział krycia z pamięcią: obecny rywal tańszy o markKeep m. [SZAC] (prog.)
  markKeep: 2,
  // A2 (docs/fm2005-pozycjonowanie.md rozdz. 3 i 9): punkt odniesienia piłki wygładzony refTau s; fazy z piłką i bez
  // mieszane w phaseT s; błąd pozycji do noise m x (1 - UST / 25), nowy cel co ok. noiseT s, dochodzenie płynne.
  // Wyjście do podania co supInt s (punkty na pierścieniach supR m wokół kotwicy): odległość od piłki supLen m, wagi [wolne miejsce, czysta linia, postęp, odejście
  // od kotwicy, partner w 6 m], premia za obecny punkt supKeep. [SZAC] (prog.)
  // Wyłącznik A2 (wersja robocza): false = zachowanie po B1-B3 bez zmian; true = punkt odniesienia przewidywany i wygładzony,
  // mieszanie faz, błąd pozycji, wyjście do podania, biegi za linię przy każdej decyzji, prostopadłe także tuż po starcie
  // biegu. Włączać w narzędziach (tools/mecz2d-diag.mjs --a2) do czasu kalibracji strzałów (gole ok. 5-6 na mecz przy A2).
  // Zespół 2D: biegi a2runs w nowej wersji: jeden wbiegający naraz, skrzydłowy w swoim pasie, NAP w kanał do runCh m
  // w stronę piłki, bez OP (startRuns). [SZAC]
  a2: true, a2runs: false, a2RunK: 0.35, runCh: 6,
  refTau: 0.6, phaseT: 1.5, noise: 1.5, noiseT: 6, supInt: 2, supR: [0, 3, 6], supLen: [8, 30], supW: [0.4, 0.5, 0.25, 0.25, 0.5], supKeep: 0.1,
  // Zespół 2D (ruch po odbiór podania, docs/fm2005-pozycjonowanie.md rozdz. 3): gdy partner w showR m od nas przejmuje
  // piłkę, wybieramy nowe miejsce do podania po showDelay[0] + los x showDelay[1] s i ruszamy do niego zdecydowanie
  // (bieg, nie dochodzenie) przez showT s, jeśli nowe miejsce jest dalej niż showMin m. Wybór podania: ruch odbiorcy
  // w poprzek albo do piłki liczony jak showK x prędkość (nie tylko ruch do przodu). [SZAC]
  showR: 30, showDelay: [0.1, 0.5], showT: 1.5, showMin: 1.5, showK: 0.6,
  // Pressing (spec 3): linia LP 40, do 75; naciskający z Dt <= pressDt s; drugi do 10 m; wyzwalacze D 6 m (z przodu),
  // 12 m (tyłem), złe przyjęcie 2,5 m; bez pressingu przy mniej niż 3 w 20 m; najwyżej 8 s ciągle; blok trzyma
  // dystans 3,5 m, pojedynek przy 1,5 m; po stracie do 3 w 12 m (bez kontrpressingu w S1), przerwany przy 15 m.
  // A1 (docs/diagnoza-mecz2d.md): needN 3 -> 1 (decyzja architekta), bo przy rozgrywających ŚO rywala jest zwykle 1-2
  // naszych i pressing nie startował nigdy (ping-pong ŚO-ŚO bez nacisku). [SZAC]
  LP: 40, LPmax: 75, pressDt: 2, press2R: 10, trigFront: 6, trigBack: 12, trigBad: 2.5, needN: 1, needR: 20,
  pressMaxT: 8, holdD: 3.5, duelD: 1.5, cpR: 12, cpN: 3, cpBreak: 15, tackleP: 0.25,
  // Zespół 2D: piłka rywala do laneAx m od naszej bramki: jeden wolny zawodnik zasłania linię strzału laneD m przed
  // piłką (na prostej piłka - środek bramki), żeby strzał z 11-20 m częściej trafiał w ciało (blok). [SZAC]
  // Bez zasłaniającego, gdy naciskający jest już w laneFree m od tej prostej. [SZAC]
  laneAx: 30, laneD: 6, laneFree: 1.5,
  // Zespół 2D (piłka poza grą jak w lidze: w Ekstraklasie ok. 40 autów, 17 od bramki, 10 rożnych na mecz; przedtem
  // 15 / 6 / 2, piłka w grze 74 min zamiast ok. 57 i przez to ok. 1060 podań zamiast 800-900):
  // zablokowany strzał wychodzi na rożny z szansą blockOutP, wybicie głową we własnym polu karnym z szansą headOutP;
  // wygrany odbiór przy linii bocznej (posiadacz do pokeOutY m od niej) kończy się autem z szansą pokeOutP;
  // wybicie także przy P >= 1 do clearAx m od własnej bramki, z boku boiska (do clearWide m od linii) na aut. [SZAC]
  // Kalibracja Dec 11 (rożne 5,8 -> ok. 9-10, auty 33 -> ok. 40; w lidze rożny bierze się z bloku strzału, odbicia
  // bramkarza, wybicia, bloku dośrodkowania i odbioru przy linii): blockOutP 0,35 -> 0,5, headOutP 0,3 -> 0,35,
  // odbiór do pokeOutY 8 -> 12 m od linii bocznej albo końcowej (wtedy rożny) z szansą pokeOutP 0,5 -> 0,9 malejącą do 0
  // przy pokeOutY m (przy samej linii prawie zawsze, 6 m od niej ok. połowy; stała szansa do 11 m dawała drużynie grającej
  // szeroko ponad 50 autów w meczu); obroniony strzał odbity przez bramkarza wychodzi na rożny z szansą parryOutP. [SZAC]
  blockOutP: 0.5, headOutP: 0.35, pokeOutY: 12, pokeOutP: 0.9, clearAx: 20, clearWide: 16, parryOutP: 0.3,
  // Dośrodkowanie zablokowane przez rywala przed dośrodkowującym: [do m przed piłką, do m w bok, szansa, szansa rożnego]. [SZAC]
  crossBlock: [4, 2, 0.8, 0.5],
  // Piłka zmierza za linię, ostatnio dotknięta przez rywala: zawodnik odprowadza ją za linię (nie przyjmuje), gdy punkt
  // wyjścia jest do letGoD m, piłka niżej niż letGoZ m i żaden rywal nie jest bliżej piłki niż letGoOpp m. [SZAC]
  letGoD: 20, letGoOpp: 1.5, letGoZ: 9,
  // Odcinający podanie (rola cut) staje najmniej cutMin m od piłki (wcześniej 45 % drogi, często 2-3 m za naciskającym). [SZAC]
  cutMin: 8,
  // W przerwie zawodnik co ok. deadWander[1] s idzie do nowego punktu do deadWander[0] m od swojego miejsca, od
  // deadWander[2] s po przerwaniu gry (w lidze ok. 1 m/s w przerwach, w meczu 2D było 0,75 m/s). [SZAC]
  deadWander: [2, 4, 4],
  // Długie do przodu do napastnika lub skrzydłowego na linii spalonego za plecy obrońców, longAhead m przed niego. [SZAC]
  // Dłużej (20 m) więcej od bramki, ale drużyna z wysokim pressingiem traci okazje do nacisku (test taktyk). [SZAC]
  // Kalibracja Dec 12: longAhead 12 -> 20 m (piłka w wolne pole między linią obrony a bramkarzem; napastnik na linii
  // spalonego sprintem 20 m ok. 3 s, długie podanie górą 35-45 m leci ok. 2,5-3 s), ale tylko wolny podający; pod
  // presją (rywal w 6 m) najwyżej longAheadP 12 m, jak dotąd; krótkie podania 10 m (tac.passing). Za mocne podanie
  // w wolne pole wychodzi na rzut od bramki: od bramki ok. 15 -> ok. 17,5 na mecz (120 ziaren), w Ekstraklasie ok. 17. [SZAC]
  longAhead: 20, longAheadP: 12,
  // Wybór akcji (spec 4.11, softmax tau 0,15): wartości bazowe; ocena celu podania 4.3 (udział qualK, prog.).
  tau: 0.15, vSafe: 0.45, vSafeP: 0.2, vFwd: 0.55, vFwdP: 0.2, vCarry: 0.25, vCarryP: 0.2, vThrough: 0.15, vCross: 0.6,
  vLong: 0.1, vLongP2: 0.25, vLongHigh: 0.2, vDrib: 0.15, xgK: 4, qualK: 0.5,
  // A1 (ping-pong, docs/diagnoza-mecz2d.md): wolny posiadacz prowadzi +vCarryFree; podanie do odbiorcy biegnącego do przodu
  // +vMove x (v / 4 m/s, do 1); bezpieczny zwrot do tego, od kogo dostał piłkę w retT s, -vRet (we wstępnym wyborze
  // -preRet, ruch odbiorcy +preMove); długie do przodu bez presji (przyrost ax >= longGain m) +vLongProg i nie jest
  // usuwane przez opcję bezpieczną. [SZAC] (prog.)
  vCarryFree: 0.55, vMove: 0.3, vRet: 0.3, retT: 5, preRet: 0.3, preMove: 0.35, longGain: 25, vLongProg: 0.05,
  // Wolne prowadzenie trzyma decyzję carryHold s, przerwane, gdy rywal dojdzie bliżej niż carryNear + 1 m. [SZAC] (prog.)
  carryHold: 1.2,
  // Zmiana skrzydła tylko bez rywala w pasie switchLane m od toru (spec 4.8 p. 2, brakowało w etapie 1).
  switchLane: 3,
  // Długie podanie tylko z pOk >= longOk (prog.); rozrzut kopnięć dłuższych niż scatterLen m jak dla scatterLen (prog.).
  // Progi podań: bezpieczeństwo s z pass.js jako szansa powodzenia pOk (prog.: s 1,0 s ~ pOk 0,8; 1,2 s ~ 0,75),
  // odległości (spec 4.3-4.8), prostopadłe pOk 0,35 (0,30 w kontrze), zmiana skrzydła co 25 s, do bramkarza co 20 s.
  safeOk: 0.8, fwdOk: 0.68, safeLen: 18, passLen: [6, 30], fwdGain: 5, throughLen: [15, 40], throughOk: 0.35,
  throughOkCtr: 0.3, longOk: 0.35, scatterLen: 25, longLen: [30, 60], switchLen: [30, 55], switchGap: 25, gkGap: 20, gkPassMax: 20, gkPressDt: 1.5, passCand: 6,
  freeAhead: 8, freeAheadS1: 12, carryNear: 3, carryLook: 8, s1Ax: 35, s3Ax: 70, boxAx: 88.5,
  // Strzał (spec 4.7): xG z tabeli (odległość m, xG centralnie) x mnożnik kąta (stopnie: >= 40 1,0, 20-40 0,7,
  // 10-20 0,4); wiersze A (<= 11 m, kąt >= 15), B (11-20, >= 12, P <= 1, xG >= 0,06), C (20-28, >= 10, wolny,
  // xG >= 0,03), D (> 28, >= 6, wolny, NAP/OP, po 2,5 s z piłką, szansa 8 %); pod presją progi -20 % w S3.
  xgTab: [[6, 0.35], [11, 0.18], [16, 0.09], [22, 0.04], [30, 0.02], [40, 0.005]],
  shotA: [11, 15], shotB: [20, 12, 0.06], shotC: [28, 10, 0.03], shotD: [40, 6, 0.08, 2.5], shotGap: 3,
  shotV: [21, 28], headV: [11, 16], aimIn: [0.75, 1.0], aimMid: [0.1, 0.6], aimCornerP: 0.5, highP: 0.35, zLow: [0.2, 0.6], zHigh: [1.5, 2.3], headZ: [0.4, 1.8],
  // Dośrodkowanie (spec 4.6): skrzydło ay <= 14 lub >= 54, ax >= 75; górą w pole bramkowe z 75-88, płasko
  // cofnięte z > 88; w polu co najmniej 2 partnerów; wbiegi przy piłce na skrzydle w ax >= 78.
  // Blok strzału (prog., zastępczo do M6): rywal do blockR m od linii strzału, od blockMin m od strzelca, szansa blockP
  // x (1 - odległość / blockR); odbicie do tyłu +- blockDeg st. z blockV prędkości strzału.
  // B3 (samobój po bloku, docs/diagnoza-mecz2d.md): blockDeg 150 -> 100, czyli odbicie co najmniej 80 st. od kierunku
  // strzału (do tyłu i w bok, nie w stronę bramki); realnie zablokowana piłka odbija się od ciała do tyłu lub w bok. [SZAC]
  // B2: piłka leci do blokującego torem strzału (szukanie chwili bloku do blockTMax s).
  blockR: 1.8, blockMin: 1, blockP: 0.75, blockDeg: 100, blockV: [0.2, 0.5], blockTMax: 3,
  // Krok 3 (blok z ustawienia ciała, decyzja znawcy Dec 16, 2026, src/engine/match2d/setpieces.js bodyBlock): bodyBlock
  // true = blok strzału z gry z geometrii ciała obrońcy, bez losowania bloku (przy przepływie, ACT.match2d.flow);
  // false = dawny blok z losowaniem (blockR, blockP). Kąt ciała do strzelca: przodem do bbFace[0] st., bokiem do bbFace[1] st., dalej tyłem. Zasięg od osi ciała
  // z promieniem piłki bbReach [przodem, bokiem, tyłem] m, przodem + bbUst m przy UST 20 (0 przy UST 10 i niżej). Noga
  // (przodem albo bokiem) dalej o bbLeg[0] m do bbLeg[1] m wysokości; wślizg (przodem, strzelec bliżej niż bbSlide[2] m,
  // ODB od bbSlide[3]) dalej o bbSlide[0] m do bbSlide[1] m wysokości. Ciało zatrzymuje piłkę do bbHigh m (bez rąk).
  // Reakcja od kontaktu z piłką bbReact[0] s (DEC 1) do bbReact[1] s (DEC 20), bo obrońca przodem albo bokiem czyta
  // zamach nogi strzelca (ok. 0,2 s przed uderzeniem); tyłem bbReact[2] s. Do tej chwili obrońcę niesie dotychczasowa
  // prędkość, potem krok (wyrzut ciała) do toru bbStep[0] m/s, najwyżej bbStep[1] m. [SZAC]
  // Kalibracja Dec 16 (znawca): pierwsza wersja (ciało 0,36 m, noga +0,3 m do 0,6 m, reakcja 0,3-0,18 s, krok 3 m/s do
  // 0,4 m) dawała 13 % zablokowanych strzałów, cel 22-28 %; ciało 0,38 m, noga +0,45 m do 0,7 m, reakcja 0,15-0,05 s,
  // krok 3,5 m/s do 0,6 m (wyrzut dalej niż 0,6 m to już skok, nie blok). Ok. 41 % strzałów nie ma nikogo w 2 m od toru:
  // ustawienie obrońców to osobny krok planu. [SZAC]
  bodyBlock: true, bbFace: [50, 120], bbReach: [0.38, 0.24, 0.18], bbUst: 0.05, bbLeg: [0.45, 0.7], bbSlide: [0.55, 0.35, 4, 10],
  bbHigh: 1.8, bbReact: [0.15, 0.05, 0.3], bbStep: [3.5, 0.6],
  // Po bloku z ciała: [szansa rożnego, odbicie od kierunku odwrotnego do strzału od-do st., prędkość od-do ułamka
  // strzału] dla ciała przodem (piłka przed siebie), nogi lub wślizgu (w bok), ciała bokiem albo tyłem (w bok, kierunek
  // przypadkowy); rożny + bbOutD[2] przy bloku bliżej niż bbOutD[0] m od bramki, - bbOutD[2] dalej niż bbOutD[1] m. [SZAC]
  bbOut: { body: [0.25, 0, 45, 0.2, 0.4], leg: [0.6, 45, 100, 0.35, 0.6], turned: [0.4, 0, 100, 0.2, 0.5] }, bbOutD: [11, 20, 0.15],
  // Kalibracja Dec 11: dośrodkowanie już przy jednym partnerze w polu karnym (crossNeed 2 -> 1): dośrodkowań 20 -> ok. 33,
  // w Ekstraklasie 28-36 (docs/diagnoza-mecz2d.md). Cel dośrodkowania z gry crossArea [ax, ay, +-ax, +-ay] szerzej niż
  // przy rożnym (bliższy i dalszy słupek); za mocne wychodzi na rzut od bramki. [SZAC]
  wingAy: 14, crossAx: 75, cutAx: 88, crossNeed: 1, runInAx: 78, crossArea: [96, 34, 3, 8],
  // Spalony (spec 4.9): błąd oceny podającego sigma 0,8 m x (1 - WIZ / 150), sędzia widzi 92 %.
  // Zespół 2D: podający widzi wbiegającego z opóźnieniem offLag s (spóźnione podanie do biegnącego = spalony). [SZAC]
  // Błąd podania w meczu passErrK x błąd kopnięcia z M3 (podanie w biegu, po obrocie, piłka nie ułożona). [SZAC]
  // Kalibracja Dec 11: passErrK 1,3 -> 1,5 (celność 85 % -> ok. 83 %, w Ekstraklasie 76-80 %, docs/silnik-akcje.md,
  // przegląd znawcy; niecelne podanie częściej wychodzi na aut, mniej podań w meczu). [SZAC]
  offSd: 1.4, refSee: 0.92, offLag: 0.3, passErrK: 1.5,
  // Strzał z gry shotErrK x błąd strzału z M4 (kierunek i wysokość): w lidze strzał oddaje się w biegu, pod nogą rywala,
  // często słabszą nogą; celnych ok. 35 % strzałów (Ekstraklasa, docs/silnik-akcje.md, przegląd znawcy: strzały 24-26,
  // celne ok. 35 %), z M4 wychodziło ok. 48 %. Rzut wolny i karny bez mnożnika (piłka ułożona). [SZAC]
  // Krok 3, Dec 16 (znawca): blok z ciała (bodyBlock) zatrzymuje głównie strzały lecące w bramkę (loteria blokowała też
  // strzały obok), celne spadły do ok. 29 % wszystkich strzałów, celnych wśród niezablokowanych 38 % (w Ekstraklasie
  // ok. 45 %); przy bloku z ciała mnożnik bbShotErrK 2,1 zamiast shotErrK 2,5: celne ok. 33 %, gole jak przed zmianą
  // (bramka ligi; przy 2,0 gole +0,17). Przy wyłączonym przepływie albo bodyBlock false shotErrK jak dotąd. [SZAC]
  shotErrK: 2.5, bbShotErrK: 2.1,
  // Bieg za linię (spec 1.8-1.9, 5.2): szansa startu na decyzję runP (x RUC / 10), bieg runT s, cel L rywala + runLen.
  runP: 0.12, runT: 2.5, runLen: 10, ctrRun: 25,
  // Bramkarz (spec 1.2): ax 4 przy dalekiej piłce, ay 34 + 0,15 x (piłka - 34); w 30 m na prostej piłka-bramka
  // d = 2,5 + 0,10 x (dystans - 11) w 2,5-6; z piłką u nas 10 (presja <= 1) albo 5; łapie w polu karnym z gkCatch.
  gkAx: 4, gkAyK: 0.15, gkNear: 30, gkD: [2.5, 0.1, 11, 2.5, 6], gkOwn: [10, 5], gkCatch: 0.85, gkThrow: 35,
  // Stałe fragmenty (spec 6): rzut wolny strzał do 28 m (kąt >= 12 st., 65 %), centra 28-40 m przy ax >= 65 (80 %),
  // dalej podanie; faul w polu karnym = rzut karny (plan-mecz-mur-karne-taktyki.md). Rożny: 60 % pole bramkowe,
  // 25 % krawędź pola, 15 % krótko. Miejsca w polu karnym w układzie drużyny atakującej.
  fkShoot: [28, 12, 0.65, 0.15], fkCross: [40, 65, 0.8],
  // Mur (spec 6.4, src/engine/match2d/setpieces.js): liczba zawodników z odległości piłki od środka bramki [do m, liczba]
  // od najdalszego progu (do 35 m 2, do 28 m 3, do 22 m 4, do 16 m 5, dalej 0); przy kącie widzenia bramki poniżej
  // fkShoot[1] (bez strzału bezpośredniego) najwyżej wallWide. Mur wallD m od piłki (przepis 9,15 m), skrajny zawodnik
  // na linii piłka - bliższy słupek przesunięty wallOut m na zewnątrz, kolejni co wallGap m w stronę środka. Do muru
  // idą najbliżsi zawodnicy z pola; środkowy obrońca liczony jako dalszy o wallCbPen m (zostaje kryć w polu karnym);
  // najwyżej skaczący przy słupku. Bramkarz za murem na linii piłka - środek bramki, wallGkD m od linii bramkowej. [SZAC]
  wallN: [[35, 2], [28, 3], [22, 4], [16, 5]], wallWide: 2, wallD: 9.15, wallOut: 0.3, wallGap: 0.6, wallCbPen: 15, wallGkD: 1,
  // Sędzia czeka z gwizdkiem, aż zawodnicy muru i bramkarz są najwyżej wallReady m od swoich miejsc (najdłużej deadMax s). [SZAC]
  wallReady: 0.5,
  // Blok muru z toru piłki: pół szerokości ciała z promieniem piłki wallBody m; zasięg stojącego wallStand m; skok
  // wallJump[0] + wallJump[1] x (SKO - 10) m w granicach wallJump[2]-wallJump[3] (skaczący mur przepuszcza piłkę niższą
  // niż skok: strzał pod murem). Mur skacze z szansą wallRead, gdy strzał idzie górą (cel na linii wyżej niż wallHighZ m),
  // przy strzale dołem skacze mylnie z szansą 1 - wallRead. [SZAC]
  wallBody: 0.35, wallStand: 1.85, wallJump: [0.4, 0.02, 0.2, 0.6], wallHighZ: 1.4, wallRead: 0.75,
  // Strzał z rzutu wolnego przy murze: nad murem w stronę bliższego słupka (szansa fkOverP, cel fkOverZ m na linii,
  // prędkość fkOverV m/s) albo obok muru w stronę dalszego słupka (cel fkLowZ m, prędkość shotV); w poprzek fkIn
  // ułamka połowy bramki od środka. [SZAC]
  fkOverP: 0.55, fkOverZ: [1.7, 2.3], fkOverV: [19, 24], fkLowZ: [0.2, 1], fkIn: [0.5, 0.9],
  // Rzut karny (spec 6.5): wykonawca z najwyższą oceną penW; piłka penSpot m od linii bramkowej, bramkarz penGkD m
  // przed linią na środku, pozostali co najmniej penOut m od linii bramkowej (poza polem karnym) i penArc m od punktu.
  // Strzelec: róg z szansą penCorner[0] + penCorner[1] x (ocena - 10), inaczej środek; w poprzek penIn (róg) albo penMid
  // (środek) ułamka połowy bramki, wysoko (penZHigh m na linii) z szansą penHighP, inaczej nisko (zLow), prędkość
  // penV m/s. Bramkarz: zostaje z szansą penStay, inaczej rzuca się w stronę
  // odczytaną trafnie z szansą 0,5 + penRead x (JNJ - OPA strzelca) / 10 w granicach penReadLim; w chwili strzału
  // sunie w tę stronę penDiveV m/s (wynik z keeper.js: zła strona to strata czasu na zatrzymanie). [SZAC]
  penW: ['WYK', 0.4, 'OPA', 0.35, 'SFR', 0.25], penSpot: 11, penGkD: 0.2, penOut: 17.5, penArc: 9.5,
  penCorner: [0.7, 0.02], penIn: [0.55, 0.85], penMid: [0, 0.3], penV: [25, 31], penStay: 0.15, penRead: 0.1,
  penReadLim: [0.35, 0.65], penDiveV: 3.5, penHighP: 0.3, penZHigh: [1, 1.9],
  // Gol ze stałego fragmentu (statystyka): gol w spGoalT s od wykonania rożnego, rzutu wolnego albo karnego, zanim
  // rywal przejmie piłkę. [SZAC]
  spGoalT: 10,
  cornerMix: [0.6, 0.25, 0.15], throwMax: 25, throwBack: 0.8, gkLong: [40, 60], gkShortR: 25,
  // Kalibracja Dec 11: miejsca w polu karnym rozsunięte (bliższy słupek, dalszy słupek, 11 m, za dalszym, skraj pola,
  // ok. 5-6 m od siebie; było 3,6 m między pierwszymi trzema). [SZAC]
  boxAtt: [[100, 31], [99, 37.5], [94.5, 34], [92, 39.5], [88, 29]],
  boxDef: [[101, 30.5], [101, 37.5], [99, 34], [98, 30], [98, 38], [96, 34], [94, 31], [94, 37]],
  goalArea: [95.5, 34, 2.5, 4], edgeBox: [87, 34, 2, 6],
  // Zapis: klipy kluczowych akcji clipPre s przed i clipPost s po zdarzeniu (najwyżej maxClips), pełny mecz co
  // fullDt s (zawodnicy) i fullBallDt s (piłka).
  clipPre: 6, clipPost: 3, maxClips: 40, fullDt: 1, fullBallDt: 0.4,
  // Taktyka drużyny w meczu 2D (plan-mecz-mur-karne-taktyki.md krok 3): opcje instrukcji gry (src/data/instructions.js:
  // line, pressing, tempo, passing) i szerokość (width, tylko mecz 2D) nadpisują liczby powyżej; opcja średnia bez zmian.
  // Linia (spec 2.1, tabela wysoka/średnia/niska): wysoka ball - 28 w 38-50 (na naszej połowie ball - 25 w 30-42), niska
  // ball - 25 w 18-28 (ball - 20 w 16-24). Pressing (spec 3.1-3.2): strefa nacisku LP-LPmax m od własnej bramki
  // (wysoki 35-95: aż pod pole karne rywala, drugi naciskający do 14 m, kontrpressing 3, wyzwalacze 8 / 14 m, Dt 2,5 s;
  // niski blok 30-52: tylko 1 naciskający, bez drugiego i bez kontrpressingu, wyzwalacz z przodu 5 m, Dt 1,5 s).
  // Spec 3.1 podaje LP 52 / 40 / 30 jako dolną granicę strefy, co przy wysokim pressingu zmniejszałoby strefę; decyzja:
  // wysokość pressingu to górna granica LPmax (prog.). Tempo (spec 7: min. czas z piłką 0,6-1,0 s): wolne 1,0 s + 1,2 s
  // wolnemu, bezpieczne podanie +0,05, do przodu -0,05, biegi za linię 0,09; szybkie 0,6 s + 0,4 s, bezpieczne -0,05,
  // do przodu +0,07, biegi 0,16. Podania: krótkie bez długich poza wyjściem spod presji (vLong 0, longOk 0,5), długie
  // vLong 0,25, do przodu bez presji od 18 m +0,3, longOk 0,3. Szerokość (spec 2.3: atak 54-62 m, obrona 38-46 m):
  // wąsko attSpread 0,95, skrzydłowi 12 / 56, boczni 9 m od linii, obrona 0,75; szeroko 1,25, 5 / 63, 4 m, obrona 0,95. [SZAC]
  tac: {
    line: { low: { lineDef: [25, 18, 28], lineDefOwn: [20, 16, 24] }, mid: {}, high: { lineDef: [28, 38, 50], lineDefOwn: [25, 30, 42] } },
    pressing: {
      low: { LP: 30, LPmax: 52, press2R: 0, cpN: 1, pressDt: 1.5, trigFront: 5 }, mid: {},
      high: { LP: 35, LPmax: 95, press2R: 14, cpN: 3, pressDt: 2.5, trigFront: 8, trigBack: 14 },
    },
    tempo: { slow: { minBall: 1, freeExtra: 1.2, vSafe: 0.5, vFwd: 0.5, runP: 0.09 }, normal: {}, fast: { minBall: 0.6, freeExtra: 0.4, vSafe: 0.4, vFwd: 0.62, runP: 0.16 } },
    // Krótkie podania: cierpliwe rozegranie, dośrodkowanie dopiero przy dwóch partnerach w polu karnym (crossNeed 2). [SZAC]
    // Krótkie podania: długie za linię obrony bliżej napastnika (longAhead 10 m, gra do nogi, mniej strat). [SZAC]
    passing: { short: { vLong: 0, vLongProg: 0, longOk: 0.5, crossNeed: 2, longAhead: 10 }, mixed: {}, long: { vLong: 0.25, vLongProg: 0.3, longGain: 18, longOk: 0.3 } },
    width: { narrow: { attSpread: 0.95, wingWide: [12, 56], fbWide: 9, defNarrow: 0.75 }, normal: {}, wide: { attSpread: 1.25, wingWide: [5, 63], fbWide: 4, defNarrow: 0.95 } },
    // Rzut wolny blisko bramki (freekick.js, opcje właściciela): blokujący przy końcu muru (atak), leżący za murem
    // i krycie: strefa, indywidualne albo mieszane (obrona). Same opcje, liczby w wo; domyślne w wo.block, lieOn, mark.
    fkBlock: { on: {}, off: {} }, fkLie: { on: {}, off: {} }, fkMark: { mixed: {}, zone: {}, man: {} },
  },
  // Przepływ decyzji zawodnika (src/engine/match2d/flow.js, dziennik Dec 12): percepcja (pole widzenia,
  // pamięć, opóźnienie reakcji), wybór jednej akcji przez porównanie użyteczności, ruch z otwartym ustawieniem ciała,
  // podanie z wyprzedzeniem z czasu lotu i błędem z techniki, ustawienia ciała i presji, dośrodkowanie w wybrane
  // miejsce, przyjęcie zależne od ruchu do piłki. Wyłącznik: false = mecz bez zmian (bit w bit). Liczby własne [SZAC].
  // Dziennik Dec 13 (druga poprawka): włączony domyślnie, po naprawie karnego (łuk), taktyki podań, tłoku i strzałów.
  flow: true,
  // Fazy meczu 2D (gałąź wip-fazy-2d, docs/silnik-2d-braki.md): każda za własnym wyłącznikiem i tylko przy przepływie
  // decyzji (flow); wyłączona albo bez przepływu mecz bez zmian (bit w bit). Liczby z oceny znawcy (dziennik Dec 13). [SZAC]
  // Faza 1, kartki (przepisy gry, reguła 12): po odgwizdanym faulu sędzia ocenia faul. Szansa żółtej z rodzaju faulu:
  // zwykły odbiór od przodu yN (nieostrożny, zwykle sam gwizdek), od tyłu yBehind (nierozważny), od tyłu w pełnym biegu
  // (od tyłu bardziej niż recklessB, faulujący w biegu od recklessV m/s) yReckless i czerwona rReckless (użycie nadmiernej
  // siły), faul taktyczny przerywający obiecujący atak yTac (posiadacz w pasie tacAx m od bramki rywala biegnie do przodu
  // co najmniej tacV m/s, bliżej bramki faulującego najwyżej tacBehind obrońców z pola, w kontrze rywala, counterT s po
  // odbiorze, o tacCtr więcej). Pozbawienie oczywistej szansy na bramkę (DOGSO): posiadacz do
  // dogsoD m od bramki, do dogsoY m od osi, biegnie na bramkę co najmniej dogsoV m/s, żaden obrońca z pola poza faulującym
  // nie stoi bliżej bramki w pasie dogsoW m:
  // poza polem karnym czerwona z szansą dogsoRed, w polu karnym (wejście w piłkę) karny i żółta. Druga żółta = czerwona.
  // Kartki bez faulu: protest po gwizdku (dissentP na faul, zawodnik faulującej drużyny bez kartki), gra na czas drużyny
  // prowadzącej od wasteMin minuty przy wznowieniu (wasteP na wznowienie). Surowość sędziego s (ctx.refStrict, średnio 1):
  // odgwizdane faule x (1 + refFoul x (s - 1)), kartki z oceny sędziego x s, obowiązkowe (taktyczny, nadmierna siła,
  // DOGSO) x s^refMand. Zawodnik z kartką ostrożniejszy: próby odbioru x bookTackle, szansa faulu x bookFoul; sędzia
  // ostrożniej daje drugą żółtą (wykluczenie) za faul bez nadmiernej siły i bez DOGSO: szansa x second. [SZAC]
  // Dziesięciu: drużyna oddaje ofensywnego pomocnika albo skrzydłowego (4-4-1), przy czerwonej obrońcy jego miejsce
  // zajmuje ofensywny gracz; linia obrony tenLine m niżej, pressing krócej (pressDt x tenPress), bez kontrpressingu. [SZAC]
  cards: true,
  cd: {
    yN: 0.09, yBehind: 0.35, yReckless: 0.85, rReckless: 0.05, recklessB: 0.8, recklessV: 7.5, yTac: 0.85, tacAx: [40, 88],
    tacV: 1.5, tacBehind: 1, tacCtr: 2,
    dogsoD: 22, dogsoY: 14, dogsoW: 20, dogsoV: 1, dogsoRed: 0.9, dissentP: 0.025, wasteP: 0.04, wasteMin: 70,
    refFoul: 0.4, refMand: 0.3, bookTackle: 0.7, bookFoul: 0.7, second: 0.6, tenLine: 6, tenPress: 0.65,
  },
  // Faza 2, atut własnego boiska (znawca): siła kibiców c = pierwiastek z frekwencji (ctx.attendance, domyślnie 0,8 jak
  // w pełnym silniku), na neutralnym boisku (ctx.neutral) 0. Sędzia pod presją trybun: faule gości odgwizdywane częściej
  // (x 1 + refFoul x c), gospodarzy rzadziej (x 1 - refFoul x c), kartki tak samo z refCard. Gospodarze grają odważniej:
  // linia obrony line x (0,4 + 0,6 c) m wyżej, chętniej strzał (użyteczność + shot x (0,4 + 0,6 c)) i podanie do przodu
  // (waga przyrostu + fwd x (0,4 + 0,6 c)). Doping i obce boisko: opanowanie, decyzje, ustawianie się i pracowitość (attrs)
  // gospodarzy + mental x c / 2, gości - mental x c / 2 (najwyżej mentalMax punktu w skali 1-20). Podróż gości: zmęczenie chwilowe narasta szybciej x (1 + travel),
  // niezależnie od kibiców. [SZAC]
  home: true,
  hm: { refFoul: 0.035, refCard: 0.1, line: 2, shot: 0.05, fwd: 0.1, mental: 1.8, mentalMax: 1, attrs: ['OPA', 'DEC', 'UST', 'PRA'], travel: 0.03 },
  // Faza 3, faule poza odbiorem (znawca: w lidze ok. 26 fauli, z odbioru tylko część). Faul taktyczny: naciskający
  // w zasięgu odbioru przy kontrze rywala (obiecujący atak) przerywa ją faulem z szansą tacP na decyzję (bez kartki
  // wcześniej). Pojedynek główkowy: rywal do aerR m od zawodnika przy piłce w powietrzu, faul (ręka, wskoczenie, pchnięcie)
  // z szansą aerP, faulujący atakujący z szansą aerAtt. Trzymanie: obrońca do holdR m od wbiegającego za linię, szansa holdP
  // na decyzję drużyny (co decideInt s); przy stałym fragmencie w pole karne (dośrodkowanie) przepychanie z szansą holdSP,
  // zwykle atakujący (spAtt). Zawodnik, który stracił piłkę (odbiór, przechwyt), od razu próbuje ją odzyskać i spóźnia się
  // z wejściem z szansą lateP, gdy jest do lateR m. Faul obrońcy we własnym polu karnym (karny) sędzia gwiżdże rzadziej
  // (boxK). Agresja (AGR) x (1 + agr x (AGR - 10) / 10). Kartki: główka yAer, trzymanie yHold, spóźnione wejście yLate,
  // faul taktyczny jak yTac. Przerwa: ACT.match2d.deadT.free 32 s liczyła w średniej kartki i opatrywanie po faulach,
  // których mecz 2D nie miał; przy pełnym zestawie fauli i kartkach rzut wolny po freeT s, po kartce dłużej o cardT s.
  // Faul przerywa grę, zanim piłka wyjdzie na aut, więc autów ubywa; w lidze obrońca pod naciskiem przy linii bocznej na
  // własnej połowie (do touchAx m od bramki, do touchY m od linii) często wybija piłkę na aut: uTouch + kTouch x presja. [SZAC]
  // Przy faulach (znawca: przy ok. 25 faulach na mecz żółta po faulu na ziemi ok. 10-12 %, główkowym 6-8 %, trzymaniu
  // 13-18 %, spóźnionym wejściu 20-25 %, taktycznym 65-80 %; razem z protestami i grą na czas ok. 4,2 kartki) część
  // liczb kartek (cd) i atutu boiska (hm) zastępują wartości z fo.cd i fo.hm. [SZAC]
  fouls: true,
  fo: { tacP: 0.4, aerR: 2.5, aerZ: 1, aerP: 0.22, aerAtt: 0.6, holdR: 1.2, holdP: 0.009, holdSP: 0.07, spAtt: 0.7, lateR: 2, lateP: 0.11,
    boxK: 0.05, agr: 0.3, yAer: 0.07, yHold: 0.15, yLate: 0.18, freeT: 22, cardT: 22,
    touchAx: 35, touchY: 12, uTouch: -0.3, kTouch: 0.9, fkLine: 13, fkGap: 5,
    advAx: 35, advR: 3, advP: [0.15, 0.4, 0.4],
    cd: { yN: 0.05, yBehind: 0.13, yReckless: 0.7, yTac: 0.75, dissentP: 0.012 }, hm: {} },
  // Faza 4a, rożne (znawca: ok. 28 % rożnych z zablokowanych dośrodkowań, 11 % z wybić głową po dośrodkowaniu, 13 % z wybić
  // obrońcy pod naciskiem): wybicie głową we własnym polu karnym wychodzi na rożny z szansą headOutP, zablokowane
  // dośrodkowanie z szansą crossOutP (zamiast C.headOutP i crossBlock[3]). Rożny rozegrany krótko częściej (dziś ok. co
  // czwarty, zwłaszcza u drużyn grających piłką): cornerMix zamiast C.cornerMix (dośrodkowanie na pole bramkowe, na skraj
  // pola karnego, krótko). [SZAC]
  setp: true,
  sp: { headOutP: 0.5, crossOutP: 0.68, cornerMix: [0.52, 0.2, 0.28] },
  // Bramkarz przy rożnym (wyłącznik gkc, liczby w gc; znawca bramkarzy). Przed kopnięciem miejsce względem bramki: piłka
  // dokręcana line[0] m od linii i lat[0] m od środka w stronę bliższego słupka, wykręcana line[1] m i lat[1] m (ujemne:
  // w stronę dalszej połowy). Bliższy słupek pilnuje obrońca strefowy postD[0] m przed linią, postD[1] m na zewnątrz słupka.
  // Piłka dokręcana leci bliżej bramki: miejsce dośrodkowania inShift m bliżej linii niż C.goalArea. Jedna decyzja przy
  // kopnięciu: wyjście, gdy bramkarz sięga piłki (wysokość do claimZ m przy wybiciu z jednej nogi) w swoim polu karnym
  // co najmniej margin s przed najszybszym rywalem; błąd oceny czasu (odchylenie) err[0] s przeciętny,
  // err[1] s najlepszy. Przy wyjściu obrońca najbliżej punktu asekuruje bramkę coverD m przed środkiem linii. Zostaje:
  // stayD m od linii, w poprzek bramki za piłką (shiftK x odległość końca toru od osi, w świetle bramki). Łapie z szansą
  // catch[0] + catch[1] x (CHW - 10) - catch[2] x rywale do crowdR m (znawca: łapie ok. 55 %, piąstkuje ok. 45 %). [SZAC]
  // Wyłączone (dziennik Dec 16): bramka przechodzi (23 z 23 na obu skróconych blokach), ale gole 2,99 i 2,88 (było 2,74 i 2,71),
  // gole ze stałych fragmentów 41 % i 40 % (było 36-37 %), mniej obron; bramkarz bliżej linii broni główki słabiej w obecnym
  // modelu obron (keeper.js), najpierw kalibracja obron.
  gkc: false,
  gc: { line: [0.75, 2], lat: [0.5, -0.25], postD: [1.25, 0.5], claimZ: 3.1, margin: 0.2, err: [0.14, 0.06], coverD: 1.5,
    inShift: 0, stayD: 1.5, shiftK: 0.4, catch: [0.65, 0.02, 0.1], crowdR: 2 },
  // Faza 4b, spalone (wyłącznik offs, liczby w of). Sędzia asystent (spalony oceniany w chwili podania, odległość d odbiorcy od linii): przy
  // spalonym do tight[0] m nie podnosi chorągiewki z szansą miss[0], do tight[1] m miss[1]; przy odbiorcy na równi albo
  // przed linią do tight[0] m podnosi ją błędnie z szansą ff[0], do tight[1] m ff[1] (oko widzi biegnącego dalej, niż
  // jest: błędy głównie na niekorzyść atakującego, ok. 2,5 : 1); dalej od linii bez błędu. Pułapka ofsajdowa: przy
  // posiadaczu rywala pod naciskiem (rywal do 3 m) albo podaniu rywala do tyłu linia obrony wychodzi trapUp m wyżej
  // z prędkością do trapV m/s (piłka u rywala od trapAx m od naszej bramki). [SZAC]
  // Liczby (znawca, bez VAR): błąd tylko przy odbiorcy do 0,5 m od linii, ok. 15-25 % takich sytuacji, głównie błędna
  // chorągiewka (ok. 4 : 1 wobec przeoczonego spalonego); pułapka tylko przy podaniu rywala do tyłu (trapPress false: nie
  // przy samym nacisku na posiadacza, bo linia wychodziła za często, znawca: 2-5 razy na drużynę w meczu), o 1,25 m.
  offs: true,
  of: { tight: [0.5, 1], miss: [0.05, 0], ff: [0.2, 0], trapUp: 1.25, trapV: 4, trapAx: 30, trapPress: false },
  // Faza 5, długość bloku w ataku (znawca: z piłką na połowie rywala 25-35 m; podnosić go wyżej ustawionym środkowym
  // pomocnikiem między liniami rywala, który nie cofa się po piłkę, a nie cofaniem obrońców, bo głęboka linia przy
  // własnej piłce zostawia miejsce między liniami i utrudnia kontrpressing): wyżej ustawiony środkowy pomocnik (ŚP
  // wbiegający w pole karne) z piłką u nas co najmniej spFloor m przed własną linią obrony L, najwyżej gap m pod linią
  // spalonego rywala. [SZAC]
  blk: true,
  bk: { spFloor: 23.85, gap: 2 },
  // Piątka z tyłu (trzech ŚO: 3-5-2, 5-3-2) bez piłki, piłka rywala na skrzydle (znawca Dec 17, 2026): wahadłowy od strony
  // piłki wychodzi do skrzydłowego do up m przed linię obrony (nie pozwala mu przyjąć twarzą do bramki), trójka ŚO zostaje
  // na linii. Wyjście rośnie płynnie z piłką od ay[0] do ay[1] m od osi boiska i od ax[0] do ax[1] m od własnej bramki
  // (przy linii pola karnego ok. 5 m, od 30 m pełne). Dotąd wahadłowy stał w linii obrony, a skrzydłowy 4-3-3 dośrodkowywał
  // bez nacisku (4-3-3 na 3-5-2 ok. 85 % wygranych). Czwórka z tyłu bez zmian; tylko przy przepływie, włączone. [SZAC]
  back5: true,
  b5: { up: 12, ay: [12, 20], ax: [8, 30] },
  // Ustawienie przy rzucie wolnym blisko bramki (src/engine/match2d/freekick.js, decyzje w docs/mecz2d-wolne.md; znawca
  // Dec 16, 2026; tylko przy przepływie, włączone domyślnie). Strefa: piłka do zone m od środka bramki, przed linią
  // bramkową. Godzina tarczy z kąta th między osią boiska a linią środek bramki - piłka: 12 do hours[0] st., 1/11 do
  // hours[1], 2/10 do hours[2], dalej 3/9. Mur z tabeli wallN[godzina] w pasmach odległości bands m (ostatnia kolumna dalej);
  // przy th ponad endTh st. i piłce bliżej niż endD m od linii końcowej bez muru; jeden zawodnik to nie mur, tylko zasłona
  // dośrodkowania (blk1). Mur wallM m dalej niż 9,15 m (zapas na dojście). Linia obrony line.side (godziny 2, 3) albo
  // line.ang (12, 1): [głębokość piłki do m, linia m od bramki], przy 12 i 1 nie przed murem, najmniej lineMin m.
  // Atak: z tyłu back, drugi wykonawca t2 (w bok, w tył od piłki), blokujący przy końcu muru blk[godzina] (opcja, mur 3+)
  // co pairD m, blkGap m za ostatnim z muru, jeden na skraju edgeA [głębokość, w bok], reszta wbiegający ahead m przed linią
  // obrony co runGap m wokół runC w granicach runB (+ strona bliższego słupka), co najmniej runBall m od piłki.
  // Obrona: kontra ctr [głębokość, w bok], skraj s3, strefa 1 (s1 near, far, front) s1N[godzina] (tryb mieszany), przy
  // zasłonie jednoosobowej strefa 2 (s2), s4 gdy wbiegających ponad 5; kryjący markD m (najmniej markMin) od rywala od strony bramki
  // (waga markGoal) i piłki (markBall); w strefie zLine punkty linii. Leżący za murem (opcja): godziny 12 i 1, lie[0]-lie[1] m,
  // mur co najmniej lie[2], SFR wykonawcy co najmniej lie[3], lie[4] m za środkiem muru, kosztem kontry. Odstępy: obrońcy
  // defBall m od piłki, napastnicy wallGapA m od muru 3+, pary pairD m, strefa bramkarza gkBox [głębokość, w bok] wolna.
  // Sędzia czeka z gwizdkiem najdłużej waitMax s ponad deadMax, aż obrońcy stoją 9,15 m od piłki, a napastnicy 1 m od muru.
  // Opcje taktyki (tac.fkBlock, fkLie, fkMark): domyślnie block (blokujący), lie (leżący), mark (krycie). [SZAC]
  wolne: true,
  wo: { zone: 40, hours: [15, 35, 60], bands: [18, 23, 28, 35],
    wallN: { 12: [5, 5, 4, 3, 2], 1: [5, 4, 4, 3, 1], 2: [4, 3, 2, 1, 0], 3: [2, 2, 1, 1, 0] }, endTh: 80, endD: 2, wallM: 0.25,
    line: { side: [[12, 7], [20, 11], [28, 13], [35, 15], [999, 17]], ang: [[12, 7], [20, 9], [28, 12], [35, 13.5], [999, 15]] },
    lineMin: 6, back: 2, t2: [2.2, 1], blk: { 12: 2, 1: 2, 2: 1, 3: 0 }, blkGap: 1.2, edgeA: [20, -9], ahead: 0.5,
    runGap: 4, runC: -1, runB: [-12, 10], runBall: 10.5,
    ctr: [51, -15], backD: 2.5, back2: [57, 5], s3: [17.5, -6], s1: { near: [1.5, 4.5], far: [4, -5], front: [6, 1] },
    s1N: { 12: 0, 1: 1, 2: 2, 3: 2 }, s2: [12, 13], s4: [21, 0], markD: 1, markMin: 0.8, markGoal: 0.85, markBall: 0.35,
    zLine: [7, 2.5, -2, -6.5, -11], lie: [17, 25, 4, 14, 0.8], lieBody: 0.6, lieZ: 0.35,
    defBall: 9.5, wallGapA: 1.2, pairD: 1.5, gkBox: [4, 3.66], urgD: 15, waitMax: 6, iter: 8,
    block: true, lieOn: false, mark: 'mixed' },
  // Radość po golu (cieszynki, docs/decyzje-zawodnika.md, znawca Dec 16, 2026; wyłącznik cieszynki, tylko przy
  // przepływie, liczby w ce). Rodzaj z sytuacji po golu (diff: różnica bramek drużyny strzelca po golu, minuta meczu),
  // pierwsze pasujące: pośpiech (strata 1 od minuty hurry[0] albo strata 2 w minutach hurry[1]-hurry[2]: strzelec albo
  // najbliższy kolega wyjmuje piłkę z siatki i biegnie z nią na środek), brak (strata none+ bramek albo strata 2+ od
  // hurry[2]), wielka (wyrównanie albo prowadzenie jedną bramką od minuty late, w derbach (ctx.derby) w każdej minucie;
  // hat-trick), cicha (prowadzenie quiet+ bramkami albo favLead+ bramkami wielkiego faworyta: średnia atrybutów z pola
  // wyższa o favD, ctx.fav nadpisuje), pierwsza (pierwszy gol meczu: pełna z całą drużyną; od minuty firstStrong wielka),
  // inaczej pełna. Gol samobójczy: o stopień niżej, bez biegu strzelca (drużyna zbiera się przy najbliższym atakującym).
  // Strzelec przy wielkiej, pierwszej i pełnej biegnie do jednego z pięciu miejsc przy atakowanej bramce (spotW: narożnik
  // po stronie strzałów, dalszy narożnik, za linią końcową pod trybuną farY m od środka bramki po stronie strzelca, obok
  // bliższego słupka postY m, obok dalszego słupka; narożniki cornerIn m od linii, miejsca pod trybuną lineIn m przed
  // linią, bo zawodnik zostaje na boisku), przy cichej quietRun m w stronę linii bocznej. Koledzy z pola: przy wielkiej
  // i pierwszej wszyscy (przy pierwszej środkowi obrońcy dalej niż cbFar m nie), przy pełnej do joinR.pelna m od
  // strzelca, przy cichej do joinR.cicha m, zawsze asystent (podanie do strzelca w ostatnich asst s); biegną w miejsce
  // ring m od celu strzelca. Bramkarz strzelców przy wielkiej od minuty gkJoin[0] z szansą gkJoin[1] biegnie gkRunX m
  // przed linię środkową (tempo vGkRun), do świętujących się nie wlicza. Tempo jako część sprintu: strzelec vS, koledzy
  // vM, powrót drużyny strzelca vBack[0] (vBack[1] przy prowadzeniu od minuty late, vBack[2] po cichej i bez radości;
  // przy pośpiechu biegiem), rywale vOpp, wykonawca rozpoczęcia vKick, bramkarz rywala wyjmuje piłkę z siatki z reach m
  // tempem vGk[0] (vGk[1], gdy jego drużyna przegrywa od minuty late) i wykopuje ją na środek. Radość kończy się, gdy
  // ostatni świętujący dobiegnie (arriveR m), plus uścisk i radość przy kibicach hug[rodzaj] s (najdłużej maxT s od gola);
  // sędzia nie kończy połowy w trakcie radości, po niej, gdy czas minął, kończy bez rozpoczęcia. Potem powrót na własną
  // połowę (przepis 8, najdłużej backMax s) i
  // gwizdek po ready[rodzaj] s, nie wcześniej niż varMin s od gola (ciche sprawdzenie VAR; unieważnienia nie ma, bo silnik
  // nie pamięta przewinienia przed golem, znawca: odłożone). Zdjęcie koszulki (przepis 12, przy włączonych kartkach):
  // żółta strzelca po dobiegnięciu z szansą shirt[rodzaj], x opaLo[1] przy opanowaniu do opaLo[0], x opaHi[1] od
  // opaHi[0], x agrHi[1] przy agresji od agrHi[0], x yelK z żółtą kartką. Czas od gola do rozpoczęcia (znawca, ściśnięty
  // do pasma bramki 15-45 s): wielka ok. 60, pełna 45, cicha 35, brak 28, pośpiech 18 s. [SZAC]
  cieszynki: false,
  ce: { hurry: [65, 78, 88], none: 3, late: 75, quiet: 3, favLead: 2, favD: 2, firstStrong: 60,
    spotW: [0.4, 0.15, 0.15, 0.15, 0.15], cornerIn: 1, lineIn: 0.8, farY: 16, postY: 6, quietRun: [5, 10],
    joinR: { pelna: 35, cicha: 15 }, cbFar: 50, asst: 15, ring: [1.2, 2.6], gkJoin: [88, 0.3], gkRunX: 8, vGkRun: 0.6,
    vS: { wielka: 0.85, pierwsza: 0.65, pelna: 0.65, cicha: 0.4, pospiech: 0.95 }, vM: { wielka: 0.8, pierwsza: 0.6, pelna: 0.6, cicha: 0.5 },
    vBack: [0.35, 0.3, 0.25], vOpp: 0.28, vKick: 0.4, vGk: [0.28, 0.9], reach: 2.5, arriveR: 1.5, maxT: 40, backMax: 45,
    hug: { wielka: [18, 26], pierwsza: [5, 8], pelna: [5, 8], cicha: [3, 5], brak: [0, 0], pospiech: [0, 0] },
    ready: { wielka: [2, 4], pierwsza: [2, 4], pelna: [2, 4], cicha: [1, 3], brak: [4, 8], pospiech: [0, 1] }, varMin: 15,
    shirt: { wielka: 0.025, pierwsza: 0.005, pelna: 0.005 }, opaLo: [6, 1.8], opaHi: [15, 0.5], agrHi: [15, 1.3], yelK: 0.3 },
  // Strumienie losowe (krok 1 planu, dziennik Dec 16, 2026; tylko przy przepływie): osobny generator dla każdego obszaru
  // meczu (decyzje, ruch, pojedynki i sędzia, wykonanie podań i strzałów, bramkarz, stałe fragmenty, cieszynki), każdy
  // z ziarna meczu i nazwy obszaru. Nowe losowanie w jednym obszarze nie przesuwa liczb pozostałych obszarów. Te same
  // reguły i liczby; ten sam mecz dla tego samego ziarna. Wyłączony albo bez przepływu: jeden generator jak dotąd (bit w bit).
  strumienie: true,
  fl: {
    // Percepcja. Pole widzenia: viewHalf st. w każdą stronę od ustawienia ciała (to, co przed sobą i kątem oka; za
    // plecami tylko po obejrzeniu się); zasięg viewR[0] + viewR[1] x (WIZ - 10) m w granicach viewR[2]-viewR[3] (dobry
    // rozgrywający rozpoznaje dalekiego partnera); rywala tuż za plecami (feelR m) czuje się zawsze (kontakt, krzyk
    // partnera „masz plecy”). [SZAC]
    viewHalf: 110, viewR: [40, 1.5, 25, 55], feelR: 4,
    // Obejrzenie się (pełny obraz 360 st.) przy decyzji z szansą scan[0] + scan[1] x (WIZ - 10) - scan[2] x presja,
    // w granicach scan[3]-scan[4] (pod naciskiem rywala nie ma czasu się rozejrzeć). [SZAC]
    scan: [0.6, 0.03, 0.15, 0.15, 0.85],
    // Opóźnienie reakcji: czas reakcji z M1 (DEC, PRA) x (1 + lagP x presja x (1 - lagOpa x (OPA - 10))); widziany stan
    // jest stanem sprzed tylu sekund (historia histN kroków). Zawodnik niewidziany: ostatnia znana pozycja przesunięta
    // o memExt x prędkość x wiek (najwyżej memAge s: zawodnik zakłada, że rywal biegnie dalej tak samo, ale nie dłużej
    // niż sekundę), po memForget s zapominany. [SZAC]
    // lagP 0,3 -> 0,15 (dziennik Dec 13): pod presją zawodnik reaguje trochę wolniej, ale przy 0,3 obraz rywali był tak
    // spóźniony, że podania po ziemi wchodziły w zamknięte linie (przechwyty dwa razy częściej niż bez przepływu). [SZAC]
    lagP: 0.15, lagOpa: 0.04, histN: 8, memExt: 1, memAge: 1, memForget: 30,
    // Decyzja z piłką: jedna skala użyteczności, U = szansa x zysk - (1 - szansa) x strata + skłonność rodzaju.
    // Zysk podania: pass[0] (piłka zostaje u nas) + pass[1] x przyrost (do 25 m) + pass[2] x zagrożenie celu (0-1) +
    // pass[3] x ruch odbiorcy (v / 4 m/s); strata: loss[0] + loss[1] x zagrożenie rywala w miejscu straty (strata pod
    // własną bramką kosztuje kilka razy więcej niż pod bramką rywala). Zwrot do podającego -ret. [SZAC]
    // loss[0] 0,5 -> 0,6 (dziennik Dec 13): strata kosztuje co najmniej tyle, ile daje utrzymanie piłki (pass[0] 0,58),
    // bo po stracie rywal ma jeszcze kontrę; przy 0,5 podający ryzykował za dużo (oczekiwał 83 % celnych, wychodziło 80 %). [SZAC]
    pass: [0.58, 0.35, 0.3, 0.15], loss: [0.6, 2.5], ret: 0.25, bLong: -0.1, bThrough: 0.05, cand: 6,
    // Strzał: uShot + kXg x xG x (1 - kBlk x blok); blok z rywali widzianych na linii strzału (do blockR m, szansa
    // blockP); zawodnik strzela też przez nogi obrońcy (kBlk < 1), do shotMax m. [SZAC]
    // shotMax 30 -> 28 (dziennik Dec 13, druga poprawka): z 26-30 m padało ok. 6,5 strzału na mecz (bez przepływu ok. 4),
    // celnych ok. 17 %, reszta głównie na rzut od bramki; z tak daleka strzela się rzadko, częściej gra się dalej. [SZAC]
    uShot: 0, kXg: 15, shotMax: 28, kBlk: 0.3,
    // Wybór strzału (dziennik Dec 17): strzał nie był niczym obciążony, więc z 20-28 m strzelano zamiast podać w pole
    // karne (ok. 58 % strzałów spoza pola karnego, w lidze ok. 40 %). Nieudany strzał to strata piłki: shotMiss x (1 - xG);
    // od shotFar m (pełna kara 8 m dalej) nacisk rywala odbiera chęć strzału: shotP x presja. Zero = jak dotąd. [SZAC]
    // Mocniej (shotMiss 0,15-0,3) strzałów z daleka ubywa szybciej, ale rzuty od bramki spadają poniżej 14 na mecz,
    // a gole rosną ponad 3 (strzały przechodzą w pole karne). Remisy spadają o ok. 2,5 pkt (ok. 22 %, pasmo 23-33):
    // lepsze ustawienie częściej wygrywa, gdy decyduje gra w polu karnym; stan meczu w końcówce tego nie zmienia. [SZAC]
    shotMiss: 0.1, shotFar: 22, shotP: 0.3,
    // Warstwa A (dziennik Dec 18, 2026, ekspert piłkarski; match.js flowDecide): z farD m i dalej strzał tylko bez
    // lepszego podania w pole karne (użyteczność podania, prostopadłego albo dośrodkowania z celem w polu karnym wyższa
    // niż strzał - farPass), z miejscem (najbliższy widziany rywal od farSpace m) i z kątem (odchylenie od osi bramki
    // do farAng - farAngK x (d - farD) st.). farD 0 = bez reguły. [SZAC]
    farD: 0, farPass: 0, farSpace: 0, farAng: 90, farAngK: 0, farSpaceN: 0, farSpD: 25,
    // Miękka kara zamiast usunięcia (dziennik Dec 22, 2026): strzał niespełniający warunku zostaje z użytecznością
    // x farMul (0 = usunięcie z listy opcji). Celność (match.js shoot): strzał nogą z gry z szansą accK x (accLo
    // + (1 - accLo) x min(d / accD, 1)) x presja / 1,5 leci obok bramki (pośpiech pod naciskiem, z bliska słabiej);
    // accK 0 = jak dotąd. [SZAC]
    farMul: 0, accD: 11, accLo: 1, accK: 0,
    // Wejście w pole karne po odebranym strzale (farMul 0; dziennik Dec 22, 2026, ekspert): podanie, prostopadłe
    // i dośrodkowanie z celem w polu karnym oraz prowadzenie do 30 st. od osi bramki (wolna droga od 3 m) dostają
    // boxBon x użyteczność odebranego strzału; przez boxBonT s partner przy piłce boxBonK x. boxBon 0 = bez premii. [SZAC]
    // Prostopadłe i długie górą dostają boxThr x premia (piłka za linię obrony częściej kończy się spalonym). Wybicie dośrodkowania
    // głową we własnym polu karnym przy rywalu bliżej niż headOutR m wychodzi na rożny z szansą wyższą o headOutPr. [SZAC]
    // boxLine: podanie bez premii, gdy odbiorca stoi bliżej niż boxLine m przed widzianą linią spalonego (0 = bez warunku).
    // penK: szansa faulu przy odbiorze we własnym polu karnym x penK (obrońca wchodzi ostrożniej; 1 = jak dotąd). [SZAC]
    boxBon: 0, boxBonT: 3, boxBonK: 0.3, boxThr: 1, boxCross: 1, headOutPr: 0, headOutR: 1.5, boxLine: 0, penK: 1,
    // Strzał z nearD m do farD m: przy rywalu bliżej niż nearSpace m albo kącie ponad nearAng st. użyteczność x nearMul,
    // opcje w pole karne + nearBon x użyteczność strzału (nearMul 0 = bez reguły). Atak pozycyjny (posiadanie od posT s):
    // napastnik czeka najmniej posLine m przed linią spalonego (posLine 0 = jak dotąd). [SZAC]
    nearD: 16.5, nearSpace: 1.5, nearAng: 40, nearMul: 0, nearBon: 0, posT: 8, posLine: 0,
    // Błąd oceny linii spalonego przez podającego przy przepływie (m; 0 = jak bez przepływu, C.offSd). [SZAC]
    offSd: 0,
    // Warstwa B (dziennik Dec 18, 2026; match.js shoot, keeper.js resolveShot ctx.reachAdj): zapas zasięgu bramkarza
    // przy strzale z gry zmieniony o gkB[0] + gkB[1] x czas na reakcję (s), czas = odległość / prędkość strzału
    // x (1 + odchylenie od osi bramki / 90 st.); poziom i nachylenie dopasowane do zapisu strzałów. [0, 0] = jak dotąd. [SZAC]
    gkB: [0, 0],
    // Dośrodkowanie: uCross + kCross x najlepsze miejsce (szansa, że nasz dojdzie przed obrońcą, x waga miejsca);
    // miejsca [ax, ay od strony piłki, waga, górą?]: bliższy słupek, dalszy słupek, 11 m, wycofanie. [SZAC]
    // Dalszy słupek [99, 39] -> [98, 38,5] (dziennik Dec 13, druga poprawka): cel 7 m od linii końcowej tuż za dalszym
    // słupkiem; przy 6 m i 5 m za środkiem przelobowane dośrodkowanie częściej wychodziło na rzut od bramki (ok. 3,7 na
    // mecz, bez przepływu ok. 2,6). [SZAC]
    uCross: 0.7, kCross: 0.8, crossS: 0.6, crossTau: 0.12,
    crossSpots: [[99.5, 30.5, 1, 1], [98, 38.5, 0.9, 1], [94.5, 34, 0.8, 1], [90, 31, 0.9, 0]],
    // Błąd dośrodkowania: x (1 - crossDos x (DOS - 10)) w granicach crossK. [SZAC]
    crossDos: 0.04, crossK: [0.6, 1.4],
    // Odbiorca dośrodkowania: dośrodkowujący nie celuje w partnera, którego widzi na spalonym; ocenia linię z błędem
    // crossOff razy większym niż podający (patrzy na piłkę i w pole karne z boku, linii obrony nie ma przed sobą),
    // więc część dośrodkowań nadal kończy się spalonym (w lidze ok. 1 na mecz). [SZAC]
    crossOff: 4,
    // Prowadzenie: uCarry + kFree x wolna droga (do 15 m) - kPress x presja; drybling: szansa x zysk - strata + uDrib;
    // wybicie: uClear + kClear x zagrożenie przy własnej bramce x presja; przytrzymanie: uHold - kHoldP x presja. [SZAC]
    // uCarry 0,15 -> 0,14 (dziennik Dec 13, druga poprawka): przy wolnym partnerze piłkę częściej się podaje, niż prowadzi;
    // po krótszym zasięgu strzału podań było mniej niż 800 na mecz. [SZAC]
    uCarry: 0.14, kFree: 0.4, kCarryP: 0.3, carryLong: 0.3, uDrib: 0.45, uClear: -0.2, kClear: 0.5, uHold: 0, kHoldP: 0.25,
    holdT: 0.6,
    // Wybicie za własną linię końcową (rożny dla rywala): ax do outAx m, dalej niż outY m od osi, uOut + kOut x presja. [SZAC]
    // Dziennik Dec 13: outAx 12 -> 16,5 (cała głębokość pola karnego), kOut 0,5 -> 0,7: obrońca z boku własnego pola
    // karnego pod naciskiem chętniej wybija za linię końcową (najpierw bezpieczeństwo); ok. 2 takie rożne na mecz. [SZAC]
    outAx: 16.5, outY: 9, uOut: -0.2, kOut: 0.7,
    // Temperatura wyboru: tau0 x (1 + tauDec x (10 - DEC) / 10) x (1 + tauP x presja). [SZAC]
    tau0: 0.11, tauDec: 0.3, tauP: 0.3,
    // Wykonanie podania: wyprzedzenie odbiorcy o jego prędkość x czas lotu x lead (najwyżej leadMax m); błąd x passK x
    // (1 + bodyK x kąt ciała do kierunku podania / 180 st.) x (1 + spdK x nadwyżka prędkości ponad spd0 m/s / 5). [SZAC]
    // Cel z wyprzedzeniem najmniej leadEdge m od linii (nie wyprowadza partnera za linię), wyprzedzenie tylko przy
    // świeżym obrazie (do opóźnienia reakcji + leadFresh s); podający bierze pod uwagę partnerów widzianych w ostatnich
    // passSeen s. [SZAC]
    leadEdge: 3, passSeen: 2.5, leadFresh: 0.4,
    lead: 0.8, leadMax: 8, passK: 0.75, bodyK: 0.2, spdK: 0.3, spd0: 3,
    // Przyjęcie: presja rywali x recvP; ruch na piłkę (składowa prędkości przeciw lotowi piłki / 4 m/s, -0,5..1)
    // poprawia logit szansy o kAppr. [SZAC]
    recvP: 0.6, kAppr: 0.6,
    // Gdy adresat nie zdąży, po piłkę rusza najbliższy partner dalej niż backupGap m od adresata (bez tłoku). [SZAC]
    backupGap: 5,
    // Decyzja bez piłki co offInt s: obrona [wezwanie do pressingu, powrót, ustawienie], atak [bieg za linię, wsparcie];
    // zmęczenie obniża chęć sprintu (kFat), pracowitość (PRA) i gra bez piłki (RUC) podnoszą; bliżej piłki niż
    // trackNear m zawodnik nie wraca, tylko przeszkadza. [SZAC]
    offInt: 0.6, uCall: 0.6, uTrack: 0.2, kAhead: 0.5, uShape: 0.3, kFat: 0.4, kPra: 0.15, trackNear: 20,
    uRun: 0.05, kRuc: 0.15, kSpace: 0.3, kFreeH: 0.15, uStay: 0.5,
    // Ruch: drużyna z piłką, w drodze do celu bliżej niż openR m, nie w sprincie: ciało w połowie między kierunkiem biegu
    // a piłką (otwarte ustawienie), gdy kąt między nimi do openMax st. [SZAC]
    openR: 12, openMax: 100,
    // Ustawienie (dziennik Dec 13), tylko przy przepływie: w ustawieniu z defensywnym pomocnikiem (DP, np. 4-3-3) środkowy
    // pomocnik (ŚP, ósemka) w ataku najmniej spUp m przed linią obrony L, tyle co najniżej DP (bez przepływu L + 12, czyli
    // mógł stać głębiej niż DP z L + 16; ósemka gra przed szóstką albo na jej wysokości, nie za nią). Bez DP (np. 4-4-2)
    // dwaj ŚP to para trzymająca środek i zostają na L + 12. Kontrpressing po stracie: do cpN zawodników w promieniu
    // cpR m od piłki (bez przepływu cpR 12); 15 m to ok. 2 s sprintu, a posiadacz po odbiorze przy przepływie częściej od razu podaje
    // (ok. 55 % odbiorów kończy się podaniem w 1,6 s, bez przepływu ok. 40 %), więc doskakuje też dalszy zawodnik. [SZAC]
    spUp: 16, cpR: 15,
    // Odcinający podanie (rola cut) nie biegnie w miejsce, przy którym do cutFree m stoi już partner albo którego linię
    // odcina inny odcinający: ta linia jest już zamknięta, drugi zawodnik tylko by się na niego nałożył. [SZAC]
    cutFree: 5,
    // Rzut karny: zawodnik, którego droga do miejsca przecina łuk, obchodzi go punktami pośrednimi co penStep st. (krok
    // ok. 3,5 m wzdłuż łuku: zawodnik idzie wokół, nie przez środek; przepis: 9,15 m od punktu do gwizdka). [SZAC]
    penStep: 20,
  },
};
