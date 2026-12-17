// Linia o kapitanie po straconym golu w raporcie pomeczowym (docs/kapitan.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fromEngineResult } from '../src/season/season.js';
import { packReport, unpackReport } from '../src/season/matchReport.js';

function engineResult(capNotes) {
  return {
    events: [], capNotes, ratings: [], motm: null, extraTime: false, shootout: null, abandoned: false,
    stats: [{ shots: 0, onTarget: 0, possession: 50, xg: 0 }, { shots: 0, onTarget: 0, possession: 50, xg: 0 }],
  };
}

test('Silnik: notatka kapitana trafia do wyniku meczu i do raportu, z drużyną straconego gola', () => {
  const r = engineResult([{ min: "23'", side: 1, capId: 'kap-gosc', tone: 'calm' }]);
  const res = fromEngineResult(r);
  assert.deepEqual(res.cn, [["23'", 1, 'kap-gosc', 1]]);
  const f = { home: 'widzew', away: 'legia', played: true };
  const packed = packReport(res, f);
  const back = unpackReport({ ...f, result: { score: [0, 1], ...packed } });
  assert.equal(back.caps.length, 1);
  assert.equal(back.caps[0].side, 1);
  assert.equal(back.caps[0].pid, 'kap-gosc');
  assert.equal(back.caps[0].tone, 'calm');
});

test('Kryzys kapitana zapisuje ton „crisis”', () => {
  const r = engineResult([{ min: "60'", side: 0, capId: 'kap-dom', tone: 'crisis' }]);
  const res = fromEngineResult(r);
  const f = { home: 'widzew', away: 'legia', played: true };
  const back = unpackReport({ ...f, result: { score: [0, 1], ...packReport(res, f) } });
  assert.equal(back.caps[0].tone, 'crisis');
});

test('Bez notatek kapitana raport nie ma sekcji', () => {
  const res = fromEngineResult(engineResult([]));
  const f = { home: 'widzew', away: 'legia', played: true };
  const back = unpackReport({ ...f, result: { score: [0, 0], ...packReport(res, f) } });
  assert.deepEqual(back.caps, []);
});
