import React, { useState } from 'react';
import { getDisplayName } from '../utils/displayName';

function isCurrentPlayer(entry, currentPlayerName) {
  return currentPlayerName
    && getDisplayName(entry.name).toLocaleLowerCase() === currentPlayerName;
}

export default function Leaderboard({
  scores,
  user,
  isLive,
  status = 'ready',
}) {
  const [showLeaderboard, setShowLeaderboard] = useState(true);
  const rankedScores = [...scores]
    .sort((first, second) => second.score - first.score)
    .slice(0, 10);
  const topThree = rankedScores.slice(0, 3);
  const remainingScores = rankedScores.slice(3);
  const currentPlayerName = user ? getDisplayName(user).toLocaleLowerCase() : '';

  return (
    <aside className="result-board-card shadow-sm border-0 rounded-4 mt-4">
      <div className="leaderboard-heading">
        <h3>Top scores</h3>
        {isLive && (
          <span className="leaderboard-live" role="status">
            <span aria-hidden="true" />
            Live
          </span>
        )}
      </div>
      <button
        type="button"
        className="leaderboard-toggle"
        aria-expanded={showLeaderboard}
        onClick={() => setShowLeaderboard((showing) => !showing)}
      >
        {showLeaderboard ? 'Hide leaderboard' : 'Show leaderboard'}
      </button>
      {showLeaderboard && (
        status === 'loading' && rankedScores.length === 0 ? (
          <p className="leaderboard-empty" role="status">Loading scores…</p>
        ) : status === 'error' && rankedScores.length === 0 ? (
          <p className="leaderboard-empty" role="alert">
            Scores are unavailable. Check the backend connection and reload to try again.
          </p>
        ) : rankedScores.length > 0 ? (
          <>
            <ol className="leaderboard-top-scores" aria-label="Top three scores">
              {topThree.map((entry, index) => {
                const rank = index + 1;
                const isCurrent = isCurrentPlayer(entry, currentPlayerName);
                return (
                  <li
                    className={`leaderboard-top-row${isCurrent ? ' is-current-player' : ''}`}
                    data-rank={rank}
                    key={`${entry.name}-${rank}`}
                  >
                    <span className="leaderboard-row-player">
                      <span className="leaderboard-rank">
                        {rank === 1 ? '1st' : rank === 2 ? '2nd' : '3rd'}
                      </span>
                      <span className="leaderboard-player-name">
                        {getDisplayName(entry.name)}
                      </span>
                      {isCurrent && <span className="leaderboard-you">You</span>}
                    </span>
                    <strong>{entry.score} pts</strong>
                  </li>
                );
              })}
            </ol>
            {remainingScores.length > 0 && (
              <ol className="leaderboard-rest" start={4} aria-label="More scores">
                {remainingScores.map((entry, index) => {
                  const isCurrent = isCurrentPlayer(entry, currentPlayerName);
                  return (
                    <li
                      className={isCurrent ? 'is-current-player' : ''}
                      key={`${entry.name}-${index + 4}`}
                    >
                      <span>
                        {index + 4}. {getDisplayName(entry.name)}
                        {isCurrent && <span className="leaderboard-you">You</span>}
                      </span>
                      <strong>{entry.score} pts</strong>
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        ) : (
          <p className="leaderboard-empty">No scores yet</p>
        )
      )}
    </aside>
  );
}
