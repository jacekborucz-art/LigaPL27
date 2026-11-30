// Silnik akcji (Etap 3, krok 0 — fundamenty, docs/silnik-akcje.md rozdz. 5 "Krok 0"). Wyłącznik główny ACTIONS.on:
// przy false mecz liczy się dokładnie jak dziś (M.phases = dzisiejsza PHASES z core.js, ctx.actions = false,
// shot() bez wymuszonego asystenta) — złote skróty (tests/*.golden.json) i bitGolden muszą przejść bez zmian.
// Konwencja jak ENGINE2 (src/engine/engine2.js) i TACTIX (src/engine/tactix.js): obiekt wyłączników, wersja "wszystko
// wyłączone" zamrożona do testów A/B, funkcja ustawiająca dla porównań.
export const ACTIONS = { on: false };
export const ACTIONS_OFF = Object.freeze({ on: false });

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
  // Liczba akcji w ciągu ataku pozycyjnego (rozdz. "Krok A").
  chainLen: [2, 6],
};
