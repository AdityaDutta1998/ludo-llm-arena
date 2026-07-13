"use client";

import { useArenaStore } from "@/store/useArenaStore";
import { COLOR_HEX } from "@/game/constants";

export function ReasoningFeed() {
  const feed = useArenaStore((s) => s.reasoningFeed);
  const recent = [...feed].slice(-40).reverse();

  return (
    <div className="flex h-full flex-col rounded-lg border border-neutral-700 bg-neutral-900">
      <div className="border-b border-neutral-800 px-3 py-2 text-sm font-medium text-neutral-200">
        Live reasoning
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {recent.length === 0 && (
          <div className="text-xs text-neutral-500">
            Moves and the model&apos;s reasoning will appear here.
          </div>
        )}
        {recent.map((t, i) => (
          <div key={`${t.gameIndex}-${t.turnNumber}-${i}`} className="text-xs">
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: COLOR_HEX[t.color] }}
              />
              <span className="font-medium text-neutral-200">{t.label}</span>
              <span className="text-neutral-500">rolled {t.roll}</span>
              {t.fallback && (
                <span className="rounded bg-red-900 px-1 text-[10px] text-red-200">
                  illegal → fallback
                </span>
              )}
            </div>
            <div className="pl-4 text-neutral-400">{t.reasoning}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
