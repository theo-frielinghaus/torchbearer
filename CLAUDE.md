# TorchBearer

A tool for game masters to run a live Shadowdark session at the table: torch
countdown, round tracking, random encounters.

This is not a campaign manager. All data lives only for the current session.

## Principles

- **No backend.** The server only serves static files. No API, no database, no
  server-side logic.
- **No persistence beyond the session.** Data loss is explicitly accepted. No
  IndexedDB, no sync, no recovery after reload. `localStorage` is used only for
  settings (active modules, timer defaults) and encounter tables (including
  their `used` flags), never for session data.
- **Usable at the table.** Mostly used on a phone, often one-handed, often under
  time pressure. Large touch targets, high contrast, no nested menus for
  frequent actions.
- **Stay small.** Few users, limited scope. No speculative abstraction, no
  library for something that is twenty lines of code.

## Stack

- SvelteKit as a pure SPA: `adapter-static` with `fallback: 'index.html'`,
  `ssr = false` and `prerender = false` in the root `+layout.ts`. No server
  routes, no `+page.server.ts`, no form actions.
- TypeScript in strict mode
- Vite as build tool
- No state management framework: Svelte 5 runes (`$state` in `.svelte.ts`
  files) are enough. No `writable` stores.
- Tailwind for styling. No component library.
- Use the Svelte version the project template pins in `package.json`. Do not
  migrate between major versions without asking.

## Structure

```
src/
  routes/
    +layout.ts            ssr = false, prerender = false
    +layout.svelte        status bar, banners
    +page.svelte          active module columns, tab bar
  lib/
    stores/
      session.svelte.ts   global session state
      settings.svelte.ts  persisted settings
    modules/
      torch/
      rounds/
      encounters/
    components/           components shared by several modules
    danger.ts             effective danger level
    dice.ts               dice logic
    types.ts              shared types
```

Business logic is pure functions in plain `.ts` files: same input, same output,
no side effects.

- No mutation: a transition takes the old state and returns a new one.
- No hidden inputs: time and randomness are parameters. Time-dependent logic
  takes `now`, dice take the random source. Never call `Date.now()` or
  `Math.random()` inside logic.
- The side effects live at the edge: the `.svelte.ts` files hold `$state`, read
  `Date.now()` once per tick or action, call the pure functions and assign the
  result. They contain no rules of their own.

Modules do not know about each other. They communicate only through
`stores/session.svelte.ts`.

Everything in `lib/components/` is module-agnostic and must not know about the
torch timer, the round tracker or the encounter generator. A shared component
displays a value, it does not interpret it. If a component starts interpreting
the danger level instead of rendering it, it is in the wrong place.

Anything used by only one module lives inside that module's folder, for example
`modules/rounds/EffectList.svelte`.

## Module boundaries

This is the most important rule in the project. Every module can be switched off
in the settings and must work without the others.

**TorchTimer** owns: `torch` (countdown, pause, reset, adjust, mode: 60 min /
blitz 30 min, and whether the torch is out). It never writes the danger level.
While the torch is out, the effective danger level is `'deadly'` (see
[Danger level](#danger-level)), whether or not the RoundTracker is active.

**RoundTracker** owns: round counter, base danger level, effect list, notes,
combat mode, undo, and the encounter check roll itself. The check belongs here, not in
the EncounterGenerator: someone using only the RoundTracker still needs to know
that a roll is due, and will roll by hand.

**EncounterGenerator** owns: what the encounter is, once it is established that one
happens. It never decides whether one happens. It also owns the encounter
tables and their persistence.

Write access rule: every field in the session store has exactly one module that
may set it. All others only read. Exceptions must be documented in the store.
There are currently none.

## Session store

```ts
export type DangerLevel = 'safe' | 'unsafe' | 'risky' | 'deadly';

export type TorchMode = 'standard' | 'blitz'; // 60 min / 30 min

export interface TorchState {
	mode: TorchMode;
	endsAt: number | null; // epoch ms, set while running
	pausedRemainingMs: number | null; // set while paused
	burnedOut: boolean; // set on expiry, cleared when a new torch is lit
}

export interface Effect {
	id: string;
	name: string;
	remaining: number; // rounds left
}

export interface Note {
	round: number;
	text: string;
	kind: 'gm' | 'auto'; // written by the GM or added by the RoundTracker
}

export interface EncounterCheck {
	round: number; // round the check was rolled in
	roll: number; // d6
	encounter: boolean; // roll was a 1, so readers never apply the rule themselves
}

export interface SessionState {
	baseDangerLevel: DangerLevel;
	round: number;
	combatMode: boolean;
	effects: Effect[];
	notes: Note[];
	roundsSinceCheck: number;
	lastEncounterCheck: EncounterCheck | null;
	torch: TorchState;
	history: Omit<SessionState, 'history' | 'torch'>[]; // snapshots for undo
}
```

### Danger level

The RoundTracker sets the base level. The level that counts (status bar tint,
encounter check interval) is the effective one, computed by
`effectiveDanger()` in `lib/danger.ts`:

- Torch out: `'deadly'`, whatever the base level is.
- Otherwise: the base level.

Lighting a new torch therefore returns to the base level without anyone writing
it. A base level set to `'deadly'` by hand stays deadly whatever the torch does.

### Torch

- Running: `endsAt` is set. Paused: `pausedRemainingMs` is set. Idle: both are
  `null`. Expired: `endsAt <= now`.
- Remaining time is always computed from `now`, never decremented per tick.
- `burnedOut` makes "expired" readable without a clock. Other modules read
  `burnedOut`, never `endsAt`.
  - The tick sets it on expiry and never clears it.
  - Reset ("New torch") keeps it: it stays dark until the new torch is lit.
  - Lighting a torch (start from idle) clears it. Pausing never sets it, and
    a session that has never had a torch lit is not dark.
- Adjusting adds or subtracts time on a running or paused torch. It is a meta
  correction by the GM (e.g. forgot to pause), not an in-game effect: there is
  no in-game way to restore a torch.
  - The UI offers ±1 and ±5 minutes; the logic accepts any amount.
  - Capped at the full duration of the mode.
  - Reaching 0 by subtracting pauses the torch at 0 instead of expiring it, so
    an accidental tap can be undone by adding time back.
  - Idle and expired torches cannot be adjusted.

### Encounter check

| Danger level | Interval (rounds) |
| ------------ | ----------------- |
| safe         | never             |
| unsafe       | 3                 |
| risky        | 2                 |
| deadly       | 1                 |

- A check is due when `roundsSinceCheck >= interval` of the effective level.
- During combat mode, rounds do not count towards the check:
  `roundsSinceCheck` stays frozen until combat mode ends.
- The check is a d6 roll, an encounter on a 1 (Shadowdark rules). The dice
  come from `lib/dice.ts` with an injected random source.
- The app never rolls by itself. A due check shows a banner with "Roll" and
  "Skip". Ignoring the banner leaves the check due.
- The RoundTracker also offers a "Roll encounter check" button at any time,
  e.g. when the party makes a lot of noise.
- Rolling, whether due or not, and skipping both reset `roundsSinceCheck` to 0.
- A roll stores its result in `lastEncounterCheck`. Skipping leaves it
  untouched. The EncounterGenerator reads this field to learn that an
  encounter happens.

### Undo

Undo is a snapshot stack, not a diff. At session scale this is not a
performance concern.

- Clicking "next round" pushes a snapshot of the end of the current round to
  `history`. Undo pops it and restores it, so notes and effects added during
  that round are kept. Anything changed after the round change is lost.
- Undo restores `baseDangerLevel` as the snapshot holds it.
- Torch state is not part of the snapshot. Undo never touches the timer.

### Effects

- `remaining` is decremented on round change.
- At 0 an effect shows as expired and triggers a banner.
- Expired effects are removed on the following round change.

### Notes

- A note belongs to the round it was written in. Several notes in one round
  are separate entries with the same round number.
- The RoundTracker adds a note of its own (`kind: 'auto'`) for: a new effect,
  an effect reaching 0, a manual change of the base danger level, an encounter
  check rolling an encounter, combat mode starting and ending, the torch going
  out, and the torch being relit after darkness. Notes the GM writes are
  `kind: 'gm'`.
- The TorchTimer never writes notes. The RoundTracker watches
  `torch.burnedOut` and writes the torch notes itself, so "relit" only means
  the end of darkness.

## Encounter tables

A single value and a range are the same data shape: a single entry is
`min === max`. No two code paths.

```ts
export interface EncounterEntry {
	id: string;
	min: number;
	max: number;
	text: string;
	oneShot: boolean; // struck through after confirmation
	used: boolean;
}

export interface EncounterTable {
	id: string;
	name: string;
	dice: string; // e.g. '2d6'
	entries: EncounterEntry[];
}
```

- Lookup: `entries.find(e => roll >= e.min && roll <= e.max)`
- `oneShot: true` means the entry is struck through once the encounter is
  confirmed. Wide ranges are usually repeatable, narrow ones often unique. The
  user decides when creating the entry.
- Tables are stored in `localStorage`, including `used`. Struck-through entries
  stay struck across sessions. The editor offers a "reset used" action.
- Gaps and overlaps are validated by the editor on save, not by the roll logic
  at runtime.
- The frontend hardcodes `dice` to `'2d6'` for now. The data structure and the
  dice logic must not assume it.

## UI conventions

- Status bar at the top, identical on all widths: timer, combat mode, round,
  danger level, settings.
- The effective danger level tints the whole status bar. Combat mode is an
  icon and the text "Combat", not a second colored surface: two simultaneous
  color signals become unreadable. The text pulses like "Darkness" (see below).
- Darkness (torch out) is shown as icon and text, not as color:
  - Status bar: the timer slot shows an extinguished-torch icon and
    "Darkness" instead of `00:00`, with a slow, gentle pulse (no blinking).
    No pulse under `prefers-reduced-motion`.
  - TorchTimer module: its own area turns dark, with a short reminder of what
    darkness means for play.
  - RoundTracker: the danger level selector shows `'deadly'` as selected and
    marks the base level (dashed border, "base"), so it is clear the level
    returns to it when the torch is relit. Tapping a level still sets the
    base level.
- Mobile: tab bar at the bottom. Module icons carry state (red torch when the
  timer has expired, counter badge on the round tab when a check is due).
  With two active modules the bar has two columns, with one module it
  disappears.
- Wide screens: all active modules side by side as columns.
- Notices are banners, not toasts. Order: encounter, torch, effects. Collapse
  from the third one on.
  - Banners are derived from state (check due, torch out, expired effects).
    No module owns them.
  - Dismissed banners are tracked in UI state, not in the session store.
  - A banner stays until dismissed or until the next round starts. If the
    RoundTracker is off, it stays until dismissed.
- Expired effects stay visible until the next round change.
- "Next round" is the only filled button and is clearly larger than everything
  else.
- Anything configurational lives in the settings modal. The main area shows only
  what is needed during play. Exception: notes export belongs in the
  RoundTracker: copy to clipboard and `.txt` download, as light Markdown with
  one `## Round n` heading per round that has notes and one `- ` bullet per
  note, in order. Automatic notes are in italics.

## Conventions

- Strict TypeScript. No `any`. Prefer union types over enums.
- Svelte components use `<script lang="ts">`.
- Run the type check (`npm run check`) before considering a change done.
- Everything is English: UI texts, code, identifiers, comments, commit
  messages and documentation. This is an international project for an
  international audience.
- Keep all UI strings in plain English. Do not add an i18n framework.
- Comments only where a decision is not obvious.

## Testing

Logic is developed test-first. UI is not.

- Test runner: Vitest, in node only. `npm test` runs the unit tests.
- No browser, component, visual or end-to-end tests. UI is checked in the
  browser by hand.
- Keep logic in plain `.ts` files (dice, table validation, encounter check,
  effect countdown, undo, store transitions), not inside `.svelte` components,
  so it can be tested without rendering anything.
- Workflow for new logic:
  1. Write the tests first, then stop and wait for review.
  - Never commit tests by yourself. The commit is the confirmation for you the test got reviewed.
  2. The tests are the spec. Once they are reviewed and committed, implement
     until they pass.
     - Before reporting that tests pass, run npm test unfiltered and report the summary line.
     - When filtering for test failures filter the test logs not only for "error", but also "failure" (case-insensitive)
  - Only run tests if the tests got commited and the actual implementation is in git changes
  3. Never change, delete, skip or weaken a test to make it pass. If a test
     looks wrong, say so and ask.
- Tests cover rules, not trivia: edge cases such as an expiring effect at 0,
  combat mode freezing the encounter check, undo on round 1, ranges with
  gaps or overlaps.
- Dice tests must be deterministic: inject the random source instead of
  calling `Math.random` directly.

## Working style

- One module at a time, each complete before the next begins. Order:
  TorchTimer, RoundTracker, EncounterGenerator.
- Before larger changes, state the planned approach first instead of starting
  right away.
- Keep changes small enough to review in a diff.
- Do not restructure existing code without asking.
- Do not add a dependency without justifying it.

## Commit messages

Commits follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):
`type(scope): description`.

- Types: `feat` (new behaviour), `fix` (bug fix), `test` (tests only),
  `refactor` (no behaviour change), `docs` (README, CLAUDE.md, comments),
  `style` (formatting only), `build` (tooling, dependencies), `ci` (GitHub
  workflows), `chore` (anything else).
- Scope: the module or package that changed, so the log shows where a change
  lands. Use the folder or file name: `torch`, `rounds`, `encounters`, `dice`,
  `danger`, `session`, `settings`, `components`, `readme`, `claude`, and
  `release` for versioning. Leave the scope out only when a change spans
  several of them.
- Description: imperative, lower case, no trailing period, at most 72
  characters including type and scope.
- Body (optional): why the change was made, not what the diff already shows.
- Logic comes in pairs: `test(scope): …` with the reviewed tests, then
  `feat(scope): …` or `fix(scope): …` with the implementation.
- Version bumps: the PR label (`major`, `minor`, `patch`) sets the level, and
  the version bump workflow commits it as `chore(release): x.y.z`.

## Explicitly later

Do not prepare for these, do not design around them, do not leave TODOs for
them: TreasureRoller, CombatTracker, ExpTracker, multi-device sync, user
accounts, PWA/offline support, Screen Wake Lock.

The LLM mode of the EncounterGenerator is planned but disabled for now. When it
comes, it will use the user's own API key from the settings, called directly
from the client: no proxy, no central key. The key is not part of the current
settings.
