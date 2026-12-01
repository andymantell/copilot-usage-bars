const test = require('node:test');
const assert = require('node:assert/strict');
const { bar, expandEntry, toRanges, toggleDate, workingDaysLeft, resetLabel, usageFromSnapshot, pastel } = require('../helpers');

const cal = (o = {}) => ({
  workingDays: new Set(o.workingDays ?? ['mon', 'tue', 'wed', 'thu', 'fri']),
  bank: new Set(o.bank ?? []),
  extraWorking: new Set(o.extraWorking ?? []),
  extraOff: new Set(o.extraOff ?? []),
});

test('bar clamps and rounds', () => {
  assert.equal(bar(-1), '▱'.repeat(10));
  assert.equal(bar(0.44), '▰'.repeat(4) + '▱'.repeat(6));
  assert.equal(bar(2), '▰'.repeat(10));
});

test('pastel runs green to red and clamps', () => {
  assert.equal(pastel(0), pastel(-1));
  assert.equal(pastel(1), pastel(5));
  assert.notEqual(pastel(0), pastel(1));
});

test('expandEntry handles single days, ranges and invalid input', () => {
  assert.deepEqual(expandEntry('2026-12-31'), ['2026-12-31']);
  assert.deepEqual(expandEntry('2026-12-31 / 2027-01-02'), ['2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual(expandEntry('2026-02-30'), []);
  assert.deepEqual(expandEntry('2026-12-02/2026-12-01'), []);
  assert.deepEqual(expandEntry('nonsense'), []);
});

test('toRanges merges consecutive days across month and year ends', () => {
  assert.deepEqual(toRanges([]), []);
  assert.deepEqual(
    toRanges(['2027-01-01', '2026-12-31', '2026-12-29', '2026-12-31', '2026-02-28', '2026-03-01']),
    ['2026-02-28/2026-03-01', '2026-12-29', '2026-12-31/2027-01-01']
  );
});

test('toggleDate books and unbooks a normal working day', () => {
  const c = cal();
  assert.equal(toggleDate(c, '2099-12-29'), true);
  assert.deepEqual([...c.extraOff], ['2099-12-29']);
  assert.equal(toggleDate(c, '2099-12-29'), true);
  assert.deepEqual([...c.extraOff], []);
  assert.deepEqual([...c.extraWorking], []);
});

test('toggleDate marks a rest day or bank holiday as worked and back', () => {
  const c = cal({ bank: ['2099-12-25'] });
  for (const date of ['2099-12-26', '2099-12-25']) {
    assert.equal(toggleDate(c, date), false);
    assert.ok(c.extraWorking.has(date));
    toggleDate(c, date);
    assert.ok(!c.extraWorking.has(date));
  }
});

test('toggleDate reverts a booked day off on a rest day to the default first', () => {
  const c = cal({ extraOff: ['2099-12-26'] });
  assert.equal(toggleDate(c, '2099-12-26'), true);
  assert.deepEqual([...c.extraOff], []);
  assert.deepEqual([...c.extraWorking], []);
});

test('toggleDate drops a redundant worked override once the day joins the standard week', () => {
  const c = cal({ workingDays: ['mon', 'sat'], extraWorking: ['2099-12-26'] });
  assert.equal(toggleDate(c, '2099-12-26'), true);
  assert.deepEqual([...c.extraOff], ['2099-12-26']);
  assert.deepEqual([...c.extraWorking], []);
});

test('workingDaysLeft counts to the day before the reset date', () => {
  const now = new Date(2026, 11, 1, 15);
  const c = cal({ bank: ['2026-12-25', '2026-12-28'] });
  assert.equal(workingDaysLeft(now, c, '2027-01-01'), 21);
  assert.equal(workingDaysLeft(now, c, '2026-12-15'), 10);
  assert.equal(workingDaysLeft(now, c, '2026-12-15T00:00:00Z'), 10);
  assert.equal(resetLabel(now, '2026-12-15'), 'until reset on 2026-12-15');
});

test('workingDaysLeft falls back to month end for missing or past reset dates', () => {
  const now = new Date(2026, 11, 1, 15);
  const c = cal({ bank: ['2026-12-25', '2026-12-28'] });
  for (const r of [undefined, 'garbage', '2026-12-01', '2026-11-01']) {
    assert.equal(workingDaysLeft(now, c, r), 21);
    assert.equal(resetLabel(now, r), 'this month');
  }
});

test('usageFromSnapshot prefers credits_used and falls back to percentages', () => {
  assert.deepEqual(usageFromSnapshot({ entitlement: 1000, credits_used: 400, remaining: 700 }), { total: 1000, remaining: 600, unit: '' });
  assert.deepEqual(usageFromSnapshot({ entitlement: 1000, remaining: 700 }), { total: 1000, remaining: 700, unit: '' });
  assert.deepEqual(usageFromSnapshot({ percent_remaining: 25 }), { total: 100, remaining: 25, unit: '%' });
  assert.equal(usageFromSnapshot({ entitlement: 0 }), undefined);
});

test('workingDaysLeft applies overrides and counts today', () => {
  const now = new Date(2026, 11, 31, 9);
  assert.equal(workingDaysLeft(now, cal()), 1);
  assert.equal(workingDaysLeft(now, cal({ extraOff: ['2026-12-31'] })), 0);
  const sat = new Date(2026, 11, 26, 9);
  assert.equal(workingDaysLeft(sat, cal({ extraWorking: ['2026-12-26'] })), 5);
});
