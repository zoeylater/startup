const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const { createServer } = require('node:http');
const { WebSocket, WebSocketServer } = require('ws');
const uuid = require('uuid');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { closeDatabase, connectDatabase } = require('./database');
const { validateCredentials } = require('./credentialValidation');
const {
  createUsedChallengeIdentifiers,
  isUnusedDeezerCandidate,
  isUnusedMusicBrainzArtist,
  isUnusedRecording,
  isUnusedChallenge,
} = require('./dailyChallengeUniqueness');
const {
  getScheduledDailyChallenge,
  refreshChallengePreview,
  validateDailyChallengeSchedule,
} = require('./dailyChallengeSchedule');
const { ensureDailyChallengeWindow } = require('./dailyChallengeScheduler');
const dailyChallengeSchedule = require('./daily-challenge-schedule.json');

const dailyChallengeLookaheadDays = 3;
const dailyChallengeRefreshIntervalMs = 6 * 60 * 60 * 1000;
const app = express();
const server = createServer(app);
const webSocketServer = new WebSocketServer({ noServer: true });
const authCookieName = 'token';
const loginFailureMessage = 'Incorrect email or password. New to TuneCatcher? Create an account.';
const publicAssetsPath = path.join(__dirname, 'public');
const frontendIndexPath = path.join(publicAssetsPath, 'index.html');
let usersCollection;
let leaderboardsCollection;
let dailyChallengesCollection;
let dailyChallengeWindowPromise = null;
const reverseGeocodeCache = new Map();
let nominatimRequestQueue = Promise.resolve();
let lastNominatimRequestAt = 0;
let musicBrainzRequestQueue = Promise.resolve();
let lastMusicBrainzRequestAt = 0;
const archives = [
  {
    date: '2026-11-01',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    city: 'Scarborough',
    country: 'Canada',
    latitude: 43.7764,
    longitude: -79.2318,
    albumCover: 'https://cdn-images.dzcdn.net/images/cover/fd00ebd6d30d7253f813dba3bb1c66a9/250x250-000000-80-0-0.jpg',
  },
  {
    date: '2026-11-02',
    title: "Hips Don't Lie",
    artist: 'Shakira',
    city: 'Barranquilla',
    country: 'Colombia',
    latitude: 10.9639,
    longitude: -74.7964,
    albumCover: 'https://cdn-images.dzcdn.net/images/cover/b570890728621ec68d5c5558164c3945/250x250-000000-80-0-0.jpg',
  },
  {
    date: '2026-11-03',
    title: 'Shape of You',
    artist: 'Ed Sheeran',
    city: 'Halifax',
    country: 'United Kingdom',
    latitude: 53.721,
    longitude: -1.858,
    albumCover: 'https://cdn-images.dzcdn.net/images/cover/107c2b43f10c249077c1f7618563bb63/250x250-000000-80-0-0.jpg',
  },
  {
    date: '2026-11-04',
    title: 'Suzanna',
    artist: 'Sauti Sol',
    city: 'Nairobi',
    country: 'Kenya',
    latitude: -1.286389,
    longitude: 36.817223,
    albumCover: 'https://cdn-images.dzcdn.net/images/cover/c4f0888eeaf101a016ab3d43a612a404/250x250-000000-80-0-0.jpg',
  },
];

app.use(express.json());
app.use(cookieParser());

app.post('/api/auth/create', async (req, res) => {
  const { email, password } = req.body || {};
  const validationError = validateCredentials(email, password);
  if (validationError) {
    return res.status(400).send({ msg: validationError });
  }
  const normalizedEmail = email.trim();

  try {
    if (await findUser('email', normalizedEmail)) {
      return res.status(409).send({ msg: 'Existing user' });
    }

    const { user, token } = await createUser(normalizedEmail, password);
    setAuthCookie(res, token);
    res.send({ email: user.email, hasLoggedInBefore: user.hasLoggedInBefore });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).send({ msg: 'Existing user' });
    }
    console.error('Unable to save the new user account:', error);
    res.status(500).send({ msg: 'Could not save your account. Please try again.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(401).send({ msg: loginFailureMessage });
    }

    const user = await findUser('email', email.trim());
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).send({ msg: loginFailureMessage });
    }

    const hasLoggedInBefore = user.hasLoggedInBefore === true;
    const token = uuid.v4();
    await usersCollection.updateOne(
      { _id: user._id },
      { $set: { tokenHash: hashAuthToken(token), hasLoggedInBefore: true } },
    );
    setAuthCookie(res, token);
    res.send({ email: user.email, hasLoggedInBefore });
  } catch (error) {
    console.error('Unable to start the user session:', error);
    res.status(500).send({ msg: 'Could not save your session. Please try again.' });
  }
});

app.delete('/api/auth/logout', async (req, res) => {
  try {
    const token = req.cookies[authCookieName];
    const user = typeof token === 'string'
      ? await findUser('tokenHash', hashAuthToken(token))
      : null;
    if (user) {
      await usersCollection.updateOne(
        { _id: user._id },
        { $unset: { tokenHash: '' } },
      );
    }
    res.clearCookie(authCookieName);
    res.status(204).end();
  } catch (error) {
    console.error('Unable to revoke the user session:', error);
    res.status(500).send({ msg: 'Could not sign out. Please try again.' });
  }
});

app.get('/api/user/me', verifyAuth, (req, res) => {
  res.send({
    email: req.authenticatedUser.email,
    hasLoggedInBefore: req.authenticatedUser.hasLoggedInBefore === true,
  });
});

app.get('/api/daily-challenge', verifyAuth, async (_req, res) => {
  try {
    const challenge = await getDailyChallenge();
    if (!challenge) {
      return res.status(404).send({
        msg: `No daily challenge is scheduled for ${getMountainDateKey()}.`,
      });
    }
    res.send(challenge);
  } catch (error) {
    console.error(
      `Daily challenge endpoint failed for ${getMountainDateKey()}:`,
      error,
    );
    res.status(503).send({
      msg: 'Today’s scheduled challenge is temporarily unavailable. Please try again shortly.',
    });
  }
});

app.get('/api/music/deezer/search', verifyAuth, async (req, res) => {
  const { q } = req.query;
  const limit = req.query.limit === undefined ? 10 : Number(req.query.limit);
  if (
    typeof q !== 'string'
    || !q.trim()
    || !Number.isInteger(limit)
    || limit < 1
    || limit > 25
  ) {
    return res.status(400).send({ msg: 'A search query and valid result limit are required' });
  }

  try {
    const url = new URL('https://api.deezer.com/search');
    url.searchParams.set('q', q.trim());
    url.searchParams.set('limit', String(limit));
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Deezer search request failed (${response.status}).`);
    }

    const data = await response.json();
    if (data.error) {
      throw new Error(`Deezer search failed: ${data.error.message || 'unknown error'}.`);
    }
    res.send(data);
  } catch (error) {
    console.error('Unable to search Deezer tracks:', error);
    res.status(502).send({ msg: 'Could not search Deezer right now. Please try again.' });
  }
});

app.get('/api/archives', verifyAuth, async (req, res) => {
  const { start, end } = req.query;
  if (!isDateKey(start) || !isDateKey(end) || start > end) {
    return res.status(400).send({ msg: 'Valid start and end dates are required' });
  }

  const matchingArchives = archives.filter((archive) => (
    archive.date >= start && archive.date <= end
  ));
  const today = getMountainDateKey();
  let savedChallenges;
  try {
    savedChallenges = await dailyChallengesCollection.find({
      date: { $gte: start, $lte: end },
    }).toArray();
  } catch (error) {
    console.error('Unable to load archived challenges:', error);
    return res.status(503).send({ msg: 'Could not load the archive. Please try again.' });
  }
  const scheduledArchives = [...savedChallenges, ...dailyChallengeSchedule].filter((challenge) => (
    challenge.date >= start && challenge.date <= end
  ));
  for (const challenge of scheduledArchives) {
    const archiveChallenge = toArchiveEntry(challenge);
    const existingIndex = matchingArchives.findIndex((entry) => entry.date === challenge.date);
    if (existingIndex >= 0) {
      matchingArchives[existingIndex] = archiveChallenge;
    } else {
      matchingArchives.push(archiveChallenge);
    }
  }

  if (
    today >= start
    && today <= end
    && !scheduledArchives.some((challenge) => challenge.date === today)
  ) {
    try {
      const challenge = await getDailyChallenge();
      if (challenge) {
        const existingIndex = matchingArchives.findIndex((entry) => entry.date === today);
        if (existingIndex >= 0) {
          matchingArchives[existingIndex] = toArchiveEntry(challenge);
        } else {
          matchingArchives.push(toArchiveEntry(challenge));
        }
      }
    } catch (error) {
      console.error('Unable to add today’s challenge to the archive:', error);
    }
  }
  matchingArchives.sort((first, second) => first.date.localeCompare(second.date));
  res.send(matchingArchives);
});

app.get('/api/location/reverse', verifyAuth, async (req, res, next) => {
  const latitude = Number(req.query.latitude);
  const longitude = Number(req.query.longitude);
  if (
    !Number.isFinite(latitude)
    || latitude < -90
    || latitude > 90
    || !Number.isFinite(longitude)
    || longitude < -180
    || longitude > 180
  ) {
    return res.status(400).send({ msg: 'Valid latitude and longitude are required' });
  }

  const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  if (reverseGeocodeCache.has(cacheKey)) {
    return res.send(reverseGeocodeCache.get(cacheKey));
  }

  try {
    const nominatimUrl = new URL('https://nominatim.openstreetmap.org/reverse');
    nominatimUrl.searchParams.set('format', 'jsonv2');
    nominatimUrl.searchParams.set('addressdetails', '1');
    nominatimUrl.searchParams.set('zoom', '10');
    nominatimUrl.searchParams.set('lat', latitude.toString());
    nominatimUrl.searchParams.set('lon', longitude.toString());
    const response = await scheduleNominatimRequest(nominatimUrl);
    if (!response.ok) {
      return res.status(502).send({ msg: 'Could not look up this place right now' });
    }

    const data = await response.json();
    const address = data.address || {};
    const place = {
      city: address.city
        || address.town
        || address.village
        || address.municipality
        || address.hamlet
        || address.county
        || '',
      country: address.country || '',
    };
    if (reverseGeocodeCache.size >= 500) {
      reverseGeocodeCache.delete(reverseGeocodeCache.keys().next().value);
    }
    reverseGeocodeCache.set(cacheKey, place);
    res.send(place);
  } catch (error) {
    next(error);
  }
});

app.get('/api/scores', async (_req, res) => {
  try {
    const leaderboard = await leaderboardsCollection.findOne({ date: getMountainDateKey() });
    res.send(getPublicScores(leaderboard?.scores));
  } catch (error) {
    console.error('Unable to load the daily leaderboard:', error);
    res.status(503).send({ msg: 'Could not load scores. Please try again.' });
  }
});

app.post('/api/score', verifyAuth, async (req, res) => {
  const { score } = req.body;
  if (!Number.isFinite(score) || score < 0) {
    return res.status(400).send({ msg: 'A non-negative score is required' });
  }

  const date = getMountainDateKey();
  const user = req.authenticatedUser;
  const newScore = { name: getPublicName(user.email), score };
  let leaderboard;
  try {
    await leaderboardsCollection.updateOne(
      { date },
      [{
        $set: {
          scores: {
            $slice: [
              {
                $sortArray: {
                  input: {
                    $concatArrays: [
                      { $ifNull: ['$scores', []] },
                      { $literal: [newScore] },
                    ],
                  },
                  sortBy: { score: -1 },
                },
              },
              10,
            ],
          },
        },
      }],
      { upsert: true },
    );
    leaderboard = await leaderboardsCollection.findOne({ date });
  } catch (error) {
    console.error('Unable to save the daily leaderboard:', error);
    return res.status(500).send({ msg: 'Could not save your score. Please try again.' });
  }
  const publicScores = getPublicScores(leaderboard?.scores);
  broadcastLeaderboard(publicScores);
  res.send(publicScores);
});

app.get('/api/health', (req, res) => {
  res.send({ status: 'ok' });
});

app.use(express.static(publicAssetsPath));
app.use((req, res, next) => {
  if (
    req.method !== 'GET'
    || req.path === '/api'
    || req.path.startsWith('/api/')
    || !req.accepts('html')
    || path.extname(req.path)
  ) {
    return next();
  }
  res.vary('Accept');
  res.sendFile(frontendIndexPath, (error) => {
    if (error) {
      next(error);
    }
  });
});

async function createUser(email, password) {
  const token = uuid.v4();
  const user = {
    email,
    password: await bcrypt.hash(password, 10),
    tokenHash: hashAuthToken(token),
    hasLoggedInBefore: false,
  };
  await usersCollection.insertOne(user);
  return { user, token };
}

async function migrateLegacyData(migrationsCollection) {
  const migrationId = 'legacy-json-v1';
  if (await migrationsCollection.findOne({ _id: migrationId })) {
    return;
  }

  await Promise.all([
    migrateLegacyUsers(),
    migrateLegacyScores(),
    migrateLegacyDailyChallenges(),
  ]);
  await migrationsCollection.updateOne(
    { _id: migrationId },
    { $setOnInsert: { completedAt: new Date() } },
    { upsert: true },
  );
}

async function readLegacyData(fileName) {
  try {
    return await fs.readFile(path.join(__dirname, 'data', fileName), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

async function migrateLegacyUsers() {
  const contents = await readLegacyData('users.json');
  if (contents === null) {
    return;
  }

  const savedUsers = JSON.parse(contents);
  if (!Array.isArray(savedUsers) || savedUsers.some((user) => (
    !user
    || typeof user.email !== 'string'
    || typeof user.password !== 'string'
    || (user.tokenHash !== undefined && typeof user.tokenHash !== 'string')
  ))) {
    throw new Error('The saved user account file has an invalid format.');
  }

  for (const { email, password, tokenHash } of savedUsers) {
    await usersCollection.updateOne(
      { email },
      {
        $setOnInsert: {
          email,
          password,
          ...(tokenHash ? { tokenHash } : {}),
        },
      },
      { upsert: true },
    );
  }
}

async function migrateLegacyScores() {
  const contents = await readLegacyData('scores.json');
  if (contents === null) {
    return;
  }

  const savedScores = JSON.parse(contents);
  if (
    !savedScores
    || !isDateKey(savedScores.date)
    || !Array.isArray(savedScores.scores)
    || savedScores.scores.some((entry) => (
      !entry
      || typeof entry.name !== 'string'
      || !Number.isFinite(entry.score)
      || entry.score < 0
    ))
  ) {
    throw new Error('The saved leaderboard file has an invalid format.');
  }

  await leaderboardsCollection.updateOne(
    { date: savedScores.date },
    { $setOnInsert: { date: savedScores.date, scores: savedScores.scores.slice(0, 10) } },
    { upsert: true },
  );
}

async function migrateLegacyDailyChallenges() {
  const contents = await readLegacyData('daily-challenges.json');
  if (contents === null) {
    return;
  }

  const savedChallenges = JSON.parse(contents);
  if (!Array.isArray(savedChallenges) || savedChallenges.some((challenge) => (
    !challenge
    || !isDateKey(challenge.date)
    || typeof challenge.artistId !== 'string'
    || typeof challenge.title !== 'string'
    || typeof challenge.artist !== 'string'
    || typeof challenge.city !== 'string'
    || typeof challenge.country !== 'string'
    || !Number.isFinite(challenge.latitude)
    || !Number.isFinite(challenge.longitude)
  ))) {
    throw new Error('The saved daily challenge file has an invalid format.');
  }

  for (const challenge of savedChallenges) {
    await dailyChallengesCollection.updateOne(
      { date: challenge.date },
      { $setOnInsert: challenge },
      { upsert: true },
    );
  }
}

async function getDailyChallenge() {
  const date = getMountainDateKey();
  const scheduled = dailyChallengeSchedule.find((challenge) => challenge.date === date);
  console.info(
    `[daily-challenge] Mountain Time date=${date}; prebuilt challenge exists=${Boolean(scheduled)}`,
  );
  if (scheduled) {
    return getScheduledDailyChallenge(dailyChallengeSchedule, date);
  }

  const challenge = await getOrCreateDailyChallenge(date);
  return refreshChallengePreview(challenge);
}

async function getOrCreateDailyChallenge(date) {
  const existingChallenge = await dailyChallengesCollection.findOne({ date });
  if (existingChallenge) {
    return existingChallenge;
  }

  try {
    return await createDailyChallenge(date);
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    const challenge = await dailyChallengesCollection.findOne({ date });
    if (!challenge) {
      throw error;
    }
    return challenge;
  }
}

function prepareDailyChallengeWindow() {
  if (dailyChallengeWindowPromise) {
    return dailyChallengeWindowPromise;
  }

  dailyChallengeWindowPromise = ensureDailyChallengeWindow({
    startDate: getMountainDateKey(),
    daysAhead: dailyChallengeLookaheadDays,
    isPrebuiltDate: (date) => dailyChallengeSchedule.some((challenge) => challenge.date === date),
    getOrCreateChallenge: getOrCreateDailyChallenge,
  }).finally(() => {
    dailyChallengeWindowPromise = null;
  });
  return dailyChallengeWindowPromise;
}

async function createDailyChallenge(date) {
  const signal = AbortSignal.timeout(30_000);
  const chartUrl = new URL('https://api.deezer.com/chart/0/tracks');
  chartUrl.searchParams.set('limit', '100');
  const chartResponse = await fetch(chartUrl, { signal });
  console.info(
    `[daily-challenge] Deezer chart response status=${chartResponse.status}.`,
  );
  if (!chartResponse.ok) {
    throw new Error(`Deezer chart request failed (${chartResponse.status}).`);
  }

  const chart = await chartResponse.json();
  if (chart.error) {
    console.error('[daily-challenge] Deezer returned an API error:', chart.error);
    throw new Error(`Deezer chart request failed: ${chart.error.message || 'unknown error'}.`);
  }
  const deezerTracks = Array.isArray(chart.data) ? chart.data : [];
  console.info(`[daily-challenge] Deezer returned ${deezerTracks.length} tracks.`);
  const savedChallenges = await dailyChallengesCollection.find({}).toArray();
  const usedIdentifiers = createUsedChallengeIdentifiers([
    ...archives,
    ...savedChallenges,
  ]);
  const candidates = [];
  for (const track of deezerTracks) {
    const label = `"${track.title || 'Untitled'}" by ${track.artist?.name || 'Unknown artist'}`;
    let skipReason = '';
    if (!track.preview) {
      skipReason = 'no preview';
    } else if (!track.id) {
      skipReason = 'missing Deezer track ID';
    } else if (!track.artist?.id || !track.artist?.name) {
      skipReason = 'missing Deezer artist ID or name';
    } else if (!isUnusedDeezerCandidate(track, usedIdentifiers)) {
      skipReason = 'track ID or artist was already used';
    }

    if (skipReason) {
      console.info(`[daily-challenge] Skipping Deezer candidate ${label}: ${skipReason}.`);
    } else {
      candidates.push(track);
    }
  }
  console.info(`[daily-challenge] ${candidates.length} unused Deezer candidates remain.`);
  if (candidates.length === 0) {
    throw new Error('Deezer did not provide any unused tracks with previews.');
  }

  const startIndex = hashString(date) % candidates.length;
  const orderedCandidates = [
    ...candidates.slice(startIndex),
    ...candidates.slice(0, startIndex),
  ];

  const candidateFailures = [];
  for (const track of orderedCandidates) {
    const candidateLabel = `"${track.title}" by ${track.artist.name}`;
    let challenge;
    try {
      const artist = await findMusicBrainzArtist(track.artist.name, signal);
      if (!artist) {
        console.info(`[daily-challenge] Skipping ${candidateLabel}: no matching MusicBrainz artist.`);
        continue;
      }
      if (!artist['begin-area']?.name) {
        console.info(`[daily-challenge] Skipping ${candidateLabel}: MusicBrainz artist has no begin area.`);
        continue;
      }
      if (!isUnusedMusicBrainzArtist(artist, usedIdentifiers)) {
        console.info(`[daily-challenge] Skipping ${candidateLabel}: MusicBrainz artist was already used.`);
        continue;
      }
      const country = artist.area?.name || artist.country;
      if (!country) {
        console.info(`[daily-challenge] Skipping ${candidateLabel}: MusicBrainz artist has no country.`);
        continue;
      }
      const origin = await geocodeArtistOrigin(
        artist['begin-area'].name,
        country,
        artist.country,
        signal,
      );
      if (!origin) {
        console.info(`[daily-challenge] Skipping ${candidateLabel}: Nominatim returned no valid coordinates.`);
        continue;
      }

      const recording = await findMusicBrainzRecording(track.title, artist.id, signal);
      if (!isUnusedRecording(recording, usedIdentifiers)) {
        console.info(
          `[daily-challenge] Skipping ${candidateLabel}: MusicBrainz recording ${recording.id} was already used.`,
        );
        continue;
      }

      challenge = {
        date,
        artistId: String(track.artist.id),
        title: recording?.title || track.title,
        artist: artist.name,
        city: artist['begin-area'].name,
        country,
        latitude: origin.latitude,
        longitude: origin.longitude,
        musicMetadata: {
          source: 'MusicBrainz',
          artistId: String(artist.id),
          recordingId: recording?.id || '',
          title: recording?.title || track.title,
          artist: artist.name,
          release: recording?.releases?.[0]?.title || track.album?.title || '',
          url: recording?.id ? `https://musicbrainz.org/recording/${recording.id}` : '',
        },
        preview: {
          provider: 'Deezer',
          trackId: track.id,
          durationSeconds: 30,
          url: track.preview,
          trackUrl: track.link,
          albumCover: track.album?.cover_medium || track.album?.cover || '',
        },
      };
    } catch (error) {
      if (signal.aborted) {
        throw error;
      }
      candidateFailures.push(error);
      console.warn(
        `[daily-challenge] Skipping ${candidateLabel}; MusicBrainz or Nominatim lookup failed:`,
        error,
      );
    }

    if (!challenge) {
      continue;
    }

    const latestSavedChallenges = await dailyChallengesCollection.find({}).toArray();
    const latestUsedIdentifiers = createUsedChallengeIdentifiers([
      ...archives,
      ...latestSavedChallenges,
    ]);
    if (!isUnusedChallenge(challenge, latestUsedIdentifiers)) {
      console.warn(
        `[daily-challenge] Skipping ${candidateLabel}: identifiers became used before save.`,
      );
      continue;
    }

    await dailyChallengesCollection.insertOne(challenge);
    console.info(
      `[daily-challenge] Saved new challenge for ${date}: ${candidateLabel} (Deezer track ${challenge.preview.trackId}).`,
    );
    return challenge;
  }

  const reason = candidateFailures.length
    ? ` All ${candidateFailures.length} candidate lookups failed.`
    : '';
  const error = new Error(
    `No unused Deezer track could be verified with MusicBrainz and Nominatim.${reason}`,
  );
  console.error(`[daily-challenge] Generation exhausted candidates for ${date}:`, error);
  throw error;
}

async function findMusicBrainzArtist(name, signal) {
  const url = new URL('https://musicbrainz.org/ws/2/artist/');
  url.searchParams.set('query', `artist:"${name.replaceAll('"', '')}"`);
  url.searchParams.set('fmt', 'json');
  url.searchParams.set('limit', '5');
  const data = await fetchMusicBrainzJson(url, signal);
  const artists = Array.isArray(data.artists) ? data.artists : [];
  const match = artists.find((artist) => (
    normalizeMusicText(artist.name) === normalizeMusicText(name)
  ));
  console.info(
    `[daily-challenge] MusicBrainz artist search "${name}": ${artists.length} results; exact match=${Boolean(match)}.`,
  );
  return match;
}

async function findMusicBrainzRecording(title, artistId, signal) {
  const url = new URL('https://musicbrainz.org/ws/2/recording/');
  url.searchParams.set(
    'query',
    `arid:${artistId} AND recording:"${title.replaceAll('"', '')}"`,
  );
  url.searchParams.set('fmt', 'json');
  url.searchParams.set('limit', '5');
  const data = await fetchMusicBrainzJson(url, signal);
  const recordings = Array.isArray(data.recordings) ? data.recordings : [];
  const match = recordings.find((recording) => (
    normalizeMusicText(recording.title) === normalizeMusicText(title)
  ));
  console.info(
    `[daily-challenge] MusicBrainz recording search "${title}": ${recordings.length} results; exact match=${Boolean(match)}.`,
  );
  return match;
}

function fetchMusicBrainzJson(url, signal) {
  return scheduleMusicBrainzRequest(url, signal).then(async (response) => {
    console.info(`[daily-challenge] MusicBrainz response status=${response.status} for ${url.pathname}.`);
    if (!response.ok) {
      throw new Error(`MusicBrainz request failed (${response.status}).`);
    }
    try {
      return await response.json();
    } catch (error) {
      console.error(`[daily-challenge] MusicBrainz returned invalid JSON for ${url.pathname}:`, error);
      throw error;
    }
  });
}

async function geocodeArtistOrigin(city, country, countryCode, signal) {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('limit', '1');
  url.searchParams.set('q', `${city}, ${country}`);
  if (/^[A-Za-z]{2}$/.test(countryCode || '')) {
    url.searchParams.set('countrycodes', countryCode.toLowerCase());
  }
  const response = await scheduleNominatimRequest(url, signal);
  console.info(`[daily-challenge] Nominatim geocoding response status=${response.status}.`);
  if (!response.ok) {
    throw new Error(`Nominatim geocoding request failed (${response.status}).`);
  }
  const results = await response.json();
  if (!Array.isArray(results)) {
    console.warn('[daily-challenge] Nominatim returned an unexpected response format.');
    return null;
  }
  const latitude = Number(results[0]?.lat);
  const longitude = Number(results[0]?.lon);
  const origin = Number.isFinite(latitude) && Number.isFinite(longitude)
    ? { latitude, longitude }
    : null;
  console.info(`[daily-challenge] Nominatim returned ${results.length} results; valid coordinates=${Boolean(origin)}.`);
  return origin;
}

function normalizeMusicText(value) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
}

function hashString(value) {
  let hash = 0;
  for (const character of value) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return hash;
}

function toArchiveEntry(challenge) {
  return {
    date: challenge.date,
    title: challenge.title,
    artist: challenge.artist,
    city: challenge.city,
    country: challenge.country,
    latitude: challenge.latitude,
    longitude: challenge.longitude,
    albumCover: challenge.preview?.albumCover || challenge.albumCover || '',
  };
}

async function findUser(field, value) {
  if (!value) {
    return null;
  }
  return usersCollection.findOne({ [field]: value });
}

function hashAuthToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function findAuthenticatedUser(token) {
  return typeof token === 'string'
    ? findUser('tokenHash', hashAuthToken(token))
    : null;
}

async function verifyAuth(req, res, next) {
  const user = await findAuthenticatedUser(req.cookies[authCookieName]);
  if (!user) {
    return res.status(401).send({ msg: 'Unauthorized' });
  }
  req.authenticatedUser = user;
  next();
}

function setAuthCookie(res, token) {
  res.cookie(authCookieName, token, {
    maxAge: 1000 * 60 * 60 * 24 * 365,
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    sameSite: 'strict',
  });
}

function getPublicName(email) {
  const localPart = email.split('@')[0];
  return localPart.split('.')[0] || 'Player';
}

function getPublicScores(scores = []) {
  return scores.map(({ name, score }) => ({
    name: getPublicName(name),
    score,
  }));
}

function broadcastLeaderboard(publicScores) {
  const message = JSON.stringify({
    event: 'leaderboard:update',
    scores: publicScores,
  });
  for (const client of webSocketServer.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message, (error) => {
        if (error) {
          console.error('Unable to send a leaderboard update:', error);
        }
      });
    }
  }
}

function getAuthTokenFromCookieHeader(cookieHeader) {
  if (typeof cookieHeader !== 'string') {
    return null;
  }
  const authCookie = cookieHeader
    .split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${authCookieName}=`));
  return authCookie ? authCookie.slice(authCookieName.length + 1) : null;
}

function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime())
    && parsedDate.toISOString().slice(0, 10) === value;
}

function getMountainDateKey() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Denver',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const dateParts = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

function scheduleNominatimRequest(url, signal) {
  const request = nominatimRequestQueue.then(async () => {
    const wait = Math.max(0, 1000 - (Date.now() - lastNominatimRequestAt));
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    lastNominatimRequestAt = Date.now();
    return fetch(url, {
      headers: { 'User-Agent': 'TuneCatcher/1.0 (reverse geocoding)' },
      signal,
    });
  });
  nominatimRequestQueue = request.then(() => undefined, () => undefined);
  return request;
}

function scheduleMusicBrainzRequest(url, signal) {
  const request = musicBrainzRequestQueue.then(async () => {
    const wait = Math.max(0, 1000 - (Date.now() - lastMusicBrainzRequestAt));
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    lastMusicBrainzRequestAt = Date.now();
    return fetch(url, {
      headers: { 'User-Agent': 'TuneCatcher/1.0 (daily challenge metadata)' },
      signal,
    });
  });
  musicBrainzRequestQueue = request.then(() => undefined, () => undefined);
  return request;
}

const port = process.argv.length > 2 ? process.argv[2] : 4000;
server.on('upgrade', async (request, socket, head) => {
  if (new URL(request.url, 'http://localhost').pathname !== '/ws') {
    socket.destroy();
    return;
  }

  try {
    const token = getAuthTokenFromCookieHeader(request.headers.cookie);
    const user = await findAuthenticatedUser(token);
    if (!user) {
      socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      return;
    }

    webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
      webSocketServer.emit('connection', webSocket, request);
    });
  } catch (error) {
    console.error('Unable to authenticate a WebSocket connection:', error);
    socket.destroy();
  }
});
webSocketServer.on('connection', (webSocket) => {
  webSocket.on('error', (error) => {
    console.error('Leaderboard WebSocket connection failed:', error);
  });
});

async function startServer() {
  try {
    const database = await connectDatabase();
    usersCollection = database.collection('users');
    leaderboardsCollection = database.collection('leaderboards');
    dailyChallengesCollection = database.collection('dailyChallenges');

    await Promise.all([
      usersCollection.createIndex({ email: 1 }, { unique: true }),
      usersCollection.createIndex({ tokenHash: 1 }, { unique: true, sparse: true }),
      leaderboardsCollection.createIndex({ date: 1 }, { unique: true }),
      dailyChallengesCollection.createIndex({ date: 1 }, { unique: true }),
    ]);
    await migrateLegacyData(database.collection('migrations'));

    validateDailyChallengeSchedule(dailyChallengeSchedule);
    server.listen(port, () => {
      console.log(`Listening on port ${port}`);
      void prepareDailyChallengeWindow();
      setInterval(() => {
        void prepareDailyChallengeWindow();
      }, dailyChallengeRefreshIntervalMs);
    });
  } catch (error) {
    console.error('Could not initialize MongoDB application data:', error);
    try {
      await closeDatabase();
    } catch (closeError) {
      console.error('Could not close the MongoDB client after startup failure:', closeError);
    }
    process.exitCode = 1;
  }
}

startServer();
