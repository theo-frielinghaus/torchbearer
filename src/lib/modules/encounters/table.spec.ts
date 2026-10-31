import { describe, expect, it } from 'vitest';
import type { EncounterEntry } from '$lib/types';
import { sequence, landOn, counting } from '$lib/dice.fixtures';
import { entry, table, crypt, gappy, confirmed } from './fixtures';
import { DEFAULT_TABLES } from './default-tables';
import {
	canRoll,
	findEntry,
	findTable,
	rollOnTable,
	confirmEncounter,
	unconfirmEncounter,
	resetUsed,
	resetCounters
} from './table';

// The generator rolls on the table the GM picked. The choice is remembered by
// id, which may point to a table that was deleted since. Always returns a
// table, so the generator can always roll.
describe('findTable', () => {
	const swamp = { ...table([entry('x', 2, 12)]), id: 't2', name: 'Swamp' };

	it('finds the table with the remembered id', () => {
		expect(findTable([crypt, swamp], 't2')).toBe(swamp);
	});

	it('falls back to the first table when nothing is remembered', () => {
		expect(findTable([crypt, swamp], null)).toBe(crypt);
	});

	it('falls back to the first table when the remembered one is gone', () => {
		expect(findTable([crypt, swamp], 'deleted')).toBe(crypt);
	});

	it('falls back to the default table when there are no tables', () => {
		expect(findTable([], 't1')).toEqual(DEFAULT_TABLES[0]);
		expect(findTable([], null)).toEqual(DEFAULT_TABLES[0]);
	});
});

describe('findEntry', () => {
	it('finds the entry whose range contains the roll', () => {
		expect(findEntry(crypt, 7)).toBe(crypt.entries[2]);
	});

	it('includes both ends of a range', () => {
		expect(findEntry(crypt, 3)).toBe(crypt.entries[1]);
		expect(findEntry(crypt, 5)).toBe(crypt.entries[1]);
	});

	it('finds a single-value entry (min === max)', () => {
		expect(findEntry(crypt, 2)).toBe(crypt.entries[0]);
		expect(findEntry(crypt, 12)).toBe(crypt.entries[4]);
	});

	it.each([13, 20])('takes the highest entry for %i, above all ranges', (roll) => {
		expect(findEntry(crypt, roll)).toBe(crypt.entries[4]);
	});

	it.each([1, 0, -3])('takes the lowest entry for %i, below all ranges', (roll) => {
		expect(findEntry(crypt, roll)).toBe(crypt.entries[0]);
	});

	it('clamps to the ranges of the entries, not to the dice', () => {
		const narrow = table([entry('a', 4, 6), entry('b', 7, 10)]);
		expect(findEntry(narrow, 2)).toBe(narrow.entries[0]);
		expect(findEntry(narrow, 12)).toBe(narrow.entries[1]);
	});

	// rollOnTable rerolls instead.
	it('finds nothing in a gap between entries', () => {
		expect(findEntry(gappy, 6)).toBeUndefined();
	});

	it('finds nothing in an empty table', () => {
		expect(findEntry(table([]), 7)).toBeUndefined();
	});

	// Overlaps are rejected by the editor on save, not at runtime.
	it('takes the first matching entry when ranges overlap', () => {
		const overlapping = table([entry('a', 2, 7), entry('b', 6, 12)]);
		expect(findEntry(overlapping, 6)?.id).toBe('a');
	});

	// The GM decides what to do with a struck-through result, the lookup does not
	// skip it.
	it('still finds a used one-shot entry', () => {
		const used = table([entry('a', 2, 12, { oneShot: true, used: true })]);
		expect(findEntry(used, 7)?.id).toBe('a');
	});
});

// Rolls the table dice only. Always finds an entry unless the table is empty,
// so a badly edited table never stops the game.
describe('rollOnTable', () => {
	it('rolls the dice of the table and looks up the entry', () => {
		expect(rollOnTable(crypt, sequence(landOn(4, 6), landOn(3, 6)))).toEqual({
			roll: 7,
			entry: crypt.entries[2]
		});
	});

	it('draws only the table dice', () => {
		const random = counting();
		rollOnTable(crypt, random);
		expect(random.calls).toBe(2);
	});

	it('rerolls until it lands on an entry when the roll falls in a gap', () => {
		const random = sequence(
			landOn(3, 6),
			landOn(3, 6), // 6: gap
			landOn(3, 6),
			landOn(4, 6), // 7: gap
			landOn(5, 6),
			landOn(5, 6) // 10
		);
		expect(rollOnTable(gappy, random)).toEqual({ roll: 10, entry: gappy.entries[1] });
	});

	it('keeps the roll but takes the nearest entry for a roll outside all entries', () => {
		const narrow = table([entry('a', 4, 6), entry('b', 7, 10)]);
		expect(rollOnTable(narrow, sequence(landOn(1, 6), landOn(1, 6)))).toEqual({
			roll: 2,
			entry: narrow.entries[0]
		});
		expect(rollOnTable(narrow, sequence(landOn(6, 6), landOn(6, 6)))).toEqual({
			roll: 12,
			entry: narrow.entries[1]
		});
	});

	// No roll of 2d6 can land inside 1 or 13, and every roll falls between them.
	// Rerolling would never end, so it takes the nearest entry instead.
	it('takes the nearest entry when no roll of the dice can reach one', () => {
		const unreachable = table([entry('a', 1, 1), entry('b', 13, 13)]);
		expect(rollOnTable(unreachable, sequence(landOn(1, 6), landOn(2, 6)))).toEqual({
			roll: 3,
			entry: unreachable.entries[0]
		});
	});

	it('does not assume 2d6', () => {
		const d20 = table([entry('a', 1, 10), entry('b', 11, 20)], '1d20');
		expect(rollOnTable(d20, sequence(landOn(15, 20)))).toEqual({ roll: 15, entry: d20.entries[1] });
	});

	it('returns undefined for an empty table', () => {
		expect(rollOnTable(table([]), () => 0)).toBeUndefined();
	});

	it('does not change the table', () => {
		const before = structuredClone(crypt);
		rollOnTable(crypt, () => 0);
		expect(crypt).toEqual(before);
	});
});

// Tells the generator when "Roll encounter" would do nothing, so it can send the
// GM to the editor instead. Agrees with rollOnTable.
describe('canRoll', () => {
	it('is true for a table with entries and readable dice', () => {
		expect(canRoll(crypt)).toBe(true);
	});

	it('is true for a table with gaps', () => {
		expect(canRoll(gappy)).toBe(true);
	});

	it('is false for an empty table', () => {
		expect(canRoll(table([]))).toBe(false);
	});

	it.each(['banana', '', '50d100'])('is false for the dice %j', (dice) => {
		const unreadable = table([entry('a', 2, 12)], dice);
		expect(canRoll(unreadable)).toBe(false);
		expect(rollOnTable(unreadable, () => 0)).toBeUndefined();
	});
});

// Runs when the GM confirms that the rolled encounter happens.
describe('confirmEncounter', () => {
	it('marks a one-shot entry as used', () => {
		expect(confirmEncounter(crypt, 'a').entries[0].used).toBe(true);
	});

	it('leaves a repeatable entry unused', () => {
		expect(confirmEncounter(crypt, 'c').entries[2].used).toBe(false);
	});

	it('counts how often an entry was confirmed, one-shot or not', () => {
		expect(confirmEncounter(crypt, 'a').entries[0].timesConfirmed).toBe(1);
		expect(confirmEncounter(crypt, 'c').entries[2].timesConfirmed).toBe(1);
	});

	it('keeps counting with every confirmation', () => {
		const thrice = confirmEncounter(confirmEncounter(confirmEncounter(crypt, 'c'), 'c'), 'c');
		expect(thrice.entries[2].timesConfirmed).toBe(3);
	});

	it('changes no other entry', () => {
		const after = confirmEncounter(crypt, 'a');
		expect(after.entries.slice(1)).toEqual(crypt.entries.slice(1));
	});

	it('keeps an already used entry used', () => {
		const once = confirmEncounter(crypt, 'e');
		expect(confirmEncounter(once, 'e').entries[4].used).toBe(true);
	});

	it('changes nothing for an unknown id', () => {
		expect(confirmEncounter(crypt, 'missing')).toEqual(crypt);
	});

	it('does not mutate the table', () => {
		const before = structuredClone(crypt);
		confirmEncounter(crypt, 'a');
		expect(crypt).toEqual(before);
	});
});

// Undoes confirmEncounter on the table when an encounter is cancelled: the
// entry's used flag returns to what it was when the encounter was rolled, and
// the confirmation no longer counts.
describe('unconfirmEncounter', () => {
	const ofEntry = (e: EncounterEntry) => confirmed({ roll: e.min, entry: e, count: 1 });

	it('makes a one-shot entry unused again and counts the confirmation back', () => {
		const encounter = ofEntry(crypt.entries[0]);
		const afterConfirm = confirmEncounter(crypt, 'a');
		expect(unconfirmEncounter(afterConfirm, encounter)).toEqual(crypt);
	});

	it('keeps an entry used that was already used when rolled', () => {
		const used = confirmEncounter(crypt, 'a');
		const encounter = ofEntry(used.entries[0]);
		expect(unconfirmEncounter(confirmEncounter(used, 'a'), encounter)).toEqual(used);
	});

	// Counts down from the current value, not back to the value when rolled.
	it('takes back only one confirmation of a repeatable entry', () => {
		const twice = confirmEncounter(confirmEncounter(crypt, 'c'), 'c');
		expect(unconfirmEncounter(twice, ofEntry(crypt.entries[2])).entries[2].timesConfirmed).toBe(1);
	});

	it('never counts below 0', () => {
		expect(unconfirmEncounter(crypt, ofEntry(crypt.entries[2])).entries[2].timesConfirmed).toBe(0);
	});

	it('changes nothing on another table', () => {
		const other = { ...confirmEncounter(crypt, 'a'), id: 't2' };
		expect(unconfirmEncounter(other, ofEntry(crypt.entries[0]))).toEqual(other);
	});

	it('does not mutate the table', () => {
		const afterConfirm = confirmEncounter(crypt, 'a');
		const before = structuredClone(afterConfirm);
		unconfirmEncounter(afterConfirm, ofEntry(crypt.entries[0]));
		expect(afterConfirm).toEqual(before);
	});
});

// "Reset used" in the editor.
describe('resetUsed', () => {
	it('marks every entry as unused', () => {
		const used = confirmEncounter(confirmEncounter(crypt, 'a'), 'e');
		expect(resetUsed(used).entries.every((e) => !e.used)).toBe(true);
	});

	it('keeps everything else, including oneShot and timesConfirmed', () => {
		const used = confirmEncounter(crypt, 'a');
		const expected = table([{ ...crypt.entries[0], timesConfirmed: 1 }, ...crypt.entries.slice(1)]);
		expect(resetUsed(used)).toEqual(expected);
	});

	it('does not mutate the table', () => {
		const used = confirmEncounter(crypt, 'a');
		const before = structuredClone(used);
		resetUsed(used);
		expect(used).toEqual(before);
	});
});

// "Reset counters" in the editor, e.g. for a new campaign. Separate from
// "Reset used": a unique creature that returns keeps its count.
describe('resetCounters', () => {
	it('sets timesConfirmed of every entry to 0', () => {
		const counted = confirmEncounter(confirmEncounter(confirmEncounter(crypt, 'c'), 'c'), 'b');
		expect(resetCounters(counted).entries.every((e) => e.timesConfirmed === 0)).toBe(true);
	});

	it('keeps everything else, including used', () => {
		const counted = confirmEncounter(crypt, 'a');
		const expected = table([{ ...crypt.entries[0], used: true }, ...crypt.entries.slice(1)]);
		expect(resetCounters(counted)).toEqual(expected);
	});

	it('does not mutate the table', () => {
		const counted = confirmEncounter(crypt, 'c');
		const before = structuredClone(counted);
		resetCounters(counted);
		expect(counted).toEqual(before);
	});
});
