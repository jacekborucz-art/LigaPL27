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
