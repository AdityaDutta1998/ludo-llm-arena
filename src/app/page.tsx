"use client";

import { useArenaStore } from "@/store/useArenaStore";
import { ConfigPhase } from "@/components/phases/ConfigPhase";
import { BoardPhase } from "@/components/phases/BoardPhase";
import { SummaryPhase } from "@/components/phases/SummaryPhase";

export default function Home() {
  const phase = useArenaStore((s) => s.phase);
  return (
    <main className="min-h-screen">
      {phase === "config" && <ConfigPhase />}
      {phase === "board" && <BoardPhase />}
      {phase === "summary" && <SummaryPhase />}
    </main>
  );
}
