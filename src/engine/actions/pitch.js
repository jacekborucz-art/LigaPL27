// Silnik akcji (Etap 3, krok 0 — fundamenty, docs/silnik-akcje.md rozdz. 2.1-2.2). Geometria boiska, sektory
// i tabela zagrożenia startowa [SZAC]: dopasowanie pomiarem z samego silnika dopiero w kroku B, nie kopiowane
// z cudzych źródeł (decyzja właściciela, dziennik Etap 2).

/** Boisko 105 x 68 m, współrzędne w metrach w układzie drużyny atakującej (rozdz. 2.1). */
export const PITCH = {
  length: 105, width: 68, goalWidth: 7.32, penaltyDepth: 16.5, penaltyWidth: 40.32,
  goalAreaDepth: 5.5, penaltySpot: 11, arcRadius: 9.15,
};

/**
 * Formacje mają dziś sloty w skali 0-100 (src/data/formations.js: `x` szerokość, `y` głębia, 0 = własna bramka).
 * Przeliczenie na metry w układzie drużyny atakującej (rozdz. 2.1, szablon bazowy): ax = głębia x 1,05,
 * ay = szerokość x 0,68.
 */
export function slotToMeters(slot) {
  return { ax: clamp(slot.y, 0, 100) * 1.05, ay: clamp(slot.x, 0, 100) * 0.68 };
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

const BAND_LEN = PITCH.length / 6; // 17,5 m (rozdz. 2.2: 6 pasów)
// Granice korytarzy w metrach (rozdz. 2.2): skrzydło 0-13,84, półśrodek 13,84-26, środek 26-42, półśrodek 42-54,16,
// skrzydło 54,16-68; granice skrzydeł zgodne z liniami pola karnego.
const CORRIDOR_EDGES = [13.84, 26, 42, 54.16, PITCH.width];

/** Pas 1-6 wzdłuż ax (1 własna tercja drużyny atakującej, 6 tercja ataku / pole karne rywala). */
export function bandOf(ax) {
  return clamp(Math.floor(clamp(ax, 0, PITCH.length) / BAND_LEN) + 1, 1, 6);
}

/** Korytarz 1-5 w poprzek ay (1 i 5 skrzydła, 3 środek). */
export function corridorOf(ay) {
  const y = clamp(ay, 0, PITCH.width);
  for (let i = 0; i < CORRIDOR_EDGES.length; i++) if (y <= CORRIDOR_EDGES[i]) return i + 1;
  return CORRIDOR_EDGES.length;
}

/** Sektor (pas, korytarz, indeks 0-29) w układzie drużyny atakującej (rozdz. 2.2: 6 pasów x 5 korytarzy). */
export function sectorOf(ax, ay) {
  const band = bandOf(ax); const corridor = corridorOf(ay);
  return { band, corridor, index: (band - 1) * 5 + (corridor - 1) };
}

/** Zgodność pasa ze strefami potoku drużyny atakującej (rozdz. 2.2): 1-2 DEF, 3-4 MID, 5-6 ATT. */
export const ZONE_OF_BAND = { 1: 'DEF', 2: 'DEF', 3: 'MID', 4: 'MID', 5: 'ATT', 6: 'ATT' };

// Tabela zagrożenia startowa [SZAC] (rozdz. 2.2: od 0,005 w pasie 1 do ok. 0,25 przy polu bramkowym), tylko punkt
// odniesienia dla narzędzia pomiaru (krok 0) — dopasowanie pomiarem z silnika dopiero w kroku B.
const BAND_THREAT = [0.005, 0.012, 0.03, 0.07, 0.14, 0.25];
const CORRIDOR_WEIGHT = [0.8, 1, 1.15, 1, 0.8]; // skrzydła słabiej, środek mocniej niż średnia pasa

/** Tabela zagrożenia sektorów jako tablica 30 liczb (rozdz. 3.7), indeks = (band - 1) x 5 + (corridor - 1). */
export const THREAT_TABLE = Array.from({ length: 30 }, (_, i) => {
  const band = Math.floor(i / 5); const corridor = i % 5;
  return Math.round(BAND_THREAT[band] * CORRIDOR_WEIGHT[corridor] * 10000) / 10000;
});

/** Zagrożenie sektora we współrzędnych metrycznych drużyny atakującej. */
export function threatAt(ax, ay) {
  return THREAT_TABLE[sectorOf(ax, ay).index];
}
