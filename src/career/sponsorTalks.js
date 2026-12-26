// Rozmowy ze sponsorami i miejsca reklamowe (docs/sponsoring.md). Umowy, zdarzenia i księgowanie: sponsors.js.
// O jedno miejsce stara się kilka firm. Każda ma ukryty najwyższy limit kwoty, otwarcie poniżej limitu, liczbę rozmów
// i ulubioną długość umowy. Żądanie do limitu firma przyjmuje, trochę ponad limit: kontruje, dużo ponad: odchodzi.
// Gracz w trybie ręcznym i dyrektor sportowy (tryb automatyczny, kluby AI) używają tych samych funkcji. Dyrektor nie
// zna limitu firmy: szacuje go z błędem zależnym od atrybutu Negocjacje.
// Moduł liczy na przekazanych danych i nie zmienia stanu gry. Wszystkie liczby [SZAC].

import { clamp } from '../core/rng.js';

export const SPONSOR = {
  on: true, // false: dawne oferty (jedna firma, trzy warianty bez rozmów), bez band i bez wpływu stadionu
  BIDS: 3, // firm w rozmowach o jedno miejsce (partner dodatkowy: 1 firma i kwota bez rozmów)
  SPREAD: 0.08, // limit firmy: wartość miejsca x K x (1 +- 0,08), jak dawny rozrzut ofert 0,92-1,08
  MARGIN: [0.05, 0.15], // pierwsza oferta o 5-15 % poniżej limitu firmy
  ROUNDS: [2, 4], // tyle razy firma usiądzie do rozmów
  STEPS: [0.03, 0.06, 0.1], // żądania: +3 %, +6 %, +10 %
  LEAVE: 0.015, // żądanie ponad limit o więcej niż 1,5 %: firma odchodzi
  COUNTER: 0.5, // kontra: połowa drogi od obecnej kwoty do limitu
  LEN_MAX: 0.08, // długość umowy na drugim końcu zakresu niż ulubiona: do -8 % kwoty
  // Błąd szacunku limitu u dyrektora: połowa szerokości widełek przy Negocjacjach 1 / 10 / 20 (kształt jak DIR.hint, węższe:
  // chodzi o kwotę rynkową, nie o oczekiwania zawodnika), z 1,645. Najlepszy dyrektor dostaje ok. 3 % więcej niż przeciętny
  EST: { w1: 0.15, w10: 0.08, w20: 0.03, z: 1.645 },
  // Normalizacja: klub w grze (prawdziwy atrybut dyrektora, rodzaj i długość umowy) uzyskuje średnio wartość miejsca, jak
  // przed rozmowami (tools/sponsorzy-kalibracja.mjs, część 2)
  K: { 1: 1.128, 3: 1.03 },
  SIZE_K: 0.985, // trzy firmy różnej wielkości: najlepsza z nich odbiega bardziej od średniej, więc niższa normalizacja
  // Gwarancja frekwencji: klub obiecuje średnią ligową widownię u siebie (część planowanej), firma płaci więcej, a za sezon
  // poniżej progu klub oddaje część rocznej kwoty. Pomiar: 27-33 % sezonów w ligach 1-3 poniżej 95 % planu, więc w średniej na zero
  EXPO: { min: 0.95, up: 0.04, fine: 0.15 },
  // Wielkość firmy. fit: roczna kwota umowy, przy której takich firm zgłasza się najwięcej (dzwon w skali logarytmicznej o
  // szerokości FIT_SD). limit: ile firma może dać wobec innych (dzielone przez średnią firm chętnych na to miejsce, więc
  // średnia kwota się nie zmienia). rounds: ile razy usiądzie do rozmów, len: strata kwoty przy niechcianej długości umowy
  SIZES: {
    local: { label: 'lokalna', fit: 60000, limit: 0.9, rounds: [3, 4], len: 0.05 },
    regional: { label: 'regionalna', fit: 400000, limit: 0.97, rounds: [2, 4], len: 0.07 },
    national: { label: 'krajowa', fit: 2000000, limit: 1.04, rounds: [2, 3], len: 0.09 },
    big: { label: 'duża', fit: 8000000, limit: 1.12, rounds: [1, 3], len: 0.11 },
  },
  FIT_SD: 1.5,
  PACK: { firms: 3, renew: 0.7 }, // firmy z nazwą w pakiecie partnerów; 1 lipca każda zostaje z szansą 70 % (jak na bandach)
  RETRY: [30, 45], // wszystkie firmy odeszły: nowe rozmowy po tylu dniach (miejsce do tego czasu puste)
  // Bandy przy boisku: część puli wydzielona z pakietu partnerów, miejsca (pakiet 6 reklam po 6 m) według poziomu stadionu.
  // Miejsca z geometrii band w tools/stadion: naprzeciw ławek 18 reklam, za bramkami 24, po stronie ławek 15, drugi rząd
  // za bramkami 24, drugi rząd dookoła. Poziomy: 1-2 jedna strona, 3-4 z bramkami, 5-6 dookoła, 7-8 drugi rząd za
  // bramkami, 9-10 drugi rząd dookoła.
  BOARDS: { share: 0.15, spots: [3, 3, 7, 7, 9, 9, 13, 13, 19, 19], renew: 0.7, sell: 0.15 },
};

/** Priorytety trybu automatycznego: co podpisuje dyrektor. goal: według celu sezonu, jak kluby AI. */
export const PRIORITIES = { goal: 'Według celu sezonu', cash: 'Najwyższa kwota', results: 'Premie za wyniki', stable: 'Długa i bezpieczna' };
export const PRIO_TEXT = {
  goal: 'Ta sama zasada co w klubach AI: walka o podium to premie, walka o utrzymanie to długa umowa, reszta to najwyższa kwota.',
  cash: 'Stała kwota na tyle lat, ile woli firma. Dyrektor bierze gwarancję frekwencji tylko wtedy, gdy stadion był w zeszłym sezonie pełniejszy od planu i nie szykuje się budowa.',
  results: 'Niższa kwota stała, ale premie za mistrzostwo, puchary, Puchar Polski i podium.',
  stable: 'Najdłuższa umowa z podwyżką co roku i najmniejszą obniżką po spadku. Bez gwarancji frekwencji.',
};
/** Rodzaj umowy (SP.VARIANTS) dla priorytetu. */
export const PRIO_VARIANT = { cash: 'fixed', results: 'bonus', stable: 'long' };

const r100 = (x) => Math.round(x / 100) * 100;

// ------------------------------------------------------------ Wielkość firmy
/** Jak chętnie firma tej wielkości stara się o umowę o wartości value na rok (0-1). */
export function sizeFit(size, value) {
  const d = Math.log(Math.max(1000, value) / SPONSOR.SIZES[size].fit) / SPONSOR.FIT_SD;
  return Math.exp(-d * d / 2);
}
/** Limit firmy wobec średniej firm chętnych na umowę o wartości value. counts: { wielkość: ile firm }. Bez wielkości: 1. */
export function sizeFactor(size, value, counts) {
  if (!SPONSOR.SIZES[size]) return 1;
  let w = 0; let s = 0;
  for (const [k, n] of Object.entries(counts)) { const x = n * sizeFit(k, value); w += x; s += x * SPONSOR.SIZES[k].limit; }
  return SPONSOR.SIZES[size].limit * w / s;
}

// ------------------------------------------------------------ Rozmowy
/** Firmy w rozmowach o miejsce. firms: [[nazwa, branża, wielkość?, mnożnik limitu?]], value: wartość miejsca na rok, range: lata umowy (od-do). */
export function makeBids(rng, value, firms, range) {
  const K = (SPONSOR.K[firms.length] ?? SPONSOR.K[3]) * (firms.length > 1 && firms.some(([, , size]) => size) ? SPONSOR.SIZE_K : 1);
  return firms.map(([name, industry, size, mul = 1], i) => {
    const Z = SPONSOR.SIZES[size];
    const max = value * K * mul * (1 + SPONSOR.SPREAD * (2 * rng.next() - 1));
    const [m0, m1] = SPONSOR.MARGIN;
    return {
      id: `b${i + 1}`, name, industry, max: r100(max), price: r100(max * (1 - m0 - rng.next() * (m1 - m0))),
      talks: firms.length > 1 ? rng.int(...(Z?.rounds ?? SPONSOR.ROUNDS)) : 0, pref: rng.int(...range), out: false, said: null,
      ...(Z ? { len: Z.len } : {}),
    };
  });
}
export const activeBids = (o) => (o.bids ?? []).filter((b) => !b.out);

/** Żądanie podwyżki o step (z SPONSOR.STEPS). Zmienia ofertę firmy; zwraca 'ok' | 'counter' | 'left' | null (koniec rozmów). */
export function askMore(b, step) {
  if (!b || b.out || b.talks <= 0 || !SPONSOR.STEPS.includes(step)) return null;
  const ask = b.price * (1 + step);
  b.talks -= 1;
  if (ask <= b.max) { b.price = r100(ask); b.said = 'ok'; }
  else if (ask <= b.max * (1 + SPONSOR.LEAVE)) { b.price = Math.max(b.price, r100(b.price + (b.max - b.price) * SPONSOR.COUNTER)); b.said = 'counter'; }
  else { b.out = true; b.said = 'left'; }
  return b.said;
}

/** Część kwoty zależna od długości umowy: 1 przy ulubionej, 1 - len na drugim końcu zakresu miejsca (len z wielkości firmy). */
export function lengthFactor(years, pref, [y0, y1], len = SPONSOR.LEN_MAX) {
  return y1 > y0 ? 1 - len * Math.abs(years - pref) / (y1 - y0) : 1;
}

/** Odchylenie szacunku limitu firmy z atrybutu Negocjacje dyrektora (1-20). */
export function estimateSd(neg) {
  const E = SPONSOR.EST; const n = clamp(neg ?? 10, 1, 20);
  return (n <= 10 ? E.w1 + (E.w10 - E.w1) * (n - 1) / 9 : E.w10 + (E.w20 - E.w10) * (n - 10) / 10) / E.z;
}

/**
 * Rozmowy prowadzone przez dyrektora: z każdą firmą po kolei, największe żądanie nie wyższe od szacunku limitu.
 * Ostatniej firmy nie ryzykuje. score(b): wartość oferty dla wybranych warunków. Zwraca najlepszą firmę.
 */
export function directorTalks(bids, neg, rng, score = (b) => b.price) {
  const sd = estimateSd(neg);
  for (const b of bids.filter((x) => !x.out)) {
    const est = b.max * (1 + rng.gauss(0, sd));
    while (b.talks > 0 && !b.out && bids.some((x) => x !== b && !x.out)) {
      const step = [...SPONSOR.STEPS].reverse().find((s) => b.price * (1 + s) <= est);
      if (!step) break;
      askMore(b, step);
    }
  }
  return bids.filter((b) => !b.out).sort((a, b) => score(b) - score(a))[0] ?? null;
}

// ------------------------------------------------------------ Bandy przy boisku
export const boardSpots = (level) => SPONSOR.BOARDS.spots[clamp(Math.round(level ?? 1), 1, 10) - 1];

/** Szansa sprzedaży jednego wolnego miejsca w miesiącu: więcej miejsc niż na start gry sprzedaje się wolniej. */
export const sellChance = (spots, spots0) => SPONSOR.BOARDS.sell * Math.min(1, spots0 / Math.max(1, spots));

/** Średnie zapełnienie band w roku w stanie ustalonym: 1 lipca zostaje renew, potem 10 miesięcy sprzedaży (sierpień-maj). */
export function boardFill(sell = SPONSOR.BOARDS.sell, renew = SPONSOR.BOARDS.renew) {
  const q = (1 - sell) ** 10;
  const july = renew * (1 - q) / (1 - renew * q);
  let sum = 0;
  for (let k = 0; k < 12; k++) sum += 1 - (1 - july) * (1 - sell) ** Math.min(10, k);
  return sum / 12;
}
