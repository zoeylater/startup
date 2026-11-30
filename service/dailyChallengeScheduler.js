function getDailyChallengeDates(startDate, daysAhead) {
  if (
    typeof startDate !== 'string'
    || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)
    || !Number.isInteger(daysAhead)
    || daysAhead < 0
  ) {
    throw new Error('A valid start date and non-negative lookahead are required.');
  }

  const startTimestamp = Date.parse(`${startDate}T00:00:00.000Z`);
  if (new Date(startTimestamp).toISOString().slice(0, 10) !== startDate) {
    throw new Error(`Invalid daily challenge start date: ${startDate}.`);
  }

  return Array.from({ length: daysAhead + 1 }, (_, offset) => (
    new Date(startTimestamp + offset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  ));
}

async function ensureDailyChallengeWindow({
  startDate,
  daysAhead,
  isPrebuiltDate,
  getOrCreateChallenge,
  logger = console,
}) {
  const dates = getDailyChallengeDates(startDate, daysAhead);
  for (const date of dates) {
    if (isPrebuiltDate(date)) {
      continue;
    }

    try {
      await getOrCreateChallenge(date);
    } catch (error) {
      logger.error(`[daily-challenge] Could not prepare challenge for ${date}:`, error);
    }
  }
}

module.exports = {
  ensureDailyChallengeWindow,
  getDailyChallengeDates,
};
