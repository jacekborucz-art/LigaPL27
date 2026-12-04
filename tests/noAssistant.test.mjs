// Brak asystenta trenera w sztabie gracza (Dec 4, 2026, paczka 1): opcje asystenta są wyłączone z krótkim
// wyjaśnieniem („Brak asystenta w sztabie”), raporty asystenta nie przychodzą, a pominięta konferencja nie pisze,
// że przyszedł asystent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, squadOf } from '../src/world/worldGen.js';
import { createSeason } from '../src/season/season.js';
import { processDay } from '../src/core/gameLoop.js';
import { createTactics } from '../src/engine/lineup.js';
import { ensureCareer } from '../src/career/careerSystem.js';
import { ensureTraining } from '../src/training/index.js';
import { ensureStaff, hasAssistant, NO_ASSISTANT } from '../src/career/staffMarket.js';
import { playerMenu, flattenMenu } from '../src/ui/playerMenus.js';
import { canRequest, requestTeamReport, TEAM_REPORT_SYSTEM } from '../src/career/teamReport.js';
import { ASSISTANT_SYSTEM, ensureAssistantReport, nextReportDate } from '../src/career/assistantReport.js';
import { renderTeamReport } from '../src/ui/teamReportView.js';
import { renderTalks } from '../src/ui/talksView.js';
import { skipEffects } from '../src/match/press.js';
import '../src/season/dailySystems.js';

function newGame() {
  const g = { seed: 21, clubId: 'widzew', date: '2026-07-01', season: '2026/27', inbox: [] };
  g.world = generateWorld(21);
  g.season = createSeason(21, { playerClub: 'widzew' });
  g.fixtures = g.season.fixtures;
  g.tactics = createTactics(squadOf(g.world, 'widzew'), { benchSize: 9 });
  ensureTraining(g);
  ensureCareer(g);
  ensureStaff(g);
  processDay(g);
  return g;
}
/** Usuwa asystenta ze sztabu klubu gracza (jak po odejściu bez następcy). */
function dropAssistant(g) {
  const S = g.staff;
  S.clubs[g.clubId] = S.clubs[g.clubId].filter((id) => S.people[id]?.role !== 'asystent');
}

test('Bez asystenta: menu zawodnika ma „Raport asystenta” wyłączony z powodem, z asystentem aktywny', () => {
  const g = newGame();
  const pid = squadOf(g.world, g.clubId)[3].id;
  const find = () => flattenMenu(playerMenu(g, pid, { view: 'squad', ui: {} }).items).find((x) => x.label === 'Raport asystenta');
  assert.ok(hasAssistant(g));
  assert.equal(find().disabled, null);
  dropAssistant(g);
  assert.equal(hasAssistant(g), false);
  assert.equal(find().disabled, NO_ASSISTANT);
  // podpowiedzi tematów rozmowy („Sugestia asystenta”) znikają
  const talk = flattenMenu(playerMenu(g, pid, { view: 'squad', ui: {} }).items).filter((x) => x.path.includes('Rozmowa indywidualna'));
  assert.ok(talk.length && talk.every((x) => !/Sugestia asystenta/.test(x.hint ?? '')));
});

test('Bez asystenta: raport o drużynie nieaktywny (prośba i raport miesięczny), okresowy raport asystenta nie przychodzi', () => {
  const g = newGame();
  ensureAssistantReport(g).freq = 'weekly';
  assert.ok(nextReportDate(g), 'z asystentem raport ma termin');
  assert.equal(canRequest(g).ok, true);
  dropAssistant(g);
  const c = canRequest(g);
  assert.equal(c.ok, false);
  assert.equal(c.noAssistant, true);
  const r = requestTeamReport(g);
  assert.equal(r.ok, false);
  assert.match(r.msg, /Brak asystenta w sztabie/);
  const html = renderTeamReport(g);
  assert.match(html, /data-act="trep-req" disabled/);
  assert.match(html, /Brak asystenta w sztabie/);
  assert.deepEqual(TEAM_REPORT_SYSTEM.run(g, '2026-08-04'), {});
  assert.equal(nextReportDate(g), null);
  for (const d of ['2026-07-07', '2026-07-08', '2026-07-09']) assert.ok(!ASSISTANT_SYSTEM.run(g, d).messages?.length, d);
  assert.match(renderTalks(g), /Brak asystenta w sztabie/);
});

test('Pominięta konferencja bez asystenta: skutki te same, nagłówek bez asystenta', () => {
  const ctx = { coach: 'Trener', res: 'D' };
  for (const cl of ['neutralna', 'pozytywna']) {
    const a = skipEffects(ctx, cl, {}, 'post');
    const b = skipEffects(ctx, cl, {}, 'post', { assistant: false });
    assert.match(a.headline.text, /[Aa]systent/);
    assert.doesNotMatch(b.headline.text, /[Aa]systent/);
    assert.deepEqual({ ...a, headline: null }, { ...b, headline: null });
  }
});
