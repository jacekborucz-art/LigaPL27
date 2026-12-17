// Wywiady zawodników z gazetami (docs/wywiady-zawodnikow.md). Rozmówcę losuje się równo z kadry klubu
// (bez wypożyczonych, kontuzjowanych ponad 21 dni, nieletnich i zawodników tymczasowo grających w rezerwach).
// Odpowiedź ma jeden wariant z puli: dobra, neutralna, krytyczna albo obraźliwa wobec klubu. Ton losuje się
// z wagami zależnymi od cech zawodnika (temperament, ego, profesjonalizm, lojalność, morale). Wszystkie liczby [SZAC].
import { squadOf } from '../world/worldGen.js';
import { createMessage, resolveMessage } from '../core/inbox.js';
import { registerDecision } from '../core/decisions.js';
import { Rng } from '../core/rng.js';
import { personalityOf } from './personality.js';
import { OUTLETS } from '../match/press.js';
import { applyMorale } from './morale.js';
import { applyTrust } from '../match/briefings.js';
import { addDays, registerDailySystem } from '../core/gameLoop.js';
import { rivalry, playerStatementFans, fanProfile, ensureFans } from './fans.js';
import { openWish } from './moveWish.js';

export const PINT = {
  minAge: 18, // nieletni nie udzielają wywiadów
  maxInjuryDays: 21, // dłuższa kontuzja wyklucza zawodnika z rozmowy
  insultBase: 2, // bazowa szansa obraźliwej odpowiedzi w procentach (rząd 1 do 3 procent, docs/wywiady-zawodnikow.md)
};

// Tematy pytań: każdy ma po dwa warianty odpowiedzi na każdy ton.
// Waga tonu (1 do 4) decyduje o skutkach w kolejnym kroku: 0 dobra, 1 neutralna, 2 krytyka trenera lub zarządu,
// 3 obraza kibiców, herbu, miasta albo kolegi, 4 obraza po derbach albo pochwała rywala (kroki 2 i 4).
export const PLAYER_TOPICS = {
  form: {
    name: 'forma drużyny',
    q: 'Jak ocenia pan obecną formę drużyny?',
    good: [
      'Czujemy, że jesteśmy coraz bliżej swojej najlepszej gry. Każdy trening daje nam więcej.',
      'Chłopaki trzymają się razem i to widać na boisku. Jestem dumny z tej szatni.',
    ],
    neutral: [
      'Są dobre momenty i gorsze. Staramy się wyciągać wnioski z każdego meczu.',
      'Nie ma co dramatyzować. Idziemy krok po kroku i zobaczymy, co z tego wyjdzie.',
    ],
    bad: [
      'Mamy za mało konsekwencji. Czasem wygląda to tak, jakbyśmy nie wiedzieli, po co wychodzimy na boisko.',
      'Gramy poniżej swoich możliwości i każdy w szatni to wie. Trzeba to wreszcie zmienić.',
    ],
    insult: [
      'Ta drużyna nie jest warta tych kibiców. Kto gra tak jak my, powinien się wstydzić.',
      'Kibice mają prawo gwizdać. Sam bym gwizdał, bo nie widać tu żadnego planu.',
    ],
  },
  coach: {
    name: 'trener i taktyka',
    q: 'Jak ocenia pan pracę trenera i ustawienie zespołu?',
    good: [
      'Trener wie, czego chce, i tłumaczy nam to w prosty sposób. Łatwiej się wtedy gra.',
      'Taktyka jest czytelna, a na treningach mamy dużo swobody. Dobrze się z tym czuję.',
    ],
    neutral: [
      'Trener ma swoje pomysły, a my staramy się je realizować. Czasem wychodzi, czasem nie.',
      'Nie zawsze rozumiem każdą zmianę, ale to nie moja rola. Mam zaufanie do sztabu.',
    ],
    bad: [
      'Zmiany w składzie są dla nas trudne do zrozumienia. Nie wiemy, czego od nas oczekuje.',
      'Taktyka jest przewidywalna i rywale to już wiedzą. Przydałoby się coś nowego.',
    ],
    insult: [
      'Trener nie ma pojęcia o tej lidze. Gdyby nas słuchał, wyglądalibyśmy inaczej.',
      'Ten człowiek nie powinien prowadzić drużyny, i chyba większość szatni już to wie.',
    ],
  },
  board: {
    name: 'zarząd',
    q: 'Czy zarząd robi wystarczająco dużo, żeby drużyna walczyła o wyższe cele?',
    good: [
      'Zarząd wspiera nas tak, jak może. Czujemy, że ktoś za nami stoi.',
      'Mamy wszystko, czego potrzebujemy do pracy. Za to należy się podziękowanie.',
    ],
    neutral: [
      'O zarządzie nie będę mówił, bo to nie moja działka. Ja gram w piłkę.',
      'Każdy ma swoje zadania. Ja skupiam się na tym, co dzieje się na boisku.',
    ],
    bad: [
      'Brakuje wzmocnień w kluczowych miejscach. Wszyscy to widzimy, a decyzje zapadają długo.',
      'Oczekiwania są wysokie, ale zaplecze nie nadąża. To frustruje nas wszystkich.',
    ],
    insult: [
      'Zarząd podejmuje decyzje jak w klubie z trzeciej ligi. Ludzie w tym klubie się nie znają na piłce.',
      'Pieniądze idą nie tam, gdzie trzeba. Dopóki to się nie zmieni, nic dobrego z tego nie będzie.',
    ],
  },
  fans: {
    name: 'kibice',
    q: 'Kibice często gwiżdżą po słabszych meczach. Co pan o tym sądzi?',
    good: [
      'Kibice są z nami w najtrudniejszych chwilach. Bez nich nie byłoby tej atmosfery.',
      'Ich wsparcie daje nam dużo energii, zwłaszcza w domowych meczach.',
    ],
    neutral: [
      'Każdy kibic ma prawo do swojej oceny. My musimy po prostu grać lepiej.',
      'Gwizdy bolą, ale rozumiem frustrację. Zrobimy wszystko, żeby dać im powód do radości.',
    ],
    bad: [
      'Po takich meczach trudno się dziwić gwizdom. Sami wiemy, że zawiedliśmy.',
      'Kibice mają rację, że oczekują więcej. Nie chcę tego bagatelizować.',
    ],
    insult: [
      'Kibice to połowa tego cyrku. Przychodzą pić piwo i krzyczeć, a na boisku nic nie robią.',
      'Ten herb nic dla mnie nie znaczy, a miasto też nie jest powodem, dla którego tu jestem.',
    ],
  },
  playing: {
    name: 'gra w składzie',
    q: 'Dlaczego w ostatnich meczach gra pan mniej, niż się spodziewał?',
    good: [
      'Trener ma prawo wybierać. Wiem, że muszę jeszcze popracować, i to robię.',
      'Nie mam pretensji. Każdy z nas ma swoją rolę i czekam na swoją szansę.',
    ],
    neutral: [
      'To decyzja trenera. Nie będę tego komentował, skupiam się na treningu.',
      'Rozmawiałem z trenerem i wiem, nad czym mam pracować. Dalej się staram.',
    ],
    bad: [
      'Nie rozumiem tych decyzji. Gram w formie, a dostaję mało minut.',
      'Czuję się niedoceniany. Chciałbym dostać szansę i ją wykorzystać.',
    ],
    insult: [
      'Kto stawia takich zawodników przed nami, ten nie zna się na futbolu. Szkoda słów.',
      'Ustawienia są ustawiane pod kumpli z szatni. Każdy to widzi, tylko nikt nie mówi głośno.',
    ],
  },
  derby: {
    name: 'derby',
    q: 'Jak wygląda atmosfera przed derbami?',
    good: [
      'Derby to wielkie święto. Każdy z nas wie, co znaczy dla kibiców, i chce to uszanować.',
      'Przed derbami czuć napięcie, ale w dobry sposób. Chcemy zagrać dla tych ludzi.',
    ],
    neutral: [
      'Derby to zawsze specjalny mecz. Przygotowujemy się tak samo jak do każdego innego.',
      'Nie zmieniamy nic w przygotowaniach. Rywal jest mocny, my też.',
    ],
    bad: [
      'Przed derbami jest za dużo gadania z zewnątrz. Chcielibyśmy mieć spokój.',
      'W derbach liczy się charakter, a my ostatnio tego nie pokazujemy.',
    ],
    insult: [
      'Ich kibice to banda frajerów, a ich klub to żart. Niech się cieszą, dopóki mogą.',
      'Derby to tylko mecz. Tamci kibice tyle krzyczą, bo nie mają czym się pochwalić.',
    ],
  },
};

const TONES = ['good', 'neutral', 'bad', 'insult'];
const TONE_BASE = { good: 40, neutral: 38, bad: 20, insult: PINT.insultBase };
const TONE_WEIGHT = { good: 0, neutral: 1, bad: 2, insult: 3 };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Zawodnik może udzielić wywiadu: kadra klubu, bez wypożyczenia, nieletni, długa kontuzja i rezerwy tymczasowe odpadają. */
export function eligibleForInterview(p) {
  if (!p || p.loan || p.emergency || p.transfer) return false;
  if ((p.age ?? 99) < PINT.minAge) return false;
  const days = p.injuryDays ?? p.injury?.days ?? 0;
  if (days > PINT.maxInjuryDays) return false;
  return true;
}

/** Losowanie równe spośród uprawnionych z kadry (bez wag). Brak uprawnionych: null. */
export function pickInterviewee(game, rng) {
  const clubId = game.clubId;
  const list = squadOf(game.world, clubId).filter(eligibleForInterview);
  if (!list.length) return null;
  return rng.pick(list);
}

/** Wagi tonów odpowiedzi zależne od cech i morale zawodnika. Cechy domyślnie 10 (średnia). */
export function toneWeights(p, ctx = {}) {
  const t = personalityOf(p).traits ?? {};
  const v = (k) => t[k] ?? 10;
  const hot = (v('temper') + v('ego') - 20) / 40; // ostry, ambitny zawodnik częściej krytykuje
  const calm = (v('professionalism') + v('loyalty') - 20) / 40; // profesjonalista i lojalny rzadziej
  const lowMorale = (p.morale ?? 12) < 8 ? 1.3 : 1;
  const heat = ctx.heat ?? 0; // gorąca atmosfera wokół klubu [SZAC]
  const w = {
    good: TONE_BASE.good * clamp(1 + calm, 0.6, 1.5),
    neutral: TONE_BASE.neutral,
    bad: TONE_BASE.bad * clamp(1 + hot, 0.5, 1.6) * lowMorale,
    insult: TONE_BASE.insult * clamp(1 + hot, 0.4, 2.5) * (heat >= 54 ? 1.5 : 1),
  };
  return w;
}

/** Losuje ton odpowiedzi (jedna z czterech grup) z wagami zależnymi od zawodnika. */
export function pickTone(p, rng, ctx = {}) {
  const w = toneWeights(p, ctx);
  return rng.weighted(TONES, (k) => w[k]);
}

/** Wybiera temat. Temat „derby” tylko przy derbach, reszta losowo. */
export function pickTopic(rng, ctx = {}) {
  if (ctx.derby) return 'derby';
  const topics = Object.keys(PLAYER_TOPICS).filter((k) => k !== 'derby');
  return rng.pick(topics);
}

/** Jedna odpowiedź z puli tematu i tonu. */
export function pickAnswer(topicKey, tone, rng) {
  return rng.pick(PLAYER_TOPICS[topicKey][tone]);
}

/** Waga odpowiedzi (0 do 4) zapisywana w wiadomości. Obraza po derbach dostaje 4. */
export function answerWeight(tone, ctx = {}) {
  if (tone === 'insult' && ctx.derby) return 4;
  return TONE_WEIGHT[tone];
}

// Działania gracza po odpowiedzi. Zestaw zależy od tonu; „Nie reaguj” zawsze jest ostatnie.
export const PLAYER_ACTIONS = {
  praisePrivate: 'Pochwal w cztery oczy',
  praisePublic: 'Pochwal publicznie',
  punishTalk: 'Upomnij w cztery oczy',
  punishAnnounce: 'Ogłoś karę',
  punishBench: 'Ławka na mecz',
  ignore: 'Nie reaguj',
};

export function actionsFor(tone) {
  if (tone === 'good') return ['praisePrivate', 'praisePublic', 'ignore'];
  if (tone === 'neutral') return ['praisePrivate', 'ignore'];
  return ['punishTalk', 'punishAnnounce', 'punishBench', 'ignore'];
}

/** Wiadomość o wywiadzie zawodnika: gracz dostaje cytat i może pochwalić albo ukarać. */
export function playerInterviewMessage(game, date, key, rng, ctx = {}) {
  const p = pickInterviewee(game, rng);
  if (!p) return null;
  const outlet = OUTLETS[rng.pick(Object.keys(OUTLETS))];
  const topic = pickTopic(rng, ctx);
  const tone = pickTone(p, rng, ctx);
  const answer = pickAnswer(topic, tone, rng);
  const weight = answerWeight(tone, ctx);
  const actions = actionsFor(tone).map((id) => ({ id, label: PLAYER_ACTIONS[id] }));
  return createMessage({
    date, key, category: 'media', from: outlet.name, subject: `Wywiad z zawodnikiem: ${p.name}`,
    body: `${p.name} (${p.pos ?? '?'}) udzielił wywiadu: ${outlet.name}.\n\nTemat: ${PLAYER_TOPICS[topic].name}. Pytanie: „${PLAYER_TOPICS[topic].q}”\n\nOdpowiedź: „${answer}”\n\nMożesz zareagować. Jeśli nie zrobisz nic, po 4 dniach sprawa przycichnie.`,
    actions, refs: { kind: 'playerInterview', pid: p.id, topic, tone, weight }, optional: true,
  });
}

// Skutki reakcji gracza na wywiad zawodnika [SZAC]: morale zawodnika i zaufanie do klubu.
// Ławka działa od v1.28.4 (squadFor). Poza kadrą i grzywna są w planie (docs/wywiady-zawodnikow.md) i nie są w menu, dopóki skład i finanse ich nie egzekwują.
export const PEFF = {
  praisePrivate: { morale: 1, trust: 0.5 }, // pochwała w cztery oczy (psycholog: +0,8 do 1,2 morale, zaufanie +0,5)
  praisePublic: { morale: 1.2, trust: 0.3 }, // publiczna pochwała: więcej morale, mniej zaufania (ryzyko presji w kroku 4)
  punishTalk: { morale: -0.5, trust: -0.5 }, // upomnienie w cztery oczy
  punishAnnounce: { morale: -1.5, trust: -1 }, // kara ogłoszona w szatni
  punishBench: { morale: -2, trust: -1 }, // ławka na najbliższy oficjalny mecz (squadFor w season.js)
  ignore: { morale: 0, trust: 0 }, // „Nie reaguj”: bez skutku w kroku 2
};

// Komunikaty po reakcji, krótko, po polsku.
const REACTION_TEXT = {
  praisePrivate: 'rozmowa w cztery oczy. Zawodnik docenił słowa trenera.',
  praisePublic: 'pochwała publiczna. Zawodnik jest zadowolony, ale część drużyny zauważyła presję.',
  punishTalk: 'upomnienie w cztery oczy. Zawodnik przyjął je bez oporu.',
  punishAnnounce: 'kara ogłoszona w szatni. Zawodnik zapamięta tę sytuację.',
  punishBench: 'zawodnik nie zagra w najbliższym oficjalnym meczu klubu. Zawodnik przyjął to z goryczą.',
};

/** Obsługa reakcji gracza na wywiad. Jedna wiadomość daje jeden efekt: powtórne kliknięcie nic nie zmienia. */
export function answerPlayerInterview(game, m, action, date = game.date) {
  game.playerInv ??= { done: {} };
  if (game.playerInv.done[m.id]) return [];
  game.playerInv.done[m.id] = date;
  const pid = m.refs?.pid;
  const p = game.world?.players?.[pid];
  const e = PEFF[action];
  if (!p || !e) return [];
  if (action === 'punishBench') p.punish = { since: date, why: 'wywiad' };
  p.morale = applyMorale(p.morale ?? 12, e.morale);
  if (e.trust) p.relations = { ...(p.relations ?? {}), [game.clubId]: applyTrust(p, e.trust, `wywiad:${action}`, { clubId: game.clubId, date }) };
  if (action === 'ignore') {
    if ((m.refs?.weight ?? 0) >= 3) playerStatementFans(game, { weight: m.refs.weight, ignored: true });
    return [];
  }
  return [createMessage({ date, category: 'media', from: 'Asystent trenera', subject: `Wywiad: ${p.name}`, body: `Po wywiadzie ${REACTION_TEXT[action]}` })];
}

registerDecision('playerInterview', (game, m, action) => answerPlayerInterview(game, m, action));

// Dzienny system (kolejność 93, po wywiadzie trenera 92): losowy odstęp 14 do 35 dni, najwyżej jeden otwarty wywiad,
// wygaśnięcie po 4 dniach (domyślnie „Nie reaguj”), przesunięcie o dzień przy kolizji z wywiadem trenera.
export const PGAP = [14, 35];
export const PIGNORE_AFTER_DAYS = 4;

/** Derby: niezagrany mecz w ciągu 3 dni z rywalem o rywalizacji 2 i wyżej (docs/wywiady-zawodnikow.md). */
export function derbyNear(game, date) {
  const club = game.clubId;
  return (game.fixtures ?? []).some((f) => !f.played && (f.home === club || f.away === club) && f.date > date
    && f.date <= addDays(date, 3) && rivalry(f.home, f.away) >= 2);
}

export function runPlayerInterviewDay(game, date) {
  const messages = [];
  if (!game.clubId || !game.world) return { messages };
  const rng = new Rng(`wywiad-zaw:${game.seed}:${date}`);
  const inv = (game.playerInv ??= { done: {} });
  if (inv.protest && date >= inv.protest.until) inv.protest = null; // protest wygasa po 45 dniach
  // Wygaśnięcie: brak reakcji po 4 dniach to „Nie reaguj”
  if (Array.isArray(game.inbox)) {
    for (const m of game.inbox) {
      if (m.refs?.kind !== 'playerInterview' || m.resolved || (m.date && addDays(m.date, PIGNORE_AFTER_DAYS) > date)) continue;
      answerPlayerInterview(game, m, 'ignore', date);
      game.inbox = resolveMessage(game.inbox, m.id, 'ignore');
    }
  }
  inv.next ??= addDays(date, rng.int(PGAP[0], PGAP[1]));
  if (date < inv.next) return { messages };
  const open = Array.isArray(game.inbox) && game.inbox.some((m) => m.refs?.kind === 'playerInterview' && !m.resolved);
  if (open) return { messages };
  // Kolizja z wywiadem trenera tego samego dnia: zawodnik przechodzi na następny dzień
  if (game.mediaInv?.last === date || game.mediaInv?.next === date) { inv.next = addDays(date, 1); return { messages }; }
  const heat = game.fans?.clubs?.[game.clubId]?.heat ?? 0;
  const m = playerInterviewMessage(game, date, `wywiad-zaw:${date}`, rng, { heat, derby: derbyNear(game, date) });
  if (m) {
    // Wypowiedź wobec klubu od razu działa na kibiców i zarząd (waga 2 do 4)
    playerStatementFans(game, { weight: m.refs.weight, board: m.refs.topic === 'board' });
    if ((m.refs.weight ?? 0) >= 3) messages.push(...protestAfterInsult(game, m.refs.pid, m.refs.weight, rng, date));
    inv.last = date;
    inv.next = addDays(date, rng.int(PGAP[0], PGAP[1]));
    messages.push(m);
  } else {
    inv.next = addDays(date, 3); // brak uprawnionych zawodników: kolejna próba za 3 dni
  }
  return { messages };
}

registerDailySystem({ id: 'playerInterview', order: 93, run: (game, date) => runPlayerInterviewDay(game, date) });

// Protest kibiców po obraźliwej wypowiedzi (krok 5) [SZAC]. Tabele wg pasm ciepła: <22, 22 do 53, 54 i więcej.
export const PROTEST = {
  chance: { 3: [15, 30, 45], 4: [35, 55, 75] }, // procent szansy na protest wg wagi i pasma ciepła
  demand: [25, 40, 60], // procent szansy na żądanie odejścia (tylko gdy klub ma szczebel 4 lub wyżej)
  days: 45, // czas trwania protestu
  recentDays: 180, // zawodnik krócej niż pół roku w klubie
};

export const heatBand = (h) => (h >= 54 ? 2 : h >= 22 ? 1 : 0);
const ultrasMul = (lvl) => (lvl <= 2 ? 0.5 : lvl >= 4 ? 1.3 : 1);
const daysSince = (from, date) => (new Date(date) - new Date(from)) / 86400000;

/** Szansa na protest (0 do 0,95): tabela wagi i ciepła, mnożniki ultras, wychowanka i krótkiego stażu. */
export function protestChance(weight, { heat = 0, ultras = 1, academy = false, recent = false } = {}) {
  const base = PROTEST.chance[weight]?.[heatBand(heat)] ?? 0;
  const m = ultrasMul(ultras) * (academy ? 0.6 : 1) * (recent ? 1.3 : 1);
  return Math.min(0.95, (base / 100) * m);
}

/** Szansa na żądanie odejścia po proteście: tabela wg ciepła i mnożnik ultras. */
export function demandChance({ heat = 0, ultras = 1 } = {}) {
  return Math.min(0.95, (PROTEST.demand[heatBand(heat)] / 100) * ultrasMul(ultras));
}

/** Po obraźliwej wypowiedzi (waga 3 i 4): protest, a przy dużym klubie także żądanie odejścia. Zwraca wiadomości. */
export function protestAfterInsult(game, pid, weight, rng, date) {
  const p = game.world?.players?.[pid];
  if (!p) return [];
  const prof = fanProfile(game.clubId);
  const C = ensureFans(game).clubs[game.clubId];
  const academy = !!game.world.clubs?.[game.clubId]?.academy?.includes(pid);
  const recent = !!p.contract?.signedOn && daysSince(p.contract.signedOn, date) < PROTEST.recentDays;
  const ctx = { heat: C?.heat ?? 0, ultras: prof.ultras, academy, recent };
  if (!rng.chance(protestChance(weight, ctx))) return [];
  const out = [];
  p.morale = applyMorale(p.morale ?? 12, -3);
  game.playerInv.protest = { pid, since: date, until: addDays(date, PROTEST.days) };
  out.push(createMessage({
    date, key: `pwy-protest:${date}:${pid}`, category: 'players', from: 'Stowarzyszenie kibiców', priority: 'important',
    subject: `Protest kibiców: ${p.name}`,
    body: `Grupa kibiców protestuje po wypowiedzi zawodnika ${p.name} o klubie. Morale zawodnika spadło, a protest potrwa ok. ${PROTEST.days} dni.`,
  }));
  if (prof.maxLevel >= 4 && rng.chance(demandChance(ctx))) {
    out.push(createMessage({
      date, key: `pwy-demand:${date}:${pid}`, category: 'players', from: 'Stowarzyszenie kibiców', priority: 'important',
      subject: `Kibice domagają się odejścia: ${p.name}`,
      body: `Kibice domagają się, by ${p.name} odszedł z klubu. Zawodnik zaczyna szukać nowego pracodawcy.`,
    }));
    out.push(...openWish(game, p, date, 'kibice'));
  }
  return out;
}
