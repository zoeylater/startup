import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { getDisplayName } from '../utils/displayName';
import { formatDistanceMiles } from '../utils/formatDistance';
import ResultMap from './ResultMap';

export default function Result({
  result,
  scores,
  dailyTrack,
  isArchiveResult = false,
  challengeDate,
}) {
  const [showLeaderboard, setShowLeaderboard] = useState(true);
  const albumCover = dailyTrack?.preview?.albumCover || result?.albumCover;
  const musicMetadata = dailyTrack?.musicMetadata || result?.musicMetadata;
  const hasCoordinates = Number.isFinite(result?.latitude)
    && Number.isFinite(result?.longitude)
    && Number.isFinite(result?.actualLatitude)
    && Number.isFinite(result?.actualLongitude);

  return (
    <main className="result-page container py-4">
      <section className="result-card shadow-sm border-0 rounded-4">
        <div className="result-inner-panel p-3 p-md-4">
          {result ? (
            <>
              <p className={`result-badge${result.score >= 500 ? '' : ' result-badge-thanks'}`}>
                {result.score >= 500 ? 'Nice!' : 'Thanks for playing!'}
              </p>
              <p className="result-subtitle">
                {isArchiveResult && challengeDate
                  ? `Archive challenge · ${new Date(`${challengeDate}T00:00:00`).toLocaleDateString()}`
                  : 'Here are your results:'}
              </p>

              {hasCoordinates && (
                <ResultMap
                  guess={{ latitude: result.latitude, longitude: result.longitude }}
                  actual={{ latitude: result.actualLatitude, longitude: result.actualLongitude }}
                />
              )}

              <div className={`result-breakdown${hasCoordinates ? '' : ' result-breakdown-immediate'}`}>
                <div className="result-stats row g-3">
                  <div className="result-metric col-12 col-md-4">
                    <span className="result-metric-label">Your guess</span>
                    <span className="result-metric-value guess-value">
                      {result.guessLocation || `${result.latitude.toFixed(2)}°, ${result.longitude.toFixed(2)}°`}
                    </span>
                  </div>
                  <div className="result-metric col-12 col-md-4">
                    <span className="result-metric-label">Actual location</span>
                    <span className="result-metric-value actual-value">
                      {result.actualCountry}, {result.actualCity}
                    </span>
                  </div>
                  <div className="result-metric result-score-box col-12 col-md-4">
                    <span className="result-metric-label">Score</span>
                    <span className="result-metric-value score-value">{result.score} points</span>
                  </div>
                </div>
                <p className="result-note">
                  You were approximately {formatDistanceMiles(result.distanceKm)}
                  {' '}from the correct location.
                </p>
                <p className="result-score-explanation">
                  Closer guesses earn more points. Distance is measured in kilometers; your score is{' '}
                  <code>max(0, round(1000 * (1 - distanceKm / 20000)))</code>.
                </p>
              </div>
              {albumCover && (
                <img
                  className="daily-track-cover"
                  src={albumCover}
                  alt={`${musicMetadata?.release || 'Daily track'} album cover`}
                />
              )}
              {musicMetadata && (
                <p className="daily-track-caption result-note">
                  <strong>{musicMetadata.title}</strong>
                  <span>by {musicMetadata.artist}</span>
                </p>
              )}
              <Link
                className="btn btn-primary mt-3"
                to={isArchiveResult ? '/result' : '/'}
              >
                {isArchiveResult ? "Back to today's results" : 'Back to home'}
              </Link>
            </>
          ) : (
            <>
              <h2 className="mb-3">No results yet</h2>
              <p>Submit a guess for today’s song to see your score.</p>
              <Link className="btn btn-primary" to="/guess">Make a guess</Link>
            </>
          )}
          {!isArchiveResult && (
            <Link className="btn btn-secondary archive-link mt-3" to="/archives">
              From the Archives
            </Link>
          )}
        </div>
      </section>

      {!isArchiveResult && (
        <aside className="result-board-card shadow-sm border-0 rounded-4 mt-4">
          <h3>Top scores</h3>
          <button
            type="button"
            className="leaderboard-toggle"
            aria-expanded={showLeaderboard}
            onClick={() => setShowLeaderboard((showing) => !showing)}
          >
            {showLeaderboard ? 'Hide leaderboard' : 'Show leaderboard'}
          </button>
          {showLeaderboard && (
            <ol className="score-list">
              {scores.length > 0 ? scores.map((entry, index) => (
                <li key={`${entry.name}-${index}`}>
                  <span>{getDisplayName(entry.name)}</span><strong>{entry.score}</strong>
                </li>
              )) : <li>No scores yet</li>}
            </ol>
          )}
        </aside>
      )}
    </main>
  );
}
