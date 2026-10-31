import { rollDie, type RandomSource } from '$lib/dice';
import { ACTIVITY_LABELS, ATTITUDE_LABELS, DISTANCE_LABELS } from '$lib/labels';
import { createInitialSessionState } from '$lib/stores/initial-session';
import type {
	ConfirmedEncounter,
	DangerLevel,
	Effect,
	Note,
	RolledLightMishap,
	RoundState
} from '$lib/types';

export const ENCOUNTER_CHECK_INTERVAL: Record<DangerLevel, number | null> = {
	safe: null,
	unsafe: 3,
	risky: 2,
	deadly: 1
};

/** Takes the effective danger level, see effectiveDanger(). */
export function isEncounterCheckDue(roundsSinceCheck: number, level: DangerLevel): boolean {
	const interval = ENCOUNTER_CHECK_INTERVAL[level];
	return interval !== null && roundsSinceCheck >= interval;
}

function withAutoNotes(state: RoundState, round: number, texts: string[]): Note[] {
	return [...state.notes, ...texts.map((text): Note => ({ round, text, kind: 'auto' }))];
}

export function nextRound(state: RoundState): RoundState {
	const { history, ...snapshot } = state;
	const round = state.round + 1;
	const effects = state.effects
		.filter((effect) => effect.remaining > 0)
		.map((effect) => ({ ...effect, remaining: effect.remaining - 1 }));
	const expired = getExpiredEffects(effects).map((effect) => `Effect expired: ${effect.name}`);

	return {
		...state,
		round,
		effects,
		notes: withAutoNotes(state, round, expired),
		roundsSinceCheck: state.combatMode ? state.roundsSinceCheck : state.roundsSinceCheck + 1,
		history: [...history, snapshot]
	};
}

/** Restores the end of the previous round. Anything changed since is lost. */
export function undo(state: RoundState): RoundState {
	const snapshot = state.history.at(-1);
	if (!snapshot) return state;
	return { ...snapshot, history: state.history.slice(0, -1) };
}

export function setBaseDangerLevel(state: RoundState, level: DangerLevel): RoundState {
	if (level === state.baseDangerLevel) return state;
	return {
		...state,
		baseDangerLevel: level,
		notes: withAutoNotes(state, state.round, [
			`Danger level changed from ${state.baseDangerLevel} to ${level}`
		])
	};
}

export function setCombatMode(state: RoundState, combatMode: boolean): RoundState {
	if (combatMode === state.combatMode) return state;
	return {
		...state,
		combatMode,
		notes: withAutoNotes(state, state.round, [combatMode ? 'Combat started' : 'Combat ended'])
	};
}

/** Rolled by the GM, whether the check is due or not. Resets the count either way. */
export function rollEncounterCheck(state: RoundState, random: RandomSource): RoundState {
	const roll = rollDie(6, random);
	const encounter = roll === 1;
	return {
		...state,
		roundsSinceCheck: 0,
		lastEncounterCheck: { round: state.round, roll, encounter },
		notes: encounter
			? withAutoNotes(state, state.round, ['Encounter check rolled a 1: encounter'])
			: state.notes
	};
}

export function skipEncounterCheck(state: RoundState): RoundState {
	return { ...state, roundsSinceCheck: 0 };
}

/**
 * Starts the RoundTracker over. Takes the state like every transition, but
 * nothing of it survives, not even the undo history.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function resetRounds(state: RoundState): RoundState {
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { torch, encounter, ...initial } = createInitialSessionState();
	return initial;
}

export function addEffect(state: RoundState, id: string, name: string, rounds: number): RoundState {
	const trimmed = name.trim();
	if (trimmed === '' || !Number.isInteger(rounds) || rounds < 1) return state;
	const duration = rounds === 1 ? '1 round' : `${rounds} rounds`;
	return {
		...state,
		effects: [...state.effects, { id, name: trimmed, remaining: rounds }],
		notes: withAutoNotes(state, state.round, [`Effect started: ${trimmed} (${duration})`])
	};
}

export function removeEffect(state: RoundState, id: string): RoundState {
	return { ...state, effects: state.effects.filter((effect) => effect.id !== id) };
}

export function getExpiredEffects(effects: readonly Effect[]): Effect[] {
	return effects.filter((effect) => effect.remaining === 0);
}

/** Running effects shown before the list collapses. */
export const EFFECT_LIMIT = 3;

/** Soonest first; expired effects always show and do not count towards the limit. */
export function visibleEffects(
	effects: readonly Effect[],
	expanded: boolean
): { shown: Effect[]; hidden: number } {
	// toSorted is stable, so equal effects keep the order they were added.
	const sorted = effects.toSorted((a, b) => a.remaining - b.remaining);
	const expired = sorted.filter((effect) => effect.remaining === 0);
	const running = sorted.filter((effect) => effect.remaining > 0);
	if (expanded || running.length <= EFFECT_LIMIT) return { shown: sorted, hidden: 0 };
	return {
		shown: [...expired, ...running.slice(0, EFFECT_LIMIT)],
		hidden: running.length - EFFECT_LIMIT
	};
}

export function addNote(state: RoundState, text: string): RoundState {
	const trimmed = text.trim();
	if (trimmed === '') return state;
	return { ...state, notes: [...state.notes, { round: state.round, text: trimmed, kind: 'gm' }] };
}

function withBearer(text: string, bearer: string): string {
	return bearer === '' ? text : `${text} (torch bearer: ${bearer})`;
}

/**
 * Called by the RoundTracker's edge when torch.burnedOut changes. Only
 * burnedOut is read, so "relit" means the end of darkness.
 */
export function noteTorchChange(
	state: RoundState,
	wasBurnedOut: boolean,
	isBurnedOut: boolean,
	bearer = ''
): RoundState {
	if (wasBurnedOut === isBurnedOut) return state;
	const text = withBearer(isBurnedOut ? 'Torch went out' : 'Torch relit', bearer);
	return { ...state, notes: withAutoNotes(state, state.round, [text]) };
}

/** Called by the RoundTracker's edge when torch.lastMishap changes. */
export function noteLightMishap(
	state: RoundState,
	previous: RolledLightMishap | null,
	current: RolledLightMishap | null
): RoundState {
	if (!current || previous?.id === current.id) return state;
	const text = withBearer(current.logText, current.bearer);
	return { ...state, notes: withAutoNotes(state, state.round, [text]) };
}

/** Called by the RoundTracker's edge when torch.bearer changes. */
export function noteBearerChange(state: RoundState, previous: string, current: string): RoundState {
	if (current === '' || current === previous) return state;
	return { ...state, notes: withAutoNotes(state, state.round, [`Torch passed to ${current}`]) };
}

function describeReaction({ reaction }: ConfirmedEncounter): string {
	const { roll, modifier, attitude } = reaction;
	const label = ATTITUDE_LABELS[attitude];
	if (modifier === 0) return `${label} (reaction ${roll})`;
	const sign = modifier > 0 ? '+' : '-';
	return `${label} (reaction ${roll} ${sign}${Math.abs(modifier)})`;
}

function describeEncounter(encounter: ConfirmedEncounter): string {
	// An entry that is always one creature reads better without the number.
	const group = encounter.entry.count === '1' ? '' : `${encounter.count} `;
	return [
		`Encounter: ${group}${encounter.entry.text}`,
		DISTANCE_LABELS[encounter.distance.range],
		describeReaction(encounter),
		ACTIVITY_LABELS[encounter.activity.activity]
	].join(', ');
}

function withoutEncounterNotes(notes: Note[], encounterId: string): Note[] {
	return notes.filter((note) => note.encounterId !== encounterId);
}

/**
 * Called by the RoundTracker's edge when the session's encounter changes.
 * Cancelling is a technical correction, so it takes the encounter's notes out
 * of the log, including the undo history, instead of adding one.
 */
export function noteEncounterChange(
	state: RoundState,
	previous: ConfirmedEncounter | null,
	current: ConfirmedEncounter | null
): RoundState {
	if (!current) return state;
	const note = (encounter: ConfirmedEncounter, text: string): Note => ({
		round: state.round,
		text,
		kind: 'auto',
		encounterId: encounter.id
	});
	const added: Note[] = [];

	if (previous?.id !== current.id) {
		if (previous?.status === 'active') added.push(note(previous, 'Encounter over'));
		if (current.status === 'active') added.push(note(current, describeEncounter(current)));
	} else if (current.status === 'cancelled' && previous.status !== 'cancelled') {
		return {
			...state,
			notes: withoutEncounterNotes(state.notes, current.id),
			history: state.history.map((snapshot) => ({
				...snapshot,
				notes: withoutEncounterNotes(snapshot.notes, current.id)
			}))
		};
	} else if (current.status === 'over' && previous.status === 'active') {
		added.push(note(current, 'Encounter over'));
	} else if (
		current.status === 'active' &&
		current.reaction.attitude !== previous.reaction.attitude
	) {
		added.push(note(current, `Reaction changed to ${describeReaction(current)}`));
	}

	if (added.length === 0) return state;
	return { ...state, notes: [...state.notes, ...added] };
}

/** Light Markdown: a heading per round with notes, a bullet per note. */
export function formatNotes(notes: readonly Note[]): string {
	const sections: string[] = [];
	let currentRound: number | null = null;

	for (const note of notes) {
		if (note.round !== currentRound) {
			sections.push(`## Round ${note.round}\n`);
			currentRound = note.round;
		}
		const text = note.kind === 'auto' ? `*${note.text}*` : note.text;
		// Indented continuation lines stay inside the bullet.
		sections[sections.length - 1] += `- ${text.replaceAll('\n', '\n  ')}\n`;
	}

	return sections.join('\n');
}
