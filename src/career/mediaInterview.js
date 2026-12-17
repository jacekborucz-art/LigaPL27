// Wywiady od gazet poza konferencjami (docs/wywiady-gazet.md): zaproszenie w Poczcie, odpowiedź dobrowolna.
// Zwykle co 30 do 60 dni, dodatkowo przed ważnymi meczami (puchary europejskie, końcówka ligi). Liczby [SZAC].
import { registerDailySystem, addDays } from '../core/gameLoop.js';
import { createMessage, resolveMessage } from '../core/inbox.js';
import { registerDecision } from '../core/decisions.js';
import { Rng } from '../core/rng.js';
import { OUTLETS, pressState, pressMoraleDelta } from '../match/press.js';
import { applyMorale } from './morale.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const IGNORE_AFTER_DAYS = 7;
const GAP = [30, 60]; // dni między zwykłymi zaproszeniami
const LIMITS = { board: 2, fans: 3, media: 3, morale: 0.5 }; // [SZAC] na jedną odpowiedź

// Typy pytań: kolejne sformułowania losowane przy każdym zaproszeniu.
export const INTERVIEW_TYPES = {
  praise: { name: 'pochwała', q: [
    'Drużyna gra coraz lepiej. Czy to pana zasługa?',
    'Kibice mówią o pańskim klubie z uznaniem. Co pan o tym sądzi?',
    'Wasz styl gry budzi podziw w całej lidze. Jaki jest sekret?',
    'Po ostatnich wynikach wielu ekspertów chwali pańską pracę. Czuje pan satysfakcję?',
  ] },
  uplift: { name: 'podnoszące na duchu', q: [
    'Po serii niepowodzeń kibice wciąż wierzą w ten zespół. Co chce im pan powiedzieć?',
    'Wiele osób uważa, że ten sezon może się jeszcze odwrócić. Podziela pan ten optymizm?',
    'Drużyna przeszła trudny okres. Co dziś daje zawodnikom nadzieję?',
    'Wszyscy pamiętają, jak wyglądał ten zespół na początku. Widzi pan postęp?',
  ] },
  criticism: { name: 'krytyka', q: [
    'Gra drużyny w ostatnich tygodniach budzi zastrzeżenia. Co pan zamierza z tym zrobić?',
    'Wyniki nie są takie, jakich oczekiwał zarząd. Jak pan to ocenia?',
    'Ekspert zarzucił drużynie brak pomysłu w ataku. Zgadza się pan?',
    'Kibice wymagają więcej. Czy plan na najbliższe tygodnie się zmieni?',
  ] },
  malicious: { name: 'złośliwe', q: [
    'Czy to prawda, że w szatni panuje napięcie? Niektórzy zawodnicy nie są zadowoleni.',
    'Jak się pan czuje, gdy kibice drwią z pańskich decyzji w mediach społecznościowych?',
    'Niektórzy twierdzą, że posadę zawdzięcza pan znajomościom w zarządzie. Co pan na to?',
    'Czy nie uważa pan, że lepiej byłoby oddać stery komuś bardziej doświadczonemu?',
  ] },
  condemn: { name: 'potępiające', q: [
    'Ta drużyna nie stać na nic więcej. Czy pana kariera trenerska dobiega końca?',
    'Porażki są skutkiem pańskich błędów taktycznych. Przyzna pan to publicznie?',
    'Klub jest w kryzysie, a pan wciąż twierdzi, że wszystko idzie zgodnie z planem. Dlaczego?',
    'Ostatnie decyzje kadrowe były, zdaniem wielu, błędne. Przeprosi pan kibiców?',
  ] },
};

// Style odpowiedzi: efekty bazowe [SZAC] (zarząd, kibice, media, morale kadry).
export const INTERVIEW_STYLES = {
  calm: { label: 'Spokojnie', eff: { board: 1, fans: 0, media: 0.5, morale: 0.1 }, a: [
    'Pracujemy nad tym każdego dnia. Najważniejsze są kolejne treningi i mecze.',
    'Mamy plan i konsekwentnie go realizujemy. Wyniki przyjdą.',
  ] },
  modest: { label: 'Skromnie', eff: { board: 1, fans: 1, media: 0.5, morale: 0.3 }, a: [
    'To zasługa całej drużyny, nie jednego człowieka. Chłopaki zasługują na pochwałę.',
    'Cieszymy się, ale dopiero zaczynamy. Najwięcej zawdzięczamy zawodnikom.',
  ] },
  firm: { label: 'Stanowczo', eff: { board: -1, fans: 2, media: 0, morale: 0.1 }, a: [
    'Nie zgadzam się z tą oceną. Zobaczycie, jak zakończymy sezon.',
    'Wiem, czego chcę od tej drużyny. Mam prawo do swoich decyzji i ich bronię.',
  ] },
  diplo: { label: 'Dyplomatycznie', eff: { board: 0, fans: -1, media: 0, morale: 0 }, a: [
    'Nie komentuję tego. Skupiamy się na najbliższym meczu.',
    'Każdy ma prawo do opinii. Ja odpowiem na boisku.',
  ] },
  sharp: { label: 'Ostro', eff: { board: -2, fans: 2, media: -2, morale: -0.3 }, a: [
    'Dziennikarze piszą o tym, czego nie widzieli w szatni. To nie są poważne pytania.',
    'Jeśli ktoś uważa, że zrobi to lepiej, zapraszam na trening.',
  ] },
};

const IGNORE_EFF = { board: 0, fans: 0, media: -0.5, morale: 0 }; // brak odpowiedzi: lekki minus dla mediów [SZAC]

/** Ważny mecz: europejski albo ostatnie 3 kolejki ligi. Zwraca fixture albo null (dla dnia date+1..+3). */
export function importantFixture(game, date) {
  const club = game.clubId;
  return (game.fixtures ?? []).find((f) => !f.played && (f.home === club || f.away === club) && f.date > date
    && f.date <= addDays(date, 3) && (f.comp === 'uefa' || (f.round >= 31 && /^(ekstraklasa|liga)/.test(f.comp ?? ''))));
}

/** Zdania odpowiedzi dla każdego stylu: wariant wybrany z klucza wiadomości (deterministycznie). */
function quotesFor(key, styles) {
  let h = 0;
  for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Object.fromEntries(styles.map((s, i) => { const a = INTERVIEW_STYLES[s].a; return [s, a[(h + i) % a.length]]; }));
}

/** Zaproszenie na wywiad: wiadomość z pięcioma wyborami (ostatni: ignoruj). */
export function interviewMessage(game, date, key, rng, typeKey = null) {
  const types = Object.keys(INTERVIEW_TYPES);
  const type = typeKey ?? rng.pick(types);
  const outletKey = rng.pick(Object.keys(OUTLETS));
  const outlet = OUTLETS[outletKey];
  const question = rng.pick(INTERVIEW_TYPES[type].q);
  const styles = Object.keys(INTERVIEW_STYLES);
  // Każdy przycisk to konkretne zdanie, które gracz faktycznie powie (nie sama nazwa stylu).
  // Wariant wybieramy z klucza wiadomości, bez losowania z głównego strumienia RNG.
  const quotes = quotesFor(key, styles);
  const actions = styles.map((s) => ({ id: s, label: `„${quotes[s]}”` }));
  actions.push({ id: 'ignore', label: 'Nie odpowiadaj' });
  return createMessage({
    date, key, category: 'media', from: outlet.name, subject: `Wywiad dla: ${outlet.name}`,
    body: `${question}\n\nRedakcja prosi o krótką rozmowę. Odpowiedź jest dobrowolna. Jeśli nie odpowiesz, zaproszenie wygaśnie po tygodniu.`,
    actions, refs: { kind: 'mediaInterview', type, quotes }, optional: true,
  });
}

function applyEffects(game, eff) {
  const e = {
    board: clamp(eff.board, -LIMITS.board, LIMITS.board), fans: clamp(eff.fans, -LIMITS.fans, LIMITS.fans),
    media: clamp(eff.media, -LIMITS.media, LIMITS.media), morale: clamp(eff.morale, -LIMITS.morale, LIMITS.morale),
  };
  game.board = game.board ?? { trust: 60, fansMood: 55 };
  game.board.trust = Math.max(0, Math.min(100, Math.round((game.board.trust ?? 60) + e.board)));
  game.board.fansMood = Math.max(0, Math.min(100, Math.round((game.board.fansMood ?? 55) + e.fans)));
  const st = pressState(game);
  st.relation = clamp((st.relation ?? 50) + e.media, 0, 100);
  for (const id of game.world?.clubs?.[game.clubId]?.squad ?? []) { // bez świata (testy, stary zapis): tylko zarząd i kibice
    const p = game.world.players?.[id];
    if (!p) continue;
    const d = pressMoraleDelta(e.morale, p.persona, p.morale ?? 12);
    if (d) p.morale = applyMorale(p.morale ?? 12, d);
  }
}

/** Obsługa wyboru gracza (lub wygaśnięcia): efekt i, po odpowiedzi, krótki cytat w Poczcie. */
export function answerInterview(game, m, action, date = game.date) {
  if (action === 'ignore') { applyEffects(game, IGNORE_EFF); return []; }
  const style = INTERVIEW_STYLES[action];
  if (!style) return [];
  const rng = new Rng(`wywiad-odp:${game.seed}:${m.id}`);
  applyEffects(game, style.eff);
  const quote = m.refs?.quotes?.[action] ?? rng.pick(style.a); // ten sam tekst, który gracz widział na przycisku
  return [createMessage({ date, category: 'media', from: m.from, subject: 'Wywiad: cytat', body: `„${quote}”` })];
}

registerDecision('mediaInterview', (game, m, action) => answerInterview(game, m, action));

// Dzienny system: zwykłe zaproszenie co 30 do 60 dni, zaproszenie przed ważnym meczem, wygasanie po tygodniu.
registerDailySystem({
  id: 'mediaInterview', order: 92,
  run(game, date) {
    const messages = [];
    const rng = new Rng(`wywiad:${game.seed}:${date}`);
    const inv = (game.mediaInv ??= { next: addDays(date, rng.int(14, 30)), imp: [] });
    // Wygaśnięcie: brak odpowiedzi po tygodniu liczy się jako „ignoruj”
    if (Array.isArray(game.inbox)) {
      for (const m of game.inbox) {
        if (m.refs?.kind !== 'mediaInterview' || m.resolved || (m.date && addDays(m.date, IGNORE_AFTER_DAYS) > date)) continue;
        answerInterview(game, m, 'ignore', date);
        game.inbox = resolveMessage(game.inbox, m.id, 'ignore');
      }
    }
    // Co najmniej 30 dni między zaproszeniami, także przed ważnymi meczami (inaczej każdy mecz UEFA dawał zaproszenie)
    const free = !inv.last || addDays(inv.last, GAP[0]) <= date;
    const imp = importantFixture(game, date);
    if (free && imp && !inv.imp.includes(imp.id)) {
      inv.imp = [...inv.imp, imp.id].slice(-20);
      inv.last = date;
      inv.next = addDays(date, rng.int(GAP[0], GAP[1]));
      messages.push(interviewMessage(game, date, `wywiad-przed:${imp.id}`, rng));
    } else if (date >= inv.next && free) {
      inv.last = date;
      inv.next = addDays(date, rng.int(GAP[0], GAP[1]));
      messages.push(interviewMessage(game, date, `wywiad:${date}`, rng));
    }
    return { messages };
  },
});
