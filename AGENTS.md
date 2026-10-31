# TorchBearer

A tool for game masters to run a live Shadowdark session at the table: torch
countdown, round tracking, random encounters.

This is not a campaign manager. All data lives only for the current session.

## Principles

- **No backend.** The server only serves static files. No API, no database, no
  server-side logic.
- **No persistence beyond the session.** Data loss is explicitly accepted. No
  IndexedDB, no sync, no recovery after reload. `localStorage` is used only for
  settings (active modules, timer defaults, keep screen on) and encounter
  tables (including their `used` flags), never for session data. The service worker's cache holds
  only the app's own files (see [PWA](#pwa)).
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
static/
  manifest.webmanifest    web app manifest
  icons/                  app icons, exported once from favicon.svg
src/
  service-worker.ts       caches the app for offline use
  routes/
    +layout.ts            ssr = false, prerender = false
    +layout.svelte        status bar, banners, settings modal, wake lock
    +page.svelte          active module columns, tab bar
  lib/
    stores/
      session.svelte.ts   global session state
      settings.svelte.ts  persisted settings
    modules/
      torch/
        light-mishaps.ts      the Light Mishaps table and rolling on it
      rounds/
      encounters/
        encounter.ts          one rolled or confirmed encounter: Shadowdark
                              lookups, rolling, rerolls, modifier, lifecycle
        table.ts              lookup and changes on a table: find, roll,
                              confirm, unconfirm, reset used, reset counters
        validation.ts         table validation for the editor
        editor.ts             range input and saving a table draft
        storage.ts            reading and writing tables in localStorage
        default-tables.ts     the default table data
        fixtures.ts           test data for the encounter specs
        encounters.svelte.ts  controller: composes the files above
        EncounterGenerator.svelte
        EncounterCard.svelte  one rolled or confirmed encounter
        TableEditor.svelte    the table editor in the settings modal
    components/           components shared by several modules
    danger.ts             effective danger level
    settings.ts           settings: parsing, toggling modules, visible tab
    wake-lock.svelte.ts   keeps the screen on while the app is visible
    dice.ts               dice logic
    dice.fixtures.ts      fake random sources for any spec
    labels.ts             display labels shared by modules and components
    types.ts              shared types
```

The EncounterGenerator is split by concern so each file stays small: what
happens in one encounter (`encounter.ts`) is separate from managing the tables
(`table.ts`, `validation.ts`, `storage.ts`). Each logic file has its own spec
next to it. The controller imports them and wires them to the session and to
`localStorage`; the files do not import the controller.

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
blitz 30 min, whether the torch is out, who holds it, and the light mishap
roll). It never writes the danger level.
While the torch is out, the effective danger level is `'deadly'` (see
[Danger level](#danger-level)), whether or not the RoundTracker is active.

**RoundTracker** owns: round counter, base danger level, effect list, notes,
combat mode, undo, reset, and the encounter check roll itself. The check belongs here, not in
the EncounterGenerator: someone using only the RoundTracker still needs to know
that a roll is due, and will roll by hand.

**EncounterGenerator** owns: what the encounter is, once it is established that one
happens. It never decides whether one happens. It owns the confirmed
`encounter` and its lifecycle (confirm, end, cancel), and the encounter tables
and their persistence. The GM can roll an encounter at any time, with or
without a check.

Write access rule: every field in the session store has exactly one module that
may set it. All others only read. Exceptions must be documented in the store.
There are currently none.

The rule is enforced, not only written down:

- `session` is exported deeply read-only, so a write anywhere fails
  `npm run check`.
- Each owner gets one writer in `stores/session.svelte.ts`: `writeTorch`,
  `writeRounds` (all fields except `torch` and `encounter`) and
  `writeEncounter`.
- ESLint (`no-restricted-imports`) lets only the owning module's folder import
  its writer, and nobody import the store as a namespace.
- `stores/session.spec.ts` checks both.

## Session store

```ts
export type DangerLevel = 'safe' | 'unsafe' | 'risky' | 'deadly';

export type TorchMode = 'standard' | 'blitz'; // 60 min / 30 min

export interface TorchState {
	mode: TorchMode;
	endsAt: number | null; // epoch ms, set while running
	pausedRemainingMs: number | null; // set while paused
	burnedOut: boolean; // set on expiry or when put out, cleared when a torch is lit
	bearer: string; // who holds the torch, '' when nobody is set
	lastMishap: RolledLightMishap | null; // until the next roll, a reset or the torch going out
}

export interface RolledLightMishap {
	id: string; // tells two identical rolls in a row apart
	roll: number; // d6
	logText: string; // carried here because the RoundTracker cannot read the torch's table
	bearer: string; // at the time of the roll
}

export interface FocusState {
	caster: string; // as typed
	checkDue: boolean;
	missedChecks: number; // rounds that started with the check unanswered
	conflict: 'none' | 'open' | 'accepted'; // 'open' marks the new effect of a conflict
	startLogged: boolean; // false while an open conflict holds back the start note
}

export interface Effect {
	id: string;
	name: string;
	remaining: number | null; // rounds left, null for no round limit
	durationText?: string; // free text duration, shown as typed
	focus?: FocusState;
}

export interface Note {
	round: number;
	text: string;
	kind: 'gm' | 'auto'; // written by the GM or added by the RoundTracker
	encounterId?: string; // set on the RoundTracker's notes about an encounter
	effectId?: string; // set on "lost focus" notes, so restoring a focus can remove them
}

export interface EncounterCheck {
	round: number; // round the check was rolled in
	roll: number; // d6
	encounter: boolean; // roll was a 1, so readers never apply the rule themselves
}

export type Distance = 'close' | 'near' | 'far';
export type Attitude = 'hostile' | 'suspicious' | 'neutral' | 'curious' | 'friendly';
export type Activity = 'hunting' | 'eating' | 'nesting' | 'socializing' | 'guarding' | 'sleeping';

export interface RolledEncounter {
	roll: number; // on the table dice
	entry: EncounterEntry; // as it was when rolled
	count: number; // group size, 1 for a single creature
	distance: { roll: number; range: Distance };
	reaction: { roll: number; modifier: number; attitude: Attitude };
	activity: { roll: number; activity: Activity };
}

export interface ConfirmedEncounter extends RolledEncounter {
	id: string;
	tableId: string;
	status: 'active' | 'over' | 'cancelled';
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
	encounter: ConfirmedEncounter | null;
	history: Omit<SessionState, 'history' | 'torch' | 'encounter'>[]; // snapshots for undo
}
```

### Danger level

The RoundTracker sets the base level. The level that counts (status bar tint,
encounter check interval) is the effective one, computed by
`effectiveDanger()` in `lib/danger.ts`:

- Torch out and TorchTimer on: `'deadly'`, whatever the base level is.
- Otherwise, RoundTracker on: the base level. With the TorchTimer off nobody
  can relight the torch, so a torch that is out is ignored until the module is
  on again.
- Otherwise: no level (`null`). Only the RoundTracker knows how the GM runs
  the game; without it the base level means nothing. Darkness is still
  deadly, whatever the GM would have set.

Lighting a new torch therefore returns to the base level without anyone writing
it. A base level set to `'deadly'` by hand stays deadly whatever the torch does.

### Torch

- Running: `endsAt` is set. Paused: `pausedRemainingMs` is set. Idle: both are
  `null`. Expired: `endsAt <= now`.
- Remaining time is always computed from `now`, never decremented per tick.
- `burnedOut` makes "expired" readable without a clock. Other modules read
  `burnedOut`, never `endsAt`.
  - The tick sets it on expiry and never clears it.
  - "Put torch out" sets it, see [Light mishaps](#light-mishaps).
  - Reset ("New torch") keeps it: it stays dark until the new torch is lit.
  - Lighting a torch (start from idle, or relighting one that was put out)
    clears it. Pausing never sets it, and a session that has never had a torch
    lit is not dark.
- Adjusting adds or subtracts time on a running or paused torch. It is a meta
  correction by the GM (e.g. forgot to pause), not an in-game effect: there is
  no in-game way to restore a torch.
  - The UI offers ±1 and ±5 minutes; the logic accepts any amount.
  - Capped at the full duration of the mode.
  - Reaching 0 by subtracting pauses the torch at 0 instead of expiring it, so
    an accidental tap can be undone by adding time back.
  - Idle and expired torches cannot be adjusted.

### Light mishaps

The Light Mishaps table (Shadowdark core rulebook p. 110) is a d6 table in
`modules/torch/light-mishaps.ts`: Dud, Fire, Air, Water, Earth, Spark. Each entry
has a `gmText` shown to the GM and a `logText` written to the notes.

- The app never rolls by itself. "Light mishap" shows only while the torch is
  running or paused and not dark.
- A roll only reports. Some results only threaten the torch, so whether it goes
  out is the GM's call: every result, Dud included, shows a "Put torch out"
  button.
- A result stays until the next roll, a reset or the torch going out. Only the
  latest roll is stored, so a roll replaced or cleared while the RoundTracker
  is off never reaches the notes.
- "Put torch out" makes the torch dark but keeps it paused with its remaining
  time. "Relight" burns on from there, "New torch" replaces it, and it can
  still be adjusted.

### Torch bearer

- `bearer` is free text from the "Torch bearer" field, shown in every torch
  state. It is written when the field loses focus or on Enter, so the session
  never sees half a name.
- It survives "Reset", "New torch" and "Reset rounds", because the same person
  usually lights the next torch. A reload clears it.
- A roll stores the bearer at that moment, so a note added later names the
  right person.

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
- The app never rolls by itself. A due check shows in the RoundTracker
  (status text, badge on the Rounds tab), with a "Skip" button next to "Roll
  encounter check". Doing neither leaves the check due.
- The RoundTracker also offers a "Roll encounter check" button at any time,
  e.g. when the party makes a lot of noise.
- Rolling, whether due or not, and skipping both reset `roundsSinceCheck` to 0.
- A roll stores its result in `lastEncounterCheck`. Skipping leaves it
  untouched. The EncounterGenerator reads this field to learn that an
  encounter happens.

### Encounter

The EncounterGenerator is the only writer of `encounter`.

- Rolled: the result lives in the generator's UI state only, not in the
  session. Every roll can be rerolled.
- Confirmed: the encounter is written to `encounter` with status `'active'`
  and a one-shot entry is marked used. From now on only the reaction modifier
  can change; there are no rerolls.
- Ended ("End encounter"): status becomes `'over'`. It happened in the game.
- Cancelled ("Cancel encounter", e.g. confirmed by mistake): status becomes
  `'cancelled'` and the entry's `used` returns to what it was when rolled. It
  never happened in the game.
- End and cancel only apply to an active encounter.
- Confirming a new encounter while one is active replaces it. The old one
  counts as over.

### Undo

Undo is a snapshot stack, not a diff. At session scale this is not a
performance concern.

- Clicking "next round" pushes a snapshot of the end of the current round to
  `history`. Undo pops it and restores it, so notes and effects added during
  that round are kept. Anything changed after the round change is lost.
- Undo restores `baseDangerLevel` as the snapshot holds it.
- Torch state is not part of the snapshot. Undo never touches the timer.
- The encounter is not part of the snapshot either. Undo never touches it:
  confirming also changes the tables in `localStorage`, which undo cannot
  restore.

### Reset

"Reset rounds" starts the RoundTracker over, e.g. for the next session with
the tab still open or a second dungeon in one long session. A reload would do
the same, but also wipe the torch and the encounter, and is not obvious.

- Every RoundTracker field returns to its initial value, including the base
  danger level, `lastEncounterCheck` and `history`. Notes go too: they are
  tied to round numbers, so keeping them would mix two runs in the export.
- Torch and encounter stay. The torch has "New torch", the encounter end and
  cancel.
- Undo cannot bring it back, so it needs a second tap within a few seconds.
- The button sits next to the notes export, so exporting first is at hand.
  It is small and plain, well apart from "Next round".

### Effects

- `remaining` is decremented on round change, unless it is `null`.
- At 0 an effect shows as expired and triggers a banner. A failed focus shows
  as expired too, but raises no banner: the GM just tapped it right there.
- Expired effects are removed on the following round change.
- The RoundTracker lists expired effects first, then focus effects (most missed
  checks first), then effects with rounds left (soonest first), then free text.
  Equal ones keep the order they were added. The session keeps the order added.
- Only three running effects show until the GM expands the list ("Show n
  more"), so the notes stay close. Expired and focus effects always show and
  do not count towards the three. The expanded state is UI state only.
- When the effects have their own lane, the list keeps to about one screen:
  nine rows, minus one for each expired or focus effect, but always room for
  three running effects.

The duration field is one line of text and never refuses what is typed. Trimmed,
it means, in this order (`effect-input.ts`):

| Input                | Result                                    | Examples                     |
| -------------------- | ----------------------------------------- | ---------------------------- |
| Empty                | 1 round                                   |                              |
| Whole number         | That many rounds; 0 is expired right away | `3`, `0`                     |
| Valid dice           | Rolled once, then rounds                  | `1d6`, `d6`                  |
| Starts with a letter | Focus, the text is the character          | `Alice`, `Éowyn`             |
| Anything else        | No round limit, shows the text as typed   | `1 day`, `3 rounds`, `2d6+1` |

- Free text means nothing to the app: `2 days` does not count down, and neither
  does `3 rounds`. A time jump is for the GM to edit.
- An empty effect name is ignored and the form keeps what was typed.
- The card shows only a rolled result; the log also keeps the notation. Rolling
  again means typing the dice again.

Editing: tapping a card's text turns it into the name and duration fields, with
Save and Cancel, one card at a time. "Next round" closes it without saving.

- The duration goes through the same parser. It starts as the rounds left (never
  the dice, so saving cannot reroll by accident), the free text or the character.
- Saving without a change does nothing. An empty name keeps the editor open.
- A new duration revives an expired effect. The old "expired" note stays.
- Becoming a focus counts as a new focus: first check next round. Changing only
  the spell or the character of a focus keeps its check and missed count. A
  failed focus stays expired while its character stays; "Undo" brings it back.

### Focus

A character can focus on one spell at a time and rolls a spellcasting check every
round to keep it. Focus effects are blue and read "Alice focuses on: Bless".

- The check is due from the round after the focus started, once per round, also
  outside combat mode. Each due check is one bar above the effect list, most
  missed checks first, with "Success" and "Failure". It is not a banner, and it
  shows on the Rounds tab like a due encounter check.
- The bar replaces the effect's card to keep the list short, so it also offers
  what the card does: tapping its text edits the effect, × removes it.
- Success keeps the effect. Failure marks it expired for the rest of the round.
- The app never decides by itself: an unanswered check stays due and does not
  stack. Each round that starts with it unanswered shows in the bar, e.g. "(1
  missed)". Answering resets it. This is a reminder only.
- A failed focus offers "Undo", since round undo is the wrong tool for a
  mis-tap. It removes the "lost focus" note and returns the check and missed
  count. It is hidden while the same character has another running focus.

A second running focus for the same character is a conflict. Names are the same
when they match in lowercase with only letters and digits kept, or are one typo
apart (a wrong, missing or extra character, or two neighbours swapped). With 3
characters or fewer on either side only an exact match counts.

- Both cards turn red, overriding blue, with the slow pulse of "Darkness" (no
  blinking, no pulse under `prefers-reduced-motion`). One bar per new effect
  names every match, and shows on the Rounds tab.
- "Keep new" expires every match, with no banner. A match whose start was never
  logged writes no "lost focus" note and offers no "Undo": it never started.
  "Keep old" removes the new effect. "Ignore" keeps all of them, whatever the
  reason (different characters, a homebrew rule), and is remembered on the new
  effect until its character is edited.
- While open, the new effect's start is not logged. It is logged in the round
  the conflict ends, however it ends, because a note cannot be backdated: notes
  are grouped by consecutive rounds. Removed as "new", it is never logged.
- While open, next round is not blocked, and no effect in the conflict shows a
  check or counts one as missed.
- Removing or failing the old effect, or editing either so they no longer match,
  ends the conflict the same way.
- Editing an effect so it matches opens a conflict with it as the new one. If it
  was logged, its "changed" note is written right away. An effect not logged yet
  writes no "changed" note: its start note later uses the current values.

### Notes

- A note belongs to the round it was written in. Several notes in one round
  are separate entries with the same round number.
- The RoundTracker adds a note of its own (`kind: 'auto'`) for: a new effect
  (`Effect started: Bless (1d6: 4 rounds)`, or `Alice focuses on: Bless`), an
  effect being edited (`Effect changed: Curse (2 days → 1 day)`), a focus being
  lost (`Alice lost focus on: Bless`),
  an effect reaching 0, a manual change of the base danger level, an encounter
  check rolling an encounter, combat mode starting and ending, the torch going
  out, the torch being relit after darkness, a light mishap, the torch being
  passed to someone, an encounter being confirmed, its attitude changing
  through the reaction modifier, and an encounter being over. Notes the GM
  writes are `kind: 'gm'`.
- A passed focus check and removing an effect with × write no note.
- The TorchTimer never writes notes. The RoundTracker watches
  `torch.burnedOut`, `torch.lastMishap` and `torch.bearer` and writes the torch
  notes itself, so "relit" only means the end of darkness.
- Torch going out, relit and light mishap notes end with
  `(torch bearer: Mira)`, left out when nobody is set. A first or different
  name notes `Torch passed to Mira`, a typo fix included. Clearing the field
  adds no note.
- The EncounterGenerator never writes notes either. The RoundTracker watches
  `encounter` and writes the encounter notes itself, tagged with
  `encounterId`.
- Cancelling an encounter is a technical correction, not something that
  happens in the game: the RoundTracker removes every note tagged with that
  encounter, from `notes` and from the `history` snapshots, instead of adding
  one. Notes the GM wrote stay.

## Active modules

Each module can be switched on and off in the settings modal. The choice is a
setting, stored in `localStorage`; the logic lives in `lib/settings.ts`.

- All modules are on by default. A module missing from what is stored, or
  stored as anything but a boolean, is on. Anything unreadable loads the
  defaults.
- At least one module stays on: switching off the last one is refused and its
  toggle is disabled. Stored settings with no module on load as all on.
- Switching a module off leaves its session state as it is: only the module
  itself writes its fields, and it is not there to write them. Readers ignore
  it while it is off.
- Switching the TorchTimer off pauses a running torch first, so it does not
  burn down unseen. Switching it on again shows it paused.
- When the visible tab's module is switched off, the first module still on
  (order: torch, rounds, encounters) takes its place.

## Keep screen on

A phone that sleeps mid-session is a problem at the table, so the app keeps
the screen on with the Screen Wake Lock API. This belongs to the app as a
whole: `lib/wake-lock.svelte.ts`, started from `+layout.svelte`. It touches
neither the session nor the modules, and it has no spec: it is browser API
calls, checked by hand on a phone.

- "Keep screen on" is a setting, on by default, between the module toggles and
  the table editor. Stored as anything but a boolean, or missing, it is on.
- The lock is wanted whenever the setting is on and the app is visible,
  whichever modules are on and whatever the torch does.
- It is requested on load, when the app becomes visible again (browsers
  release it when hidden) and when the setting is switched on. Switching the
  setting off releases it at once.
- A refused or dropped lock (e.g. low battery) is silent and the setting stays
  on: it shows what the GM wants, not whether a lock is held. The next
  visibility change or switch of the setting tries again. No timer, no retry
  loop.
- Without the API the toggle is disabled and unchecked, with the hint "Not
  available in this browser". The stored value stays as it is.
- Native API only, no fallback such as a hidden looping video.
- Nothing shows in the play area: no banner, no status bar field.

## Encounter tables

A single value and a range are the same data shape: a single entry is
`min === max`. No two code paths.

```ts
export interface EncounterEntry {
	id: string;
	min: number;
	max: number;
	text: string;
	count: string; // group size: dice ('2d4') or fixed ('3'); '1' for a single creature
	oneShot: boolean; // struck through after confirmation
	used: boolean;
	timesConfirmed: number; // how often this encounter happened
}

export interface EncounterTable {
	id: string;
	name: string;
	dice: string; // e.g. '2d6'
	entries: EncounterEntry[];
}
```

- Lookup: `entries.find(e => roll >= e.min && roll <= e.max)`. A roll below
  or above all entries takes the lowest or highest entry.
- Rolling on a table never fails unless the table is empty: a roll in a gap
  between entries is rerolled until it lands on one. If no roll of the dice
  can land on an entry, the nearest entry is taken instead of rerolling
  forever. Only an empty table gives no result, or dice that cannot be read,
  which only hand-edited storage can hold. The generator then shows a hint
  to fix the table in the settings instead of the roll button.
- `count` is never missing: a single creature is `'1'`, not `null`. `null`
  would mean the data is missing, which it is not.
- `oneShot: true` means the entry is struck through once the encounter is
  confirmed. Wide ranges are usually repeatable, narrow ones often unique. The
  user decides when creating the entry.
- Tables are stored in `localStorage`, including `used`. Struck-through entries
  stay struck across sessions. The editor offers a "reset used" action.
- `timesConfirmed` counts every confirmation of an entry, one-shot or not, so
  the GM can play on repeated meetings with the same kind of creature. It is
  stored with the table. Cancelling an encounter counts it back down by one.
  "Reset used" does not touch it; the editor offers a separate "reset
  counters" action, e.g. for a new dungeon, ingame time period or entirely new campaign.
- Gaps and overlaps are validated by the editor on save, not by the roll logic
  at runtime.
- The GM picks the dice of each table in the editor (e.g. `d20`, `d100`,
  `3d6`); new tables start with `2d6`. The data structure and the dice logic
  must not assume any dice.
- Dice reach at most 1000 (count × sides ≤ 1000), for tables and group sizes
  alike, and a fixed group size is at most 1000. Anything larger is
  unreadable, so validation reports it, and no loop over dice or ranges can
  grow with what the GM types.
- Rolling an encounter rolls everything the GM needs at once (Shadowdark
  rules), in this order:
  - the table entry
  - its group size, unless `count` is a fixed number
  - distance (d6): 1 close, 2–4 near, 5–6 far
  - reaction (2d6 + modifier): 6 or less hostile, 7–8 suspicious, 9 neutral,
    10–11 curious, 12 or more friendly
  - activity (2d6): 2–4 hunting, 5–6 eating, 7–8 building/nesting, 9–10
    socializing/playing, 11 guarding, 12 sleeping
- The reaction modifier is the CHA modifier of whoever faces the creatures,
  entered by the GM. It is not a roll: it can be set before or after rolling,
  even after the encounter is confirmed, because the table often has to play
  the start of the encounter to know who speaks. Changing it recomputes the
  attitude from the same roll.
- Every roll can be rerolled on its own, or all together. Rerolling the entry
  also rerolls the group size. Rerolling keeps the modifier.
- With nothing stored, or nothing readable, the app starts with a default
  2d6 table.
- There is always at least one table: a stored empty list loads as the
  default table, and deleting the last table leaves the default table. So the
  generator and the counters never meet a table that is not stored.

### Table editor

- The editor lives in the settings modal, opened from the settings button in
  the status bar, below the module toggles.
- There can be several tables (e.g. one per dungeon or region). The GM picks
  the active one in the EncounterGenerator; the choice is remembered in
  `localStorage` by id and falls back to the first table if that table is
  gone, and to the default table if there are no tables at all.
- The GM edits a draft. "Save" trims the name, texts and group sizes, sorts
  the entries by range and validates the result; it only replaces the stored
  table when there are no issues, otherwise the issues are shown.
- Validation also reports an empty table name and empty entry texts.
- Saving keeps `used` and `timesConfirmed`: editing a table is not playing it.
- The draft starts when the settings modal opens, so it always starts from
  the current tables.
- Deleting a table, "reset used" and "reset counters" need a second tap
  within a few seconds. The resets apply to the stored table right away and
  keep unsaved edits in the draft.
- Switching the active table discards a rolled, unconfirmed result: it
  belongs to the table it was rolled on.
- An entry's range is one text field: "7" is a single value, "6-8" a range.
  Dashes typed by phone keyboards count as hyphens, and reversed ends are
  swapped instead of rejected.
- Adding, editing and removing entries or tables has no tests: it is
  trivial. The exception is deleting the last table, which leaves the default
  table.

## PWA

The app is installable and starts with no network once it has been opened one
time. A first visit with no network is impossible and out of scope.

- Offline covers the app's files only. Session data is still lost on a reload
  or when the browser kills the tab, online or not.
- `src/service-worker.ts` uses SvelteKit's built-in support, with no dependency.
  It precaches all app files and serves them cache-first. Navigations get the
  cached app. It does nothing in development.
- Updates never interrupt a session, because a reload would wipe it. A new
  version downloads in the background and takes over once every TorchBearer tab
  or window has closed. No `skipWaiting`, no forced reload, no update notice.
- The app has no install button and no "ready for offline" indicator. Installing
  is left to the browser and explained in the README.
- The exception is a notice in the table editor, hidden when the app runs
  installed: Safari deletes stored data after 7 days of Safari use without
  interaction with the site, and installed apps are not expected to lose theirs.
  The tables are the one thing a GM puts work into, and there is no export.
- When installed, the app requests persistent storage once at startup and
  ignores the result. In a browser tab it does not ask, so no browser prompts
  for permission.
- The manifest uses fixed colors matching the app background. The danger tint
  stays in the app's own status bar, not the system bar: competing color signals
  become unreadable. The orientation is not locked, because wide screens show
  columns.
- The service worker contains no rules, so it has no specs. Checked by hand:
  install, cold start in airplane mode, a new version leaving an open session
  alone, and the new version loading after closing the app.
- Production must be served over HTTPS: service workers do not run otherwise.

## Stored formats

What is in `localStorage` outlives an app update, so its format is versioned.
A format change that old data cannot be read in is a breaking change (see the
README).

- Settings are stored as `{ version: 1, modules, keepScreenOn }`, encounter
  tables as `{ version: 1, tables }`. `version` is the format version of that
  data. Each has its own, they change independently.
- The format version is not the app version. It is an integer that only goes
  up when the stored shape changes in a way the previous code cannot read. A
  field that can be left out with a default needs no new format version, and
  a release that changes no stored shape keeps it, even a major one.
- The active table id is a plain string and has no format version: anything
  that is not a stored table falls back anyway.
- Data from before 1.0 has no format version (settings `{ modules }`, tables
  a bare list) and reads as format version 1, so updating to 1.0 loses
  nothing.
- An unknown format version is unreadable and loads the defaults, like any
  other unreadable data.
- Stored tables can be edited by hand. A table is only dropped, silently, for
  what the editor cannot show or repair: a wrong shape, non-integer range
  bounds, a `timesConfirmed` that is not a non-negative integer, or duplicate
  entry ids. Of two tables with one id, the first stays. Everything the editor
  can repair stays, since dropping it loses it for good on the next save.
- Writing always writes the current format version.

## UI conventions

- Status bar at the top, the same fields on all widths: timer, combat mode,
  round, danger level, settings. On mobile, combat mode and darkness show
  only their icon, to keep the bar from crowding; the text stays for screen
  readers. Fields of a module that is off are hidden: the timer
  slot with the TorchTimer, combat mode and round with the RoundTracker.
  Without an effective danger level (see [Danger level](#danger-level)) the
  danger level is hidden and the status bar is a neutral grey. Settings
  always stay.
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
  timer has expired, badge dot on the round tab when an encounter check or a
  focus check is due or a focus conflict is open).
  With two active modules the bar has two columns, with one module it
  disappears.
- Wide screens: all active modules side by side as columns. Content stops at
  40rem and is centred, so nothing stretches with fewer modules on.
  - All three on: three equal columns, the RoundTracker in one lane.
  - RoundTracker and one other: the other takes a third, the RoundTracker two
    thirds in two lanes (notes and export on the right).
  - RoundTracker alone: three lanes (up to the encounter check, effects, notes
    and export).
  - The page tells the RoundTracker its lanes as a number, so it still does not
    know which other modules are on.
- Notices are banners, not toasts. Collapse from the third one on.
  - A banner is only for a notice that needs the GM somewhere else than where
    it happens. The encounter check (due, result) is not a banner: it shows
    in the RoundTracker, where the GM rolls it. Darkness is not a banner
    either: the status bar right above already shows it.
  - Banners are derived from state (expired effects). No module owns them.
  - Dismissed banners are tracked in UI state, not in the session store.
  - A banner stays until dismissed or until the next round starts. If the
    RoundTracker is off, it stays until dismissed.
- When the check rolls an encounter, a right-aligned "Roll encounter" button
  appears under the result. It rolls on the encounter table and switches to
  the EncounterGenerator tab. The RoundTracker only receives a callback;
  `+page.svelte` wires it to the EncounterGenerator and leaves it out once the
  encounter is rolled, so the modules still do not know each other.
- Display labels that several modules or components show (distance,
  attitude, activity) live once in `lib/labels.ts`. They are text only, so
  sharing them does not break module boundaries; rules never go there.
- Expired effects stay visible until the next round change.
- The EncounterGenerator shows how often an entry was confirmed, both with a
  rolled result and in the table, e.g. "met 3×".
- "Next round" is the only filled button and is clearly larger than everything
  else.
- Anything configurational lives in the settings modal. The main area shows only
  what is needed during play. Exception: notes export belongs in the
  RoundTracker: copy to clipboard and `.txt` download, as light Markdown with
  one `## Round n` heading per round that has notes and one `- ` bullet per
  note, in order. Automatic notes are in italics.
- Leaving the page asks first, through `beforeunload`. Browsers show their own
  text and most phones skip it when closing, so a permanent hint next to the
  notes export says that notes are lost on close or reload.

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
- Fake random sources live in `lib/dice.fixtures.ts` and may be used by any
  spec. Test data of a module (`modules/<module>/fixtures.ts`) stays inside
  that module, like everything else used by only one module.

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
  `refactor` (no behaviour change), `docs` (README, AGENTS.md, comments),
  `style` (formatting only), `build` (tooling, dependencies), `ci` (GitHub
  workflows), `chore` (anything else).
- Scope: the module or package that changed, so the log shows where a change
  lands. Use the folder or file name: `torch`, `rounds`, `encounters`, `dice`,
  `danger`, `session`, `settings`, `components`, `readme`, `agents`, and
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
accounts, Screen Wake Lock, PWA/offline support.

"Own table (roll only)" for the EncounterGenerator is planned but not now: a
choice in the table picker for GMs using a handwritten or published table. It
rolls the table dice for the GM to look up, plus distance, reaction and
activity, and lets the GM type what it is when confirming. Until then a table
with one entry "2-12" ("See adventure table") does the job.

The LLM mode of the EncounterGenerator is planned but disabled for now. When it
comes, it will use the user's own API key from the settings, called directly
from the client: no proxy, no central key. The key is not part of the current
settings.
