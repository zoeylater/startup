const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ensureDailyChallengeWindow,
  getDailyChallengeDates,
} = require('./dailyChallengeScheduler');

test('daily challenge window includes today and the requested days ahead across month boundaries', () => {
  assert.deepEqual(
    getDailyChallengeDates('2026-11-30', 3),
    ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'],
  );
});

test('window preparation skips prebuilt dates and keeps preparing after a failed date', async () => {
  const attemptedDates = [];
  const loggedErrors = [];

  await ensureDailyChallengeWindow({
    startDate: '2026-11-30',
    daysAhead: 2,
    isPrebuiltDate: (date) => date === '2026-11-30',
    getOrCreateChallenge: async (date) => {
      attemptedDates.push(date);
      if (date === '2026-12-01') {
        throw new Error('API unavailable');
      }
    },
    logger: {
      error: (...args) => loggedErrors.push(args),
    },
  });

  assert.deepEqual(attemptedDates, ['2026-12-01', '2026-12-02']);
  assert.equal(loggedErrors.length, 1);
  assert.match(loggedErrors[0][0], /2026-12-01/);
});

test('date window rejects invalid dates and negative lookahead', () => {
  assert.throws(() => getDailyChallengeDates('2026-02-30', 1), /Invalid daily challenge start date/);
  assert.throws(() => getDailyChallengeDates('2026-12-01', -1), /valid start date/);
});
