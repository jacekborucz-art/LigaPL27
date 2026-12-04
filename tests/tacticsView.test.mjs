// Kadra > Skład i taktyka (src/ui/tacticsView.js): podświetlenie zmienników (data-rep) z biegłości jak w mapie pozycji
// (positionMap.js, profBand: 85, 70, 50), niedostępni jako „no”, bez wyboru brak podświetlenia; układ PC (wide)
// ze zwijaną siłą składu i pływającą kartą, telefon bez tych elementów.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createTactics } from '../src/engine/lineup.js';
import { formationById } from '../src/data/formations.js';
import { proficiency } from '../src/engine/positions.js';
import { profBand } from '../src/ui/positionMap.js';
import { renderTactics, repLevel, seasonLine, formList, colsMode, shortPlayerName } from '../src/ui/tacticsView.js';

const world = generateWorld(3);
const squad = squadOf(world, 'legia').map((p) => ({ ...p }));
const tactics = createTactics(squad, { benchSize: 9 });
const f = formationById(tactics.formation);
const byId = new Map(squad.map((p) => [p.id, p]));
const view = (o = {}) => renderTactics({ squad, tactics, sel: null, benchSize: 9, ...o });
const expected = (p, s) => (p.injuryDays > 0 || p.suspended > 0 || p.callUp || p.loanBlock || p.teamBlock || p.transfer?.hold ? 'no' : profBand(Math.round(proficiency(p, s.pos, s.side))));
/** data-rep wierszy list: Map(data-drop -> poziom). */
function rowReps(html) {
  const m = new Map();
  for (const [, drop, rep] of html.matchAll(/<li class="tp-row[^"]*" data-drop="([^"]+)"(?: data-pid="[^"]+")?(?: data-rep="(\w+)")?>/g)) m.set(drop, rep ?? null);
  return m;
}
const slotReps = (html) => [...html.matchAll(/<button class="slot-btn[^"]*"[^>]*?data-loc="(xi:\d+)"[^>]*?(?:data-rep="(\w+)")?\s+aria-pressed/g)].map(([, loc, rep]) => [loc, rep ?? null]);

test('Bez wyboru: żaden wiersz ani slot nie ma data-rep', () => {
  const html = view();
  assert.doesNotMatch(html, /data-rep=/);
  assert.doesNotMatch(html, /class="tp-rep"/);
});

test('Wybrany zawodnik z XI: ławka, spoza kadry i reszta XI dostają poziom biegłości na pozycji i stronie slotu', () => {
  const idx = f.slots.findIndex((s) => s.pos === 'ŚO');
  const s = f.slots[idx];
  const html = view({ sel: { zone: 'xi', idx } });
  const reps = rowReps(html);
  tactics.bench.forEach((id, i) => assert.equal(reps.get(`bench:${i}`), expected(byId.get(id), s), `ławka ${i}`));
  const out = squad.filter((p) => !tactics.xi.includes(p.id) && !tactics.bench.includes(p.id));
  assert.ok(out.length > 0);
  for (const p of out) assert.equal(reps.get(`out:${p.id}`), expected(p, s), `spoza kadry ${p.name}`);
  tactics.xi.forEach((id, i) => assert.equal(reps.get(`xi:${i}`), i === idx ? null : expected(byId.get(id), s), `XI ${i}`));
  // poziomy z odznakami i liczba w komunikacie
  const levels = [...reps.values()];
  for (const l of levels) assert.ok(l === null || ['opt', 'ok', 'weak', 'no'].includes(l));
  assert.match(html, /Pasuje: \d+, da radę: \d+, słabo: \d+\./);
  if (levels.includes('opt')) assert.match(html, /class="tp-rep">(Naturalny|Pasuje)</);
});

test('Wybrany zawodnik z ławki: sloty XI (token i wiersz) dostają poziom tego zawodnika na każdym slocie', () => {
  const p = byId.get(tactics.bench[0]);
  const html = view({ sel: { zone: 'bench', idx: 0 } });
  const reps = rowReps(html);
  f.slots.forEach((s, i) => assert.equal(reps.get(`xi:${i}`), expected(p, s), `wiersz XI ${i}`));
  const slots = slotReps(html);
  assert.equal(slots.length, f.slots.length);
  slots.forEach(([loc, rep]) => { const i = Number(loc.slice(3)); assert.equal(rep, expected(p, f.slots[i]), `token ${loc}`); });
  // ławka i spoza kadry bez poziomu (inne miejsca nie są zmiennikami wybranego)
  tactics.bench.forEach((_, i) => assert.equal(reps.get(`bench:${i}`), null));
});

test('Niedostępny zawodnik (kontuzja) jest zawsze „no”, bez odznaki; progi 85, 70, 50', () => {
  const idx = 0;
  const benchId = tactics.bench[1];
  const hurt = byId.get(benchId);
  const saved = hurt.injuryDays;
  hurt.injuryDays = 12;
  try {
    const html = view({ sel: { zone: 'xi', idx } });
    assert.equal(rowReps(html).get('bench:1'), 'no');
    assert.equal(repLevel(hurt, f.slots[idx]).b, 'no');
  } finally { hurt.injuryDays = saved; }
  const p = { pos: 'ŚO', side: null };
  assert.deepEqual(repLevel(p, { pos: 'ŚO', side: null }), { b: 'opt', v: 100, nat: true });
  assert.equal(profBand(85), 'opt'); assert.equal(profBand(84), 'ok'); assert.equal(profBand(70), 'ok');
  assert.equal(profBand(69), 'weak'); assert.equal(profBand(50), 'weak'); assert.equal(profBand(49), 'no');
});

test('Telefon bez zmian układu: bez przycisku zwijania i bez paska karty; PC: bez panelu siły składu, pływająca karta', () => {
  const pid = tactics.xi[3];
  const phone = view({ info: pid });
  assert.doesNotMatch(phone, /data-act="tstrength"/);
  assert.doesNotMatch(phone, /tcard/);
  assert.match(phone, /<h3>Siła składu<\/h3>/);
  assert.match(phone, /<dialog class="tdet" open/);
  const pc = view({ wide: true, strengthOpen: false, cards: [{ id: pid, pinned: true, slot: 0 }, { id: tactics.bench[0], pinned: false, slot: 1 }] });
  assert.doesNotMatch(pc, /Siła składu/); // PC: panel usunięty (Nov 17, 2026), telefon go zachowuje
  assert.doesNotMatch(pc, /data-act="tstrength"/);
  assert.equal((pc.match(/<dialog class="tdet tcard"/g) ?? []).length, 2);
  assert.match(pc, /data-act="tcardpin" data-id="[^"]+" aria-pressed="true"/);
  assert.match(pc, /data-act="tinfoclose" data-id="/);
  // bez pauzy em w nowych tekstach
  for (const h of [phone, pc]) assert.ok(!h.includes(String.fromCharCode(8212)));
});

test('Przycisk „Poproś asystenta”: aktywny z asystentem w sztabie, wyłączony bez niego', () => {
  const withA = view({});
  assert.match(withA, /<summary class="btn btn--quiet">Poproś asystenta</);
  for (const m of ['best', 'second', 'young', 'fresh', 'minutes']) assert.match(withA, new RegExp(`data-act="tauto" data-mode="${m}"`));
  const noA = view({ assistant: false });
  assert.match(noA, /data-act="tauto" disabled[^>]*>Poproś asystenta</);
  assert.doesNotMatch(noA, /data-mode=/);
  assert.match(noA, /Brak asystenta trenera w sztabie/);
});

test('Prośby do asystenta: drugi skład, najmłodsi, najświeżsi, najmniej grający', () => {
  const sq = squad.map((p) => ({ ...p }));
  const best = createTactics(sq, { benchSize: 9 }).xi;
  const pick = (mode, s = sq) => createTactics(s, { benchSize: 9, mode }).xi;
  const avg = (xi, fn, s = sq) => xi.map((id) => fn(s.find((p) => p.id === id))).reduce((a, b) => a + b, 0) / xi.length;
  const second = pick('second');
  assert.ok(second.filter((id) => best.includes(id)).length <= 3, 'drugi skład prawie bez podstawowych');
  assert.ok(avg(pick('young'), (p) => p.age) < avg(best, (p) => p.age) - 1, 'młodsza jedenastka');
  const tired = sq.map((p, i) => ({ ...p, fresh: i % 2 ? 100 : 70 }));
  assert.ok(avg(pick('fresh', tired), (p) => p.fresh, tired) > avg(createTactics(tired, { benchSize: 9 }).xi, (p) => p.fresh, tired));
  const played = sq.map((p) => ({ ...p, season: { ...(p.season ?? {}), min: best.includes(p.id) ? 900 : 0 } }));
  assert.ok(pick('minutes', played).filter((id) => best.includes(id)).length <= 3, 'najmniej grający zamiast podstawowych');
  for (const m of ['second', 'young', 'fresh', 'minutes']) assert.equal(new Set(pick(m)).size, 11, `${m}: 11 różnych zawodników`);
});


test('Znacznik pozycji: w pierwszym składzie pozycja i strona miejsca (np. ŚO L), na ławce pozycja i strona zawodnika', () => {
  const html = view();
  const xiTags = [...html.matchAll(/<li class="tp-row[^"]*" data-drop="xi:(\d+)"[\s\S]*?<span class="pos" data-g="\w+">([^<]+)<\/span>/g)].map(([, i, t]) => [Number(i), t]);
  assert.equal(xiTags.length, f.slots.length);
  for (const [i, t] of xiTags) {
    const s = f.slots[i];
    assert.equal(t, s.side ? `${s.pos} ${s.side}` : s.pos, `miejsce ${i}`);
  }
  assert.ok(f.slots.some((s) => s.side), 'formacja ma miejsca ze stroną');
  const bench = tactics.bench.map((id) => byId.get(id)).find((p) => p?.side);
  if (bench) assert.ok(html.includes(`>${bench.pos} ${bench.side}</span>`), 'ławka: pozycja i strona zawodnika');
});

// ---------- Kolumny list: Stan, Sezon, Forma (przełącznik pod legendą) ----------
const xiId = tactics.xi.find(Boolean);
const mkSquad = () => squad.map((p) => {
  if (p.id === xiId) {
    return {
      ...p,
      st: { L: [10, 900, 3, 2, 680, 10, 0, 0, 0], P: [2, 150, 1, 0, 130, 2, 0, 0, 0], T: [3, 270, 5, 5, 200, 3, 0, 0, 0] },
      fh: [[7.0, '2026-08-01', 'x', 'ekstraklasa', 1, 0, 1], [6.0, '2026-08-08', 'x', 'friendly', 0, 0, 1], [8.0, '2026-08-15', 'x', 'pp', 0, 1, 0]],
    };
  }
  return { ...p, st: undefined, fh: undefined, form: undefined, season: undefined };
});

test('Kolumny list: domyślnie Stan (świeżość, morale), nieznana wartość też; przełącznik zaznacza jeden tryb', () => {
  for (const cols of [undefined, 'stan', 'xyz']) {
    const html = renderTactics({ squad, tactics, sel: null, benchSize: 9, ...(cols ? { cols } : {}) });
    assert.match(html, /<div class="tac[^"]*" data-cols="stan">/);
    assert.match(html, /class="tp-cond"/);
    assert.doesNotMatch(html, /tp-cx[^"]*" role="img"/);
    assert.equal([...html.matchAll(/data-act="tcols"/g)].length, 3);
    assert.equal([...html.matchAll(/data-act="tcols" data-v="\w+" aria-pressed="true"/g)].length, 1);
  }
  assert.equal(colsMode('forma'), 'forma');
  assert.equal(colsMode('zly'), 'stan');
});

test('Kolumny list, Sezon: suma oficjalnych rozgrywek bez sparingów, bez meczów kreski, komórka w każdym wierszu', () => {
  const sq = mkSquad();
  const p = sq.find((x) => x.id === xiId);
  const s = seasonLine(p);
  assert.equal(s.apps, 12, 'sparingi (grupa T) nie liczą się');
  assert.equal(s.g, 4);
  assert.equal(s.a, 2);
  assert.ok(Math.abs(s.avg - 81 / 12 * 1) < 1 && s.avg > 6.7 && s.avg < 6.9);
  const html = renderTactics({ squad: sq, tactics, sel: null, benchSize: 9, cols: 'sezon' });
  assert.match(html, /data-cols="sezon"/);
  assert.match(html, /aria-label="Sezon: 12 meczów, 4 gole, 2 asysty, średnia ocena 6,8"/);
  assert.match(html, /aria-label="Sezon: bez meczów"/);
  assert.doesNotMatch(html, /tp-cond|tp-pct/);
  const ovr = [...html.matchAll(/class="tp-ovr"/g)].length;
  assert.equal([...html.matchAll(/class="tp-cx tp-cx--sezon[^"]*" role="img"/g)].length, ovr, 'każdy wiersz z zawodnikiem ma komórkę Sezon, OVR zostaje');
  assert.equal([...html.matchAll(/class="tp-ch"/g)].length, 3, 'nagłówek kolumn nad każdą z trzech list');
  assert.doesNotMatch(html, /class="tp-u"/, 'w komórkach same wartości, opis tylko w nagłówku');
});

test('Kolumny list, Forma: wykres tylko z meczów o stawkę, bez meczów krótki tekst', () => {
  const sq = mkSquad();
  const p = sq.find((x) => x.id === xiId);
  assert.deepEqual(formList(p).map((m) => m.r), [7.0, 8.0], 'sparing wyłączony z formy');
  const html = renderTactics({ squad: sq, tactics, sel: null, benchSize: 9, cols: 'forma' });
  assert.match(html, /data-cols="forma"/);
  assert.match(html, /aria-label="Forma: średnia ocena 7,5 z 2 ostatnich meczów, ostatnia 8,0"/);
  assert.match(html, /<svg class="tp-spk"/);
  assert.match(html, /brak meczów<\/span>/);
  assert.doesNotMatch(html, /tp-cond|tp-pct/);
});

test('Kolumny list: zawodnik bez kontraktu i bez klubu oraz stary zapis z p.form i p.season nie psują żadnego trybu', () => {
  const sq = mkSquad().map((p, i) => (i === 0 ? { ...p, clubId: null, contract: null, st: undefined, form: [6.5, 7.5], season: { apps: 4, g: 1, a: 0, rating: 6.9 } } : p));
  for (const cols of ['stan', 'sezon', 'forma']) {
    const html = renderTactics({ squad: sq, tactics, sel: null, benchSize: 9, cols });
    assert.match(html, new RegExp(`data-cols="${cols}"`));
  }
  assert.deepEqual(seasonLine(sq[0]), { apps: 4, g: 1, a: 0, avg: 6.9 });
  assert.equal(formList(sq[0]).length, 2);
});

test('Nazwisko na listach: inicjał imienia z kropką i nazwisko, pełne w title i dla czytników ekranu, nazwiska złożone bez zmian', () => {
  assert.equal(shortPlayerName({ name: 'Robbe Mertens', first: 'Robbe', last: 'Mertens' }), 'R. Mertens');
  assert.equal(shortPlayerName({ name: 'Daan van Dijk', first: 'Daan', last: 'van Dijk' }), 'D. van Dijk');
  assert.equal(shortPlayerName({ name: 'Piotr Kamiński' }), 'P. Kamiński', 'bez pól first i last: z nazwy');
  assert.equal(shortPlayerName({ name: 'Pelé' }), 'Pelé', 'jeden człon: samo nazwisko');
  assert.equal(shortPlayerName({ name: 'Żaneta Ślusarz', first: 'Żaneta', last: 'Ślusarz' }), 'Ż. Ślusarz');
  const html = renderTactics({ squad, tactics, sel: null, benchSize: 9 });
  const p = squad.find((x) => x.id === tactics.xi.find(Boolean));
  assert.ok(html.includes(`title="${p.name}"><span aria-hidden="true">${shortPlayerName(p)}</span><span class="sr">${p.name}</span>`), 'skrót widoczny, pełne imię i nazwisko w title i dla czytników');
  assert.ok(html.includes('class="tp-ch tp-ch--stan"'), 'nagłówki także w trybie Stan (widoczne od 1100 px)');
});
