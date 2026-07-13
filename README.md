# Ludo LLM Arena

**Four frontier LLMs play Ludo against each other — and you get a data-backed
read on how differently they reason.** Run a series (single game, best-of-3, or
best-of-5), watch the board play out in real time, and export a blog-ready
comparison of each model's decision-making style.

Built with Next.js (App Router) + TypeScript + Tailwind. The game engine is fully
deterministic and unit-tested; every LLM call goes through a stateless serverless
proxy so API keys never reach the browser.

## Why this exists

Most LLM benchmarks measure knowledge or coding. Ludo probes something different:
**spatial reasoning under uncertainty**. Every turn a model must read a board
state, weigh a probabilistic dice roll, and choose between competing goals —
race a token home, capture an opponent, get a piece out of the yard, or play
safe. There's no single "correct" answer, so the *reasoning* a model gives for
each move reveals its temperament: aggressive vs. cautious, greedy vs.
positional, coherent vs. erratic.

This project turns that into a repeatable experiment. Because it captures every
model's turn-by-turn reasoning plus hard statistics (captures, tokens home,
illegal-move rate, win/finish position), you can characterize *how* each model
approaches the problem — not just who won. (Ludo is dice-driven, so treat win
counts as a small sample; the behavioral signal is the interesting part.)

## How it works

```
Browser (engine + UI)  ──per turn──▶  /api/llm (stateless proxy)  ──▶  provider
   deterministic Ludo                  injects key from env,             Anthropic / OpenAI
   runs locally, renders               never logs or returns it          Google / OpenRouter
```

- **Engine** (`src/game`): standard Ludo — exit on a 6, captures, safe squares,
  exact roll to finish, extra turn on 6, three-sixes forfeit. A seeded PRNG makes
  every game reproducible from `(seed, seating, rules)`.
- **AI layer** (`src/ai`): a strict per-turn prompt → `{chosen_move, reasoning}`.
  Malformed or illegal replies are retried (with backoff on rate limits), then
  fall back to a deterministic legal move — logged as a **reliability metric**.
  Turns with only one legal move are auto-played with no API call.
- **Experiment** (`src/experiment`): runs the series, rotates the starting seat
  each game for fairness, aggregates per-model stats, asks one model to write the
  narrative, and exports Markdown + JSON.

## The reference lineup

A fair comparison means comparing the same *tier*. This project defaults to each
lab's fast, non-reasoning "chat" model — genuinely apples-to-apples:

| Player | Model | Provider |
|---|---|---|
| Red | Claude Sonnet 4.6 | Anthropic |
| Green | GPT-4o | OpenAI |
| Yellow | Gemini 3.5 Flash | Google |
| Blue | DeepSeek V3.2 | OpenRouter |

Every slot is a dropdown — swap in any model from `src/ai/registry.ts`, including
a **Mock Bot** (local heuristic, no API) to try the whole flow at zero cost.

---

## Replicate it

### 1. Clone and install

```bash
git clone https://github.com/AdityaDutta1998/ludo-llm-arena.git
cd ludo-llm-arena
npm install
```

### 2. Get API keys

You need a key for each provider whose model you use. To reproduce the default
lineup you need four (three are ~free or cents; none is expensive):

| Provider | Where | Cost | Notes |
|---|---|---|---|
| **Anthropic** | console.anthropic.com | Prepaid (~$5 min) | **Separate** from a Claude.ai subscription — that gives $0 API credit |
| **OpenAI** | platform.openai.com | Prepaid (~$5 min) | Separate from ChatGPT Plus |
| **Google** | aistudio.google.com | Pay-as-you-go | **Enable billing** — the free tier throttles/deprecates fast |
| **OpenRouter** | openrouter.ai | ~$2 credit (DeepSeek is cents) | One key → many open models |

> Want to try it free first? Set every slot to **Mock Bot (no API)** — no keys
> required. It plays a heuristic, so it's for testing the flow, not a real
> comparison.

### 3. Configure

```bash
cp .env.example .env.local
```

Edit `.env.local` (gitignored — never commit it) and fill in the keys you have:

```
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
GOOGLE_API_KEY=AIza...
OPENROUTER_API_KEY=sk-or-...
```

### 4. Run

```bash
npm run dev            # http://localhost:3000
```

Pick your four models, choose a series length, and hit **Start**.

**Recommended flow for a real run:**
1. Do a **Best-of-1** first and check the per-model "Est. $" on the summary.
2. Then run **Best-of-3** with **paired dice** (same luck each game → differences
   come from decisions, not rolls) and **Instant** playback (games run in
   parallel to finish in minutes).
3. Export **Markdown** (blog draft) + **JSON** (raw per-turn log) from the summary.

### Notes on model choice

- Model IDs move fast. The IDs in `src/ai/registry.ts` were verified at build
  time; if a call 404s, open the provider's model catalog and update the `model`
  string. Google's dated preview IDs churn especially quickly.
- Prefer each lab's **fast/chat tier** for a fair, runnable comparison. The
  labs' *reasoning* models (Gemini Pro, DeepSeek R1/V4-Pro, o-series) are 10–20×
  slower and pricier — a game can take hours. They're a different (and separate)
  experiment.

---

## Security & key handling

- Keys live only in `.env.local` (gitignored) and are read **only** by the
  server-side `/api/llm` route — never sent to the browser, never logged, never
  written into exported artifacts.
- Optional per-session key entry in the UI is kept **in memory only** (not
  persisted).
- The proxy can only call the endpoints listed in `src/ai/registry.ts` (no
  client-supplied URLs → no SSRF), and provider error messages are redacted
  before being returned.

### Deploying (don't run an open relay)

This is a personal research tool. If you deploy it (e.g. Vercel), protect it so
strangers can't spend your keys:

- Enable **Vercel deployment protection** (password / SSO), **and/or**
- Set `ARENA_SHARED_SECRET` — the proxy then requires that value in an
  `x-arena-secret` header. From your own browser: `localStorage.setItem(
  "arena-shared-secret", "<your secret>")`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm test` | Unit tests (engine, orchestrator, full mock series) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

## Project layout

```
src/game/        deterministic Ludo engine (pure, unit-tested)
src/ai/          model registry, prompt, orchestrator, provider adapters
src/app/api/llm/ stateless key-injecting proxy (the only secret-bearing code)
src/experiment/  series runner, stats, LLM commentator, Markdown/JSON export
src/store/       Zustand stores (settings, runtime, leaderboard)
src/components/  config / board / summary UI
test/            engine, orchestrator, and end-to-end mock-series tests
```

## License

MIT — see [LICENSE](LICENSE).
