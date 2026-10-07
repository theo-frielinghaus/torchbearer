import { describe, expect, it } from 'vitest';
import { entry, table, crypt } from './fixtures';
import { DEFAULT_TABLES } from './default-tables';
import { deleteTable, formatRange, parseRange, saveTable, withPlayState } from './editor';

// One text field per entry: "7" is a single value, "6-8" a range. Both are the
// same data shape, a single value just has min === max.
describe('parseRange', () => {
	it('reads a single value as min === max', () => {
		expect(parseRange('7')).toEqual({ min: 7, max: 7 });
	});

	it('reads a range', () => {
		expect(parseRange('6-8')).toEqual({ min: 6, max: 8 });
	});

	it('ignores spaces', () => {
		expect(parseRange(' 6 - 8 ')).toEqual({ min: 6, max: 8 });
	});

	// Phone keyboards often turn "-" into a dash.
	it.each(['6–8', '6—8'])('accepts a dash in %s', (input) => {
		expect(parseRange(input)).toEqual({ min: 6, max: 8 });
	});

	it('reads a range with equal ends as a single value', () => {
		expect(parseRange('7-7')).toEqual({ min: 7, max: 7 });
	});

	// Forgiving rather than an error: the order of the ends is obvious.
	it('swaps reversed ends', () => {
		expect(parseRange('8-6')).toEqual({ min: 6, max: 8 });
	});

	it.each(['', ' ', 'abc', '6-', '-6', '6-8-10', '1.5', '6 8', '6-x'])('rejects %j', (input) => {
		expect(parseRange(input)).toBeNull();
	});
});

describe('formatRange', () => {
	it('writes a single value as one number', () => {
		expect(formatRange(entry('a', 7, 7))).toBe('7');
	});

	it('writes a range with a hyphen', () => {
		expect(formatRange(entry('a', 6, 8))).toBe('6-8');
	});

	it.each(['7', '6-8', '2', '10-12'])('round-trips %s through parseRange', (input) => {
		const range = parseRange(input);
		expect(range && formatRange(range)).toBe(input);
	});
});

// "Save" in the editor. The GM edits a draft; it only replaces the stored table
// once it passes validation.
describe('saveTable', () => {
	const other = { ...table([entry('x', 2, 12)]), id: 't2', name: 'Swamp' };

	it('replaces the table with the same id, in its place', () => {
		const renamed = { ...crypt, name: 'Catacombs' };
		expect(saveTable([crypt, other], renamed)).toEqual({ ok: true, tables: [renamed, other] });
	});

	it('appends a new table', () => {
		expect(saveTable([crypt], other)).toEqual({ ok: true, tables: [crypt, other] });
	});

	it('refuses a draft with issues and reports them', () => {
		const gappy = { ...crypt, entries: crypt.entries.slice(1) };
		expect(saveTable([crypt], gappy)).toEqual({
			ok: false,
			issues: [{ kind: 'gap', min: 2, max: 2 }]
		});
	});

	it('sorts the entries by range', () => {
		const shuffled = { ...crypt, entries: [...crypt.entries].reverse() };
		expect(saveTable([crypt], shuffled)).toEqual({ ok: true, tables: [crypt] });
	});

	it('trims the name, texts and group sizes', () => {
		const untrimmed = table([entry('a', 2, 12, { text: '  Goblins ', count: ' 2d6 ' })]);
		const saved = saveTable([], { ...untrimmed, name: ' Crypt ' });
		expect(saved).toEqual({
			ok: true,
			tables: [table([entry('a', 2, 12, { text: 'Goblins', count: '2d6' })])]
		});
	});

	it('trims the dice', () => {
		const d20 = table([entry('a', 1, 20)], ' d20 ');
		expect(saveTable([], d20)).toEqual({ ok: true, tables: [{ ...d20, dice: 'd20' }] });
	});

	it('validates the trimmed draft', () => {
		const blank = table([entry('a', 2, 12, { text: '   ' })]);
		expect(saveTable([], blank)).toEqual({
			ok: false,
			issues: [{ kind: 'emptyText', entryId: 'a' }]
		});
	});

	// Editing a table is not playing it: struck entries and counts stay.
	it('keeps used and timesConfirmed of the entries', () => {
		const played = table([entry('a', 2, 12, { oneShot: true, used: true, timesConfirmed: 2 })]);
		expect(saveTable([], played)).toEqual({ ok: true, tables: [played] });
	});

	it('does not mutate the tables or the draft', () => {
		const tables = [crypt, other];
		const draft = { ...crypt, entries: [...crypt.entries].reverse(), name: ' Crypt ' };
		const before = structuredClone({ tables, draft });
		saveTable(tables, draft);
		expect({ tables, draft }).toEqual(before);
	});
});

// "Delete table" in the editor. There is always at least one table, during the
// session too, not only after a reload.
describe('deleteTable', () => {
	const other = { ...table([entry('x', 2, 12)]), id: 't2', name: 'Swamp' };

	it('removes the table with the given id', () => {
		expect(deleteTable([crypt, other], 't1')).toEqual([other]);
	});

	it('leaves the default table when the last table is deleted', () => {
		expect(deleteTable([crypt], 't1')).toEqual(DEFAULT_TABLES);
	});

	it('changes nothing for an unknown id', () => {
		expect(deleteTable([crypt, other], 'missing')).toEqual([crypt, other]);
	});

	it('does not mutate the tables', () => {
		const tables = [crypt, other];
		const before = structuredClone(tables);
		deleteTable(tables, 't1');
		expect(tables).toEqual(before);
	});
});

// "Reset used" and "reset counters" apply to the stored table right away. The
// draft takes over the reset fields and keeps its unsaved edits.
describe('withPlayState', () => {
	// The editor's draft entries hold the range as text; anything with an id,
	// used and timesConfirmed works.
	const draftEntry = (id: string, used: boolean, timesConfirmed: number) => ({
		id,
		range: '1-2',
		text: `Edited ${id}`,
		count: '1',
		oneShot: true,
		used,
		timesConfirmed
	});

	const stored = table([entry('a', 2, 2), entry('b', 3, 5)]);

	it('takes over used and timesConfirmed by entry id', () => {
		const draft = [draftEntry('a', true, 3), draftEntry('b', true, 1)];
		expect(withPlayState(draft, stored)).toEqual([
			draftEntry('a', false, 0),
			draftEntry('b', false, 0)
		]);
	});

	it('keeps every unsaved edit of an entry', () => {
		const edits = { range: '7-9', text: 'Ghouls', count: '2d4', oneShot: false };
		const draft = [{ ...draftEntry('a', true, 3), ...edits }];
		expect(withPlayState(draft, stored)).toEqual([{ ...draftEntry('a', false, 0), ...edits }]);
	});

	it('keeps an entry that is not saved yet as it is', () => {
		const draft = [draftEntry('a', true, 3), draftEntry('new', true, 2)];
		expect(withPlayState(draft, stored)).toEqual([
			draftEntry('a', false, 0),
			draftEntry('new', true, 2)
		]);
	});

	it('does not bring back an entry removed in the draft', () => {
		expect(withPlayState([draftEntry('b', true, 1)], stored)).toEqual([draftEntry('b', false, 0)]);
	});

	it('keeps the order of the draft', () => {
		const draft = [draftEntry('b', true, 1), draftEntry('a', true, 3)];
		expect(withPlayState(draft, stored).map((e) => e.id)).toEqual(['b', 'a']);
	});

	it('does not mutate the draft', () => {
		const draft = [draftEntry('a', true, 3)];
		const before = structuredClone(draft);
		withPlayState(draft, stored);
		expect(draft).toEqual(before);
	});
});
