// Niepowtarzalne mecze (decyzja właściciela, Nov 29, 2026): w przeglądarce do ziarna meczu dochodzi świeża losowa liczba,
// więc ten sam mecz po ponownym wczytaniu zapisu kończy się inaczej (mecz gracza i mecze w tle). Reszta świata gry
// (transfery, rozwój, kontuzje między meczami) zostaje na stałym ziarnie gry.
// W Node (testy, narzędzia) losowanie zostaje stałe, więc złote testy wyników działają jak dotąd.
// Wyłącznik: LIVE_RNG.on = false przywraca stałe ziarno także w przeglądarce.
export const LIVE_RNG = { on: typeof window !== 'undefined' };

/** Dopisek do ziarna meczu: ':<losowe>' w przeglądarce, '' w testach albo przy wyłączniku. */
export function liveSalt() {
  if (!LIVE_RNG.on) return '';
  const a = new Uint32Array(2);
  try { globalThis.crypto.getRandomValues(a); } catch { a[0] = Math.random() * 2 ** 32; a[1] = Date.now(); }
  return `:${a[0].toString(36)}${a[1].toString(36)}`;
}
