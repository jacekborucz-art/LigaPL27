// Drużyny do meczu 2D (etap 1, docs/plan-prototyp-mecz.md): jedenastka z kadry klubu w formacji (asystent składu
// z gry, src/engine/lineup.js: tylko odczyt) w formacie playMatch. Nie zmienia kadry ani stanu gry.

import { createTactics } from '../lineup.js';
import { formationById } from '../../data/formations.js';
import { fkTacticsDefault } from './freekick.js';

/**
 * Drużyna do playMatch z kadry (lista zawodników z gry: { id, name, last, attr, ... }) i formacji (id). Kondycja
 * meczowa pełna (świeżość w prototypie pomijana). tactics: instrukcje (opcje jak w grze, src/data/instructions.js:
 * { line, pressing, tempo, passing }, oraz width: narrow / normal / wide tylko w meczu 2D), ACT.match2d.tac; opcje rzutu
 * wolnego blisko bramki (fkBlock on / off, fkLie on / off, fkMark mixed / zone / man), brak = domyślne (freekick.js).
 * Zwraca { name, formation, tactics, players } (11, w kolejności slotów).
 */
export function teamFromSquad(name, squad, formation, tactics = {}) {
  const f = formationById(formation);
  const tac = createTactics(squad, { formation: f.id });
  const byId = new Map(squad.map((p) => [p.id, p]));
  const players = tac.xi.map((id, i) => {
    const p = byId.get(id);
    if (!p) return { id: `brak-${i}`, name: f.slots[i].pos, attr: {} };
    return { id: p.id, name: p.last ?? p.name, attr: p.attr ?? {}, foot: p.foot };
  });
  return { name, formation: f.id, tactics: { ...fkTacticsDefault(), ...tactics }, players };
}
