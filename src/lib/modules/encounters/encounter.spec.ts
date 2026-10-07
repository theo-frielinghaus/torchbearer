import { describe, expect, it } from 'vitest';
import type { EncounterCheck } from '$lib/types';
import { sequence, landOn, counting } from '$lib/dice.fixtures';
import { entry, table, crypt, gappy, rolled, confirmed } from './fixtures';
import { confirmEncounter, unconfirmEncounter } from './table';
import {
	encounterDistance,
	reactionAttitude,
	encounterActivity,
	rollGroupSize,
	rollEncounter,
	setReactionModifier,
	rerollEntry,
	rerollCount,
	rerollDistance,
	rerollReaction,
	rerollActivity,
	rerollAll,
	startEncounter,
	endEncounter,
	cancelEncounter,
	setActiveReactionModifier,
	confirmRolled,
	cancelActive,
	isCheckPending
} from './encounter';

// Shadowdark: d6, 1 close, 2–4 near, 5–6 far.
describe('encounterDistance', () => {
	it.each([
		[1, 'close'],
		[2, 'near'],
		[4, 'near'],
		[5, 'far'],
		[6, 'far']
	])('%i is %s', (roll, range) => {
		expect(encounterDistance(roll)).toBe(range);
	});
});

// Shadowdark: 2d6 plus the CHA modifier of the party member who speaks, so the
// total can leave 2–12.
describe('reactionAttitude', () => {
	it.each([
		[2, 'hostile'],
		[6, 'hostile'],
		[7, 'suspicious'],
		[8, 'suspicious'],
		[9, 'neutral'],
		[10, 'curious'],
		[11, 'curious'],
		[12, 'friendly']
	])('%i is %s', (total, attitude) => {
		expect(reactionAttitude(total)).toBe(attitude);
	});

	it('is hostile below 2', () => {
		expect(reactionAttitude(-1)).toBe('hostile');
	});

	it('is friendly above 12', () => {
		expect(reactionAttitude(15)).toBe('friendly');
	});
});

// Shadowdark: 2d6, 2–4 hunting, 5–6 eating, 7–8 building/nesting, 9–10
// socializing/playing, 11 guarding, 12 sleeping.
describe('encounterActivity', () => {
	it.each([
		[2, 'hunting'],
		[4, 'hunting'],
		[5, 'eating'],
		[6, 'eating'],
		[7, 'nesting'],
		[8, 'nesting'],
		[9, 'socializing'],
		[10, 'socializing'],
		[11, 'guarding'],
		[12, 'sleeping']
	])('%i is %s', (roll, activity) => {
		expect(encounterActivity(roll)).toBe(activity);
	});
});

// A group size is dice notation or a fixed number; a single creature is '1'.
describe('rollGroupSize', () => {
	it('rolls dice notation', () => {
		expect(rollGroupSize('2d4', sequence(landOn(2, 4), landOn(3, 4)))).toBe(5);
	});

	it.each([
		['3', 3],
		['1', 1]
	])('takes the fixed number %s as it is, without rolling', (count, expected) => {
		const random = counting();
		expect(rollGroupSize(count, random)).toBe(expected);
		expect(random.calls).toBe(0);
	});
});

// Everything the GM needs is rolled at once. The random source is drawn in a
// fixed order: table dice (with rerolls, see rollOnTable), group size (only for
// dice notation), distance d6, reaction 2d6, activity 2d6.
describe('rollEncounter', () => {
	it('rolls the entry, group size, distance, reaction and activity', () => {
		const random = sequence(
			landOn(4, 6),
			landOn(3, 6), // table: 7
			landOn(2, 4),
			landOn(3, 4), // group: 2d4 = 5
			landOn(3, 6), // distance: 3
			landOn(5, 6),
			landOn(4, 6), // reaction: 9
			landOn(6, 6),
			landOn(6, 6) // activity: 12
		);
		expect(rollEncounter(crypt, random)).toEqual({
			roll: 7,
			entry: crypt.entries[2],
			count: 5,
			distance: { roll: 3, range: 'near' },
			reaction: { roll: 9, modifier: 0, attitude: 'neutral' },
			activity: { roll: 12, activity: 'sleeping' }
		});
	});

	it('applies a reaction modifier given up front', () => {
		const random = sequence(
			landOn(4, 6),
			landOn(3, 6), // table: 7
			landOn(1, 4),
			landOn(1, 4), // group: 2d4 = 2
			landOn(1, 6), // distance: 1
			landOn(4, 6),
			landOn(4, 6), // reaction: 8
			landOn(1, 6),
			landOn(1, 6) // activity: 2
		);
		expect(rollEncounter(crypt, random, 2)?.reaction).toEqual({
			roll: 8,
			modifier: 2,
			attitude: 'curious'
		});
	});

	it('counts a single creature as 1, without rolling for it', () => {
		const random = sequence(
			landOn(1, 6),
			landOn(1, 6), // table: 2
			landOn(1, 6), // distance: 1
			landOn(6, 6),
			landOn(6, 6), // reaction: 12
			landOn(1, 6),
			landOn(1, 6) // activity: 2
		);
		expect(rollEncounter(crypt, random)).toEqual({
			roll: 2,
			entry: crypt.entries[0],
			count: 1,
			distance: { roll: 1, range: 'close' },
			reaction: { roll: 12, modifier: 0, attitude: 'friendly' },
			activity: { roll: 2, activity: 'hunting' }
		});
	});

	it('takes a fixed group size without rolling for it', () => {
		const fixed = table([entry('a', 2, 12, { count: '4' })]);
		const random = sequence(
			landOn(3, 6),
			landOn(3, 6), // table: 6
			landOn(5, 6), // distance: 5
			landOn(1, 6),
			landOn(1, 6), // reaction: 2
			landOn(3, 6),
			landOn(3, 6) // activity: 6
		);
		expect(rollEncounter(fixed, random)).toEqual({
			roll: 6,
			entry: fixed.entries[0],
			count: 4,
			distance: { roll: 5, range: 'far' },
			reaction: { roll: 2, modifier: 0, attitude: 'hostile' },
			activity: { roll: 6, activity: 'eating' }
		});
	});

	it('rerolls a gap before rolling the rest', () => {
		const random = sequence(
			landOn(3, 6),
			landOn(3, 6), // table: 6, gap
			landOn(1, 6),
			landOn(1, 6), // table: 2
			landOn(6, 6), // distance: 6
			landOn(1, 6),
			landOn(1, 6), // reaction: 2
			landOn(3, 6),
			landOn(4, 6) // activity: 7
		);
		expect(rollEncounter(gappy, random)).toEqual({
			roll: 2,
			entry: gappy.entries[0],
			count: 1,
			distance: { roll: 6, range: 'far' },
			reaction: { roll: 2, modifier: 0, attitude: 'hostile' },
			activity: { roll: 7, activity: 'nesting' }
		});
	});

	it('returns undefined for an empty table', () => {
		expect(rollEncounter(table([]), () => 0)).toBeUndefined();
	});

	it('does not change the table', () => {
		const before = structuredClone(crypt);
		rollEncounter(crypt, () => 0);
		expect(crypt).toEqual(before);
	});
});

// The CHA modifier of whoever faces the creatures. Often only known once the
// table has played the start of the encounter, so it can change at any time,
// also after the encounter is confirmed.
describe('setReactionModifier', () => {
	it('sets the modifier and recomputes the attitude from the same roll', () => {
		expect(setReactionModifier(rolled(), 3)).toEqual(
			rolled({ reaction: { roll: 7, modifier: 3, attitude: 'curious' } })
		);
	});

	it('accepts a negative modifier', () => {
		expect(setReactionModifier(rolled(), -2)).toEqual(
			rolled({ reaction: { roll: 7, modifier: -2, attitude: 'hostile' } })
		);
	});

	it('keeps id, table and status of a confirmed encounter', () => {
		expect(setReactionModifier(confirmed(), 3)).toEqual(
			confirmed({ reaction: { roll: 7, modifier: 3, attitude: 'curious' } })
		);
	});

	it('does not mutate the encounter', () => {
		const before = rolled();
		const copy = structuredClone(before);
		setReactionModifier(before, 3);
		expect(before).toEqual(copy);
	});
});

// Every roll can be rerolled on its own; the others stay as they are.
describe('rerolls', () => {
	describe('rerollEntry', () => {
		it('rolls a new entry together with its group size', () => {
			const random = sequence(
				landOn(5, 6),
				landOn(5, 6), // table: 10
				landOn(2, 4) // group: 1d4 = 2
			);
			expect(rerollEntry(crypt, rolled(), random)).toEqual(
				rolled({ roll: 10, entry: crypt.entries[3], count: 2 })
			);
		});

		it('sets the group size to 1 when the new entry is a single creature', () => {
			const random = sequence(landOn(1, 6), landOn(1, 6)); // table: 2
			expect(rerollEntry(crypt, rolled(), random)).toEqual(
				rolled({ roll: 2, entry: crypt.entries[0], count: 1 })
			);
		});

		it('rerolls gaps like rollOnTable', () => {
			const random = sequence(landOn(3, 6), landOn(4, 6), landOn(6, 6), landOn(6, 6)); // 7: gap, then 12
			expect(rerollEntry(gappy, rolled(), random)).toEqual(
				rolled({ roll: 12, entry: gappy.entries[1], count: 1 })
			);
		});

		it('changes nothing when the table is empty', () => {
			expect(rerollEntry(table([]), rolled(), () => 0)).toEqual(rolled());
		});
	});

	describe('rerollCount', () => {
		it('rolls a new group size for the same entry', () => {
			expect(rerollCount(rolled(), sequence(landOn(1, 4), landOn(1, 4)))).toEqual(
				rolled({ count: 2 })
			);
		});

		it('keeps 1 for a single creature, without rolling', () => {
			const single = rolled({ roll: 2, entry: crypt.entries[0], count: 1 });
			const random = counting();
			expect(rerollCount(single, random)).toEqual(single);
			expect(random.calls).toBe(0);
		});
	});

	describe('rerollDistance', () => {
		it('rolls a new distance', () => {
			expect(rerollDistance(rolled(), sequence(landOn(6, 6)))).toEqual(
				rolled({ distance: { roll: 6, range: 'far' } })
			);
		});
	});

	describe('rerollReaction', () => {
		it('rolls a new reaction and keeps the modifier', () => {
			expect(rerollReaction(rolled(), sequence(landOn(4, 6), landOn(4, 6)))).toEqual(
				rolled({ reaction: { roll: 8, modifier: 1, attitude: 'neutral' } })
			);
		});
	});

	describe('rerollActivity', () => {
		it('rolls a new activity', () => {
			expect(rerollActivity(rolled(), sequence(landOn(5, 6), landOn(6, 6)))).toEqual(
				rolled({ activity: { roll: 11, activity: 'guarding' } })
			);
		});
	});

	describe('rerollAll', () => {
		const values = [
			landOn(1, 6),
			landOn(2, 6), // table: 3, entry b (1d6)
			landOn(6, 6), // group: 6
			landOn(3, 6), // distance: 3
			landOn(3, 6),
			landOn(2, 6), // reaction: 5
			landOn(3, 6),
			landOn(3, 6) // activity: 6
		];

		it('rolls everything again like rollEncounter', () => {
			expect(rerollAll(crypt, rolled(), sequence(...values))).toEqual(
				rollEncounter(crypt, sequence(...values), 1)
			);
		});

		it('keeps the modifier, since it is not a roll', () => {
			expect(rerollAll(crypt, rolled(), sequence(...values)).reaction).toEqual({
				roll: 5,
				modifier: 1,
				attitude: 'hostile'
			});
		});

		it('changes nothing when the table is empty', () => {
			expect(rerollAll(table([]), rolled(), () => 0)).toEqual(rolled());
		});
	});

	it('do not mutate the encounter', () => {
		const before = rolled();
		const copy = structuredClone(before);
		rerollEntry(crypt, before, () => 0);
		rerollCount(before, () => 0);
		rerollDistance(before, () => 0);
		rerollReaction(before, () => 0);
		rerollActivity(before, () => 0);
		rerollAll(crypt, before, () => 0);
		expect(before).toEqual(copy);
	});
});

// The confirmed encounter goes into the session; the generator is its only
// writer. Ids come from the caller, like effect ids in the RoundTracker.
describe('startEncounter', () => {
	it('turns a rolled encounter into an active one', () => {
		expect(startEncounter(rolled(), 'enc-1', 't1')).toEqual(confirmed());
	});

	it('keeps the entry as it was when rolled, including used', () => {
		const used = { ...crypt.entries[0], used: true, timesConfirmed: 1 };
		const encounter = startEncounter(rolled({ entry: used, count: 1 }), 'enc-1', 't1');
		expect(encounter.entry).toEqual(used);
	});
});

// "End encounter": it happened in the game and is over.
describe('endEncounter', () => {
	it('marks an active encounter as over', () => {
		expect(endEncounter(confirmed())).toEqual(confirmed({ status: 'over' }));
	});

	it.each(['over', 'cancelled'] as const)(
		'changes nothing for an encounter that is %s',
		(status) => {
			const encounter = confirmed({ status });
			expect(endEncounter(encounter)).toEqual(encounter);
		}
	);
});

// "Cancel encounter": confirmed by mistake, it never happened in the game.
describe('cancelEncounter', () => {
	it('marks an active encounter as cancelled', () => {
		expect(cancelEncounter(confirmed())).toEqual(confirmed({ status: 'cancelled' }));
	});

	it.each(['over', 'cancelled'] as const)(
		'changes nothing for an encounter that is %s',
		(status) => {
			const encounter = confirmed({ status });
			expect(cancelEncounter(encounter)).toEqual(encounter);
		}
	);
});

// The modifier of a confirmed encounter changes only while it is active: an
// encounter that is over or cancelled is history.
describe('setActiveReactionModifier', () => {
	it('sets the modifier of an active encounter and recomputes the attitude', () => {
		expect(setActiveReactionModifier(confirmed(), 3)).toEqual(
			confirmed({ reaction: { roll: 7, modifier: 3, attitude: 'curious' } })
		);
	});

	it.each(['over', 'cancelled'] as const)(
		'changes nothing for an encounter that is %s',
		(status) => {
			const encounter = confirmed({ status });
			expect(setActiveReactionModifier(encounter, 3)).toEqual(encounter);
		}
	);
});

const swamp = { ...table([entry('x', 2, 12)]), id: 't2', name: 'Swamp' };
// A rolled encounter of the one-shot entry a (2) on table crypt.
const oneShot = rolled({ roll: 2, entry: crypt.entries[0], count: 1 });

// Confirming changes the table and starts the encounter together, so neither
// can happen without the other.
describe('confirmRolled', () => {
	it('starts an active encounter on the given table', () => {
		const { encounter } = confirmRolled([crypt, swamp], 't1', rolled(), 'enc-1');
		expect(encounter).toEqual(confirmed());
	});

	it('marks the entry on that table and changes no other table', () => {
		const { tables } = confirmRolled([crypt, swamp], 't1', oneShot, 'enc-1');
		expect(tables).toEqual([confirmEncounter(crypt, 'a'), swamp]);
	});

	// Cancelling restores used from the encounter's entry.
	it('keeps the entry in the encounter as it was when rolled', () => {
		const { tables, encounter } = confirmRolled([crypt], 't1', oneShot, 'enc-1');
		expect(tables[0].entries[0].used).toBe(true);
		expect(encounter.entry).toEqual(crypt.entries[0]);
	});

	it('does not mutate the tables or the rolled encounter', () => {
		const tables = [crypt, swamp];
		const encounter = rolled();
		const before = structuredClone({ tables, encounter });
		confirmRolled(tables, 't1', encounter, 'enc-1');
		expect({ tables, encounter }).toEqual(before);
	});
});

// "Cancel encounter": the table goes back to how it was, and the encounter
// never happened.
describe('cancelActive', () => {
	it('takes back the confirmation and cancels the encounter', () => {
		const encounter = confirmed();
		const tables = [confirmEncounter(crypt, 'c'), swamp];
		expect(cancelActive(tables, encounter)).toEqual({
			tables: [unconfirmEncounter(tables[0], encounter), swamp],
			encounter: confirmed({ status: 'cancelled' })
		});
	});

	it('undoes confirmRolled on the tables', () => {
		const after = confirmRolled([crypt, swamp], 't1', oneShot, 'enc-1');
		expect(cancelActive(after.tables, after.encounter).tables).toEqual([crypt, swamp]);
	});

	// Without this guard an ended encounter would count down a second time.
	it.each(['over', 'cancelled'] as const)(
		'changes neither tables nor encounter for an encounter that is %s',
		(status) => {
			const encounter = confirmed({ status });
			const tables = [confirmEncounter(crypt, 'c'), swamp];
			expect(cancelActive(tables, encounter)).toEqual({ tables, encounter });
		}
	);

	it('still cancels when its table was deleted meanwhile', () => {
		expect(cancelActive([swamp], confirmed())).toEqual({
			tables: [swamp],
			encounter: confirmed({ status: 'cancelled' })
		});
	});

	it('does not mutate the tables or the encounter', () => {
		const tables = [confirmEncounter(crypt, 'c'), swamp];
		const encounter = confirmed();
		const before = structuredClone({ tables, encounter });
		cancelActive(tables, encounter);
		expect({ tables, encounter }).toEqual(before);
	});
});

// After the RoundTracker's check rolls an encounter, the GM can roll what it
// is right from the check. Any roll answers the check; the controller then
// passes that check as `handled`.
describe('isCheckPending', () => {
	const check = (round: number, roll: number): EncounterCheck => ({
		round,
		roll,
		encounter: roll === 1
	});

	it('is pending for an encounter rolled this round', () => {
		expect(isCheckPending(check(4, 1), 4, null, null)).toBe(true);
	});

	it('is not pending without a check', () => {
		expect(isCheckPending(null, 4, null, null)).toBe(false);
	});

	it.each([2, 3, 4, 5, 6])('is not pending when the check rolled %i', (roll) => {
		expect(isCheckPending(check(4, roll), 4, null, null)).toBe(false);
	});

	// After a round change or an undo the result no longer applies.
	it.each([3, 5])('is not pending for a check from round %i in round 4', (round) => {
		expect(isCheckPending(check(round, 1), 4, null, null)).toBe(false);
	});

	it('is not pending once the check was answered with a roll', () => {
		expect(isCheckPending(check(4, 1), 4, check(4, 1), null)).toBe(false);
	});

	it('is pending again for a new check after an older one was answered', () => {
		expect(isCheckPending(check(5, 1), 5, check(4, 1), null)).toBe(true);
	});

	it('is not pending while a rolled encounter is shown', () => {
		expect(isCheckPending(check(4, 1), 4, null, rolled())).toBe(false);
	});
});
