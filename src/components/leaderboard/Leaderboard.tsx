"use client";

import {
  avgFinish,
  useLeaderboardStore,
} from "@/store/useLeaderboardStore";

export function Leaderboard() {
  const { entries, reset } = useLeaderboardStore();
  const rows = Object.values(entries).sort(
    (a, b) =>
      b.wins - a.wins ||
      (avgFinish(a) ?? 9) - (avgFinish(b) ?? 9) ||
      b.gamesPlayed - a.gamesPlayed,
  );

  return (
    <section className="rounded-lg border border-neutral-800 bg-neutral-900 p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-300">
          All-time leaderboard
        </h2>
        {rows.length > 0 && (
          <button
            onClick={reset}
            className="text-xs text-neutral-500 hover:text-neutral-300"
          >
            Reset
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-neutral-500">
          No games recorded yet. Run a series to populate the leaderboard.
        </p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-neutral-500">
            <tr>
              <th className="py-1">Model</th>
              <th>Games</th>
              <th>Wins</th>
              <th>Win %</th>
              <th>Avg finish</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.catalogId} className="border-t border-neutral-800">
                <td className="py-1 text-neutral-200">{e.label}</td>
                <td>{e.gamesPlayed}</td>
                <td>{e.wins}</td>
                <td>
                  {e.gamesPlayed
                    ? `${Math.round((e.wins / e.gamesPlayed) * 100)}%`
                    : "—"}
                </td>
                <td>{avgFinish(e)?.toFixed(2) ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
