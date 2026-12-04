// Ekran „Skład i taktyka”: boisko z formacją, lista „Pierwszy skład”, ławka rezerwowych i zawodnicy spoza kadry.
// Zmiany składu: przeciąganie (src/ui/tacticsDrag.js) albo wybór dwoma dotknięciami; obie drogi
// korzystają z reguł w src/ui/tacticsMoves.js. Panel atrybutów: dwuklik albo przycisk „i”.
import { FORMATIONS, formationById } from '../data/formations.js';
import { INSTRUCTIONS } from '../data/instructions.js';
import { proficiency, byPosition } from '../engine/positions.js';
import { checkTactics, AUTO_MODES } from '../engine/lineup.js';
import { GROUP, isAvailable } from '../career/squad.js';
import { moraleLabel, moraleTrend } from '../career/morale.js';
import { locKey, playerAt } from './tacticsMoves.js';
import { esc, fmtDec } from './dom.js';
import { footLabel } from './squadView.js'; // noga zawodnika (fakt karty)
import { profBand } from './positionMap.js';
import { renderPlayerCard, cardFact, barFactHtml } from './playerCard.js'; // karta wspólna z oknem zmian w meczu
import { piMarker, piSummary } from './playerInstrView.js'; // instrukcje indywidualne (docs/instrukcje-indywidualne.md)
import { playerInstrCount, arrowAllowed, arrowsFor, arrowLabel } from '../data/playerInstructions.js';
import { arrowsSvg, arrowLegendHtml, fbWarning, drawnDir } from './arrowsView.js'; // strzałki ruchu (docs/strzalki-ruchu.md)
import { formHistory, formBand } from './formChart.js'; // forma: ten sam zapis ocen co wykres na karcie zawodnika
import { statObj, sumStats } from '../season/history.js';

const band = (prof) => (prof >= 85 ? 'ok' : prof >= 60 ? 'mid' : 'bad');
const few = (n) => n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
const freeText = (n) => (n === 1 ? 'Zostało 1 miejsce' : few(n) ? `Zostały ${n} miejsca` : `Zostało ${n} miejsc`);
const matchesWord = (n) => (n === 1 ? 'mecz' : few(n) ? 'mecze' : 'meczów');
const unavailableReason = (p) => (p.injuryDays > 0 ? `kontuzja, ${p.injuryDays} dni` : p.suspended > 0 ? 'zawieszony' : p.callUp ? 'reprezentacja' : p.loanBlock ? 'mecz z klubem macierzystym' : p.teamBlock ? 'druga drużyna klubu' : '');
const freshBand = (f) => (f >= 80 ? 'good' : f >= 65 ? 'mid' : 'low');
/** Świeżość (pionowy pasek) i morale (kropka) obok nazwiska. */
function condHtml(p) {
  const f = Math.round(p.fresh ?? 95);
  const m = p.morale ?? 12;
  const t = moraleTrend(p);
  const txt = `Świeżość ${f}%, morale: ${moraleLabel(m).toLowerCase()}${t ? `, ${TREND_TXT[trendKey(t)]}` : ''}`;
  return `<span class="tp-cond" role="img" aria-label="${esc(txt)}" title="${esc(txt)}">
    <span class="tp-pct" data-b="${freshBand(f)}">${f}%</span><i class="tp-fresh" data-b="${freshBand(f)}" style="--f:${f}%"></i><span class="mdot" data-m="${m >= 14 ? 'hi' : m >= 10 ? 'mid' : 'lo'}"></span>${moraleArrow(m, t ? trendKey(t) : 'flat')}</span>`;
}
/**
 * Morale jako strzałka (PC): kierunek = trend z ostatnich tygodni (career/morale.js moraleTrend: w górę rośnie,
 * poziomo bez zmian albo bez historii, w dół spada, pionowo w dół szybki spadek), kolor = poziom (5 pasm skali 1-20).
 */
export const moraleLevel = (m) => (m >= 16 ? 5 : m >= 13 ? 4 : m >= 10 ? 3 : m >= 7 ? 2 : 1);
const ARROW_ROT = { up: -45, flat: 0, down: 45, fast: 90 };
const TREND_TXT = { up: 'rośnie', flat: 'bez zmian', down: 'spada', fast: 'szybko spada' };
const trendKey = (t) => (t.fast ? 'fast' : t.dir);
function moraleArrow(m, dir = 'flat') {
  const l = moraleLevel(m);
  return `<svg class="tp-marr" data-l="${l}" data-dir="${dir}" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" transform="rotate(${ARROW_ROT[dir]} 8 8)"/></svg>`;
}
// ---------- Kolumny list: Stan (świeżość, morale, OVR), Sezon (M, G, A, średnia), Forma (wykres ocen) ----------
export const COLS = [['stan', 'Stan', 'Świeżość, morale i ocena ogólna'], ['sezon', 'Sezon', 'Mecze, gole, asysty i średnia ocena w tym sezonie'], ['forma', 'Forma', 'Wykres ocen z ostatnich meczów']];
export const colsMode = (v) => (COLS.some(([k]) => k === v) ? v : 'stan');
const golWord = (n) => (n === 1 ? 'gol' : few(n) ? 'gole' : 'goli');
const asystaWord = (n) => (n === 1 ? 'asysta' : few(n) ? 'asysty' : 'asyst');
const avgBand = (r) => formBand(r);
const avgTxt = (r) => fmtDec(r, 1);
/** Sezon zawodnika: wszystkie oficjalne rozgrywki bez sparingów (grupa T w p.st), stare zapisy bez p.st: p.season (bez sparingów). */
export function seasonLine(p) {
  const st = p.st ?? {};
  const s = statObj(sumStats(Object.entries(st).filter(([k]) => k !== 'T').map(([, a]) => a)));
  if (!s.apps && p.season?.apps > 0) return { apps: p.season.apps, g: p.season.g ?? 0, a: p.season.a ?? 0, avg: p.season.rating > 0 ? p.season.rating : null };
  return { apps: s.apps, g: s.g, a: s.a, avg: s.avg };
}
/** Mecze o stawkę (bez sparingów), najstarszy pierwszy. */
export const formList = (p) => formHistory(p).filter((m) => m.comp !== 'friendly');
function seasonCell(p) {
  const s = seasonLine(p);
  if (!s.apps) return '<span class="tp-cx tp-cx--sezon is-none" role="img" aria-label="Sezon: bez meczów" title="Sezon: bez meczów"><span class="tp-sc"><span class="tp-v">-</span></span><span class="tp-sc"><span class="tp-v">-</span></span><span class="tp-sc"><span class="tp-v">-</span></span><span class="tp-sc tp-sc--avg"><span class="tp-v">-</span></span></span>';
  const txt = `Sezon: ${s.apps} ${matchesWord(s.apps)}, ${s.g} ${golWord(s.g)}, ${s.a} ${asystaWord(s.a)}${s.avg ? `, średnia ocena ${avgTxt(s.avg)}` : ''}`;
  return `<span class="tp-cx tp-cx--sezon" role="img" aria-label="${esc(txt)}" title="${esc(txt)}"><span class="tp-sc"><span class="tp-v">${s.apps}</span></span><span class="tp-sc"><span class="tp-v">${s.g}</span></span><span class="tp-sc"><span class="tp-v">${s.a}</span></span><span class="tp-sc tp-sc--avg"><span class="tp-v"${s.avg ? ` data-b="${avgBand(s.avg)}"` : ''}>${s.avg ? avgTxt(s.avg) : '-'}</span></span></span>`;
}
/** Mały wykres liniowy ocen (skala 4,5-9,5 jak wykres na karcie zawodnika), najnowszy po prawej. */
function sparkSvg(list) {
  const W = 56, H = 22, P = 3, n = list.length;
  const x = (i) => (n === 1 ? W / 2 : P + i * ((W - 2 * P) / (n - 1)));
  const y = (r) => P + (1 - (Math.min(9.5, Math.max(4.5, r)) - 4.5) / 5) * (H - 2 * P);
  const line = n > 1 ? `<path class="tp-spk__l" d="${list.map((m, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(m.r).toFixed(1)}`).join('')}"/>` : '';
  const dots = list.map((m, i) => `<circle class="tp-spk__d${i === n - 1 ? ' is-last' : ''}" data-b="${formBand(m.r)}" cx="${x(i).toFixed(1)}" cy="${y(m.r).toFixed(1)}" r="${i === n - 1 ? 3 : 1.5}"/>`).join('');
  return `<svg class="tp-spk" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">${line}${dots}</svg>`;
}
function formCell(p) {
  const list = formList(p);
  if (!list.length) return '<span class="tp-cx tp-cx--forma is-none" role="img" aria-label="Forma: brak meczów o stawkę" title="Forma: brak meczów o stawkę"><span class="tp-fm-none">brak meczów</span></span>';
  const avg = list.reduce((a, m) => a + m.r, 0) / list.length;
  const n = list.length;
  const txt = `Forma: średnia ocena ${avgTxt(avg)} z ${n} ${n === 1 ? 'ostatniego meczu' : 'ostatnich meczów'}, ostatnia ${avgTxt(list[n - 1].r)}`;
  return `<span class="tp-cx tp-cx--forma" role="img" aria-label="${esc(txt)}" title="${esc(txt)}">${sparkSvg(list)}<span class="tp-sc tp-sc--avg"><span class="tp-v" data-b="${avgBand(avg)}">${avgTxt(avg)}</span></span></span>`;
}
const colsCell = (p, cols) => (cols === 'sezon' ? seasonCell(p) : cols === 'forma' ? formCell(p) : condHtml(p));
/** Nazwisko na listach: pierwsza litera imienia z kropką i nazwisko („R. Mertens”); bez imienia albo z jednym członem samo nazwisko. */
export function shortPlayerName(p) {
  const parts = String(p.name ?? '').trim().split(/\s+/).filter(Boolean);
  const first = p.first && p.last ? String(p.first).trim() : parts.length > 1 ? parts[0] : '';
  const last = p.first && p.last ? String(p.last).trim() : parts.slice(1).join(' ');
  const ch = first ? [...first][0] : '';
  return ch && last && /\p{L}/u.test(ch) ? `${ch.toUpperCase()}. ${last}` : String(p.name ?? '');
}
const nameHtml = (p) => `<span class="tp-row__nm" title="${esc(p.name)}"><span aria-hidden="true">${esc(shortPlayerName(p))}</span><span class="sr">${esc(p.name)}</span></span>`;
/** Nagłówek kolumn nad listą (Sezon, Forma), te same szerokości co komórki wierszy. tail: ile przycisków stoi za wierszem (i, x). */
function colHead(cols, tail) {
  const w = (full, short, title) => `<abbr title="${esc(title)}"><span class="tp-hw">${esc(full)}</span><span class="tp-hs">${esc(short)}</span></abbr>`;
  const ovr = `<span class="tp-ovr-h">${w('OVR', 'OVR', 'Ocena ogólna (1-20)')}</span>`;
  if (cols === 'stan') return `<div class="tp-ch tp-ch--stan" data-tail="${tail}" aria-hidden="true"><span class="tp-cx tp-cx--stan"><span class="tp-hf">Świeżość</span><span class="tp-hm">Morale</span></span>${ovr}</div>`;
  const inner = cols === 'sezon'
    ? `<span class="tp-sc">${w('Mecze', 'M', 'Mecze')}</span><span class="tp-sc">${w('Gole', 'G', 'Gole')}</span><span class="tp-sc">${w('Asysty', 'A', 'Asysty')}</span><span class="tp-sc tp-sc--avg">${w('Śr.', 'Śr', 'Średnia ocena z meczów')}</span>`
    : `<span class="tp-hl">Forma</span><span class="tp-sc tp-sc--avg">${w('Śr.', 'Śr', 'Średnia ocena z tych meczów')}</span>`;
  return `<div class="tp-ch" data-tail="${tail}" aria-hidden="true"><span class="tp-cx tp-cx--${cols}">${inner}</span>${ovr}</div>`;
}
function legendHtml(cols, wide) {
  return ''; // legenda zbędna: kolumny mają nagłówki, a gracz zna oznaczenia (decyzja właściciela Dec 5, 2026)
  const ovr = '<span><b>12</b> ocena ogólna (OVR, 1-20)</span>';
  const hint = wide ? '<span>Dwuklik albo przycisk „i” otwiera kartę zawodnika</span>' : '';
  if (cols === 'sezon') return `<p class="tp-legend"><span><b>M</b> mecze</span><span><b>G</b> gole</span><span><b>A</b> asysty</span><span><b>Śr</b> średnia ocena z meczów</span>${ovr}<span>Sezon: wszystkie oficjalne rozgrywki, bez sparingów</span>${hint}</p>`;
  if (cols === 'forma') return `<p class="tp-legend"><span>${sparkSvg([{ r: 6.2 }, { r: 7.4 }, { r: 6.6 }, { r: 8.1 }])} oceny z ostatnich meczów o stawkę, najnowszy po prawej</span><span><b>6,8</b> średnia z tych meczów</span>${ovr}${hint}</p>`;
  return `<p class="tp-legend"><span><i class="tp-fresh" data-b="good" style="--f:80%"></i> świeżość${wide ? ' (kondycja w %)' : ''}</span>${wide ? `<span class="tp-cond" title="Morale: kolor to poziom (od zielonego, wysokie, do czerwonego, niskie), kierunek to trend z ostatnich tygodni (w górę rośnie, poziomo bez zmian, w dół spada)">${moraleArrow(16, 'up')}${moraleArrow(10, 'flat')}${moraleArrow(7, 'down')} morale (kolor: poziom, kierunek: trend)</span>` : '<span><span class="mdot" data-m="hi"></span> morale</span>'}<span><b>12</b> ocena ogólna (1-20)</span>${hint}</p>`;
}
const colsSwitch = (cols) => `<div class="tp-cols"><span class="tp-cols__l" id="tp-cols-l">Kolumny list</span><div class="seg tp-cols__seg" role="group" aria-labelledby="tp-cols-l">${COLS.map(([k, l, t]) => `<button type="button" data-act="tcols" data-v="${k}" aria-pressed="${k === cols}" title="${esc(t)}">${esc(l)}</button>`).join('')}</div></div>`;

const posText = (p) => `${p.pos}${p.side ? ` ${p.side}` : ''}`;
/** Znacznik miejsca w pierwszym składzie: pozycja i strona slotu (np. „ŚO L”), jak znacznik ławki (pozycja i strona zawodnika). */
export const slotText = (s) => `${s.pos}${s.side ? ` ${s.side}` : ''}`;

/** Atrybuty wspólne dla elementów, które da się przeciągnąć (dane do „ducha” pod palcem). */
const dragAttrs = (loc, p) => `data-drag="${esc(locKey(loc))}" data-gname="${esc(p.name)}" data-gpos="${esc(p.pos)}" data-gg="${GROUP[p.pos]}"`;

/**
 * Zmiennik na miejscu s (pozycja i strona slotu): pasmo biegłości jak w mapie pozycji karty
 * (opt od 85, ok od 70, weak od 50, niżej albo niedostępny: no). Tylko obliczenie do widoku, zasady gry bez zmian.
 */
export function repLevel(p, s) {
  if (!isAvailable(p)) return { b: 'no', v: 0, nat: false };
  const v = Math.round(proficiency(p, s.pos, s.side));
  return { b: profBand(v), v, nat: p.pos === s.pos && (!s.side || !p.side || p.side === 'LP' || p.side === s.side) };
}
const REP_WORD = { ok: 'da radę', weak: 'słabo' };
const repWord = (r) => (r.b === 'opt' ? (r.nat ? 'naturalny' : 'pasuje') : REP_WORD[r.b] ?? '');
const repAttr = (r) => (r ? ` data-rep="${r.b}"` : '');
const repAria = (r) => (r && r.b !== 'no' ? `, zmiennik: ${repWord(r)}` : '');
const repBadge = (r) => (r && r.b !== 'no'
  ? `<span class="tp-rep">${esc(r.b === 'opt' ? (r.nat ? 'Naturalny' : 'Pasuje') : r.b === 'ok' ? `Da radę ${r.v}%` : `Słabo ${r.v}%`)}</span>` : '');
const hitsWord = (n) => (n !== 1 && few(n) ? 'pasują' : 'pasuje');

/**
 * sel: null | loc ({ zone: 'xi'|'bench'|'out', idx?, id? }), zob. tacticsMoves.js.
 * info: id zawodnika z otwartym panelem atrybutów. msg: komunikat po ostatnim ruchu.
 * cards: otwarte karty zawodników [{ id, pinned, slot, extra }] (PC: do dwóch pływających okien; brak: jedna karta z info).
 * wide: szeroki ekran (PC od 1100 px): zwijana siła składu w kolumnie boiska, karta jako pływające okno.
 * strengthOpen: rozwinięta siła składu (tylko wide).
 * rzChips: plakietki rezerw (src/ui/reservesView.js, rzChipFn), rzStrip: pasek rezerw nad ławką (klub bez rezerw: brak).
 * analyses: { n, alert } przycisk „Analizy meczów” (src/ui/postMatchView.js analysesBadge); brak: bez przycisku.
 * Strzałki ruchu widać na boisku zawsze (rysowanie: prawy przycisk myszy, menu zawodnika; src/ui/tacticsArrows.js).
 */
export function renderTactics({ squad, tactics, sel, benchSize, info = null, msg = '', numbers = null, kit = null, infoExtra = '', rzChips = null, rzStrip = '', cards = null, wide = false, strengthOpen = true, assistant = true, analyses = null, cols = 'stan' }) {
  cols = colsMode(cols);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const f = formationById(tactics.formation);
  const check = checkTactics(tactics, squad, { benchSize });
  const selKey = locKey(sel);
  const selId = sel ? playerAt(tactics, sel) : null;
  const selPlayer = selId ? byId.get(selId) : null;
  const inXI = new Set(tactics.xi.filter(Boolean));
  const onBench = new Set(tactics.bench);
  const openCards = (cards ?? (info ? [{ id: info, pinned: false, slot: 0, extra: infoExtra }] : [])).filter((c) => byId.has(c.id));
  const openIds = new Set(openCards.map((c) => c.id));
  const pim = tactics.playerInstr ?? {};

  // ---------- Zmiennicy po wyborze: wybrane miejsce w XI -> kandydaci na to miejsce;
  // wybrany zawodnik z ławki albo spoza kadry -> miejsca w XI, na których zagra.
  const selSlot = sel?.zone === 'xi' ? f.slots[sel.idx] ?? null : null;
  const repAt = (p, slotIdx = null) => {
    if (selSlot) return p && slotIdx !== sel.idx ? repLevel(p, selSlot) : null;
    if (selPlayer && slotIdx != null) return repLevel(selPlayer, f.slots[slotIdx]);
    return null;
  };
  const tally = { opt: 0, ok: 0, weak: 0 };
  const hits = { xi: 0, bench: 0, out: 0 };
  const count = (r, zone) => { if (r && r.b in tally) { tally[r.b] += 1; if (r.b === 'opt') hits[zone] += 1; } };
  const hitsHtml = (zone) => (hits[zone] ? ` <span class="tp-sec__hits">${hits[zone]} ${hitsWord(hits[zone])}</span>` : '');

  // ---------- Strzałki ruchu: kierunek dozwolony na miejscu zawodnika (niedozwolony silnik pomija, więc go nie rysujemy)
  const dirAt = f.slots.map((s, i) => { const p = byId.get(tactics.xi[i]); return p ? drawnDir(pim[p.id], (d) => arrowAllowed(s.pos, d, s.x)) : null; });
  const arrowItems = f.slots.map((s, i) => ({ x: s.x, y: s.y, dir: dirAt[i], pos: s.pos })).filter((it) => it.dir);
  const arrowSvgHtml = arrowsSvg(arrowItems, { map: (x, y) => [x, 100 - y], vw: 68, vh: 100, id: 'tpa' });
  const fbWarn = fbWarning(arrowItems);

  // ---------- Boisko
  const slotsHtml = f.slots.map((s, i) => {
    const loc = { zone: 'xi', idx: i };
    const key = locKey(loc);
    const p = byId.get(tactics.xi[i]);
    const prof = p ? proficiency(p, s.pos, s.side) : 0;
    const isSel = selKey === key;
    const r = repAt(p, i);
    const cls = ['slot-btn', p ? `slot-btn--${band(prof)}` : 'slot-btn--empty', s.pos === 'BR' ? 'slot-btn--gk' : '', isSel ? 'is-sel' : ''].filter(Boolean).join(' ');
    const mv = dirAt[i] ? `, ruch: ${arrowLabel(dirAt[i]).toLowerCase()}` : '';
    const acts = `data-act="tslot" data-loc="${key}" data-drop="${key}" data-handle ${p ? `${dragAttrs(loc, p)} data-pid="${esc(p.id)}"${arrowsFor(s.pos, s.x).length ? ` data-sx="${s.x}" data-sy="${s.y}" data-dirs="${arrowsFor(s.pos, s.x).join(' ')}"${dirAt[i] ? ` data-adir="${dirAt[i]}"` : ''}` : ''}` : ''}${repAttr(r)} aria-pressed="${isSel}"`;
    return `<button class="${cls}" style="left:${s.x}%;top:${100 - s.y}%" ${acts}
      aria-label="${esc(slotText(s))}: ${p ? esc(p.name) : 'puste miejsce'}${p && prof < 85 ? `, poza pozycją (${prof}%)` : ''}${esc(repAria(r))}${p && pim[p.id] ? esc(`, instrukcje: ${piSummary(pim[p.id])}`) : ''}${esc(!pim[p?.id] ? mv : '')}">
      ${r && r.b !== 'no' ? `<span class="slot-btn__rep" aria-hidden="true">${r.v}%</span>` : ''}
      <span class="slot-btn__dot">${p ? (numbers?.get(p.id) ?? Math.round(p.ovr)) : '+'}</span>
      <span class="slot-btn__name">${p ? esc(p.last) : esc(s.pos)}</span>
      ${p && tactics.captain === p.id ? '<span class="slot-btn__c" aria-hidden="true">C</span>' : ''}
      ${p ? piMarker(pim[p.id], 'slot-btn__pi') : ''}
    </button>`;
  }).join('');

  // ---------- Listy
  const infoBtn = (p) => `<button class="tp-row__i" data-act="tinfo" data-id="${esc(p.id)}" aria-label="Atrybuty: ${esc(p.name)}" aria-expanded="${openIds.has(p.id)}">i</button>`;
  // Uchwyt (kropki i plakietka pozycji): za niego przeciąga się palcem, reszta wiersza przewija listę.
  const handle = (pos, g) => `<span class="tp-handle" data-handle><span class="tp-grip" aria-hidden="true"></span><span class="pos" data-g="${g}">${esc(pos)}</span></span>`;

  const xiRows = f.slots.map((s, i) => {
    const loc = { zone: 'xi', idx: i };
    const key = locKey(loc);
    const p = byId.get(tactics.xi[i]);
    const isSel = selKey === key;
    const r = repAt(p, i);
    count(r, 'xi');
    if (!p) {
      return `<li class="tp-row tp-row--empty ${isSel ? 'is-sel' : ''}" data-drop="${key}"${repAttr(r)}>
        <button class="tp-row__main" data-act="tpick" data-loc="${key}" aria-pressed="${isSel}">
          <span class="tp-handle tp-handle--none"><span class="tp-grip" aria-hidden="true"></span><span class="pos" data-g="${GROUP[s.pos]}">${esc(slotText(s))}</span></span>
          <span class="tp-row__name">Puste miejsce${repBadge(r)}</span><b></b>
        </button>
      </li>`;
    }
    const prof = proficiency(p, s.pos, s.side);
    const reason = unavailableReason(p);
    const fit = prof < 100 ? `<small class="tp-fit" data-fit="${band(prof)}">${esc(posText(p))}, ${prof}% na tej pozycji</small>` : '';
    return `<li class="tp-row ${isSel ? 'is-sel' : ''} ${reason ? 'is-off' : ''}" data-drop="${key}" data-pid="${esc(p.id)}"${repAttr(r)}>
      <button class="tp-row__main" data-act="tpick" data-loc="${key}" ${dragAttrs(loc, p)} aria-pressed="${isSel}">
        ${handle(slotText(s), GROUP[s.pos])}
        <span class="tp-row__name">${nameHtml(p)}${tactics.captain === p.id ? ' <abbr class="tp-c" title="Kapitan">C</abbr>' : ''}${piMarker(pim[p.id])}${reason ? `<small class="tp-off">${esc(reason)}</small>` : fit}${repBadge(r)}${rzChips && cols === 'stan' ? rzChips(p, { short: true }) : ''}</span>
        ${colsCell(p, cols)}<b class="tp-ovr" title="Ocena ogólna w skali 1-20">${Math.round(p.ovr)}</b>
      </button>
      ${infoBtn(p)}
    </li>`;
  }).join('');

  const row = (p, loc) => {
    const key = locKey(loc);
    const reason = unavailableReason(p);
    const isSel = selKey === key;
    const where = loc.zone;
    const r = repAt(p);
    count(r, where);
    return `<li class="tp-row ${isSel ? 'is-sel' : ''} ${reason ? 'is-off' : ''}" data-drop="${esc(key)}" data-pid="${esc(p.id)}"${repAttr(r)}>
      <button class="tp-row__main" data-act="tpick" data-loc="${esc(key)}" ${dragAttrs(loc, p)} aria-pressed="${isSel}">
        ${handle(posText(p), GROUP[p.pos])}
        <span class="tp-row__name">${nameHtml(p)}${piMarker(pim[p.id])}${reason ? `<small class="tp-off">${esc(reason)}</small>` : ''}${repBadge(r)}${rzChips && cols === 'stan' ? rzChips(p, { short: true }) : ''}</span>
        ${colsCell(p, cols)}<b class="tp-ovr" title="Ocena ogólna w skali 1-20">${Math.round(p.ovr)}</b>
      </button>
      ${infoBtn(p)}
      ${where === 'bench' ? `<button class="tp-row__x" data-act="tunbench" data-id="${esc(p.id)}" aria-label="Usuń ${esc(p.name)} z ławki">×</button>` : ''}
      ${where === 'out' ? (isAvailable(p) ? `<button class="tp-row__x" data-act="tbench" data-id="${esc(p.id)}" aria-label="Dodaj ${esc(p.name)} na ławkę">+</button>` : '<span class="tp-row__x tp-row__x--none" aria-hidden="true"></span>') : ''}
    </li>`;
  };
  const free = Math.max(0, benchSize - tactics.bench.length);
  // Ławka według pozycji (od bramkarza), indeksy miejsc bez zmian (przenoszenie i zamiany działają jak dotąd)
  const bench = tactics.bench.map((id, i) => [byId.get(id), i]).filter(([p]) => p).sort(([a], [b]) => byPosition(a, b))
    .map(([p, i]) => row(p, { zone: 'bench', idx: i })).join('');
  const benchAdd = free ? `<li class="tp-row tp-add" data-drop="benchAdd">
      <button class="tp-row__main" data-act="tpick" data-loc="benchAdd">
        <span class="tp-add__plus" aria-hidden="true">+</span>
        <span class="tp-row__name">Wolne miejsce na ławce<small>${freeText(free)}</small></span>
      </button>
    </li>` : '';
  const out = squad.filter((p) => !inXI.has(p.id) && !onBench.has(p.id))
    .sort((a, b) => Number(isAvailable(b)) - Number(isAvailable(a)) || byPosition(a, b)).map((p) => row(p, { zone: 'out', id: p.id })).join('');

  const repSum = sel && (tally.opt || tally.ok || tally.weak) ? ` Pasuje: ${tally.opt}, da radę: ${tally.ok}, słabo: ${tally.weak}.` : '';
  const status = msg || (selPlayer
    ? `Wybrano: ${selPlayer.name}. Wskaż miejsce, na które ma przejść, albo zawodnika do zamiany.${repSum}`
    : sel?.zone === 'xi' ? `Wybrano puste miejsce (${f.slots[sel.idx]?.pos}). Wskaż zawodnika z listy.${repSum}`
      : fbWarn || (`Przeciągnij zawodnika na inne miejsce albo dotknij dwóch miejsc po kolei. Dwuklik na nazwisku pokazuje atrybuty, prawy przycisk albo przytrzymanie nazwiska: więcej opcji${wide ? ', a prawy przycisk przytrzymany i przeciągnięty od zawodnika na boisku rysuje strzałkę ruchu' : ' (w tym „Ruch w ataku”)'}.`));

  // ---------- Siła składu (PC: zwijana w kolumnie boiska, błędy składu zawsze widoczne nad zwijaną częścią)
  const z = check.rating.zones;
  const zoneList = [['Bramkarz', z.GK], ['Obrona', z.DEF], ['Pomoc', z.MID], ['Atak', z.ATT]];
  const notesHtml = `${check.errors.length ? `<div class="notice notice--err" role="alert"><b>Skład nie przejdzie przed meczem:</b><ul class="plain">${check.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
        ${check.warnings.length ? `<div class="notice"><ul class="plain">${check.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}`;
  // PC: panel „Siła składu” usunięty (decyzja właściciela Nov 17, 2026), zostają tylko błędy i ostrzeżenia składu.
  // Telefon bez zmian. strengthOpen i zoneList zostają dla telefonu.
  void strengthOpen;
  const strengthHtml = wide
    ? (notesHtml.trim() ? `<div class="tac__strength tac__notes">${notesHtml}</div>` : '')
    : `<div class="tac__strength">
        ${notesHtml}
        <h3>Siła składu</h3>
        <ul class="zones">
          ${zoneList.map(([k, v]) => `<li><span>${k}</span><span class="abar"><i data-b="${v >= 13 ? 'top' : v >= 11 ? 'good' : v >= 8 ? 'mid' : 'low'}" style="width:${Math.max(0, Math.min(100, v * 5))}%"></i></span><b>${Math.round(v)}</b></li>`).join('')}
        </ul>
      </div>`;
  const xiPlayers = tactics.xi.map((id) => byId.get(id)).filter(Boolean);
  const roleSelect = (role, label) => `<label class="role"><span>${label}</span>
    <select data-act="trole" data-role="${role}">${xiPlayers.map((p) => `<option value="${esc(p.id)}" ${tactics[role] === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`;
  // Karty zawodników: na PC pływające okna (do dwóch, w kolejności miejsc), na telefonie jedna karta jako arkusz.
  const cardsHtml = openCards.slice().sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0))
    .map((c) => renderPlayerInfo(byId.get(c.id), tactics, f, c.extra ?? '', { wide, pinned: !!c.pinned, slot: c.slot ?? 0 })).join('');

  return `
  <div class="tac${sel ? ' has-sel' : ''}" data-cols="${cols}">
    <div class="tac__form">
      <div class="chips chips--wrap" role="group" aria-label="Formacja">${FORMATIONS.map((x) => `<button class="chip" data-act="tform" data-f="${x.id}" aria-pressed="${x.id === f.id}">${esc(x.name)}</button>`).join('')}</div>
      <div class="tac__hintrow"><p class="hint" title="${esc(f.nick)}: ${esc(f.note)}">${esc(f.nick)}: ${esc(f.note)}</p><div class="tac__hintbtns"><button class="btn btn--quiet btn--sm" data-act="pi-table">Instrukcje indywidualne (${playerInstrCount(pim)})</button></div></div>
    </div>
    <div class="tac__pitch">
      <div class="pitch2" ${kit ? `style="--kit:${kit.shirt};--kit-ink:${kit.ink};--kit-trim:${kit.trim}"` : ''} role="group" aria-label="Boisko, formacja ${esc(f.name)}">${arrowSvgHtml}${slotsHtml}</div>
      ${arrowItems.length ? arrowLegendHtml() : ''}
      <p class="tac__msg${msg || fbWarn ? ' is-msg' : ''}${fbWarn && !msg ? ' is-warn' : ''}" role="status">${esc(status)}</p>
      <div class="tac__actions">
        ${assistant ? `<details class="tac__auto"><summary class="btn btn--quiet">Poproś asystenta</summary>
          <div class="tac__auto-menu" role="menu">${Object.entries(AUTO_MODES).map(([k, m]) => `<button role="menuitem" data-act="tauto" data-mode="${k}"><b>${esc(m.label)}</b><small>${esc(m.note)}</small></button>`).join('')}</div></details>`
          : '<button class="btn btn--quiet" data-act="tauto" disabled title="W sztabie nie ma asystenta trenera">Poproś asystenta</button><p class="hint">Brak asystenta trenera w sztabie (zatrudnisz go w Trening, Sztab).</p>'}
        ${analyses ? `<button class="btn btn--quiet tac__ma" data-act="ma-list"${analyses.alert ? ' data-alert="1"' : ''}>Analizy meczów${analyses.n ? ` <span class="tac__ma-n">${analyses.n}</span>` : ''}${analyses.alert ? '<span class="tac__ma-dot" aria-label="problem wraca"></span>' : ''}</button>` : ''}
        ${sel ? '<button class="btn btn--quiet" data-act="tcancel">Anuluj wybór</button>' : ''}
      </div>
      ${wide ? strengthHtml : ''}
    </div>
    <div class="tac__lists">
      <div class="tp-head">${legendHtml(cols, wide)}${colsSwitch(cols)}</div>
      <section class="tp-sec tp-sec--xi" aria-labelledby="tp-h-xi">
        <h3 id="tp-h-xi">Pierwszy skład <span class="muted">${inXI.size} z ${f.slots.length}</span>${hitsHtml('xi')}</h3>
        ${colHead(cols, 1)}<ul class="tp-list">${xiRows}</ul>
      </section>
      ${rzStrip && wide ? `<div class="tac__rz">${rzStrip}</div>` : rzStrip}
      <section class="tp-sec tp-sec--bench" aria-labelledby="tp-h-bench">
        <h3 id="tp-h-bench">Ławka rezerwowych <span class="muted">${tactics.bench.length} z ${benchSize}</span>${hitsHtml('bench')}</h3>
        ${colHead(cols, 2)}<ul class="tp-list">${bench || (free ? '' : '<li class="mail-empty">Ławka jest pusta.</li>')}${benchAdd}</ul>
      </section>
      <section class="tp-sec tp-out" data-drop="outZone" aria-labelledby="tp-h-out">
        <h3 id="tp-h-out">Poza kadrą meczową${hitsHtml('out')}</h3>
        <p class="tp-dropnote" aria-hidden="true">Upuść tutaj, żeby zdjąć zawodnika z ławki</p>
        ${colHead(cols, 2)}<ul class="tp-list">${out || '<li class="mail-empty">Wszyscy są w kadrze meczowej.</li>'}</ul>
      </section>
    </div>
    ${wide ? '' : strengthHtml}
    ${cardsHtml}
  </div>
  <section class="tpanel3 tpanel3--instr" aria-labelledby="tp-h-instr">
  <h3 id="tp-h-instr">Instrukcje</h3>
  <div class="instr">
    ${INSTRUCTIONS.map((ins) => {
      const cur = tactics.instructions[ins.id];
      const opt = ins.options.find((o) => o.id === cur);
      return `<div class="instr__row"><span class="instr__label">${esc(ins.label)}</span>
        <div class="seg2" role="radiogroup" aria-label="${esc(ins.label)}">${ins.options.map((o) => `<button data-act="tinstr" data-i="${ins.id}" data-v="${o.id}" aria-pressed="${o.id === cur}">${esc(o.label)}</button>`).join('')}</div>
        <p class="hint">${esc(opt?.text ?? '')}</p></div>`;
    }).join('')}
  </div>
  <div class="instr__pi">
    <button class="btn btn--quiet" data-act="pi-table">Instrukcje indywidualne (${playerInstrCount(pim)})</button>
    <p class="hint">Polecenie dla jednego zawodnika zamiast instrukcji drużyny, np. twardszy odbiór albo więcej dryblingu. Prawy przycisk albo przytrzymanie zawodnika: „Instrukcje zawodnika”.</p>
  </div>
  </section>
  <section class="tpanel3 tpanel3--roles" aria-labelledby="tp-h-roles">
  <h3 id="tp-h-roles">Kapitan i stałe fragmenty</h3>
  <div class="roles">${roleSelect('captain', 'Kapitan')}${roleSelect('penalty', 'Rzuty karne')}${roleSelect('freeKick', 'Rzuty wolne')}${roleSelect('corner', 'Rzuty rożne')}</div>
  </section>`;
}

/**
 * Panel atrybutów. Renderowany jako otwarty <dialog>: na szerokim ekranie (wide) pływające okno niemodalne
 * z paskiem (przeciąganie, przypięcie, zamknięcie); na węższych ekranach app.js przełącza go w okno modalne
 * (arkusz od dołu na telefonie). Wygląd karty: src/ui/playerCard.js (ten sam w oknie zmian w meczu).
 */
function renderPlayerInfo(p, tactics, f, extra = '', { wide = false, pinned = false, slot: cardSlot = 0 } = {}) {
  const slotIdx = tactics.xi.indexOf(p.id);
  const benchIdx = tactics.bench.indexOf(p.id);
  const slot = slotIdx >= 0 ? f.slots[slotIdx] : null;
  const prof = slot ? proficiency(p, slot.pos, slot.side) : null;
  const where = slot ? `Pierwszy skład: ${slot.pos}, ${prof}% na tej pozycji` : benchIdx >= 0 ? 'Ławka rezerwowych' : 'Poza kadrą meczową';
  const health = p.injuryDays > 0 ? `Kontuzja, ok. ${p.injuryDays} dni`
    : p.suspended > 0 ? `Zawieszony, ${p.suspended} ${matchesWord(p.suspended)}`
      : p.callUp ? 'Na zgrupowaniu reprezentacji' : p.loanBlock ? 'Nie zagra z klubem macierzystym (umowa wypożyczenia)' : p.teamBlock ? 'Gra w drugiej drużynie klubu (rezerwy)' : 'Do dyspozycji';
  const id = esc(p.id);
  return renderPlayerCard(p, {
    wide, slot: cardSlot, pinned: !!pinned, extra,
    closeAttrs: `data-act="tinfoclose" data-id="${id}"`, pinAttrs: `data-act="tcardpin" data-id="${id}"`,
    facts: [
      cardFact('Gdzie', esc(where)),
      ...(p.foot ? [cardFact('Noga', esc(footLabel[p.foot]))] : []), // noga: jak w profilu zawodnika
      cardFact('Stan', esc(health), !!(p.injuryDays > 0 || p.suspended > 0 || p.callUp || p.loanBlock)),
      cardFact('Świeżość', barFactHtml(p.fresh ?? 95)),
      cardFact('Ostrość', `${Math.round(p.sharp ?? 70)}%`),
      cardFact('Morale', esc(moraleLabel(p.morale ?? 12))),
    ],
  });
}
