// Sponsorzy klubu (zakładka Klub > Sponsorzy): tryb (sam negocjujesz albo dyrektor podpisuje), umowy, rozmowy z firmami,
// miejsca na stroju i stadionie, premie i historia zdarzeń. Model: src/career/sponsors.js, sponsorTalks.js, docs/sponsoring.md.
// Akcje: sp-mode, sp-prio (tryb i priorytet), sp-var, sp-years, sp-expo (warunki rozmów), sp-ask (żądanie podwyżki),
// sp-kit (komplet koszulki), sp-zone (strefa na stroju), sp-talks (przewiń do rozmów; przewijanie i fokus w app.js),
// sp-sign (podpis z firmą), sp-decline (odrzuć przedłużenie), sp-dir (szczegóły dogaduje dyrektor), sp-pick (oferta bez rozmów, SPONSOR.on = false).
import { esc, fmtDate, fmtDay } from './dom.js';
import { kpi, panel, meter } from './transfersView.js';
import { fmtZl } from '../career/transfers.js';
import { SEASON_YEAR } from '../config/calendar2026.js';
import {
  sponsorSummary, signOffer, signBid, delegateOffer, askBid, setTerms, setSponsorPrefs, bidDraft, yearsRange, attendanceGoal, leagueAttendance,
  lastAttendance, guaranteeBonus, countsThisSeason, autumnShortfall,
  declineRenewal, satisfaction, moodOf, canGuarantee, isAutoSlot, firmKind, firmSize, SLOT_NAMES, VARIANT_NAMES, BONUS_NAMES, SP, yearsWord, bonusText,
} from '../career/sponsors.js';
import { SPONSOR, PRIORITIES, PRIO_TEXT, renewChance } from '../career/sponsorTalks.js';
import { directorWho } from '../career/director.js';
import { KIT_SETS, clubColors, shirtSvg } from './kitPanel.js';
import { logoHtml } from './sponsorLogos.js';

const pct = (x) => `${Math.round(x * 100)} %`;
const seasonsLeft = (c) => Math.max(0, Number(c.end.slice(0, 4)) - SEASON_YEAR);

const n0 = (x) => Math.round(x).toLocaleString('pl-PL');
const sentence = (s) => s.replace(/^(Dyrektor|Zarząd)/, (w) => w.toLowerCase()); // podmiot w środku zdania

const lastText = (game) => { const l = lastAttendance(game, game.clubId); return l ? `${n0(l.avg)}${l.est ? ' według danych klubu' : ''}` : 'brak danych'; };

function clauses(c, game, s) {
  if (c.slot === 'boards') {
    return [`Zajęte ${c.spots} z ${s.boards?.spots ?? c.spots} miejsc, ${fmtZl(c.rate)} za miejsce rocznie`,
      c.fixed ? 'Wolne miejsca klub zacznie sprzedawać od nowego sezonu' : 'Wolne miejsca klub sprzedaje co miesiąc od sierpnia do maja', 'Nowy cennik co lipiec'];
  }
  const out = [];
  const b = Object.entries(c.bonuses ?? {}).filter(([, v]) => v);
  if (b.length) out.push(`Premie: ${b.map(([k, v]) => `${BONUS_NAMES[k]} ${fmtZl(v)}`).join(', ')}`);
  if (c.growth) out.push(`Co roku +${pct(c.growth)}`);
  if (c.slot === 'main' || c.slot === 'sleeve') out.push('Awans: +50 %');
  if (c.relegation) out.push(`Spadek: ${c.relegation.terminate ? `obniżka ${pct(c.relegation.cut)} albo zerwanie` : `obniżka ${pct(c.relegation.cut)}`}`);
  if (c.expo) {
    const a = leagueAttendance(game, game.clubId); const X = c.expo;
    out.push(`Próg frekwencji: średnio ${n0(X.min)} widzów w lidze u siebie. ${X.fine ? `Poniżej progu kara ${pct(X.fine)} rocznej kwoty` : `Premia po sezonie: ${fmtZl(guaranteeBonus(c))}`}`);
    out.push(`Zeszły sezon: ${lastText(game)}. ${!countsThisSeason(c) ? 'Próg liczy się od nowego sezonu' : `Ten sezon: ${a.games ? n0(a.avg) : 'jeszcze bez meczów u siebie'}`}`);
    const low = autumnShortfall(game, game.clubId).find((x) => x.c === c);
    if (low) out.push(`Uwaga, frekwencja poniżej progu.${low.need ? ` Wiosną potrzeba średnio ${n0(low.need)} widzów` : ''}`);
    if (X.miss) out.push(X.miss >= 2 && X.deep ? 'Dwa słabe sezony z rzędu: po tej umowie firma zrobi sezon przerwy' : `Ostatni sezon poniżej progu: przy przedłużeniu firma da o ${pct(SPONSOR.EXPO.cut)} mniej`);
  }
  // Ostatni sezon umowy: czy firma będzie chciała zostać
  if (SPONSOR.on && !isAutoSlot(c.slot) && c.slot !== 'extra' && seasonsLeft(c) <= 1 && !(c.expo?.miss >= 2 && c.expo.deep)) {
    const sat = satisfaction(game, game.clubId, c); const p = renewChance(sat);
    out.push(`Firma jest ${moodOf(sat)}: ${p >= 0.65 ? 'duża' : p >= 0.4 ? 'średnia' : 'mała'} szansa, że w lipcu zaproponuje przedłużenie. Liczą się wyniki i frekwencja`);
  }
  if (c.slot === 'partners' && c.firms?.length) out.push(`Firmy: ${c.firms.join(', ')}`);
  if (c.slot === 'partners') out.push('Odnawia się co lipiec');
  return out;
}

function contractRow(c, total, game, s) {
  const left = seasonsLeft(c);
  const tone = isAutoSlot(c.slot) ? 'info' : left <= 1 ? 'warn' : 'good';
  return `<li class="sp-c" data-t="${tone}">
      <div class="sp-c__head"><span><small>${esc(SLOT_NAMES[c.slot] ?? c.slot)}</small><b>${esc(c.name)}</b><small>${esc(firmKind(c))}</small></span>
        <span class="sp-c__money"><b>${fmtZl(c.annual)}</b><small>rocznie</small></span></div>
      ${meter((c.annual / Math.max(1, total)) * 100, tone)}
      <p class="sp-c__meta"><span class="tf-tag" data-k="${tone}">${esc(VARIANT_NAMES[c.variant] ?? c.variant)}</span>
        <span>do ${esc(fmtDate(c.end))}${isAutoSlot(c.slot) ? '' : `, ${left ? `${left} ${left === 1 ? 'sezon' : left <= 4 ? 'sezony' : 'sezonów'} do końca` : 'ostatni sezon'}`}</span></p>
      <p class="sp-c__cl">${clauses(c, game, s).map((x) => esc(x)).join('<br>')}</p>${KIT_PLACES.some((p) => p.slot === c.slot)
        ? `<button class="btn btn--quiet btn--sm sp-c__show" data-act="sp-zone" data-z="${KIT_PLACES.find((p) => p.slot === c.slot).id}" data-show="1" aria-label="${esc(`Pokaż na koszulce: ${c.name}`)}">Pokaż na koszulce</button>` : ''}
    </li>`;
}

function variantCard(o, k) {
  const v = o.variants[k];
  return `<div class="sp-v" data-v="${k}">
      <h4>${esc(VARIANT_NAMES[k])}</h4>
      <b class="sp-v__sum">${fmtZl(v.annual)}</b><small>rocznie, ${v.years} ${yearsWord(v.years)}</small>
      <ul>
        <li>Premie: ${esc(bonusText(v.bonuses))}</li>
        ${v.growth ? `<li>Co roku +${pct(v.growth)}</li>` : ''}
        <li>Spadek: ${v.relegation.terminate ? `obniżka ${pct(v.relegation.cut)} albo zerwanie` : `obniżka ${pct(v.relegation.cut)}`}</li>
      </ul>
      <button class="btn ${k === 'fixed' ? 'btn--quiet' : 'btn--primary'} btn--sm" data-act="sp-pick" data-o="${esc(o.id)}" data-v="${k}">Wybierz</button>
    </div>`;
}

const SAID = {
  ok: 'Zgodziła się na podwyżkę.',
  no: 'Odmówiła podwyżki, kwota zostaje bez zmian.',
  counter: 'Dała mniej, niż chciałeś. Jest blisko swojego limitu.',
  left: 'Odeszła od rozmów, bo żądanie było za wysokie.',
};
const turns = (n) => `${n} ${n === 1 ? 'tura' : 'tury'}`;
const talksLeft = (b, single, renew) => (renew ? (b.talks > 0 ? `Zostało: ${turns(b.talks)}. Po każdej firma zgadza się, odmawia albo wycofuje.` : 'Koniec tur, to jej ostatnia oferta.') : single ? 'Kwota bez negocjacji.' : b.talks > 0 ? `Usiądzie do rozmów jeszcze ${b.talks} ${b.talks === 1 ? 'raz' : 'razy'}.` : 'To jej ostatnia oferta.');

function bidRow(game, o, b) {
  if (b.out) return `<li class="sp-b" data-out="1"><span class="sp-b__who"><b>${esc(b.name)}</b><small>${esc(SAID.left)}</small></span></li>`;
  const d = bidDraft(game, game.clubId, o, b, o.terms);
  const data = `data-o="${esc(o.id)}" data-b="${esc(b.id)}"`;
  const ask = b.talks > 0 ? SPONSOR.STEPS.map((s) => `<button class="btn btn--quiet btn--sm" data-act="sp-ask" ${data} data-s="${s}" aria-label="${esc(`${b.name}: zażądaj ${pct(s)} więcej`)}">+${pct(s)}</button>`).join('') : '';
  return `<li class="sp-b">
      <span class="sp-b__who"><b>${esc(b.name)}</b><small>${esc(firmKind(b))}, najchętniej na ${b.pref} ${yearsWord(b.pref)}</small></span>
      <span class="sp-c__money"><b>${fmtZl(d.annual)}</b><small>rocznie</small></span>
      <p class="sp-b__say">${esc(`${b.said ? `${SAID[b.said]} ` : ''}${talksLeft(b, o.bids.length === 1, o.renew)}`)}${Object.keys(d.bonuses).length ? `<br>${esc(`Premie: ${bonusText(d.bonuses)}`)}` : ''}${d.expo ? `<br>${esc(`Za frekwencję: ${fmtZl(Math.round(d.annual * d.expo.up / 1000) * 1000)} po sezonie`)}` : ''}${b.miss ? `<br>${esc(`Po słabej frekwencji daje o ${pct(SPONSOR.EXPO.cut)} mniej.`)}` : ''}</p>
      <span class="sp-b__btns">${ask}<button class="btn btn--primary btn--sm" data-act="sp-sign" ${data} aria-label="${esc(`Podpisz umowę: ${b.name}`)}">Podpisz</button></span>
    </li>`;
}

/** Rozmowy o jedno miejsce: warunki umowy wspólne dla firm, lista firm z żądaniem podwyżki i podpisem. */
function talksBlock(game, o) {
  const t = o.terms; const V = SP.VARIANTS[t.v]; const [y0, y1] = yearsRange(o.slot); const id = esc(o.id);
  const E = SPONSOR.EXPO;
  const about = [V.growth ? `co roku +${pct(V.growth)}` : '', `po spadku ${V.relegation.terminate ? `obniżka ${pct(V.relegation.cut)} albo zerwanie` : `obniżka ${pct(V.relegation.cut)}`}`].filter(Boolean).join(', ');
  const expo = canGuarantee(o.slot) ? `<div class="sp-t"><button class="chip" data-act="sp-expo" data-o="${id}" aria-pressed="${t.expo}">Gwarancja frekwencji: ${t.expo ? 'tak' : 'nie'}</button>
        <small>${esc(`Premia ${pct(E.up)} kwoty po sezonie, gdy w lidze u siebie będzie średnio ${n0(attendanceGoal(game, game.clubId))} widzów (zeszły sezon: ${lastText(game)}). Poniżej progu premii nie ma, a przy przedłużeniu firma da o ${pct(E.cut)} mniej. Po dwóch słabych sezonach z rzędu może zrobić sezon przerwy.`)}</small></div>` : '';
  return `<article class="sp-o">
      <p class="sp-o__head"><b>${esc(SLOT_NAMES[o.slot] ?? o.slot)}</b><small>${esc(o.reason)} Rozmowy do ${esc(fmtDate(o.expires))}.${o.renew ? ` ${esc(`Firma jest ${moodOf(o.sat)}. Im wyższe żądanie i im dalsza tura, tym większe ryzyko, że się wycofa.`)}` : ''}</small></p>
      <div class="sp-terms">
        <div class="sp-t"><div class="seg2" role="group" aria-label="Rodzaj umowy">${Object.keys(VARIANT_NAMES).map((k) => `<button data-act="sp-var" data-o="${id}" data-v="${k}" aria-pressed="${k === t.v}">${esc(VARIANT_NAMES[k])}</button>`).join('')}</div>
          <small>${esc(`${VARIANT_NAMES[t.v]}: ${about}.`)}</small></div>
        <div class="sp-t sp-t--years" role="group" aria-label="Długość umowy"><button class="btn btn--quiet btn--sm" data-act="sp-years" data-o="${id}" data-d="-1" aria-label="Krótsza umowa"${t.years <= y0 ? ' disabled' : ''}>-</button><b>${t.years} ${yearsWord(t.years)}</b><button class="btn btn--quiet btn--sm" data-act="sp-years" data-o="${id}" data-d="1" aria-label="Dłuższa umowa"${t.years >= y1 ? ' disabled' : ''}>+</button><small>${esc(`Miejsce sprzedaje się na ${y0}-${y1} ${yearsWord(y1)}. Im dalej od ulubionej długości firmy, tym mniej płaci.`)}</small></div>
        ${expo}
      </div>
      ${o.bids.some((b) => firmSize(b.name)) && o.bids.length > 1 ? '<p class="tf-p__txt">Większe firmy mogą dać więcej, ale rzadziej siadają do rozmów i mocniej trzymają się swojej długości umowy.</p>' : ''}
      <ul class="sp-bids">${o.bids.map((b) => bidRow(game, o, b)).join('')}</ul>
      <button class="btn btn--quiet btn--sm" data-act="sp-dir" data-o="${id}">Zleć dyrektorowi</button>${o.renew ? `
      <button class="btn btn--quiet btn--sm" data-act="sp-decline" data-o="${id}">Odrzuć i szukaj innej firmy</button>` : ''}
    </article>`;
}

/** Kto rozmawia ze sponsorami: gracz albo dyrektor sportowy z priorytetem. */
function modePanel(game, P) {
  const mode = (k, label) => `<button data-act="sp-mode" data-m="${k}" aria-pressed="${P.mode === k}">${esc(label)}</button>`;
  const auto = P.mode === 'auto';
  const who = directorWho(game);
  const text = auto ? `${who} podpisuje nowe umowy w dniu, w którym przychodzą oferty. Wynik zależy od atrybutu Negocjacje. Otwarte rozmowy zamknie jutro.`
    : `Oferty czekają ${SP.OFFER_DAYS} dni na twoją decyzję. Potem ${sentence(who)} podpisze najlepszą ofertę ze stałą kwotą.`;
  const prio = auto ? `<h4 class="sp-h">Priorytet</h4><div class="seg2 sp-prio" role="group" aria-label="Priorytet dyrektora">${Object.keys(PRIORITIES).map((k) => `<button data-act="sp-prio" data-p="${k}" aria-pressed="${P.prio === k}">${esc(PRIORITIES[k])}</button>`).join('')}</div>
      <p class="tf-p__txt">${esc(PRIO_TEXT[P.prio])}</p>` : '';
  return panel('Kto rozmawia ze sponsorami', 'info', `<div class="seg2 sp-mode" role="group" aria-label="Tryb rozmów">${mode('manual', 'Sam negocjuję')}${mode('auto', 'Dyrektor podpisuje')}</div>
    <p class="tf-p__txt">${esc(text)} Podpisane umowy zostają bez zmian po zmianie trybu.</p>${prio}`, { cls: 'sp-modes' });
}

/** Miejsca poza koszulką: producent strojów i stadion (strefy na stroju są przy koszulce). */
function placesPanel(s) {
  const by = (slot) => s.contracts.find((c) => c.slot === slot);
  const row = (label, slot, free = 'wolne') => { const c = by(slot); return `<li><span>${esc(label)}</span><b>${esc(c ? c.name : free)}</b></li>`; };
  const boards = by('boards');
  return panel('Producent strojów i stadion', 'misc', `<div class="sp-places">
      <div><h4 class="sp-h">Strój</h4><ul>${row('Producent strojów', 'kit')}</ul></div>
      <div><h4 class="sp-h">Stadion</h4><ul>${row('Nazwa stadionu', 'naming', s.naming ? 'wolna' : `od ${n0(SP.NAMING_MIN_CAP)} miejsc`)}<li><span>Bandy przy boisku</span><b>${boards?.spots ?? 0} z ${s.boards.spots}</b></li></ul>
        ${meter((boards?.spots ?? 0) / Math.max(1, s.boards.spots) * 100, 'good')}</div>
    </div>
    <p class="tf-p__txt">Wyższy standard stadionu podnosi stawki za nazwę i bandy, a na poziomach 3, 5, 7 i 9 dodaje miejsca na bandach. Większą liczbę miejsc klub zapełnia dłużej. Nowe trybuny podnoszą stawki razem z frekwencją.</p>`);
}

function offerBlock(o) {
  return `<article class="sp-o">
      <p class="sp-o__head"><small>${esc(SLOT_NAMES[o.slot] ?? o.slot)}</small><b>${esc(o.name)}</b><small>${esc(o.industry)}. ${esc(o.reason)} Ważna do ${esc(fmtDate(o.expires))}.</small></p>
      <div class="sp-vars">${['fixed', 'bonus', 'long'].map((k) => variantCard(o, k)).join('')}</div>
    </article>`;
}

/** Miejsca na stroju: id jak w tools/stroje/kitdata.js (ZONES), umowa z gry. Spodenki z tyłu należą do pakietu partnerów. */
export const KIT_PLACES = [
  { id: 'chest', label: 'Pierś', slot: 'main' },
  { id: 'nape', label: 'Plecy nad numerem', slot: 'partners' },
  { id: 'back', label: 'Plecy pod numerem', slot: 'sleeve' },
  { id: 'sleeveL', label: 'Lewy rękaw', slot: 'sleeve' },
  { id: 'shorts', label: 'Spodenki przód', slot: 'partners' },
  { id: 'shortsBack', label: 'Spodenki tył', slot: 'partners' },
  { id: 'socks', label: 'Getry (opcjonalnie)', slot: 'partners' },
];
const expiring = (c) => !isAutoSlot(c.slot) && seasonsLeft(c) <= 1;

function placeDetail(p, c, game, s) {
  const talks = p.slot && s.offers.some((o) => o.slot === p.slot)
    ? '<button class="btn btn--primary btn--sm" data-act="sp-talks">Przejdź do rozmów</button>' : '';
  if (!c) {
    const why = !p.slot ? 'Żadna umowa w grze nie obejmuje tego miejsca.'
      : talks ? 'Miejsce jest wolne, a firmy czekają na rozmowę.' : 'Miejsce jest wolne i na razie nie ma ofert.';
    return `<p>${esc(why)}</p>${talks}`;
  }
  const also = KIT_PLACES.filter((x) => x.slot === c.slot && x.id !== p.id).map((x) => x.label.toLowerCase());
  return `<p class="kit-d__firm"><b>${esc(c.name)}</b><span>${esc(firmKind(c))}, ${esc((VARIANT_NAMES[c.variant] ?? c.variant).toLowerCase())}</span></p>
      <ul>${clauses(c, game, s).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      ${also.length ? `<p class="kit-d__also">${esc(`Ta sama umowa: ${also.join(', ')}.`)}</p>` : ''}${talks}`;
}

/** Koszulka i lista miejsc. Zaznaczone jest najwyżej jedno miejsce (ui.kitZone). */
function kitSection(game, ui, s) {
  const set = KIT_SETS.some(([k]) => k === ui.kitSet) ? ui.kitSet : 'home';
  const sel = ui.kitZone === 'none' ? null : KIT_PLACES.find((p) => p.id === ui.kitZone) ?? KIT_PLACES[0];
  const colors = clubColors(game.clubId);
  const setName = KIT_SETS.find(([k]) => k === set)[1];
  // Rysunek zastępczy zna tylko barwy klubu, więc pokazuje komplet główny i wyjazdowy
  const flat = !colors ? '<p class="tf-p__txt">Klub nie ma zapisanych barw.</p>'
    : set === 'home' || set === 'away' ? shirtSvg(set === 'away' ? [colors[1], colors[0]] : colors, `Koszulka, komplet ${setName.toLowerCase()}`)
      : '<p class="tf-p__txt">Podgląd tego kompletu pojawi się razem z modelem 3D.</p>';
  const rows = KIT_PLACES.map((p) => {
    const c = p.slot ? s.contracts.find((x) => x.slot === p.slot) : null;
    const state = !c ? ['free', 'Wolna'] : expiring(c) ? ['warn', 'Wygasa wkrótce'] : ['taken', 'Zajęta'];
    const on = sel?.id === p.id;
    return `<li class="kit-z" data-s="${state[0]}">
        <button class="kit-z__row" data-act="sp-zone" data-z="${p.id}" data-open="${on}" aria-expanded="${on}" aria-controls="kit-d">
          <span class="kit-z__name"><small>${esc(p.label)}</small>${c ? logoHtml(c.name) : '<b>Wolna</b>'}</span>
          <span class="kit-z__money">${c ? `<b>${fmtZl(c.annual)}</b><small>${c.slot === 'partners' ? 'za pakiet, ' : ''}do ${esc(fmtDate(c.end))}</small>` : ''}</span>
          <span class="kit-z__state">${esc(state[1])}</span>
        </button>
      </li>${on ? `<li class="kit-d" id="kit-d" data-s="${state[0]}" aria-label="${esc(`Szczegóły: ${p.label}`)}">${placeDetail(p, c, game, s)}</li>` : ''}`;
  }).join('');
  return panel('Koszulka i sponsorzy', 'info', `<div class="kit">
      <div class="kit__view">
        <div class="seg2 kit__sets" role="group" aria-label="Komplet strojów">${KIT_SETS.map(([k, l]) => `<button data-act="sp-kit" data-k="${k}" aria-pressed="${k === set}">${l}</button>`).join('')}</div>
        <!-- Miejsce na koszulkę 3D (kitView.js): komplet w data-kit, podświetlane miejsce w data-zone; klik w strefę = akcja sp-zone -->
        <div id="kit3d" class="kit__stage" data-kit-mount="full" data-kit="${set}" data-zone="${sel?.id ?? ''}">${flat}</div>
        <p class="kit__sel">${sel ? `Wybrane miejsce: <b>${esc(sel.label.toLowerCase())}</b>` : 'Wybierz miejsce z listy.'}</p>
        <button class="btn btn--quiet btn--sm" data-act="sys-editor" data-club="${esc(game.clubId)}">Zmień barwy w Edytorze</button>
      </div>
      <ul class="kit__places">${rows}</ul>
    </div>`, { cls: 'kit-panel' });
}

export function sponsorsView(game, ui = {}) {
  const s = sponsorSummary(game);
  if (!s) return panel('Sponsorzy', 'info', '<p class="tf-p__txt">Umowy sponsorskie pojawią się po starcie sezonu.</p><button class="btn btn--quiet btn--sm" data-act="k-tab" data-t="finanse">Przejdź do finansów</button>');
  const nextLeft = s.next ? seasonsLeft(s.next) : null;
  const diff = s.total - s.pool;
  const kpis = `<div class="tf-kpis">
      ${kpi('Suma umów rocznie', fmtZl(s.total), `${diff >= 0 ? '+' : ''}${fmtZl(diff)} wobec planu ${fmtZl(s.pool)}`, diff < -s.pool * 0.1 ? 'warn' : 'good')}
      ${kpi('Główny sponsor', `<span class="tf-kpi__txt">${esc(s.main?.name ?? 'brak')}</span>`, s.main ? `${fmtZl(s.main.annual)} rocznie, do ${esc(fmtDate(s.main.end))}` : 'miejsce wolne', s.main ? 'info' : 'bad')}
      ${kpi('Premie w sezonie', fmtZl(s.bonusSeason), 'za wyniki z umów z premiami', s.bonusSeason ? 'good' : 'misc')}
      ${kpi('Najbliższe wygaśnięcie', `<span class="tf-kpi__txt">${s.next ? esc(fmtDate(s.next.end)) : 'brak'}</span>`, s.next ? esc(`${SLOT_NAMES[s.next.slot]}: ${s.next.name}`) : '', nextLeft != null && nextLeft <= 1 ? 'warn' : 'info')}
    </div>`;
  const list = s.contracts.length ? `<ul class="sp-list">${s.contracts.map((c) => contractRow(c, s.total, game, s)).join('')}</ul>` : '<p class="tf-p__txt">Brak umów.</p>';
  const offers = s.offers.length ? s.offers.map((o) => (o.bids ? talksBlock(game, o) : offerBlock(o))).join('')
    : '<p class="tf-p__txt">Brak ofert. Oferty przychodzą, gdy umowa wygasa (lipiec), po awansie, zerwaniu umowy, awansie do pucharów i po trofeum.</p>';
  const talks = SPONSOR.on;
  const log = `<ul class="tf-log">${s.log.slice(0, 15).map((l) => `<li><time>${esc(fmtDay(l.date))}</time><span>${esc(l.text)}</span>${l.amount != null ? `<b data-k="in">+${fmtZl(l.amount)}</b>` : '<b></b>'}</li>`).join('') || '<li><span>Brak zdarzeń.</span><b></b></li>'}</ul>`;
  return `${kpis}
    ${kitSection(game, ui, s)}
    ${talks ? modePanel(game, s.prefs) : ''}
    <div class="sp-grid">
      <div class="tf-stack">${panel('Umowy sponsorskie', 'good', list, { count: s.contracts.length })}${talks ? placesPanel(s) : ''}</div>
      <div class="tf-stack sp-side"${s.offers.length ? ' data-offers="1"' : ''}>
        ${panel(talks ? 'Rozmowy ze sponsorami' : 'Oferty sponsorów', s.offers.length ? 'warn' : 'info', `<div id="sp-talks" tabindex="-1">${offers}</div>`, { count: s.offers.length || null })}
        ${panel('Historia', 'misc', log)}
      </div>
    </div>`;
}

/** Akcje zakładki Sponsorzy (prefiks sp-). Zwraca { ui, save }. */
export function handleSponsorAction(game, act, ds = {}) {
  if (act === 'sp-pick') {
    const c = signOffer(game, game.clubId, ds.o, ds.v, game.date);
    if (!c) return { ui: { kMsg: 'Ta oferta jest już nieaktualna.' } };
    return { ui: { kMsg: `Podpisano umowę: ${c.name}, ${fmtZl(c.annual)} rocznie do ${fmtDate(c.end)}.` }, save: true };
  }
  if (act === 'sp-kit') return { ui: { kitSet: ds.k, kMsg: null } };
  if (act === 'sp-talks') return { ui: { kMsg: null } };
  // Klik w zaznaczone miejsce z listy zwija szczegóły; „Pokaż na koszulce” zawsze zaznacza
  if (act === 'sp-zone') return { ui: { kMsg: null, kitZone: ds.open === 'true' && !ds.show ? 'none' : ds.z } };
  const g = game; const o = g.sponsors?.clubs[g.clubId]?.offers.find((x) => x.id === ds.o);
  const signed = (c) => (c ? { ui: { kMsg: `Podpisano umowę: ${c.name}, ${fmtZl(c.annual)} rocznie do ${fmtDate(c.end)}.` }, save: true } : { ui: { kMsg: 'Ta oferta jest już nieaktualna.' } });
  if (act === 'sp-mode' || act === 'sp-prio') return { ui: { kMsg: null }, save: !!setSponsorPrefs(g, act === 'sp-mode' ? { mode: ds.m } : { prio: ds.p }) };
  if (act === 'sp-sign') return signed(signBid(g, ds.o, ds.b));
  if (act === 'sp-dir') {
    const c = delegateOffer(g, ds.o);
    return !c && o?.renew && o.bids[0].out ? { ui: { kMsg: `${o.name} wycofała się z rozmów. Oferty innych firm przyjdą w ciągu dwóch tygodni.` }, save: true } : signed(c);
  }
  if (act === 'sp-decline') {
    const d = declineRenewal(g, ds.o);
    return d ? { ui: { kMsg: `Umowa nie będzie przedłużona. Rozmowy z innymi firmami zaczną się ok. ${fmtDate(d)}.` }, save: true } : signed(null);
  }
  if (act === 'sp-var') return { ui: { kMsg: null }, save: !!setTerms(g, ds.o, { v: ds.v }) };
  if (act === 'sp-years') return { ui: { kMsg: null }, save: !!(o?.terms && setTerms(g, ds.o, { years: o.terms.years + (Number(ds.d) < 0 ? -1 : 1) })) };
  if (act === 'sp-expo') return { ui: { kMsg: null }, save: !!(o?.terms && setTerms(g, ds.o, { expo: !o.terms.expo })) };
  if (act === 'sp-ask') {
    const r = askBid(g, ds.o, ds.b, Number(ds.s));
    if (!r) return { ui: { kMsg: 'Ta firma nie chce już rozmawiać o kwocie.' } };
    const end = r.renew ? ` Rozmowy z innymi firmami zaczną się ok. ${fmtDate(r.retry)}.` : r.retry ? ` Nie została żadna firma. Nowe rozmowy około ${fmtDate(r.retry)}, do tego czasu miejsce nie zarabia.` : '';
    return { ui: { kMsg: `${r.name}: ${SAID[r.result].replace(/^./, (x) => x.toLowerCase())}${end}` }, save: true };
  }
  return { ui: {} };
}
