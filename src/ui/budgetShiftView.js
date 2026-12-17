// Klub, Finanse: przesunięcie pieniędzy między budżetem transferowym a budżetem płac (decyzja właściciela Dec 4, 2026).
// Logika i liczby: src/career/budgetShift.js. Suwak (input range #bsRange) odświeża podgląd bez przerysowania widoku
// (listener input i change w app.js wywołuje shiftLiveUpdate), gotowe kwoty: akcja bs-preset, zatwierdzenie: bs-apply.

import { esc, fmtDay } from './dom.js';
import { panel } from './transfersView.js';
import { zl } from '../career/boardRequests.js';
import { SHIFT, shiftLimits, shiftPreview, shiftBudget, limitText, zlExact, snapShift, staffShiftLimits, shiftStaff, staffPerMonth } from '../career/budgetShift.js';

const pctTxt = (x) => `${Math.round(x * 100)} %`;

/** Opis kwoty na suwaku (wartość tekstowa dla czytników ekranu i pole obok suwaka). */
export function shiftValueText(amount) {
  const a = snapShift(amount);
  const w = Math.round(Math.abs(a) / SHIFT.WEEKS);
  if (a > 0) return `Do płac: ${zlExact(a)} z budżetu transferowego, czyli +${zlExact(w)} tygodniowo`;
  if (a < 0) return `Do transferów: ${zlExact(w)} tygodniowo z budżetu płac, czyli +${zlExact(-a)}`;
  return 'Bez przesunięcia';
}

/** Wiersze podglądu skutków [etykieta, wartość]. */
export function shiftPreviewRows(game, amount, lim = shiftLimits(game)) {
  const pv = shiftPreview(game, game.clubId, amount, lim);
  if (!pv) return [];
  return [
    ['Wolny budżet transferowy po', zl(pv.free)],
    ['Budżet płac po', `${zlExact(pv.wb)} tygodniowo`],
    ['Płace do przychodów', `${pctTxt(pv.ratioNow)} teraz, ${pctTxt(pv.ratio)} po (granica ${pctTxt(SHIFT.W_MAX)})`],
  ];
}

/** Komunikat, gdy suwak stoi na granicy (pusty w środku zakresu). */
export function shiftStopText(amount, lim) {
  const a = snapShift(amount);
  if (!lim) return '';
  if (a > 0 && a >= lim.toWages) return limitText(lim.whyWages);
  if (a < 0 && -a >= lim.toTransfers) return limitText('wages');
  return '';
}

/** Blok „Do budżetu sztabu”: gotowe kwoty w obie strony, każda od razu (bs-staff z data-v, zł). */
const staffValueText = (amount) => {
  const a = snapShift(amount);
  if (a > 0) return `Do sztabu: ${zl(a)} z budżetu transferowego, +${zlExact(staffPerMonth(a))} miesięcznie w budżecie sztabu`;
  if (a < 0) return `Z sztabu do transferów: ${zlExact(staffPerMonth(-a))} miesięcznie, +${zl(-a)} do budżetu transferowego`;
  return 'Bez przesunięcia';
};

/** Wiersze podglądu dla przesunięcia do sztabu: budżet sztabu i wolny budżet transferowy po ruchu. */
function staffPreviewRows(sl, amount) {
  const a = snapShift(amount);
  const monthly = a >= 0 ? staffPerMonth(a) : -staffPerMonth(-a);
  return [
    ['Budżet sztabu po', `${zlExact(sl.budget + monthly)} miesięcznie`],
    ['Wolny budżet transferowy po', zl(Math.max(0, sl.freeTransfer - a))],
  ];
}

/** Blok „Budżet sztabu” w Finansach: suwak jak przy płacach, w miesięcznych złotych budżetu sztabu. */
export function staffShiftBlock(game) {
  const sl = staffShiftLimits(game);
  if (!sl) return '';
  if (!sl.toStaff && !sl.backMax) {
    return `<h4 class="bs__h4">Budżet sztabu</h4><p class="tf-p__txt">Budżet sztabu teraz: ${esc(zlExact(sl.budget))} miesięcznie${sl.shift > 0 ? `, w tym ${esc(zlExact(sl.shift))} z budżetu transferowego` : ''}. Teraz nie ma czego przesunąć.</p>`;
  }
  const step = SHIFT.WAGE_STEP * SHIFT.WEEKS;
  return `<h4 class="bs__h4">Budżet sztabu</h4>
    <p class="tf-p__txt">Pieniądze z budżetu transferowego zamieniają się w miesięczny budżet sztabu na 2 lata, tak jak przesunięcie do płac zamienia się w tygodniowe. Cofnąć można najwyżej to, co dodano, i nie mniej niż potrzebują obecne pensje sztabu.</p>
    <dl class="bs__now"><div><dt>Budżet sztabu teraz</dt><dd>${esc(zlExact(sl.budget))} miesięcznie</dd>${sl.shift > 0 ? `<small>${esc(`w tym ${zlExact(sl.shift)} z budżetu transferowego`)}</small>` : ''}</div></dl>
    <div class="bs__slider">
      <label for="bsStaffRange">Kwota przesunięcia do sztabu</label>
      <div class="bs__ends" aria-hidden="true"><span>Z sztabu do transferów</span><span>Do sztabu</span></div>
      <input type="range" id="bsStaffRange" min="${-sl.backMax}" max="${sl.toStaff}" step="${step}" value="0" aria-describedby="bsStaffCalc" aria-valuetext="${esc(staffValueText(0))}">
      <output class="bs__out" id="bsStaffOut" for="bsStaffRange">${esc(staffValueText(0))}</output>
    </div>
    <dl class="bs__calc" id="bsStaffCalc" aria-live="polite">${calcHtml(staffPreviewRows(sl, 0))}</dl>
    <button class="btn btn--primary bs__go" data-act="bs-staff-apply" disabled>Przesuń do sztabu</button>`;
}

/** Odświeża podgląd suwaka budżetu sztabu bez przerysowania widoku. */
export function staffLiveUpdate(root, game, value) {
  const range = root?.querySelector?.('#bsStaffRange');
  if (!range || !game) return;
  const sl = staffShiftLimits(game);
  if (!sl) return;
  const a = snapShift(value);
  const txt = staffValueText(a);
  range.setAttribute('aria-valuetext', txt);
  const out = root.querySelector('#bsStaffOut'); if (out) out.textContent = txt;
  const calc = root.querySelector('#bsStaffCalc'); if (calc) calc.innerHTML = calcHtml(staffPreviewRows(sl, a));
  const go = root.querySelector('[data-act="bs-staff-apply"]'); if (go) go.disabled = a === 0;
}

/** Akcja bs-staff-apply: kwota z suwaka (root) albo z ds.v (testy). { ui, save }. */
export function handleStaffShift(game, ds = {}, root = null) {
  const v = root?.querySelector?.('#bsStaffRange')?.value ?? ds.v ?? 0;
  const r = shiftStaff(game, Number(v));
  return { ui: { bsMsg: r.text }, save: r.ok };
}

const calcHtml = (rows) => rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');

function presetButtons(lim) {
  const btn = (v, label, sub) => `<button type="button" class="bs__preset" data-act="bs-preset" data-v="${v}" aria-pressed="${v === 0}" aria-label="${esc(`${label}, ${sub}`)}"><b>${esc(label)}</b><span>${esc(sub)}</span></button>`;
  const side = (max, sign, name) => {
    const vals = [...new Set(SHIFT.PRESETS.map((p) => snapShift(max * p)).filter((v) => v > 0))];
    return vals.map((v) => btn(sign * v, `${name} ${v === max ? 'najwięcej' : pctTxt(v / max)}`, sign > 0 ? zl(v) : `${zlExact(v / SHIFT.WEEKS)} tygodniowo`)).join('');
  };
  const toT = side(lim.toTransfers, -1, 'Do transferów');
  const toW = side(lim.toWages, 1, 'Do płac');
  return `<div class="bs__presets" role="group" aria-label="Gotowe kwoty">${toT ? `<div class="bs__pgroup">${toT}</div>` : ''}${btn(0, 'Bez zmian', 'zero')}${toW ? `<div class="bs__pgroup">${toW}</div>` : ''}</div>`;
}

function historyHtml(c) {
  const list = (c.shifts ?? []).slice(0, 5);
  if (!list.length) return '';
  const rows = list.map((s) => `<li><time>${esc(fmtDay(s.date))}</time><span>${esc(s.to === 'staff' ? (s.amount > 0 ? `Do sztabu: ${zl(s.amount)}, +${zlExact(s.annual)} rocznie` : `Z sztabu do transferów: ${zlExact(-s.annual)} rocznie, +${zl(-s.amount)}`) : s.amount > 0 ? `Do płac: ${zl(s.amount)}, +${zlExact(s.weekly)} tygodniowo` : `Do transferów: ${zlExact(-s.weekly)} tygodniowo, +${zl(-s.amount)}`)}</span></li>`).join('');
  return `<h4 class="bs__h4">Ostatnie przesunięcia</h4><ul class="tf-log bs__log">${rows}</ul>`;
}

/** Panel „Przesunięcia między budżetami” (Klub, Finanse). Bez klubu albo przy wyłączniku: pusty. ui.bsMsg: wynik. */
export function budgetShiftPanel(game, ui = {}) {
  if (!SHIFT.on || !game?.clubId) return '';
  const c = game.finance?.clubs?.[game.clubId];
  const lim = shiftLimits(game);
  if (!c || !lim) return '';
  const msg = ui.bsMsg ? `<p class="bs__msg" role="status">${esc(ui.bsMsg)}</p>` : '';
  const intro = `<p class="tf-p__txt">Bez prośby do zarządu, w obie strony. 1 mln zł budżetu transferowego to ${esc(zlExact(1e6 / SHIFT.WEEKS))} tygodniowo w płacach, i odwrotnie. Płace przy pełnym budżecie płac mogą sięgnąć najwyżej ${pctTxt(SHIFT.W_MAX)} przychodów klubu.</p>`;
  const now = `<dl class="bs__now">
    <div><dt>Wolny budżet transferowy</dt><dd>${esc(zl(lim.freeTransfer))}</dd>${lim.reservedFees ? `<small>${esc(`zarezerwowane na transfery w toku: ${zl(lim.reservedFees)}`)}</small>` : ''}</div>
    <div><dt>Budżet płac</dt><dd>${esc(`${zlExact(lim.wb)} tygodniowo`)}</dd><small>${esc(`płace ${zlExact(lim.bill)}${lim.reservedWages ? `, zarezerwowane w transakcjach w toku ${zlExact(lim.reservedWages)}` : ''}`)}</small></div>
    <div><dt>Płace do przychodów</dt><dd>${esc(pctTxt(lim.ratio))}</dd><small>${esc(`przy pełnym budżecie płac, granica ${pctTxt(SHIFT.W_MAX)}`)}</small></div>
  </dl>`;
  const limits = `<ul class="bs__limits" id="bsLimits">
    <li>${esc(`Najwięcej do płac: ${lim.toWages ? `${zl(lim.toWages)} (+${zlExact(lim.toWagesW)} tygodniowo)` : 'nic'}.`)} ${esc(lim.whyWages === 'ratio' ? `Granica: płace do ${pctTxt(SHIFT.W_MAX)} przychodów.` : 'Granica: wolny budżet transferowy.')}</li>
    <li>${esc(`Najwięcej do transferów: ${lim.toTransfers ? `${zlExact(lim.toTransfersW)} tygodniowo (+${zl(lim.toTransfers)})` : 'nic'}.`)} Tylko wolne miejsce w budżecie płac.</li>
  </ul>`;
  if (!lim.toWages && !lim.toTransfers) {
    return panel('Przesunięcia między budżetami', 'info', `${msg}${intro}${now}<p class="bs__stop">Teraz nie można niczego przesunąć.</p>${limits}${staffShiftBlock(game)}${historyHtml(c)}`, { cls: 'bs' });
  }
  const step = SHIFT.WAGE_STEP * SHIFT.WEEKS;
  const slider = `<div class="bs__slider">
    <label for="bsRange">Kwota przesunięcia</label>
    <div class="bs__ends" aria-hidden="true"><span>Do transferów</span><span>Do płac</span></div>
    <input type="range" id="bsRange" min="${-lim.toTransfers}" max="${lim.toWages}" step="${step}" value="0" list="bsTicks" aria-describedby="bsLimits" aria-valuetext="${esc(shiftValueText(0))}">
    <datalist id="bsTicks"><option value="0"></option></datalist>
    <output class="bs__out" id="bsOut" for="bsRange">${esc(shiftValueText(0))}</output>
  </div>`;
  return panel('Przesunięcia między budżetami', 'info', `${msg}${intro}${now}${slider}${presetButtons(lim)}${limits}
    <dl class="bs__calc" id="bsCalc" aria-live="polite">${calcHtml(shiftPreviewRows(game, 0, lim))}</dl>
    <p class="bs__stop" id="bsStop" role="status"></p>
    <button class="btn btn--primary bs__go" data-act="bs-apply" disabled>Przesuń</button>${staffShiftBlock(game)}${historyHtml(c)}`, { cls: 'bs' });
}

/** Odświeża podgląd po ruchu suwaka albo gotowej kwocie (bez przerysowania widoku). */
export function shiftLiveUpdate(root, game, value) {
  const range = root?.querySelector?.('#bsRange');
  if (!range || !game) return;
  const lim = shiftLimits(game);
  const a = snapShift(value);
  const txt = shiftValueText(a);
  range.setAttribute('aria-valuetext', txt);
  const out = root.querySelector('#bsOut'); if (out) out.textContent = txt;
  const calc = root.querySelector('#bsCalc'); if (calc) calc.innerHTML = calcHtml(shiftPreviewRows(game, a, lim));
  const stop = root.querySelector('#bsStop'); if (stop) stop.textContent = shiftStopText(a, lim);
  const go = root.querySelector('[data-act="bs-apply"]'); if (go) go.disabled = a === 0;
  root.querySelectorAll('.bs__preset').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === a)));
}

/** Akcja bs-apply: kwota z suwaka (root) albo z ds.v (testy). Zwraca { ui, save }. */
export function handleShiftAction(game, act, ds = {}, root = null) {
  if (act !== 'bs-apply') return { ui: {} };
  const v = root?.querySelector?.('#bsRange')?.value ?? ds.v ?? 0;
  const r = shiftBudget(game, Number(v));
  return { ui: { bsMsg: r.text, kMsg: null }, save: r.ok };
}
