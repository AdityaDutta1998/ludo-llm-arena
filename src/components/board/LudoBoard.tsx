"use client";

import { useMemo } from "react";
import {
  CENTER_CELL,
  COLOR_HEX,
  GRID_SIZE,
  HOME_COLUMN_CELLS,
  SAFE_SQUARES,
  START_OFFSET,
  TRACK_CELLS,
  YARD_CELLS,
  type Cell,
} from "@/game/constants";
import { PLAYER_COLORS } from "@/game/types";
import type { GameState, PlayerColor, Token } from "@/game/types";

type CellKind = "empty" | "yard" | "track" | "home" | "center";
interface CellInfo {
  kind: CellKind;
  color?: PlayerColor;
  safe?: boolean;
  start?: boolean;
}

/** Build the static 15x15 board description once. */
function buildGrid(): CellInfo[][] {
  const grid: CellInfo[][] = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => ({ kind: "empty" }) as CellInfo),
  );

  const corner: Record<PlayerColor, [number, number]> = {
    red: [0, 0],
    green: [0, 9],
    yellow: [9, 9],
    blue: [9, 0],
  };
  for (const color of PLAYER_COLORS) {
    const [r0, c0] = corner[color];
    for (let r = r0; r < r0 + 6; r++)
      for (let c = c0; c < c0 + 6; c++) grid[r][c] = { kind: "yard", color };
  }

  TRACK_CELLS.forEach(([r, c], i) => {
    const startColor = (Object.keys(START_OFFSET) as PlayerColor[]).find(
      (col) => START_OFFSET[col] === i,
    );
    grid[r][c] = {
      kind: "track",
      safe: SAFE_SQUARES.has(i),
      color: startColor,
      start: startColor != null,
    };
  });

  for (const color of PLAYER_COLORS) {
    for (const [r, c] of HOME_COLUMN_CELLS[color]) {
      grid[r][c] = { kind: "home", color };
    }
  }
  const [cr, cc] = CENTER_CELL;
  grid[cr][cc] = { kind: "center" };
  return grid;
}

function tokenCell(token: Token): Cell {
  if (token.state === "yard") return YARD_CELLS[token.color][token.index];
  if (token.state === "finished") return CENTER_CELL;
  if (token.state === "homeColumn")
    return HOME_COLUMN_CELLS[token.color][token.progress - 51];
  return TRACK_CELLS[token.absoluteSquare ?? 0];
}

function cellClass(info: CellInfo): string {
  switch (info.kind) {
    case "track":
      return info.safe ? "bg-neutral-300" : "bg-neutral-100";
    case "home":
    case "yard":
      return "";
    case "center":
      return "bg-neutral-400";
    default:
      return "bg-transparent";
  }
}

export function LudoBoard({ state }: { state: GameState }) {
  const grid = useMemo(() => buildGrid(), []);

  // Group tokens by their cell so stacks render as a count.
  const tokensByCell = useMemo(() => {
    const map = new Map<string, Token[]>();
    for (const color of PLAYER_COLORS) {
      for (const t of state.tokens[color]) {
        const [r, c] = tokenCell(t);
        const key = `${r},${c}`;
        const list = map.get(key) ?? [];
        list.push(t);
        map.set(key, list);
      }
    }
    return map;
  }, [state]);

  return (
    <div
      className="relative aspect-square w-full max-w-[560px] rounded-lg border border-neutral-700 bg-neutral-900 p-1"
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${GRID_SIZE}, 1fr)`,
        gridTemplateRows: `repeat(${GRID_SIZE}, 1fr)`,
        gap: "1px",
      }}
    >
      {grid.flatMap((row, r) =>
        row.map((info, c) => {
          const tint =
            (info.kind === "yard" || info.kind === "home" || info.start) &&
            info.color
              ? `${COLOR_HEX[info.color]}33`
              : undefined;
          const tokens = tokensByCell.get(`${r},${c}`);
          return (
            <div
              key={`${r}-${c}`}
              className={`relative flex items-center justify-center ${cellClass(info)}`}
              style={{ backgroundColor: tint }}
            >
              {info.kind === "track" && info.safe && !tokens && (
                <span className="text-[8px] text-neutral-500">★</span>
              )}
              {tokens && tokens.length > 0 && (
                <Stack tokens={tokens} />
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}

function Stack({ tokens }: { tokens: Token[] }) {
  // All tokens here share a colour in yard/home; on the track they may not.
  const primary = tokens[0].color;
  return (
    <div
      className="flex h-3/4 w-3/4 items-center justify-center rounded-full border border-black/40 text-[9px] font-bold text-white shadow"
      style={{ backgroundColor: COLOR_HEX[primary] }}
      title={tokens.map((t) => t.id).join(", ")}
    >
      {tokens.length > 1 ? tokens.length : ""}
    </div>
  );
}
