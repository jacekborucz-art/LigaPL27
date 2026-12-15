// Kariera w pętli dni (etap 9): finanse, rynek transferowy, oferty, zarząd, praca trenera.
import { restoreLeagueDrift } from './leagueStrength.js';
import { attendanceModifier } from './fans.js';
import { directorFrom } from './director.js'; // podpis dyrektora sportowego klubu gracza (docs/dyrektor-sportowy.md)
import { ensureCoaches } from './coaches.js';
import { registerDailySystem } from '../core/gameLoop.js';
import { createMessage } from '../core/inbox.js';
import { registerDecision } from '../core/decisions.js';
import { CLUBS_PL, clubById } from '../data/clubs_pl.js';
import { squadOf } from '../world/worldGen.js';
import { createTactics } from '../engine/lineup.js';
import { fmtDate } from '../ui/dom.js';
import { anyClub } from '../season/season.js';
import { SEASON_START, SEASON_YEAR } from '../config/calendar2026.js';
import { winnerOf } from '../season/cup.js';
import { standings } from '../season/standings.js';
import { dissolveDropped } from '../season/leagues.js';
import { compOfClub, compClubIds, LEAGUE_COMPS } from '../season/leagueComps.js';
import { COMPETITIONS } from '../config/competitions.js';
import { createFinance, financeDay, book, matchIncome, attendanceFill, uefaPrize, stadiumCapacity, meritTv, clubPlan, FIN } from './finance.js';
import { bookCupPrize, bookUefaWinner, uefaSolidarity } from './prizes.js'; // nagrody PP, UEFA (docs/finanse.md)
import './sponsors.js'; // umowy sponsorskie (docs/finanse.md, Sponsorzy)
import { createMarket, marketWeek, answerIncoming, answerDirector, pendingObjection, aiRenewals, inWindow, windowOf, fmtZl, SEASON_END } from './transfers.js';
import { ensureBoard, boardMonth, seasonGoalFor, trustLabel } from './board.js';
import './squadLimitSystem.js'; // limit kadry i nacisk zarządu (docs/limit-kadry.md)
import './boardRequests.js'; // prośby do zarządu, warunki i budżety klubów AI (docs/finanse.md)
import { ensureCoachMarket, fireCoach, hireCoach, userLeftClub, MARKET } from './coachMarket.js'; // rynek trenerów AI i właściciele (docs/trenerzy-i-wlasciciele.md)
import { ensureInfra } from './infrastructure.js'; // stadion, baza, akademia (docs/infrastruktura.md)
import { ensureLoans } from './loans.js'; // wypożyczenia: systemy dnia i stare zapisy (docs/wypozyczenia.md)
import { ensureTransferState } from './transferSystem.js'; // transakcje w toku, prekontrakty, prośby o transfer, zagranica (docs/transfery.md)
import { foreignOfferMessage } from './foreignMarket.js';
import { ensureStaff } from './staffMarket.js'; // sztab: zatrudnianie i zwalnianie, pensje sztabu (docs/sztab.md)
import './directorRotation.js'; // rotacja dyrektorów sportowych poza 1 lipca (docs/dyrektor-sportowy.md, rozdz. 10)
import './scoutOps.js'; // skauting zagraniczny: skauci, misje, kandydaci (docs/skauting.md)
import './observerReport.js'; // raport obserwatora o zawodnikach innych drużyn (docs/raport-obserwatora.md)
import { ownerBailouts } from './arrears.js'; // długi klubów i zaległości wobec zawodników (docs/wlasciciele-i-dlugi.md)
import { ensureCareerHistory, careerScan, careerMonth, careerPress, careerLeave, boardStartTrust } from './coachCareer.js'; // kariera trenera (docs/kariera-trenera.md)
import { ensureJob, coachFired, jobAccepted, jobDeclined, unsolicitedOffers, offerMessage as jobOfferMessage, poachDecision, playPending, JOB } from './jobMarket.js'; // rynek pracy trenera
import { clubReputation } from './reputation.js';
import { isUnemployed } from '../core/gameLoop.js';
import { sponsor5Season, sponsor5Mul } from './sponsor5.js'; // hojny sponsor w IV lidze (decyzja E8)


export function ensureCareer(game) {
  restoreLeagueDrift(game); // B1: przesunięcie klubów zagranicznych z zapisu (src/career/leagueStrength.js)
  if (!game.world) return;
  if (!game.finance) {
    // Grywalna IV liga: hojny sponsor już w pierwszym sezonie (decyzja E8, src/career/sponsor5.js)
    const sp = sponsor5Season(game, Number((game.date ?? '2026-07-01').slice(0, 4)), game.date ?? '2026-07-01');
    if (sp.length) game.inbox = [...sp, ...(game.inbox ?? [])];
    game.finance = createFinance(game.world, game.sponsor5 ? (id) => sponsor5Mul(game, id) : null);
  }
  // Zapis sprzed kalibracji finansów (docs/finanse.md): plan sezonu z danych klubu
  for (const [id, c] of Object.entries(game.finance.clubs)) if (!c.plan && clubById(id)) { c.plan = clubPlan(clubById(id)); c.tier = c.plan.tier; }
  ensureInfra(game); // stary zapis: poziomy startowe; nowe plany sezonu: pojemność, przychód z widza, utrzymanie
  if (!game.market) createMarket(game);
  ensureLoans(game);
  ensureTransferState(game);
  if (game.clubId) ensureBoard(game); // trener bez klubu: zarząd ostatniego klubu nie ocenia (src/career/jobMarket.js)
  ensureCoaches(game); // trenerzy klubów AI z atrybutami (stary zapis: profile z ziarna gry, te same nazwiska)
  ensureCoachMarket(game); // pula wolnych trenerów (stary zapis: tworzona z ziarna gry)
  ensureStaff(game); // osoby sztabu, limity, pensje sztabu w planie (stary zapis: neutralnie, z dzisiejszego sztabu)
  ensureJob(game); // stan pracy trenera (stary zapis: zatrudniony)
  ensureCareerHistory(game); // historia kariery (stary zapis: odtworzenie z sezonów, archiwum i historii meczów)
}

// ------------------------------------------------------------ Mecze: bilety i nagrody
function matchMoney(game, date) {
  const F = game.finance;
  const tables = new Map();
  const rowOf = (clubId) => {
    const comp = compOfClub(clubById(clubId)); if (!comp) return null;
    if (!tables.has(comp)) tables.set(comp, standings(game.fixtures.filter((f) => f.comp === comp), compClubIds(comp)));
    return tables.get(comp).find((r) => r.id === clubId);
  };
  for (const f of game.fixtures) {
    if (!f.played || f.fin || !(F.clubs[f.home] || F.clubs[f.away])) continue;
    f.fin = true;
    // Kibice: nastroje, bojkoty, zamknięte sektory i mecze bez publiczności (src/career/fans.js)
    const fill = attendanceFill(f, rowOf(f.home), anyClub(f.away), f.neutral ? null : F.clubs[f.home]) * attendanceModifier(game, f.home, f);
    f.attendance = Math.round((f.neutral ? 58000 : F.clubs[f.home]?.plan?.cap ?? stadiumCapacity(clubById(f.home) ?? anyClub(f.home))) * fill / 100) * 100;
    const [h0, a0] = matchIncome(F, f, fill);
    const mul = f.comp === 'friendly' ? 0.12 : 1; // sparing: bilety symboliczne
    const h = h0 * mul; const a = a0 * mul;
    book(F, f.home, f.date, 'in', 'tickets', h);
    if (a) book(F, f.away, f.date, 'in', 'tickets', a);
    if (f.comp === 'pp') bookCupPrize(F, game.fixtures, f); // kwota według najdalszej rundy, także dla przegranego
    if (f.comp === 'uefa') {
      const first = f.leg === 1 || f.round === 'F' || (f.round === 'league' && f.md === 1);
      for (const [s, id] of [[0, f.home], [1, f.away]]) {
        if (!F.clubs[id]) continue;
        if (first) book(F, id, f.date, 'in', 'prize', uefaPrize(f.ucomp, f.round), `${f.label}: udział`);
        if (f.ucomp === 'SEU' && winnerOf(f) === id) book(F, id, f.date, 'in', 'prize', uefaPrize('SEU', 'W'), 'Superpuchar Europy: zwycięstwo');
        if (f.round === 'league') {
          const [g0, g1] = f.result.score; const me = s === 0 ? g0 : g1; const op = s === 0 ? g1 : g0;
          if (me > op) book(F, id, f.date, 'in', 'prize', uefaPrize(f.ucomp, 'win')); else if (me === op) book(F, id, f.date, 'in', 'prize', uefaPrize(f.ucomp, 'draw'));
        }
      }
      bookUefaWinner(F, f); // finał LM, LE, LK: premia dla zdobywcy
    }
  }
  // Premia za miejsce z centralnego podziału ligi po ostatniej kolejce (Ekstraklasa SA 2025/26: mistrz 22,6 mln zł,
  // część liniowa i premia za podium; spadkowicze z Ekstraklasy dostają rekompensatę). 1 i 2 Liga [SZAC]. Model: docs/finanse.md.
  // III liga: bez centralnego podziału (docs/iii-liga.md).
  for (const comp of LEAGUE_COMPS) {
    F.merit = F.merit ?? {};
    if (F.merit[comp]) continue;
    const lf = game.fixtures.filter((f) => f.comp === comp);
    if (!lf.length || !lf.every((f) => f.played)) continue;
    F.merit[comp] = date;
    const tier = COMPETITIONS[comp].tier;
    for (const r of standings(lf, compClubIds(comp))) {
      const c = F.clubs[r.id]; if (!c) continue;
      book(F, r.id, date, 'in', 'tv', meritTv(tier, r.pos), `Podział środków ligi: premia za ${r.pos}. miejsce`);
      if (tier === 1 && r.pos >= 16) book(F, r.id, date, 'in', 'tv', FIN.RELEGATION_COMP, 'Rekompensata za spadek z Ekstraklasy');
    }
  }
}

// ------------------------------------------------------------ Wiadomości
const msg = (date, o) => createMessage({ date, category: 'board', from: 'Zarząd', priority: 'info', ...o });

function offerMessage(game, o, date) {
  const p = game.world.players[o.playerId]; const buyer = clubById(o.from) ?? { name: o.foreign?.name ?? 'Klub zagraniczny' };
  return createMessage({
    date, key: `oferta:${o.id}:${o.fee}`, category: 'transfers', from: buyer.name, priority: 'important',
    subject: `Oferta za ${p.name}: ${fmtZl(o.fee)}`,
    body: `${buyer.name} chce kupić ${p.name} (${p.pos}, ${p.age} lat) za ${fmtZl(o.fee)}. Wartość rynkowa: ${fmtZl(p.value)}. Oferta jest ważna do ${fmtDate(o.expires)}.${game.market.userListed[p.id] ? ' Zawodnik jest na twojej liście transferowej.' : ''}`,
    actions: [{ id: 'accept', label: 'Przyjmij' }, ...(o.raised ? [] : [{ id: 'more', label: 'Żądaj więcej' }]), { id: 'reject', label: 'Odrzuć' }],
    refs: { kind: 'incomingOffer', offerId: o.id }, optional: true,
  });
}

/** List dyrektora sportowego ze sprzeciwem wobec transakcji (decyzja trenera, docs/dyrektor-sportowy.md, rozdz. 9). */
export function objectionMessage(game, key, text, { tried = false } = {}) {
  const x = game.market.dirObj?.[key];
  const verb = x?.kind === 'buy' ? 'płacimy' : 'sprzedaję';
  return createMessage({
    date: game.date, key: `sprzeciw:${key}:${game.date}:${tried ? 2 : 1}`, category: 'transfers', from: directorFrom(game), priority: 'important',
    subject: `Sprzeciw dyrektora sportowego: ${game.world.players[x?.pid]?.name ?? 'transfer'}`,
    body: tried ? text : `${text} Proponuję się wycofać albo pozwolić mi renegocjować kwotę. Jeśli Pan nalega, transakcja pójdzie dalej, ale zarząd będzie o tym wiedział (zaufanie zarządu spadnie). Decyzja tylko dziś.`,
    actions: [...(tried ? [] : [{ id: 'reneg', label: 'Niech dyrektor renegocjuje' }]), { id: 'insist', label: `Nalegam: ${verb}` }, { id: 'back', label: 'Wycofuję się' }],
    refs: { kind: 'dirObjection', key }, optional: true,
  });
}

registerDecision('dirObjection', (game, m, action) => {
  const key = m.refs.key;
  const sellId = key.startsWith('sell:') ? key.slice(5) : null;
  const r = answerDirector(game, key, action);
  const o = sellId ? game.market.offers.find((x) => x.id === sellId) : null;
  if (r.tried && pendingObjection(game, key)) return [objectionMessage(game, key, r.text, { tried: true })];
  const out = [createMessage({ date: game.date, category: 'transfers', from: directorFrom(game), priority: 'info', subject: 'Decyzja po sprzeciwie dyrektora', body: r.text })];
  // Wycofanie przy sprzedaży: list z ofertą znów czeka na decyzję (ten sam klucz, więc bez nowej wiadomości)
  if (r.reopen && o?.status === 'open') game.inbox = (game.inbox ?? []).map((x) => (x.refs?.kind === 'incomingOffer' && x.refs.offerId === o.id ? { ...x, resolved: false, chosen: null } : x));
  return out;
});

registerDecision('incomingOffer', (game, m, action) => {
  const r = answerIncoming(game, m.refs.offerId, action);
  const o = game.market.offers.find((x) => x.id === m.refs.offerId);
  if (r.director) return [objectionMessage(game, r.key, r.text)];
  const out = [createMessage({ date: game.date, category: 'transfers', from: directorFrom(game), priority: 'info', subject: 'Odpowiedź na ofertę', body: r.text })];
  if (r.reopen && o?.foreign) { out.push(foreignOfferMessage(game, o, game.date)); return out; }
  if (r.reopen && o) out.push(offerMessage(game, o, game.date));
  return out;
});

/**
 * Zmiana klubu (nowa praca). Trener bez klubu (src/career/jobMarket.js): ostatni klub ma już trenera AI, więc tylko
 * zatrudnienie w nowym. Zatrudniony: odejście w trakcie umowy (kariera: okres pracy, kibice starego klubu).
 */
export function switchClub(game, clubId, date, { leaveWhy = 'oferta', inSeason = true } = {}) {
  const old = game.clubId;
  const wasOut = isUnemployed(game);
  ensureCareerHistory(game);
  // leaveWhy 'rezygnacja': gracz sam rozwiązuje umowę, żeby przejść (odstępne, src/career/jobMarket.js JOB.poach)
  if (!wasOut && old && old !== clubId) careerLeave(game, date, leaveWhy, { inSeason });
  // Rok bez powrotu do dawnego klubu po każdym odejściu w trakcie umowy (odstępne, oferta, rozwiązanie umowy; decyzja właściciela Dec 5, 2026)
  if (!wasOut && old && old !== clubId && JOB.poach.on) ensureJob(game).refused[old] = addDaysIso(date, JOB.ownClubCooldown);
  // Mecze dawnego klubu z datą do dziś, nierozegrane (przejście w dniu meczu), rozgrywa AI, jak przy odejściu bez pracy
  if (!wasOut && old && old !== clubId && JOB.poach.on && date === game.date) playPending(game, old, date);
  // Trener AI nowego klubu odchodzi do puli wolnych trenerów (career/coachMarket.js)
  if (game.coaches?.[clubId] && game.world?.clubs?.[clubId]) { fireCoach(game, clubId, date, { why: 'wyniki', quiet: true, direct: true }); delete game.coaches[clubId]; }
  game.manager.history = [...(game.manager.history ?? []).map((h) => (h.club === old && !h.to ? { ...h, to: date } : h)), { club: clubId, from: date }];
  const { trustShift } = jobAccepted(game, clubId, date, { midContract: !wasOut });
  game.clubId = clubId;
  // Poprzedni klub spadł do IV ligi: jego kadra rozwiązana dopiero teraz (src/season/leagues.js)
  if (!wasOut && game.leagueState?.keep?.includes(old)) dissolveDropped(game, date);
  // Poprzedni klub gracza: trener tymczasowy i wakat w Rynku pracy (MARKET.vacancy.on), off: od razu trener z rynku
  // (bez pracy: klub ma już trenera tymczasowego albo nowego)
  if (!wasOut && old && old !== clubId && game.world?.clubs?.[old]) {
    if (MARKET.vacancy.on) userLeftClub(game, old, date, 'odejście'); else hireCoach(game, old, date, { quiet: true });
  }
  game.tactics = createTactics(squadOf(game.world, clubId), { benchSize: 12 });
  delete game.tacticsSubs; delete game.tacticsLast; // zastępstwa asystenta (match/matchday.js) dotyczyły starej kadry
  // Zaufanie na start z reputacji trenera wobec reputacji klubu (docs/kariera-trenera.md)
  const trust = Math.max(0, boardStartTrust(game.manager.rep, clubReputation(clubById(clubId))) + trustShift);
  game.board = { trust, fansMood: 55, reviews: [], goal: midSeasonGoal(game, clubId), goalClub: clubId };
  game.market.userListed = {};
  if (game.squadLimit) game.squadLimit.case = null; // sprawa limitu kadry dotyczyła poprzedniego klubu
  game.market.offers = game.market.offers.filter((o) => o.kind !== 'incoming');
  if (game.summary) game.summary.clubId = clubId;
  if (!wasOut && old && old !== clubId && JOB.poach.on) {
    // Decyzje dawnego klubu (oferty za zawodników, sponsorzy, wypożyczenia, sztab) przestają dotyczyć trenera, jak przy
    // odejściu bez pracy (jobMarket.enterUnemployment)
    game.inbox = (game.inbox ?? []).map((m) => (!m.resolved && m.actions?.length ? { ...m, resolved: true } : m));
  }
}

/**
 * Cel zarządu dla trenera zatrudnionego w trakcie sezonu: klub pod celem (od 5. kolejki) oczekuje najpierw poprawy,
 * czyli miejsca 2 wyżej niż obecne (nie niżej niż nad strefą spadkową i nie wyżej niż cel z siły kadry) [SZAC].
 */
function midSeasonGoal(game, clubId) {
  const club = clubById(clubId);
  const goal = seasonGoalFor(club);
  const comp = compOfClub(club);
  if (!comp || !game.fixtures) return goal;
  const t = standings(game.fixtures.filter((f) => f.comp === comp), compClubIds(comp));
  const row = t.find((r) => r.id === clubId);
  if (!row || row.played < 5 || row.pos <= goal.target) return goal;
  const safe = t.length - (club.tier >= 3 ? 4 : 3);
  const target = Math.max(goal.target, Math.min(safe, row.pos - 2));
  return { ...goal, target, midSeason: true, text: target >= safe ? 'utrzymanie w lidze' : `poprawa: ${target}. miejsce lub wyżej` };
}

registerDecision('jobOffer', (game, m, action) => {
  if (action === 'stay') { jobDeclined(game, m); return []; }
  const club = clubById(action);
  if (!club || !game.world?.clubs?.[action]) return [];
  switchClub(game, action, game.date);
  return [msg(game.date, { key: `nowa-praca:${action}:${game.date}`, priority: 'important', subject: `Witamy w ${club.name}`, body: `Zostałeś nowym trenerem ${club.name}. Cel zarządu: ${game.board.goal.text}. Sprawdź kadrę i ustal skład przed najbliższym meczem.` })];
});

// Oferta dla trenera z ważną umową (src/career/jobMarket.js JOB.poach): odstępne, rozwiązanie umowy albo zostaję
registerDecision('poachOffer', (game, m, action) => {
  const old = game.clubId;
  const r = poachDecision(game, m, action);
  if (!r.move) return r.msgs;
  const club = clubById(r.move.clubId);
  if (!club || !game.world?.clubs?.[r.move.clubId]) return r.msgs;
  const repBefore = game.manager.rep;
  switchClub(game, r.move.clubId, game.date, { leaveWhy: r.move.leaveWhy, inSeason: r.move.inSeason });
  const d = Math.round((game.manager.rep - repBefore) * 10) / 10;
  const how = r.move.leaveWhy === 'rezygnacja'
    ? `Sam rozwiązałeś umowę z klubem ${clubById(old)?.name ?? old}${d ? ` (reputacja ${String(d).replace('.', ',')})` : ''}. Do tego klubu nie wrócisz przez rok.`
    : `Klub ${club.name} zapłacił klubowi ${clubById(old)?.name ?? old} odstępne ${fmtZl(r.move.fee)}.`;
  return [...r.msgs, msg(game.date, { key: `nowa-praca:${r.move.clubId}:${game.date}`, priority: 'important', subject: `Witamy w ${club.name}`, body: `${how} Zostałeś nowym trenerem ${club.name}. Cel zarządu: ${game.board.goal.text}. Zaufanie zarządu na start: ${game.board.trust} na 100. Sprawdź kadrę i ustal skład przed najbliższym meczem.` })];
});

// ------------------------------------------------------------ System dnia
registerDailySystem({
  id: 'career', order: 50,
  run(game, date) {
    if (!game.world || !game.season) return {};
    ensureCareer(game);
    const messages = [];
    // Kariera trenera: rozegrane mecze (bilans, serie, trofea w dniu finału), konferencje, miesiąc (forma, zanik)
    messages.push(...careerScan(game, date));
    careerPress(game);
    if (date.endsWith('-01') && date > SEASON_START) messages.push(...careerMonth(game, date));
    financeDay(game.finance, game.world, date);
    // Długi klubów AI pokrywa właściciel (a rezerw pierwsza drużyna) z zapasem na miesiąc pensji, żeby saldo
    // nie spadło pod zero przed kolejną wpłatą; przy długu budżet transferowy przepada. Najwyżej 3 ciężkie sezony
    // z rzędu, potem zaległości jak u gracza (src/career/arrears.js)
    if (date.endsWith('-01')) ownerBailouts(game, date);
    matchMoney(game, date);
    uefaSolidarity(game, date); // 15 grudnia: wypłaty solidarnościowe UEFA (src/career/prizes.js)
    const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
    const w = windowOf(date);
    // Okno transferowe: otwarcie, tygodniowy rynek, oferty
    if (w && (date === w.from || dow === 1)) {
      const { moves, offers } = marketWeek(game, date);
      for (const o of offers) messages.push(offerMessage(game, o, date));
      const mineMoves = moves.filter((x) => x.from === game.clubId);
      if (moves.length) messages.push(createMessage({ date, key: `rynek:${date}`, category: 'transfers', from: 'Rynek transferowy', priority: 'info', subject: `Transfery tygodnia (${moves.length})`, body: moves.slice(0, 12).map((x) => `${x.name} (${x.pos}): ${anyClub(x.from)?.name ?? x.origin?.name ?? 'wolny zawodnik'} -> ${anyClub(x.to).name}${x.fee ? `, ${fmtZl(x.fee)}` : ''}`).join('\n') + (mineMoves.length ? '' : '') }));
    }
    // Wygasłe oferty
    for (const o of game.market.offers) if (o.status === 'open' && o.expires < date) o.status = 'expired';
    // Nieaktualne oferty w poczcie oznaczamy jako rozstrzygnięte
    const closed = new Set(game.market.offers.filter((o) => o.status !== 'open').map((o) => o.id));
    if (closed.size) game.inbox = game.inbox.map((m) => (m.refs?.offerId && closed.has(m.refs.offerId) && !m.resolved ? { ...m, resolved: true } : m));
    // Propozycje pracy wygasają po tygodniu
    game.inbox = game.inbox.map((m) => (m.refs?.kind === 'jobOffer' && m.optional && !m.resolved && m.date < addDaysIso(date, -7) ? { ...m, resolved: true } : m));
    // Co miesiąc: zarząd, reputacja trenera, przedłużenia AI (od stycznia), przypomnienie o kontraktach
    if (date.endsWith('-01') && date > SEASON_START && game.clubId) {
      const r = boardMonth(game, date);
      const fin = game.finance.clubs[game.clubId];
      messages.push(msg(date, { key: `zarzad:${date}`, priority: r.review.delta <= -5 ? 'important' : 'info', subject: `Ocena zarządu: ${trustLabel(game.board.trust).toLowerCase()}`, body: `${r.review.notes.join(' ')}\n\nZaufanie zarządu: ${game.board.trust} na 100. Saldo klubu: ${fmtZl(fin?.balance ?? 0)}.` }));
      if (r.fired) {
        // Zwolnienie: trener bez klubu (rynek pracy, src/career/jobMarket.js), ostatni klub prowadzi AI
        messages.push(...coachFired(game, date));
      } else {
        const offers = unsolicitedOffers(game, date, 'month');
        if (offers.length) messages.push(jobOfferMessage(game, date, offers, { key: `praca:${date}`, source: 'w trakcie sezonu', subject: 'Propozycja pracy', body: `Zapytania o twoje usługi: ${offers.map((o) => `${o.name} (${o.league})`).join(', ')}. Przyjęcie oznacza odejście z obecnego klubu od razu.` }));
      }
      if (date >= `${SEASON_YEAR + 1}-01-01` && date <= `${SEASON_YEAR + 1}-06-01`) aiRenewals(game, date);
      if (date === `${SEASON_YEAR + 1}-01-01` && !isUnemployed(game)) {
        const exp = squadOf(game.world, game.clubId).filter((p) => p.contract?.until === SEASON_END && !p.loan);
        if (exp.length) messages.push(createMessage({ date, key: `kontrakty:${SEASON_YEAR + 1}`, category: 'transfers', from: 'Dyrektor sportowy', priority: 'important', subject: `Kontrakty kończące się w czerwcu (${exp.length})`, body: `${exp.map((p) => `${p.name} (${p.pos}, ${p.age} lat)`).join(', ')}.\n\nPrzedłuż ważnych zawodników w zakładce Transfery, Kontrakty. Od 1 stycznia mogą rozmawiać z innymi klubami i podpisać umowę od 1 lipca (prekontrakt). Kluby muszą nas o tym informować.` }));
      }
    }
    if (w && date === w.to) messages.push(createMessage({ date, key: `okno-koniec:${date}`, category: 'transfers', from: 'Rynek transferowy', priority: 'info', subject: 'Dziś zamyka się okno transferowe', body: 'Po dzisiejszym dniu transfery będą możliwe dopiero w kolejnym oknie. Wolnych zawodników można podpisywać zawsze.' }));
    return { messages };
  },
});

export { inWindow };
function addDaysIso(iso, n) { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
