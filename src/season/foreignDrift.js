// Przesunięcie siły klubów zagranicznych wraz z siłą polskiej ligi (B1, decyzja eksperta Dec 15, 2026).
// L klubu zagranicznego = L z danych + foreignStrengthAdj + przesunięcie (średnia Ekstraklasy teraz minus na początku gry).
// Moduł bez importów: stan ustawia rollover (start sezonu) i ensureCareer (wczytanie zapisu), czyta uefa.js i ephemeral.js.
let drift = 0;
export function setForeignDrift(d) { drift = Number.isFinite(d) ? d : 0; }
export function foreignDrift() { return drift; }
