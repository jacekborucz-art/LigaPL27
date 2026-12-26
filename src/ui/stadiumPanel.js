// Stadion w zakładce Klub, Infrastruktura: pas trybun w budowie i panel „Wygląd stadionu” (zakup elementów).
// Projekt wyglądu: docs/stadion-wyglad.md, progi i ceny: docs/stadion-integracja.md, model: src/career/stadiumSpec.js.
// Akcje: inf-el (rozwija element), inf-pick (wybór kafla, nic nie kupuje), inf-look-ask (potwierdzenie), inf-look-ok
// (zakup od razu albo wniosek), inf-view (podgląd 3D), inf-goto (przewija do karty Stadion).
// Stan widoku: ui.infGrp, infEl, infVar, infAsk ('look:element:wariant'), infMsg { date, text }.
import { esc, fmtDate } from './dom.js';
import { panel, meter } from './transfersView.js';
import { fmtZl } from '../career/transfers.js';
import { clubById } from '../data/clubs_pl.js';
import { capacityOf, infraOf, projectLabel, submitRequest, buyLook, STAGES, IREQ } from '../career/infrastructure.js';
import { ELEMENTS, PRO_LEVEL, stadiumSpec, lookQuote } from '../career/stadiumSpec.js';
import { stadiumHash } from './stadiumLink.js';
import { openStadiumPreview } from './stadiumPreview.js';

export const n0 = (x) => Math.round(x).toLocaleString('pl-PL'); // tysiące ze spacją nierozdzielającą
export const pct = (x) => `${Math.round(x * 100)}\u00a0%`;
export function addMonths(iso, n) {
  const d = new Date(`${iso.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}
export function plusDays(iso, n) {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Czas decyzji miasta prostymi słowami: 30-45 dni = „1-1,5 mies.”, 21-35 dni = „3-5 tyg.”. */
export function spanText([a, b]) {
  if (a >= 28) return `${String(Math.round(a / 30 * 2) / 2).replace('.', ',')}-${String(Math.round(b / 30 * 2) / 2).replace('.', ',')} mies.`;
  return `${Math.round(a / 7)}-${Math.round(b / 7)} tyg.`;
}
const doneShare = (p) => Math.min(1, p.m / Math.max(1, p.months));
const endOf = (p) => fmtDate(addMonths(p.start, p.months));

/** Zakończone w ostatnich 30 dniach na stadionie, z poczty klubu: { date, subject } albo null. */
function recentDone(game, id, test) {
  if (!game.date) return null;
  const key = `infra-gotowe:${id}:stadium:`;
  return (game.inbox ?? []).find((m) => m.key?.startsWith(key) && m.date <= game.date && plusDays(m.date, 30) > game.date && test(m.subject ?? '')) ?? null;
}

// ------------------------------------------------------------ Trybuny w budowie
/** Pas trybun: otwarte, zamknięte na czas robót, nowe w rusztowaniu. Pusty, gdy nie trwa rozbudowa trybun. */
export function standsBand(game, id) {
  const p = infraOf(game, id)?.proj?.stadium;
  if (p?.kind !== 'seats') return '';
  const cap = capacityOf(game, id); const closed = cap.full - cap.now; const done = doneShare(p);
  const parts = [['open', 'Otwarte', cap.now, n0(cap.now)], ['shut', 'Zamknięte na czas robót', closed, n0(closed)], ['new', 'W rusztowaniu', p.seats, `+${n0(p.seats)}`]];
  const label = `Otwarte ${n0(cap.now)} miejsc, zamknięte na czas robót ${n0(closed)}, nowe w rusztowaniu ${n0(p.seats)}`;
  const facts = [['Dziś wchodzi', n0(cap.now)], ['Po budowie', n0(cap.full + p.seats)], ['Koniec ok.', endOf(p)]];
  return panel('Rozbudowa trybun', 'good', `
      <div class="inf-stands" role="img" aria-label="${esc(label)}">${parts.filter(([, , n]) => n > 0).map(([k, , n]) => `<i data-k="${k}" style="flex-grow:${Math.round(n)}"></i>`).join('')}</div>
      <ul class="inf-stands__key">${parts.map(([k, name, , txt]) => `<li data-k="${k}"><span>${esc(name)}</span><b>${esc(txt)}</b></li>`).join('')}</ul>
      <dl class="inf-stands__facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${meter(done * 100, 'good')}
      <p class="inf-note">${esc(`${p.m} z ${p.months} mies. Klub zapłacił ${fmtZl(p.paid)} z ${fmtZl(p.club)}.`)}</p>`, { count: esc(pct(done)), cls: 'inf-band' });
}

/** Linia w karcie Stadion przez 30 dni po zakończeniu rozbudowy trybun. */
export function standsDone(game, id) {
  const m = recentDone(game, id, (s) => s.startsWith('Nowe trybuny gotowe'));
  return m ? `<p class="inf-done">${esc(`Trybuny gotowe ${fmtDate(m.date)}, stadion ma ${n0(capacityOf(game, id).full)} miejsc.`)}</p>` : '';
}

// ------------------------------------------------------------ Wygląd stadionu
const GROUPS = [
  ['Konstrukcja', ['roofType', 'roofForm', 'facade', 'cornerForm', 'track']],
  ['Wyposażenie', ['lights', 'board']],
  ['Boisko i kolory', ['surface', 'seats']],
];
const BUY = { lights: 'Kup oświetlenie', board: 'Kup tablicę', surface: 'Kup murawę', seats: 'Kup krzesełka' };
const LOCK = '<svg class="inf-lock" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M8 1a3.5 3.5 0 0 0-3.5 3.5V7H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-.5V4.5A3.5 3.5 0 0 0 8 1Zm2 6H6V4.5a2 2 0 1 1 4 0V7Z"/></svg>';
const known = (el, v) => Object.hasOwn(ELEMENTS, el ?? '') && Object.hasOwn(ELEMENTS[el].variants, v ?? '');
const same = (x, el, v) => x?.element === el && x?.variant === v;

/** Stan kafla: own, done, works, wait, locked (poziom), off (inna przeszkoda), poor, buy; tekst podpisu. */
function tileState(game, id, spec, el, v) {
  const I = infraOf(game, id); const x = ELEMENTS[el].variants[v]; const p = I.proj?.stadium; const r = I.req?.stadium;
  const q = lookQuote(game, id, el, v);
  if (spec.look[el] === v) {
    const m = recentDone(game, id, (s) => s === `Stadion, gotowe: ${projectLabel(q)}`);
    return m ? { s: 'done', txt: `gotowe ${fmtDate(m.date)}`, q } : { s: 'own', txt: 'masz to', q };
  }
  if (p?.kind === 'look' && same(p, el, v)) return { s: 'works', txt: `w budowie ${pct(doneShare(p))}`, q };
  if (r?.q?.kind === 'look' && same(r.q, el, v)) return { s: 'wait', txt: 'czeka na zgodę', q };
  if (spec.level < x.min) return { s: 'locked', txt: `od poziomu ${x.min}`, q };
  if (spec.level > x.max) return { s: 'locked', txt: `do poziomu ${x.max}`, q };
  const price = fmtZl(q.cost);
  if (q.reasons.some((t) => t !== 'Za mało pieniędzy.')) return { s: 'off', txt: price, q };
  return { s: q.missing > 0 ? 'poor' : 'buy', txt: price, q };
}

/** Szczegóły wybranego kafla: koszt, „Zostanie”, powody blokady, przycisk albo potwierdzenie. */
function detail(game, id, el, v, t, ask) {
  const E = ELEMENTS[el]; const x = E.variants[v]; const { q, s } = t;
  const I = infraOf(game, id); const c = game.finance.clubs[id]; const build = E.pay === 'build';
  const head = `<h5>${esc(x.label)}</h5>`;
  if (s === 'own' || s === 'done') return `${head}<p class="inf-note">Stadion ma ten wariant.</p>`;
  if (s === 'works') {
    const p = I.proj.stadium;
    return `${head}${meter(doneShare(p) * 100, 'good')}<p class="inf-note">${esc(`${p.m} z ${p.months} mies., koniec ok. ${endOf(p)}. Zapłacono ${fmtZl(p.paid)} z ${fmtZl(p.club)}.`)}</p>`;
  }
  if (s === 'wait') {
    const r = I.req.stadium;
    const when = r.cond ? `warunek: saldo co najmniej ${fmtZl(r.cond.minBalance)} do ${fmtDate(r.cond.by)}` : `decyzja ok. ${fmtDate(r.decideOn)}`;
    return `${head}<p class="inf-note">${esc(`${STAGES[r.stage].label}: ${when}. Wycofanie wniosku nic nie kosztuje.`)}</p><button class="btn btn--quiet btn--sm" data-act="inf-withdraw" data-track="stadium">Wycofaj wniosek</button>`;
  }
  const left = c.balance - q.club;
  const rows = [
    ['Koszt', fmtZl(q.cost)],
    ...(build ? [['Na start', fmtZl(q.upfront)], ['Potem', `${fmtZl(q.monthly)} przez ${q.months} mies.`]] : [['Płatność', 'od razu w całości']]),
    ['Płaci', 'klub w całości'],
    ['Zostanie', left >= 0 ? fmtZl(left) : `brakuje ${fmtZl(-left)}`, left < 0],
  ];
  const dl = `<dl class="tf-dl inf-dl">${rows.map(([k, val, bad]) => `<div${bad ? ' data-bad="1"' : ''}><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl>`;
  const why = q.reasons.filter((r) => r !== 'Za mało pieniędzy.');
  if (q.missing > 0) {
    const reserve = ((c.plan?.wages ?? 0) + (c.plan?.ops ?? 0)) / 12;
    why.push(build ? `Brakuje ${fmtZl(q.missing)} na pierwszą wpłatę. Bez tych pieniędzy zarząd odmówi, a odmowa blokuje też poziom stadionu i trybuny do 1 lipca.`
      : `Brakuje ${fmtZl(q.missing)}. Saldo ${fmtZl(c.balance)}, koszt ${fmtZl(q.cost)}, a w kasie musi zostać miesiąc kosztów klubu (${fmtZl(reserve)}).`);
  }
  const list = why.length ? `<ul class="inf-why" id="infWhy">${why.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : '';
  const data = `data-el="${esc(el)}" data-v="${esc(v)}"`;
  const name = build ? 'Złóż wniosek do zarządu' : v === 'none' ? 'Zamów demontaż' : BUY[el];
  let foot;
  if (s === 'locked') foot = '<button class="btn btn--quiet btn--sm" data-act="inf-goto">Pokaż kartę Stadion</button>';
  else if (!q.ok) foot = `<button class="btn btn--quiet btn--sm" disabled aria-describedby="infWhy">${esc(name)}</button>`;
  else if (ask === `look:${el}:${v}`) {
    const txt = build
      ? `${E.label}: ${x.label}, ${fmtZl(q.cost)}. Zarząd odpowie w ${IREQ.BOARD_DAYS[0]}-${IREQ.BOARD_DAYS[1]} dni, potem pozwolenie miasta ok. ${spanText(IREQ.CITY_DAYS.look)} Pierwsza wpłata (${fmtZl(q.upfront)}) dopiero w dniu startu budowy.`
      : `${E.label}: ${x.label}, ${fmtZl(q.cost)}. Po zakupie zostanie ${fmtZl(left)}. Zmiana jeszcze dziś.`;
    foot = `<div class="inf-ask" role="group" aria-label="Potwierdzenie"><p>${esc(txt)}</p><div class="inf-ask__btns"><button class="btn btn--primary btn--sm" data-act="inf-look-ok" ${data}>${build ? 'Złóż wniosek' : 'Zatwierdź zakup'}</button><button class="btn btn--quiet btn--sm" data-act="inf-cancel">Anuluj</button></div></div>`;
  } else foot = `<button class="btn btn--primary btn--sm" data-act="inf-look-ask" ${data}>${esc(name)}</button>`;
  return `${head}${dl}${list}${foot}`;
}

function elementRow(game, id, spec, el, ui) {
  const E = ELEMENTS[el]; const open = ui.infEl === el;
  const head = `<div class="inf-el__head"><p><b>${esc(E.label)}</b> <span>teraz: ${esc(E.variants[spec.look[el]].label)}</span></p>
      <button class="btn btn--quiet btn--sm" data-act="inf-el" data-el="${open ? '' : el}" data-g="${GROUPS.findIndex(([, l]) => l.includes(el))}" aria-expanded="${open}" aria-label="${esc(`${open ? 'Zwiń' : 'Zmień'}: ${E.label}`)}">${open ? 'Zwiń' : 'Zmień'}</button></div>`;
  if (!open) return `<li class="inf-el">${head}</li>`;
  const states = Object.keys(E.variants).map((v) => [v, tileState(game, id, spec, el, v)]);
  const tiles = states.map(([v, t]) => `<button class="inf-tile" data-act="inf-pick" data-el="${el}" data-v="${v}" data-s="${t.s}" aria-pressed="${ui.infVar === v}"><b>${esc(E.variants[v].label)}</b><span>${t.s === 'locked' ? LOCK : ''}${esc(t.txt)}</span></button>`).join('');
  const sel = states.find(([v]) => v === ui.infVar);
  return `<li class="inf-el" data-open="1">${head}<div class="inf-pick"><div class="inf-tiles" role="group" aria-label="${esc(`Warianty: ${E.label}`)}">${tiles}</div>
      <div class="inf-sum">${sel ? detail(game, id, el, sel[0], sel[1], ui.infAsk) : '<p class="inf-note">Wybierz wariant, żeby zobaczyć koszt.</p>'}</div></div></li>`;
}

export function lookPanel(game, id, ui = {}) {
  const spec = stadiumSpec(game, id); const I = infraOf(game, id); const c = game.finance?.clubs?.[id];
  const p = I?.proj?.stadium;
  const views = `<div class="inf-look__views"><button class="btn btn--quiet btn--sm" data-act="inf-view">Zobacz stadion</button>${p ? '<button class="btn btn--quiet btn--sm" data-act="inf-view" data-phase="after">Zobacz po budowie</button>' : ''}</div>`;
  const scale = spec.capped ? '<p class="inf-note">Widok 3D w uproszczonej skali: największy model ma ok. 25 tys. miejsc.</p>' : '';
  if (clubById(id)?.parent) return panel('Wygląd stadionu', 'good', `<p class="tf-p__txt">Rezerwy grają na obiektach pierwszej drużyny. Zmiany robi się tam.</p>${views}`, { cls: 'inf-look' });
  const msg = ui.infMsg?.text && ui.infMsg.date === game.date ? `<p class="tf-msg" role="status">${esc(ui.infMsg.text)}</p>` : '';
  const grp = ui.infGrp ?? 0;
  const busy = p ? `Trwa ${p.kind === 'look' ? 'zmiana wyglądu' : p.kind === 'seats' ? 'rozbudowa trybun' : `budowa poziomu ${p.to}`} do ok. ${endOf(p)}. Zmiany konstrukcji po jej zakończeniu.` : '';
  const info = [
    ['Loże VIP', spec.vip ? 'są, w cenie poziomu stadionu' : `od poziomu ${PRO_LEVEL}, w cenie poziomu`],
  ].map(([k, v]) => `<li class="inf-el"><div class="inf-el__head"><p><b>${esc(k)}</b> <span>${esc(v)}</span></p></div></li>`).join('');
  const groups = GROUPS.map(([name, els], i) => `<details class="inf-group"${grp === i ? ' open' : ''}><summary>${esc(name)}</summary>
      ${i === 0 && busy ? `<p class="inf-note">${esc(busy)}</p>` : ''}<ul>${els.map((el) => elementRow(game, id, spec, el, ui)).join('')}${i === 0 ? info : ''}</ul></details>`).join('');
  const rule = spec.pro ? 'Stadion jest profesjonalny: słabszych wariantów nie można wybrać.' : `Od poziomu ${PRO_LEVEL} stadion musi być profesjonalny, a słabe elementy wymienia się w cenie tego poziomu.`;
  return panel('Wygląd stadionu', 'good', `<div class="inf-look__bar"><p class="inf-note">${esc(rule)} Każda zmiana kosztuje i płaci za nią klub.</p>${views}</div>${scale}${msg}${groups}`,
    { count: c ? esc(`Saldo ${fmtZl(c.balance)}`) : null, cls: 'inf-look' });
}

/** Akcje panelu. Zwraca { ui, save } albo null, gdy to nie jest akcja wyglądu. */
export function handleLookAction(game, act, ds = {}) {
  const id = game.clubId;
  if (act === 'inf-el') {
    const el = known(ds.el, Object.keys(ELEMENTS[ds.el]?.variants ?? {})[0]) ? ds.el : null;
    return { ui: { infEl: el, infGrp: Number(ds.g) || 0, infVar: null, infAsk: null, infMsg: null } };
  }
  if (act === 'inf-view') {
    const spec = stadiumSpec(game, id, { phase: ds.phase === 'after' ? 'after' : 'now' });
    const name = clubById(id)?.name ?? '';
    openStadiumPreview({ hash: stadiumHash(spec), title: `Stadion: ${name}${ds.phase === 'after' ? ', po budowie' : ''}, ${n0(spec.capacity.full)} miejsc${spec.capped ? ' (widok w uproszczonej skali)' : ''}` });
    return { ui: {} };
  }
  if (act === 'inf-goto') {
    if (typeof document !== 'undefined') setTimeout(() => document.querySelector('.inf-card[data-track="stadium"]')?.scrollIntoView({ block: 'start' }), 0);
    return { ui: {} };
  }
  if (!['inf-pick', 'inf-look-ask', 'inf-look-ok'].includes(act)) return null;
  if (!known(ds.el, ds.v)) return { ui: {} };
  if (act === 'inf-pick') return { ui: { infEl: ds.el, infVar: ds.v, infAsk: null, infMsg: null } };
  if (act === 'inf-look-ask') return { ui: { infEl: ds.el, infVar: ds.v, infAsk: `look:${ds.el}:${ds.v}`, infMsg: null } };
  const r = ELEMENTS[ds.el].pay === 'build' ? submitRequest(game, id, 'stadium', { element: ds.el, variant: ds.v }) : buyLook(game, id, ds.el, ds.v);
  const missing = !r.ok && r.quote?.missing > 0 ? ` Brakuje ${fmtZl(r.quote.missing)}.` : '';
  return { ui: { infAsk: null, kMsg: null, infMsg: { date: game.date, text: r.ok ? r.text : `Nie kupiono. ${r.text}${missing}` } }, save: r.ok };
}
