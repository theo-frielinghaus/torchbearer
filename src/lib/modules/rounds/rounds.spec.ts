import { describe, expect, it } from 'vitest';
import type {
	ConfirmedEncounter,
	DangerLevel,
	Effect,
	Note,
	RolledLightMishap,
	SessionState
} from '$lib/types';
import {
	EFFECT_LIMIT,
	ENCOUNTER_CHECK_INTERVAL,
	addEffect,
	addNote,
	formatNotes,
	getExpiredEffects,
	isEncounterCheckDue,
	nextRound,
	noteEncounterChange,
	noteBearerChange,
	noteLightMishap,
	noteTorchChange,
	removeEffect,
	resetRounds,
	rollEncounterCheck,
	setBaseDangerLevel,
	setCombatMode,
	skipEncounterCheck,
	undo,
	visibleEffects
} from './rounds';
import { createInitialSessionState } from '$lib/stores/initial-session';

// The RoundTracker never touches the torch or the encounter, so its logic works
// on the session without them.
type RoundState = Omit<SessionState, 'torch' | 'encounter'>;

const state = (overrides: Partial<RoundState> = {}): RoundState => ({
	baseDangerLevel: 'unsafe',
	round: 1,
	combatMode: false,
	effects: [],
	notes: [],
	roundsSinceCheck: 0,
	lastEncounterCheck: null,
	history: [],
	...overrides
});

// Random sources in [0, 1) that make the d6 land on a known face.
const rollsA = (face: number) => () => (face - 1) / 6;

const gmNote = (round: number, text: string): Note => ({ round, text, kind: 'gm' });
const autoNote = (round: number, text: string): Note => ({ round, text, kind: 'auto' });

const effect = (id: string, remaining: number): Effect => ({ id, name: `Effect ${id}`, remaining });

const snapshotOf = (s: RoundState): RoundState['history'][number] => {
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { history, ...snapshot } = s;
	return snapshot;
};

// Applies `step` the given number of times, e.g. three round changes in a row.
const repeat = (s: RoundState, times: number, step: (s: RoundState) => RoundState): RoundState => {
	let result = s;
	for (let i = 0; i < times; i++) result = step(result);
	return result;
};

describe('ENCOUNTER_CHECK_INTERVAL', () => {
	it('is never for safe, 3 for unsafe, 2 for risky, 1 for deadly', () => {
		expect(ENCOUNTER_CHECK_INTERVAL).toEqual({ safe: null, unsafe: 3, risky: 2, deadly: 1 });
	});
});

// Takes the effective danger level, so a burned-out torch (deadly) is
// accounted for by the caller without the RoundTracker knowing about the torch.
describe('isEncounterCheckDue', () => {
	it.each<[DangerLevel, number]>([
		['unsafe', 3],
		['risky', 2],
		['deadly', 1]
	])('%s: due once roundsSinceCheck reaches %i', (level, interval) => {
		expect(isEncounterCheckDue(interval - 1, level)).toBe(false);
		expect(isEncounterCheckDue(interval, level)).toBe(true);
	});

	it('stays due when the check was skipped and more rounds passed', () => {
		expect(isEncounterCheckDue(5, 'unsafe')).toBe(true);
	});

	it('is never due when safe', () => {
		expect(isEncounterCheckDue(0, 'safe')).toBe(false);
		expect(isEncounterCheckDue(100, 'safe')).toBe(false);
	});

	it('is not due right after a check, even when deadly', () => {
		expect(isEncounterCheckDue(0, 'deadly')).toBe(false);
	});

	it('becomes due immediately when the level rises past the rounds already counted', () => {
		expect(isEncounterCheckDue(2, 'unsafe')).toBe(false);
		expect(isEncounterCheckDue(2, 'risky')).toBe(true);
	});
});

describe('nextRound', () => {
	it('increments the round', () => {
		expect(nextRound(state({ round: 4 })).round).toBe(5);
	});

	it('counts the round towards the encounter check', () => {
		expect(nextRound(state({ roundsSinceCheck: 1 })).roundsSinceCheck).toBe(2);
	});

	it('keeps counting when a due check was skipped', () => {
		expect(nextRound(state({ roundsSinceCheck: 3 })).roundsSinceCheck).toBe(4);
	});

	it('makes a check due after 3 rounds when unsafe', () => {
		const after = repeat(state(), 3, nextRound);
		expect(after.round).toBe(4);
		expect(isEncounterCheckDue(after.roundsSinceCheck, 'unsafe')).toBe(true);
	});

	describe('in combat mode', () => {
		it('still increments the round', () => {
			expect(nextRound(state({ round: 4, combatMode: true })).round).toBe(5);
		});

		it('freezes roundsSinceCheck', () => {
			const after = repeat(state({ combatMode: true, roundsSinceCheck: 2 }), 5, nextRound);
			expect(after.roundsSinceCheck).toBe(2);
		});

		it('still counts down effects', () => {
			expect(nextRound(state({ combatMode: true, effects: [effect('a', 3)] })).effects).toEqual([
				effect('a', 2)
			]);
		});
	});

	it('resumes counting from the frozen value once combat mode ends', () => {
		const inCombat = repeat(state({ roundsSinceCheck: 1, combatMode: true }), 4, nextRound);
		const after = nextRound(setCombatMode(inCombat, false));
		expect(after.roundsSinceCheck).toBe(2);
	});

	describe('effects', () => {
		it('decrements remaining', () => {
			expect(nextRound(state({ effects: [effect('a', 3)] })).effects).toEqual([effect('a', 2)]);
		});

		it('keeps an effect that reaches 0, so it shows as expired for one round', () => {
			const after = nextRound(state({ effects: [effect('a', 1)] }));
			expect(after.effects).toEqual([effect('a', 0)]);
			expect(getExpiredEffects(after.effects)).toEqual([effect('a', 0)]);
		});

		it('removes effects that were already expired', () => {
			expect(nextRound(state({ effects: [effect('a', 0)] })).effects).toEqual([]);
		});

		it('handles running, expiring and expired effects together, keeping their order', () => {
			const before = state({ effects: [effect('a', 0), effect('b', 2), effect('c', 1)] });
			expect(nextRound(before).effects).toEqual([effect('b', 1), effect('c', 0)]);
		});

		it('removes an effect two round changes after it had 1 round left', () => {
			const after = repeat(state({ effects: [effect('a', 1)] }), 2, nextRound);
			expect(after.effects).toEqual([]);
		});

		it('adds a note in the new round for each effect that reaches 0, in effect order', () => {
			const notes = [gmNote(2, 'Found a key')];
			const before = state({
				round: 2,
				notes,
				effects: [effect('a', 1), effect('b', 2), effect('c', 1)]
			});
			expect(nextRound(before).notes).toEqual([
				...notes,
				autoNote(3, 'Effect expired: Effect a'),
				autoNote(3, 'Effect expired: Effect c')
			]);
		});

		it('adds no note when an already expired effect is removed', () => {
			expect(nextRound(state({ effects: [effect('a', 0)] })).notes).toEqual([]);
		});
	});

	it('keeps baseDangerLevel and notes', () => {
		const notes = [gmNote(1, 'Found a key')];
		const after = nextRound(state({ baseDangerLevel: 'risky', notes }));
		expect(after.baseDangerLevel).toBe('risky');
		expect(after.notes).toEqual(notes);
	});

	describe('history', () => {
		it('pushes a snapshot of the end of the current round', () => {
			const before = state({
				round: 2,
				baseDangerLevel: 'risky',
				roundsSinceCheck: 1,
				effects: [effect('a', 2)],
				notes: [gmNote(2, 'Opened the door')]
			});
			expect(nextRound(before).history).toEqual([snapshotOf(before)]);
		});

		it('stacks snapshots, oldest first', () => {
			const r1 = state();
			const r2 = nextRound(r1);
			const r3 = nextRound(r2);
			expect(r3.history).toEqual([snapshotOf(r1), snapshotOf(r2)]);
		});

		it('does not nest history inside the snapshot', () => {
			const r3 = repeat(state(), 2, nextRound);
			for (const snapshot of r3.history) expect(snapshot).not.toHaveProperty('history');
		});
	});

	it('does not mutate the input', () => {
		const before = state({ effects: [effect('a', 0), effect('b', 2)], roundsSinceCheck: 1 });
		const copy = structuredClone(before);
		nextRound(before);
		expect(before).toEqual(copy);
	});
});

describe('undo', () => {
	it('does nothing on round 1 without history', () => {
		const s = state({ notes: [gmNote(1, 'Start')] });
		expect(undo(s)).toEqual(s);
	});

	it('restores the snapshot and pops it from the history', () => {
		const r1 = state({ effects: [effect('a', 2)], roundsSinceCheck: 1 });
		expect(undo(nextRound(r1))).toEqual(r1);
	});

	it('keeps notes and effects added during the round that is restored', () => {
		const r1 = addEffect(addNote(state(), 'Lit the brazier'), 'a', 'Bless', 3);
		const restored = undo(nextRound(r1));
		expect(restored.notes).toEqual([
			gmNote(1, 'Lit the brazier'),
			autoNote(1, 'Effect started: Bless (3 rounds)')
		]);
		expect(restored.effects).toEqual([{ id: 'a', name: 'Bless', remaining: 3 }]);
	});

	it('loses everything changed after the round change', () => {
		const r1 = state();
		let r2 = nextRound(r1);
		r2 = addNote(r2, 'Goblins!');
		r2 = addEffect(r2, 'a', 'Haste', 2);
		r2 = setCombatMode(r2, true);
		r2 = rollEncounterCheck(r2, rollsA(1));
		r2 = setBaseDangerLevel(r2, 'deadly');
		r2 = noteTorchChange(r2, false, true);
		expect(undo(r2)).toEqual(r1);
	});

	it('removes the notes for effects that expired on the round change', () => {
		const r1 = state({ effects: [effect('a', 1)] });
		expect(undo(nextRound(r1)).notes).toEqual([]);
	});

	it('restores lastEncounterCheck as the snapshot holds it', () => {
		const r1 = rollEncounterCheck(state(), rollsA(4));
		const r2 = rollEncounterCheck(nextRound(r1), rollsA(1));
		expect(undo(r2).lastEncounterCheck).toEqual({ round: 1, roll: 4, encounter: false });
	});

	it('restores baseDangerLevel as the snapshot holds it', () => {
		const r2 = setBaseDangerLevel(nextRound(state({ baseDangerLevel: 'unsafe' })), 'deadly');
		expect(undo(r2).baseDangerLevel).toBe('unsafe');
	});

	it('restores effects that expired or were removed on the round change', () => {
		const r1 = state({ effects: [effect('a', 0), effect('b', 1)] });
		expect(undo(nextRound(r1)).effects).toEqual([effect('a', 0), effect('b', 1)]);
	});

	it('restores roundsSinceCheck', () => {
		const r1 = state({ roundsSinceCheck: 2 });
		expect(undo(nextRound(r1)).roundsSinceCheck).toBe(2);
	});

	it('steps back one round at a time', () => {
		const r1 = state();
		const r2 = nextRound(r1);
		const r3 = nextRound(r2);
		expect(undo(r3)).toEqual(r2);
		expect(undo(undo(r3))).toEqual(r1);
	});

	it('does nothing once the history is exhausted', () => {
		const r1 = state();
		const back = undo(undo(nextRound(r1)));
		expect(back).toEqual(r1);
	});

	it('does not mutate the input', () => {
		const r2 = nextRound(state({ effects: [effect('a', 2)] }));
		const copy = structuredClone(r2);
		undo(r2);
		expect(r2).toEqual(copy);
	});
});

describe('setBaseDangerLevel', () => {
	it('sets the base level', () => {
		expect(setBaseDangerLevel(state(), 'risky').baseDangerLevel).toBe('risky');
	});

	it('does not reset the encounter check count', () => {
		expect(setBaseDangerLevel(state({ roundsSinceCheck: 2 }), 'risky').roundsSinceCheck).toBe(2);
	});

	it('does not push to the history', () => {
		expect(setBaseDangerLevel(state(), 'risky').history).toEqual([]);
	});

	it('adds a note with the old and new level in the current round', () => {
		const s = state({ round: 2, baseDangerLevel: 'unsafe' });
		expect(setBaseDangerLevel(s, 'risky').notes).toEqual([
			autoNote(2, 'Danger level changed from unsafe to risky')
		]);
	});

	it('does nothing when the level stays the same', () => {
		const s = state({ baseDangerLevel: 'risky' });
		expect(setBaseDangerLevel(s, 'risky')).toEqual(s);
	});
});

describe('setCombatMode', () => {
	it('turns combat mode on and off', () => {
		const on = setCombatMode(state(), true);
		expect(on.combatMode).toBe(true);
		expect(setCombatMode(on, false).combatMode).toBe(false);
	});

	it('keeps roundsSinceCheck', () => {
		expect(setCombatMode(state({ roundsSinceCheck: 2 }), true).roundsSinceCheck).toBe(2);
	});

	it('does not push to the history', () => {
		expect(setCombatMode(state(), true).history).toEqual([]);
	});

	it('adds a note in the current round when combat starts', () => {
		const notes = [gmNote(2, 'Goblins ahead')];
		expect(setCombatMode(state({ round: 3, notes }), true).notes).toEqual([
			...notes,
			autoNote(3, 'Combat started')
		]);
	});

	it('adds a note in the current round when combat ends', () => {
		expect(setCombatMode(state({ round: 5, combatMode: true }), false).notes).toEqual([
			autoNote(5, 'Combat ended')
		]);
	});

	it.each([true, false])('does nothing when combat mode is already %s', (combatMode) => {
		const s = state({ combatMode });
		expect(setCombatMode(s, combatMode)).toEqual(s);
	});
});

// The app never rolls by itself: this runs when the GM taps "Roll", either on
// the banner of a due check or on the always-available button.
describe('rollEncounterCheck', () => {
	it('is an encounter on a 1', () => {
		expect(rollEncounterCheck(state({ round: 4 }), rollsA(1)).lastEncounterCheck).toEqual({
			round: 4,
			roll: 1,
			encounter: true
		});
	});

	it.each([2, 3, 4, 5, 6])('is no encounter on a %i', (face) => {
		expect(rollEncounterCheck(state({ round: 4 }), rollsA(face)).lastEncounterCheck).toEqual({
			round: 4,
			roll: face,
			encounter: false
		});
	});

	it('rolls a d6', () => {
		expect(rollEncounterCheck(state(), () => 0.999_999).lastEncounterCheck?.roll).toBe(6);
	});

	it('replaces the previous result', () => {
		const first = rollEncounterCheck(state({ round: 2 }), rollsA(1));
		const second = rollEncounterCheck({ ...first, round: 3 }, rollsA(5));
		expect(second.lastEncounterCheck).toEqual({ round: 3, roll: 5, encounter: false });
	});

	it('can roll several times in the same round, e.g. for repeated noise', () => {
		const first = rollEncounterCheck(state({ round: 2 }), rollsA(3));
		expect(rollEncounterCheck(first, rollsA(1)).lastEncounterCheck).toEqual({
			round: 2,
			roll: 1,
			encounter: true
		});
	});

	it('resets roundsSinceCheck when the check was due', () => {
		expect(rollEncounterCheck(state({ roundsSinceCheck: 3 }), rollsA(4)).roundsSinceCheck).toBe(0);
	});

	it('also resets roundsSinceCheck when rolled before the check was due', () => {
		expect(rollEncounterCheck(state({ roundsSinceCheck: 1 }), rollsA(4)).roundsSinceCheck).toBe(0);
	});

	it('also resets during combat mode', () => {
		const s = state({ roundsSinceCheck: 3, combatMode: true });
		expect(rollEncounterCheck(s, rollsA(4)).roundsSinceCheck).toBe(0);
	});

	it('makes the next check due after a full interval again', () => {
		const checked = rollEncounterCheck(state({ roundsSinceCheck: 2 }), rollsA(4));
		expect(isEncounterCheckDue(nextRound(checked).roundsSinceCheck, 'risky')).toBe(false);
		expect(isEncounterCheckDue(repeat(checked, 2, nextRound).roundsSinceCheck, 'risky')).toBe(true);
	});

	it('adds a note in the current round when there is an encounter', () => {
		const notes = [gmNote(2, 'Made a lot of noise')];
		expect(rollEncounterCheck(state({ round: 3, notes }), rollsA(1)).notes).toEqual([
			...notes,
			autoNote(3, 'Encounter check rolled a 1: encounter')
		]);
	});

	it.each([2, 3, 4, 5, 6])('adds no note on a %i', (face) => {
		expect(rollEncounterCheck(state(), rollsA(face)).notes).toEqual([]);
	});

	it('without an encounter, changes nothing but roundsSinceCheck and lastEncounterCheck', () => {
		const s = state({
			round: 3,
			baseDangerLevel: 'risky',
			combatMode: true,
			effects: [effect('a', 2)],
			notes: [gmNote(2, 'Noise')],
			roundsSinceCheck: 2,
			history: [snapshotOf(state())]
		});
		expect(rollEncounterCheck(s, rollsA(4))).toEqual({
			...s,
			roundsSinceCheck: 0,
			lastEncounterCheck: { round: 3, roll: 4, encounter: false }
		});
	});
});

// "Skip" on the banner of a due check. Ignoring the banner instead changes
// nothing, so the check stays due.
describe('skipEncounterCheck', () => {
	it('resets roundsSinceCheck to 0', () => {
		expect(skipEncounterCheck(state({ roundsSinceCheck: 3 })).roundsSinceCheck).toBe(0);
	});

	it('leaves the last result untouched', () => {
		const last = { round: 1, roll: 1, encounter: true };
		const s = state({ round: 4, roundsSinceCheck: 3, lastEncounterCheck: last });
		expect(skipEncounterCheck(s)).toEqual({ ...s, roundsSinceCheck: 0 });
	});

	it('makes the next check due after a full interval again', () => {
		const skipped = skipEncounterCheck(state({ roundsSinceCheck: 2 }));
		expect(isEncounterCheckDue(nextRound(skipped).roundsSinceCheck, 'risky')).toBe(false);
		expect(isEncounterCheckDue(repeat(skipped, 2, nextRound).roundsSinceCheck, 'risky')).toBe(true);
	});
});

describe('addEffect', () => {
	it('appends an effect with the given id, name and rounds', () => {
		const s = state({ effects: [effect('a', 2)] });
		expect(addEffect(s, 'b', 'Light spell', 6).effects).toEqual([
			effect('a', 2),
			{ id: 'b', name: 'Light spell', remaining: 6 }
		]);
	});

	it('trims the name', () => {
		expect(addEffect(state(), 'a', '  Bless  ', 3).effects[0].name).toBe('Bless');
	});

	it('adds a note with the name and duration in the current round', () => {
		const s = state({ round: 2, notes: [gmNote(1, 'Entered the crypt')] });
		expect(addEffect(s, 'a', '  Bless  ', 3).notes).toEqual([
			gmNote(1, 'Entered the crypt'),
			autoNote(2, 'Effect started: Bless (3 rounds)')
		]);
	});

	it('uses the singular for a single round', () => {
		expect(addEffect(state(), 'a', 'Bless', 1).notes).toEqual([
			autoNote(1, 'Effect started: Bless (1 round)')
		]);
	});

	it.each([
		['an empty name', '', 3],
		['a blank name', '   ', 3],
		['0 rounds', 'Bless', 0],
		['negative rounds', 'Bless', -1],
		['fractional rounds', 'Bless', 1.5]
	])('does nothing for %s', (_, name, rounds) => {
		const s = state();
		expect(addEffect(s, 'a', name, rounds)).toEqual(s);
	});
});

describe('removeEffect', () => {
	it('removes the effect with the given id', () => {
		const s = state({ effects: [effect('a', 2), effect('b', 0), effect('c', 1)] });
		expect(removeEffect(s, 'b').effects).toEqual([effect('a', 2), effect('c', 1)]);
	});

	it('adds no note', () => {
		expect(removeEffect(state({ effects: [effect('a', 2)] }), 'a').notes).toEqual([]);
	});

	it('does nothing for an unknown id', () => {
		const s = state({ effects: [effect('a', 2)] });
		expect(removeEffect(s, 'x')).toEqual(s);
	});
});

describe('getExpiredEffects', () => {
	it('returns the effects at 0 remaining, keeping their order', () => {
		const effects = [effect('a', 0), effect('b', 2), effect('c', 0)];
		expect(getExpiredEffects(effects)).toEqual([effect('a', 0), effect('c', 0)]);
	});

	it('is empty when nothing has expired', () => {
		expect(getExpiredEffects([effect('a', 1)])).toEqual([]);
	});
});

// A long effect list would push the notes far down, so the RoundTracker shows
// only a few running effects until the GM expands the list. Display only: the
// session keeps the effects in the order they were added.
describe('visibleEffects', () => {
	const ids = (effects: Effect[]) => effects.map((e) => e.id);

	it('shows three running effects before collapsing', () => {
		expect(EFFECT_LIMIT).toBe(3);
	});

	it('is empty without effects', () => {
		expect(visibleEffects([], false)).toEqual({ shown: [], hidden: 0 });
	});

	it('sorts by remaining rounds, soonest first', () => {
		const effects = [effect('a', 5), effect('b', 1), effect('c', 3)];
		expect(ids(visibleEffects(effects, false).shown)).toEqual(['b', 'c', 'a']);
	});

	it('keeps the order added for effects with the same remaining rounds', () => {
		const effects = [effect('a', 2), effect('b', 1), effect('c', 2), effect('d', 1)];
		expect(ids(visibleEffects(effects, false).shown)).toEqual(['b', 'd', 'a']);
	});

	it('shows everything while there are no more running effects than the limit', () => {
		const effects = [effect('a', 3), effect('b', 1), effect('c', 2)];
		expect(visibleEffects(effects, false)).toEqual({
			shown: [effect('b', 1), effect('c', 2), effect('a', 3)],
			hidden: 0
		});
	});

	it('hides the running effects with the most rounds left beyond the limit', () => {
		const effects = [
			effect('a', 9),
			effect('b', 1),
			effect('c', 4),
			effect('d', 2),
			effect('e', 3)
		];
		const visible = visibleEffects(effects, false);
		expect(ids(visible.shown)).toEqual(['b', 'd', 'e']);
		expect(visible.hidden).toBe(2);
	});

	// Expired effects need the GM now and are gone on the next round change.
	it('always shows expired effects first, without counting them towards the limit', () => {
		const effects = [
			effect('a', 4),
			effect('x', 0),
			effect('b', 1),
			effect('c', 2),
			effect('y', 0),
			effect('d', 3)
		];
		const visible = visibleEffects(effects, false);
		expect(ids(visible.shown)).toEqual(['x', 'y', 'b', 'c', 'd']);
		expect(visible.hidden).toBe(1);
	});

	it('shows any number of expired effects', () => {
		const effects = [0, 0, 0, 0, 0].map((remaining, i) => effect(`x${i}`, remaining));
		expect(visibleEffects(effects, false)).toEqual({ shown: effects, hidden: 0 });
	});

	it('shows every effect, sorted, when expanded', () => {
		const effects = [
			effect('a', 9),
			effect('x', 0),
			effect('b', 1),
			effect('c', 4),
			effect('d', 2)
		];
		expect(visibleEffects(effects, true)).toEqual({
			shown: [effect('x', 0), effect('b', 1), effect('d', 2), effect('c', 4), effect('a', 9)],
			hidden: 0
		});
	});

	it('does not reorder the effects it is given', () => {
		const effects = [effect('a', 5), effect('b', 1), effect('c', 3), effect('d', 2)];
		const before = structuredClone(effects);
		visibleEffects(effects, false);
		visibleEffects(effects, true);
		expect(effects).toEqual(before);
	});
});

describe('addNote', () => {
	it('appends a GM note for the current round', () => {
		const s = state({ round: 3, notes: [gmNote(1, 'Entered the crypt')] });
		expect(addNote(s, 'Found a lever').notes).toEqual([
			gmNote(1, 'Entered the crypt'),
			gmNote(3, 'Found a lever')
		]);
	});

	it('keeps several notes in the same round as separate entries, in order', () => {
		const s = addNote(addNote(state({ round: 2 }), 'Heard drums'), 'Saw torchlight');
		expect(s.notes).toEqual([gmNote(2, 'Heard drums'), gmNote(2, 'Saw torchlight')]);
	});

	it('trims the text', () => {
		expect(addNote(state(), '  Trap!  ').notes).toEqual([gmNote(1, 'Trap!')]);
	});

	it.each([
		['empty', ''],
		['blank', '  \n ']
	])('does nothing for %s text', (_, text) => {
		const s = state();
		expect(addNote(s, text)).toEqual(s);
	});
});

// Notes belong to the RoundTracker, so it writes the torch notes itself: its edge
// watches torch.burnedOut and passes the previous and current value. Only
// burnedOut is read, so "relit" means the end of darkness, not every lighting.
describe('noteTorchChange', () => {
	it('adds a note in the current round when the torch goes out', () => {
		const notes = [gmNote(1, 'Entered the crypt')];
		expect(noteTorchChange(state({ round: 4, notes }), false, true).notes).toEqual([
			...notes,
			autoNote(4, 'Torch went out')
		]);
	});

	it('adds a note in the current round when the torch is relit after darkness', () => {
		expect(noteTorchChange(state({ round: 6 }), true, false).notes).toEqual([
			autoNote(6, 'Torch relit')
		]);
	});

	it.each([
		['still burning (or never lit)', false],
		['still dark', true]
	])('does nothing while the torch is %s', (_, burnedOut) => {
		const s = state();
		expect(noteTorchChange(s, burnedOut, burnedOut)).toEqual(s);
	});

	it('changes nothing but the notes', () => {
		const s = state({
			round: 3,
			baseDangerLevel: 'risky',
			effects: [effect('a', 2)],
			roundsSinceCheck: 2,
			history: [snapshotOf(state())]
		});
		expect(noteTorchChange(s, false, true)).toEqual({
			...s,
			notes: [autoNote(3, 'Torch went out')]
		});
	});
});

describe('noteTorchChange with a torch bearer', () => {
	it('names the bearer when the torch goes out', () => {
		expect(noteTorchChange(state({ round: 4 }), false, true, 'Mira').notes).toEqual([
			autoNote(4, 'Torch went out (torch bearer: Mira)')
		]);
	});

	it('names the bearer when the torch is relit', () => {
		expect(noteTorchChange(state({ round: 6 }), true, false, 'Mira').notes).toEqual([
			autoNote(6, 'Torch relit (torch bearer: Mira)')
		]);
	});

	it('leaves the suffix out when nobody is set', () => {
		expect(noteTorchChange(state(), false, true, '').notes).toEqual([
			autoNote(1, 'Torch went out')
		]);
	});
});

// The RoundTracker cannot read the torch's table, so the session carries the log
// text. Its edge watches torch.lastMishap and passes the previous and current
// value. The id tells two identical rolls in a row apart.
describe('noteLightMishap', () => {
	const mishap = (overrides: Partial<RolledLightMishap> = {}): RolledLightMishap => ({
		id: 'm1',
		roll: 4,
		logText: 'Light mishap: Water',
		bearer: '',
		...overrides
	});

	it('adds the log text as a note in the current round', () => {
		const notes = [gmNote(1, 'Entered the crypt')];
		expect(noteLightMishap(state({ round: 4, notes }), null, mishap()).notes).toEqual([
			...notes,
			autoNote(4, 'Light mishap: Water')
		]);
	});

	it('names the bearer at the time of the roll', () => {
		const rolled = mishap({ bearer: 'Mira' });
		expect(noteLightMishap(state(), null, rolled).notes).toEqual([
			autoNote(1, 'Light mishap: Water (torch bearer: Mira)')
		]);
	});

	it('adds a note for a new roll that replaces an earlier one', () => {
		const next = mishap({ id: 'm2', roll: 2, logText: 'Light mishap: Fire' });
		expect(noteLightMishap(state(), mishap(), next).notes).toEqual([
			autoNote(1, 'Light mishap: Fire')
		]);
	});

	it('adds a note for each of two identical rolls in a row', () => {
		expect(noteLightMishap(state(), mishap(), mishap({ id: 'm2' })).notes).toEqual([
			autoNote(1, 'Light mishap: Water')
		]);
	});

	it.each([
		['no roll', null, null],
		['the same roll', mishap(), mishap()],
		['a result that was cleared', mishap(), null]
	])('does nothing for %s', (_, previous, current) => {
		const s = state();
		expect(noteLightMishap(s, previous, current)).toEqual(s);
	});

	it('changes nothing but the notes', () => {
		const s = state({
			round: 3,
			baseDangerLevel: 'risky',
			effects: [effect('a', 2)],
			roundsSinceCheck: 2,
			history: [snapshotOf(state())]
		});
		expect(noteLightMishap(s, null, mishap())).toEqual({
			...s,
			notes: [autoNote(3, 'Light mishap: Water')]
		});
	});
});

// Its edge watches torch.bearer, which only changes when the field loses focus.
// A typo fix counts as a handover for now.
describe('noteBearerChange', () => {
	it('adds a note in the current round for a first name', () => {
		const notes = [gmNote(1, 'Entered the crypt')];
		expect(noteBearerChange(state({ round: 2, notes }), '', 'Mira').notes).toEqual([
			...notes,
			autoNote(2, 'Torch passed to Mira')
		]);
	});

	it('adds a note for a different name', () => {
		expect(noteBearerChange(state(), 'Mira', 'Tobin').notes).toEqual([
			autoNote(1, 'Torch passed to Tobin')
		]);
	});

	it('adds no note when the field is cleared, because nothing happened in the game', () => {
		const s = state();
		expect(noteBearerChange(s, 'Mira', '')).toEqual(s);
	});

	it.each([
		['the same name', 'Mira', 'Mira'],
		['still nobody', '', '']
	])('does nothing for %s', (_, previous, current) => {
		const s = state();
		expect(noteBearerChange(s, previous, current)).toEqual(s);
	});

	it('changes nothing but the notes', () => {
		const s = state({
			round: 3,
			baseDangerLevel: 'risky',
			effects: [effect('a', 2)],
			roundsSinceCheck: 2,
			history: [snapshotOf(state())]
		});
		expect(noteBearerChange(s, '', 'Mira')).toEqual({
			...s,
			notes: [autoNote(3, 'Torch passed to Mira')]
		});
	});
});

// A confirmed encounter as the EncounterGenerator writes it to the session.
const encounter = (overrides: Partial<ConfirmedEncounter> = {}): ConfirmedEncounter => ({
	id: 'enc-1',
	tableId: 't1',
	status: 'active',
	roll: 7,
	entry: {
		id: 'g',
		min: 6,
		max: 8,
		text: 'Goblins',
		count: '2d4',
		oneShot: false,
		used: false,
		timesConfirmed: 0
	},
	count: 5,
	distance: { roll: 3, range: 'near' },
	reaction: { roll: 7, modifier: 0, attitude: 'suspicious' },
	activity: { roll: 5, activity: 'eating' },
	...overrides
});

const encounterNote = (round: number, text: string, encounterId = 'enc-1'): Note => ({
	round,
	text,
	kind: 'auto',
	encounterId
});

const goblinsNote = 'Encounter: 5 Goblins, near, suspicious (reaction 7), eating';

// Notes belong to the RoundTracker, so it writes the encounter notes itself: its
// edge watches the session's encounter and passes the previous and current
// value. Every note about an encounter carries its id, so a cancelled encounter
// can be taken out of the log again.
describe('noteEncounterChange', () => {
	describe('confirmed', () => {
		it('adds a note with group size, distance, attitude, reaction roll and activity', () => {
			const notes = [gmNote(3, 'Noise in the hall')];
			expect(noteEncounterChange(state({ round: 4, notes }), null, encounter()).notes).toEqual([
				...notes,
				encounterNote(4, goblinsNote)
			]);
		});

		it('leaves out the group size for an entry that is a single creature', () => {
			const dragon = encounter({
				entry: {
					id: 'd',
					min: 2,
					max: 2,
					text: 'Dragon',
					count: '1',
					oneShot: true,
					used: false,
					timesConfirmed: 0
				},
				count: 1,
				distance: { roll: 1, range: 'close' },
				reaction: { roll: 12, modifier: 0, attitude: 'friendly' },
				activity: { roll: 2, activity: 'hunting' }
			});
			expect(noteEncounterChange(state(), null, dragon).notes).toEqual([
				encounterNote(1, 'Encounter: Dragon, close, friendly (reaction 12), hunting')
			]);
		});

		it('keeps a group size of 1 that was rolled for a group', () => {
			expect(noteEncounterChange(state(), null, encounter({ count: 1 })).notes[0].text).toBe(
				'Encounter: 1 Goblins, near, suspicious (reaction 7), eating'
			);
		});

		it.each([
			[1, 'suspicious', 'reaction 7 +1'],
			[-2, 'hostile', 'reaction 7 -2']
		] as const)('shows a modifier of %i', (modifier, attitude, reaction) => {
			const withModifier = encounter({ reaction: { roll: 7, modifier, attitude } });
			expect(noteEncounterChange(state(), null, withModifier).notes).toEqual([
				encounterNote(1, `Encounter: 5 Goblins, near, ${attitude} (${reaction}), eating`)
			]);
		});

		it.each([
			['nesting', 'building/nesting'],
			['socializing', 'socializing/playing'],
			['guarding', 'guarding'],
			['sleeping', 'sleeping']
		] as const)('writes the activity %s as %s', (activity, label) => {
			const e = encounter({ activity: { roll: 7, activity } });
			expect(noteEncounterChange(state(), null, e).notes[0].text).toBe(
				`Encounter: 5 Goblins, near, suspicious (reaction 7), ${label}`
			);
		});

		it('also notes an encounter confirmed after an earlier one ended', () => {
			const previous = encounter({ id: 'enc-0', status: 'over' });
			expect(noteEncounterChange(state(), previous, encounter()).notes).toEqual([
				encounterNote(1, goblinsNote)
			]);
		});

		it('notes the active encounter as over when a new one replaces it', () => {
			const previous = encounter({ id: 'enc-0' });
			expect(noteEncounterChange(state({ round: 5 }), previous, encounter()).notes).toEqual([
				encounterNote(5, 'Encounter over', 'enc-0'),
				encounterNote(5, goblinsNote)
			]);
		});
	});

	describe('reaction modifier', () => {
		it('adds a note when the modifier changes the attitude', () => {
			const changed = encounter({ reaction: { roll: 7, modifier: 3, attitude: 'curious' } });
			expect(noteEncounterChange(state({ round: 6 }), encounter(), changed).notes).toEqual([
				encounterNote(6, 'Reaction changed to curious (reaction 7 +3)')
			]);
		});

		it('adds no note when the attitude stays the same', () => {
			const changed = encounter({ reaction: { roll: 7, modifier: 1, attitude: 'suspicious' } });
			const s = state();
			expect(noteEncounterChange(s, encounter(), changed)).toEqual(s);
		});
	});

	describe('ended', () => {
		it('adds a note when the encounter is over', () => {
			const over = encounter({ status: 'over' });
			expect(noteEncounterChange(state({ round: 8 }), encounter(), over).notes).toEqual([
				encounterNote(8, 'Encounter over')
			]);
		});
	});

	// A technical correction, not part of the game: nothing is added, the
	// encounter's notes are taken out of the log.
	describe('cancelled', () => {
		const confirmedNote = encounterNote(3, goblinsNote);
		const reactionNote = encounterNote(4, 'Reaction changed to curious (reaction 7 +3)');
		const cancelled = encounter({ status: 'cancelled' });

		it('removes every note of the encounter', () => {
			const s = state({ round: 4, notes: [confirmedNote, reactionNote] });
			expect(noteEncounterChange(s, encounter(), cancelled).notes).toEqual([]);
		});

		it('keeps GM notes, other auto notes and notes of other encounters', () => {
			const other = encounterNote(1, 'Encounter over', 'enc-0');
			const notes = [other, gmNote(3, 'Goblins!'), confirmedNote, autoNote(4, 'Torch went out')];
			expect(noteEncounterChange(state({ notes }), encounter(), cancelled).notes).toEqual([
				other,
				gmNote(3, 'Goblins!'),
				autoNote(4, 'Torch went out')
			]);
		});

		it('also removes them from the history, so undo does not bring them back', () => {
			const round3 = state({ round: 3, notes: [gmNote(3, 'Goblins!'), confirmedNote] });
			const after = noteEncounterChange(nextRound(round3), encounter(), cancelled);
			expect(after.history.map((snapshot) => snapshot.notes)).toEqual([[gmNote(3, 'Goblins!')]]);
			expect(undo(after).notes).toEqual([gmNote(3, 'Goblins!')]);
		});
	});

	it.each([
		['no encounter', null, null],
		['the same encounter', encounter(), encounter()],
		['an encounter that stays over', encounter({ status: 'over' }), encounter({ status: 'over' })]
	])('does nothing for %s', (_, previous, current) => {
		const s = state();
		expect(noteEncounterChange(s, previous, current)).toEqual(s);
	});

	it('changes nothing but the notes', () => {
		const s = state({
			round: 3,
			baseDangerLevel: 'risky',
			effects: [effect('a', 2)],
			roundsSinceCheck: 2,
			history: [snapshotOf(state())]
		});
		expect(noteEncounterChange(s, null, encounter())).toEqual({
			...s,
			notes: [encounterNote(3, goblinsNote)]
		});
	});
});

// Light Markdown, readable as raw text and when pasted into Markdown tools.
describe('formatNotes', () => {
	it('is empty without notes', () => {
		expect(formatNotes([])).toBe('');
	});

	it('writes one heading per round and one bullet per note, ending with a newline', () => {
		const notes = [
			gmNote(1, 'Entered the crypt'),
			gmNote(1, 'Lit the brazier'),
			gmNote(3, 'Found a lever')
		];
		expect(formatNotes(notes)).toBe(
			'## Round 1\n- Entered the crypt\n- Lit the brazier\n\n## Round 3\n- Found a lever\n'
		);
	});

	it('skips rounds without notes', () => {
		const exported = formatNotes([gmNote(7, 'Goblins!')]);
		expect(exported).toBe('## Round 7\n- Goblins!\n');
		for (let round = 1; round <= 6; round++) {
			expect(exported).not.toContain(`## Round ${round}\n`);
		}
	});

	it('writes automatic notes in italics', () => {
		const notes = [gmNote(4, 'Goblins!'), autoNote(4, 'Torch went out')];
		expect(formatNotes(notes)).toBe('## Round 4\n- Goblins!\n- *Torch went out*\n');
	});

	it('indents further lines of a multi-line note so they stay in its bullet', () => {
		expect(formatNotes([gmNote(2, 'Trap in the hall\nDC 12 to spot')])).toBe(
			'## Round 2\n- Trap in the hall\n  DC 12 to spot\n'
		);
	});
});

// "Reset rounds" starts the RoundTracker over, e.g. for the next session or a
// second dungeon. Torch and encounter are not part of RoundState, so they stay.
describe('resetRounds', () => {
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { torch, encounter, ...initial } = createInitialSessionState();

	const played = (): RoundState => {
		let s = state({ baseDangerLevel: 'risky' });
		s = addEffect(s, 'e1', 'Bless', 3);
		s = addNote(s, 'Entered the crypt');
		s = repeat(s, 4, nextRound);
		s = rollEncounterCheck(s, rollsA(1));
		s = setCombatMode(s, true);
		return addNote(s, 'Goblins!');
	};

	it('returns every field to its initial value', () => {
		expect(resetRounds(played())).toEqual(initial);
	});

	it('sets the base danger level back to the initial one, also from deadly', () => {
		const reset = resetRounds(setBaseDangerLevel(played(), 'deadly'));
		expect(reset.baseDangerLevel).toBe(initial.baseDangerLevel);
	});

	it('clears the history, so undo cannot bring back the old run', () => {
		const reset = resetRounds(played());
		expect(reset.history).toEqual([]);
		expect(undo(reset)).toEqual(reset);
	});

	it('clears notes of both kinds and expired effects', () => {
		const s = repeat(addEffect(played(), 'e2', 'Haste', 1), 1, nextRound);
		expect(getExpiredEffects(s.effects)).not.toEqual([]);
		const reset = resetRounds(s);
		expect(reset.notes).toEqual([]);
		expect(reset.effects).toEqual([]);
	});

	it('does not mutate the old state', () => {
		const before = played();
		const copy = structuredClone(before);
		resetRounds(before);
		expect(before).toEqual(copy);
	});

	it('returns a fresh state on every call', () => {
		const a = resetRounds(played());
		const b = resetRounds(played());
		expect(a).not.toBe(b);
		expect(a.notes).not.toBe(b.notes);
	});
});
