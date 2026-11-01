import { rollDie, type RandomSource } from '$lib/dice';
import { ACTIVITY_LABELS, ATTITUDE_LABELS, DISTANCE_LABELS } from '$lib/labels';
import { createInitialSessionState } from '$lib/stores/initial-session';
import type {
	ConfirmedEncounter,
	DangerLevel,
	Effect,
	FocusState,
	Note,
	RolledLightMishap,
	RoundState
} from '$lib/types';
import { isSameCharacter, parseDuration, type ParsedDuration } from './effect-input';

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
	const inConflict = idsInConflict(state.effects);
	const effects = state.effects
		.filter((effect) => effect.remaining !== 0)
		.map((effect): Effect => {
			if (effect.remaining !== null) return { ...effect, remaining: effect.remaining - 1 };
			if (!effect.focus || inConflict.has(effect.id)) return effect;
			const { checkDue, missedChecks } = effect.focus;
			return {
				...effect,
				focus: {
					...effect.focus,
					checkDue: true,
					missedChecks: checkDue ? missedChecks + 1 : missedChecks
				}
			};
		});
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

function roundsLabel(rounds: number): string {
	return rounds === 1 ? '1 round' : `${rounds} rounds`;
}

function parsedLabel(duration: ParsedDuration): string {
	if (duration.kind === 'text') return duration.text;
	if (duration.kind === 'focus') return duration.caster;
	const rounds = roundsLabel(duration.rounds);
	return duration.notation ? `${duration.notation}: ${rounds}` : rounds;
}

function focusLabel(caster: string, name: string): string {
	return `${caster} focuses on: ${name}`;
}

function startNotes(state: RoundState, name: string, duration: ParsedDuration): Note[] {
	const started = `Effect started: ${name} (${parsedLabel(duration)})`;
	const expired = duration.kind === 'rounds' && duration.rounds === 0;
	return withAutoNotes(
		state,
		state.round,
		expired ? [started, `Effect expired: ${name}`] : [started]
	);
}

function isRunningFocus(effect: Effect): boolean {
	return effect.focus !== undefined && effect.remaining === null;
}

function matchesOf(effects: readonly Effect[], effect: Effect): Effect[] {
	const caster = effect.focus?.caster;
	if (caster === undefined) return [];
	return effects.filter(
		(other) =>
			other.id !== effect.id &&
			other.focus !== undefined &&
			isRunningFocus(other) &&
			isSameCharacter(other.focus.caster, caster)
	);
}

/**
 * Ends every open conflict that has nothing left to match. An effect enters as
 * 'open', so this is also what logs the start of a focus without a conflict.
 */
function settleConflicts(state: RoundState): RoundState {
	const notes = [...state.notes];
	const effects = state.effects.map((effect) => {
		if (effect.focus?.conflict !== 'open' || matchesOf(state.effects, effect).length > 0) {
			return effect;
		}
		if (!effect.focus.startLogged) {
			notes.push({
				round: state.round,
				text: focusLabel(effect.focus.caster, effect.name),
				kind: 'auto'
			});
		}
		const focus: FocusState = { ...effect.focus, conflict: 'none', startLogged: true };
		return { ...effect, focus };
	});
	return { ...state, effects, notes };
}

/** For typed input, where 0 rounds is valid. Never refuses a duration, only an empty name. */
export function addEffectFromInput(
	state: RoundState,
	id: string,
	name: string,
	input: string,
	random: RandomSource
): RoundState {
	const trimmed = name.trim();
	if (trimmed === '') return state;
	const duration = parseDuration(input, random);
	if (duration.kind === 'focus') {
		const focus: FocusState = {
			caster: duration.caster,
			checkDue: false,
			missedChecks: 0,
			conflict: 'open',
			startLogged: false
		};
		const effect: Effect = { id, name: trimmed, remaining: null, focus };
		return settleConflicts({ ...state, effects: [...state.effects, effect] });
	}
	return {
		...state,
		effects: [...state.effects, plainEffect(id, trimmed, duration)],
		notes: startNotes(state, trimmed, duration)
	};
}

function plainEffect(
	id: string,
	name: string,
	duration: Exclude<ParsedDuration, { kind: 'focus' }>
): Effect {
	return duration.kind === 'rounds'
		? { id, name, remaining: duration.rounds }
		: { id, name, remaining: null, durationText: duration.text };
}

/** What the duration field of the editor starts with. Never dice, so saving cannot reroll. */
export function durationInput(effect: Effect): string {
	if (effect.focus) return effect.focus.caster;
	return effect.remaining === null ? (effect.durationText ?? '') : String(effect.remaining);
}

function isUnchanged(effect: Effect, name: string, duration: ParsedDuration): boolean {
	if (effect.name !== name) return false;
	if (duration.kind === 'focus') return effect.focus?.caster === duration.caster;
	if (effect.focus) return false;
	return duration.kind === 'text'
		? effect.durationText === duration.text
		: effect.remaining === duration.rounds;
}

function editedEffect(effect: Effect, name: string, duration: ParsedDuration): Effect {
	if (duration.kind !== 'focus') return plainEffect(effect.id, name, duration);
	const { caster } = duration;
	if (effect.focus?.caster === caster) return { ...effect, name };
	// 'open' lets settleConflicts decide, with the edited effect as the new one.
	const focus: FocusState = effect.focus
		? { ...effect.focus, caster, conflict: 'open' }
		: { caster, checkDue: false, missedChecks: 0, conflict: 'open', startLogged: true };
	return { id: effect.id, name, remaining: null, focus };
}

function describeEffect(effect: Effect): string {
	if (effect.focus) return focusLabel(effect.focus.caster, effect.name);
	return `${effect.name} (${effectDurationLabel(effect)})`;
}

function effectDurationLabel(effect: Effect): string {
	return effect.remaining === null ? (effect.durationText ?? '') : roundsLabel(effect.remaining);
}

function changeText(before: Effect, after: Effect, duration: ParsedDuration): string {
	const afterDuration = parsedLabel(duration);
	if (!before.focus && !after.focus && before.name === after.name) {
		return `Effect changed: ${after.name} (${effectDurationLabel(before)} → ${afterDuration})`;
	}
	const afterText = after.focus
		? focusLabel(after.focus.caster, after.name)
		: `${after.name} (${afterDuration})`;
	return `Effect changed: ${describeEffect(before)} → ${afterText}`;
}

function editNotes(
	state: RoundState,
	before: Effect,
	after: Effect,
	duration: ParsedDuration
): Note[] {
	if (before.focus?.startLogged === false) {
		// Never logged, so there is nothing to change yet. A focus still logs its
		// start through settleConflicts, with the values it has by then.
		return after.focus ? state.notes : startNotes(state, after.name, duration);
	}
	const texts = [changeText(before, after, duration)];
	if (after.remaining === 0 && before.remaining !== 0) texts.push(`Effect expired: ${after.name}`);
	return withAutoNotes(state, state.round, texts);
}

export function editEffect(
	state: RoundState,
	id: string,
	name: string,
	input: string,
	random: RandomSource
): RoundState {
	const before = state.effects.find((effect) => effect.id === id);
	const trimmed = name.trim();
	if (!before || trimmed === '') return state;
	const duration = parseDuration(input, random);
	if (isUnchanged(before, trimmed, duration)) return state;
	const after = editedEffect(before, trimmed, duration);
	return settleConflicts({
		...state,
		effects: state.effects.map((effect) => (effect.id === id ? after : effect)),
		notes: editNotes(state, before, after, duration)
	});
}

export function removeEffect(state: RoundState, id: string): RoundState {
	return settleConflicts({
		...state,
		effects: state.effects.filter((effect) => effect.id !== id)
	});
}

/** Each open conflict with the running focus effects its new effect matches. */
export function focusConflicts(
	effects: readonly Effect[]
): { effect: Effect; matches: Effect[] }[] {
	return effects
		.filter((effect) => effect.focus?.conflict === 'open')
		.map((effect) => ({ effect, matches: matchesOf(effects, effect) }))
		.filter(({ matches }) => matches.length > 0);
}

function idsInConflict(effects: readonly Effect[]): Set<string> {
	return new Set(
		focusConflicts(effects).flatMap(({ effect, matches }) => [
			effect.id,
			...matches.map((match) => match.id)
		])
	);
}

function missedChecksOf(effect: Effect): number {
	return effect.focus?.missedChecks ?? 0;
}

/** Most missed first. An effect in an open conflict shows no check until it is resolved. */
export function dueFocusChecks(effects: readonly Effect[]): Effect[] {
	const inConflict = idsInConflict(effects);
	return effects
		.filter(
			(effect) => isRunningFocus(effect) && effect.focus?.checkDue && !inConflict.has(effect.id)
		)
		.toSorted((a, b) => missedChecksOf(b) - missedChecksOf(a));
}

export function passFocusCheck(state: RoundState, id: string): RoundState {
	const effect = state.effects.find((e) => e.id === id);
	if (!effect?.focus || !isRunningFocus(effect) || !effect.focus.checkDue) return state;
	const focus: FocusState = { ...effect.focus, checkDue: false, missedChecks: 0 };
	return {
		...state,
		effects: state.effects.map((e) => (e.id === id ? { ...e, focus } : e))
	};
}

/**
 * Check and missed count stay as they are, so restoring the focus brings them
 * back. An expired effect is out of any conflict it had, and one that was never
 * logged never started, so it has no end to log either.
 */
function loseFocus(state: RoundState, lost: readonly Effect[]): RoundState {
	const ids = new Set(lost.map((effect) => effect.id));
	const notes = lost
		.filter((effect) => effect.focus?.startLogged)
		.map(
			(effect): Note => ({
				round: state.round,
				text: `${effect.focus?.caster} lost focus on: ${effect.name}`,
				kind: 'auto',
				effectId: effect.id
			})
		);
	return {
		...state,
		effects: state.effects.map((effect) => {
			if (!effect.focus || !ids.has(effect.id)) return effect;
			const conflict = effect.focus.conflict === 'open' ? 'none' : effect.focus.conflict;
			return { ...effect, remaining: 0, focus: { ...effect.focus, conflict } };
		}),
		notes: [...state.notes, ...notes]
	};
}

export function failFocusCheck(state: RoundState, id: string): RoundState {
	const effect = state.effects.find((e) => e.id === id);
	if (!effect?.focus || !isRunningFocus(effect) || effect.focus.conflict === 'open') return state;
	return settleConflicts(loseFocus(state, [effect]));
}

/**
 * Only a focus that lost out after it started, and only while its character has
 * no other running focus.
 */
export function canRestoreFocus(effects: readonly Effect[], id: string): boolean {
	const effect = effects.find((e) => e.id === id);
	if (!effect?.focus || effect.remaining !== 0 || !effect.focus.startLogged) return false;
	return matchesOf(effects, effect).length === 0;
}

export function restoreFocus(state: RoundState, id: string): RoundState {
	if (!canRestoreFocus(state.effects, id)) return state;
	return {
		...state,
		effects: state.effects.map((e) => (e.id === id ? { ...e, remaining: null } : e)),
		notes: state.notes.filter((note) => note.effectId !== id)
	};
}

function openConflict(state: RoundState, id: string) {
	return focusConflicts(state.effects).find(({ effect }) => effect.id === id);
}

export function keepNewFocus(state: RoundState, id: string): RoundState {
	const conflict = openConflict(state, id);
	if (!conflict) return state;
	return settleConflicts(loseFocus(state, conflict.matches));
}

/** "Ignore": remembered on the new effect until its character is edited. */
export function acceptFocusConflict(state: RoundState, id: string): RoundState {
	const conflict = openConflict(state, id);
	if (!conflict?.effect.focus) return state;
	const { caster, startLogged } = conflict.effect.focus;
	const focus: FocusState = { ...conflict.effect.focus, conflict: 'accepted', startLogged: true };
	return {
		...state,
		effects: state.effects.map((e) => (e.id === id ? { ...e, focus } : e)),
		notes: startLogged
			? state.notes
			: withAutoNotes(state, state.round, [focusLabel(caster, conflict.effect.name)])
	};
}

export function getExpiredEffects(effects: readonly Effect[]): Effect[] {
	return effects.filter((effect) => effect.remaining === 0);
}

/** Expired effects, without a focus that was lost: the GM just tapped that right there. */
export function getBannerEffects(effects: readonly Effect[]): Effect[] {
	return getExpiredEffects(effects).filter((effect) => !effect.focus);
}

/** Running effects shown before the list collapses. */
export const EFFECT_LIMIT = 3;
/** Rows that fit on about one screen when the effects have a whole lane. */
const WIDE_EFFECT_ROWS = 9;

/** Expired and focus effects always show, so running effects get the rows they leave. */
export function wideEffectLimit(effects: readonly Effect[]): number {
	const always = getExpiredEffects(effects).length + effects.filter(isRunningFocus).length;
	return Math.max(EFFECT_LIMIT, WIDE_EFFECT_ROWS - always);
}

function roundsLeft(effect: Effect): number {
	return effect.remaining ?? Infinity;
}

/**
 * Expired, focus (most missed first), rounds (soonest first), free text. Expired
 * and focus effects always show and do not count towards the limit.
 */
export function visibleEffects(
	effects: readonly Effect[],
	expanded: boolean,
	limit: number = EFFECT_LIMIT
): { shown: Effect[]; hidden: number } {
	const expired = getExpiredEffects(effects);
	// toSorted is stable, so equal effects keep the order they were added.
	const focus = effects
		.filter(isRunningFocus)
		.toSorted((a, b) => missedChecksOf(b) - missedChecksOf(a));
	const others = effects
		.filter((effect) => effect.remaining !== 0 && !effect.focus)
		.toSorted((a, b) => {
			const [left, right] = [roundsLeft(a), roundsLeft(b)];
			return left === right ? 0 : left - right;
		});
	const always = [...expired, ...focus];
	if (expanded || others.length <= limit) return { shown: [...always, ...others], hidden: 0 };
	return {
		shown: [...always, ...others.slice(0, limit)],
		hidden: others.length - limit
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
