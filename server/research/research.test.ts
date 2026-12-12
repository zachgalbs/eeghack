import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quietWindow } from './research.ts';

const day = (pcts: Record<number, number>) => ({ hours: Object.entries(pcts).map(([hour, pct]) => ({ hour: Number(hour), pct })) });

test('quietWindow finds the slowest 3-hour stretch, ignoring opening and closing hours', () => {
  const d = day({ 8: 5, 9: 60, 10: 80, 11: 90, 12: 100, 13: 70, 14: 30, 15: 20, 16: 25, 17: 60, 18: 85, 19: 50, 20: 10 });
  assert.deepEqual(quietWindow([d, d], 'Weekdays'), { days: 'Weekdays', startHour: 14, endHour: 17, averagePct: 25 });
});

test('quietWindow returns null without enough open hours', () => {
  assert.equal(quietWindow([day({ 12: 50, 13: 60 })], 'Weekends'), null);
  assert.equal(quietWindow([], 'Weekends'), null);
});
