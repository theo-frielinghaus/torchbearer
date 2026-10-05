import { describe, expect, it } from 'vitest';
import { entry, table, crypt, gappy } from './fixtures';
import { validateTable } from './validation';

// Runs in the editor on save. An empty list means the table can be saved.
// Coverage is checked against every value the dice can roll; gaps and overlaps
// are reported as contiguous runs of values, in ascending order.
describe('validateTable', () => {
	it('accepts a table that covers the dice range exactly once', () => {
		expect(validateTable(crypt)).toEqual([]);
	});

	it('accepts a single entry spanning the whole range', () => {
		expect(validateTable(table([entry('a', 2, 12)]))).toEqual([]);
	});

	it('accepts entries in any order', () => {
		const shuffled = table([entry('c', 9, 12), entry('a', 2, 4), entry('b', 5, 8)]);
		expect(validateTable(shuffled)).toEqual([]);
	});

	it('validates against the dice of the table, not 2d6', () => {
		expect(validateTable(table([entry('a', 1, 10), entry('b', 11, 20)], '1d20'))).toEqual([]);
		expect(validateTable(table([entry('a', 2, 12)], '1d20'))).toEqual([
			{ kind: 'gap', min: 1, max: 1 },
			{ kind: 'gap', min: 13, max: 20 }
		]);
	});

	describe('gaps', () => {
		it('reports a gap between two entries', () => {
			expect(validateTable(gappy)).toEqual([{ kind: 'gap', min: 6, max: 7 }]);
		});

		it('reports a single missing value', () => {
			const oneMissing = table([entry('a', 2, 6), entry('b', 8, 12)]);
			expect(validateTable(oneMissing)).toEqual([{ kind: 'gap', min: 7, max: 7 }]);
		});

		it('reports gaps at both ends of the range', () => {
			expect(validateTable(table([entry('a', 4, 10)]))).toEqual([
				{ kind: 'gap', min: 2, max: 3 },
				{ kind: 'gap', min: 11, max: 12 }
			]);
		});

		it('reports several gaps separately', () => {
			const twoGaps = table([entry('a', 2, 3), entry('b', 6, 7), entry('c', 10, 12)]);
			expect(validateTable(twoGaps)).toEqual([
				{ kind: 'gap', min: 4, max: 5 },
				{ kind: 'gap', min: 8, max: 9 }
			]);
		});

		it('reports the whole range as a gap for an empty table', () => {
			expect(validateTable(table([]))).toEqual([{ kind: 'gap', min: 2, max: 12 }]);
		});
	});

	describe('overlaps', () => {
		it('reports the values two ranges share', () => {
			const overlapping = table([entry('a', 2, 7), entry('b', 6, 12)]);
			expect(validateTable(overlapping)).toEqual([{ kind: 'overlap', min: 6, max: 7 }]);
		});

		it('reports two entries with the same single value', () => {
			const overlapping = table([entry('a', 2, 6), entry('b', 7, 7), entry('c', 7, 12)]);
			expect(validateTable(overlapping)).toEqual([{ kind: 'overlap', min: 7, max: 7 }]);
		});

		it('reports a range nested inside another', () => {
			const overlapping = table([entry('a', 2, 12), entry('b', 5, 6)]);
			expect(validateTable(overlapping)).toEqual([{ kind: 'overlap', min: 5, max: 6 }]);
		});

		it('reports one run where three entries overlap', () => {
			const overlapping = table([entry('a', 2, 8), entry('b', 6, 12), entry('c', 7, 9)]);
			expect(validateTable(overlapping)).toEqual([{ kind: 'overlap', min: 6, max: 9 }]);
		});

		it('reports gaps and overlaps together, in ascending order', () => {
			const messy = table([entry('a', 2, 4), entry('b', 7, 10), entry('c', 9, 12)]);
			expect(validateTable(messy)).toEqual([
				{ kind: 'gap', min: 5, max: 6 },
				{ kind: 'overlap', min: 9, max: 10 }
			]);
		});
	});

	describe('entries', () => {
		it('reports an entry with min above max and ignores it for coverage', () => {
			const broken = table([entry('a', 2, 6), entry('b', 12, 7)]);
			expect(validateTable(broken)).toEqual([
				{ kind: 'invalidRange', entryId: 'b' },
				{ kind: 'gap', min: 7, max: 12 }
			]);
		});

		it('reports an entry with a non-integer bound', () => {
			const broken = table([entry('a', 2, 6.5), entry('b', 7, 12)]);
			expect(validateTable(broken)).toContainEqual({ kind: 'invalidRange', entryId: 'a' });
		});

		it('reports an entry reaching outside the dice range, counting its in-range part', () => {
			const broken = table([entry('a', 1, 6), entry('b', 7, 13)]);
			expect(validateTable(broken)).toEqual([
				{ kind: 'outOfRange', entryId: 'a' },
				{ kind: 'outOfRange', entryId: 'b' }
			]);
		});

		it('reports entry problems first, in entry order', () => {
			const broken = table([entry('a', 5, 3), entry('b', 2, 12), entry('c', 0, 1)]);
			expect(validateTable(broken)).toEqual([
				{ kind: 'invalidRange', entryId: 'a' },
				{ kind: 'outOfRange', entryId: 'c' }
			]);
		});
	});

	describe('group size', () => {
		it('accepts a single creature', () => {
			expect(validateTable(table([entry('a', 2, 12, { count: '1' })]))).toEqual([]);
		});

		it('accepts dice notation', () => {
			expect(validateTable(table([entry('a', 2, 12, { count: '2d4' })]))).toEqual([]);
		});

		it('accepts a fixed number', () => {
			expect(validateTable(table([entry('a', 2, 12, { count: '5' })]))).toEqual([]);
		});

		it.each(['1000', '10d100'])('accepts %s, which reaches 1000', (count) => {
			expect(validateTable(table([entry('a', 2, 12, { count })]))).toEqual([]);
		});

		it.each(['1001', '9'.repeat(20), '50d100'])(
			'reports %s as an invalid group size, which reaches over 1000',
			(count) => {
				expect(validateTable(table([entry('a', 2, 12, { count })]))).toEqual([
					{ kind: 'invalidCount', entryId: 'a' }
				]);
			}
		);

		it.each(['', '0', '-2', '1.5', '2x4', '0d6'])(
			'reports %j as an invalid group size',
			(count) => {
				expect(validateTable(table([entry('a', 2, 12, { count })]))).toEqual([
					{ kind: 'invalidCount', entryId: 'a' }
				]);
			}
		);
	});

	// Dice above the limit are unreadable, see parseDice; the check must not
	// loop over a huge range.
	it.each(['50d100', `${'9'.repeat(20)}d6`])('reports %s as invalid dice', (dice) => {
		expect(validateTable(table([entry('a', 2, 12)], dice))).toEqual([{ kind: 'invalidDice' }]);
	});

	it('reports only invalid dice, since there is no range to check against', () => {
		expect(validateTable(table([entry('a', 2, 12)], '2x6'))).toEqual([{ kind: 'invalidDice' }]);
	});

	// With several tables, the picker needs a name to show.
	describe('names and texts', () => {
		it.each(['', '   '])('reports the table name %j as empty, before everything else', (name) => {
			expect(validateTable({ ...table([entry('a', 2, 5)]), name })).toEqual([
				{ kind: 'emptyName' },
				{ kind: 'gap', min: 6, max: 12 }
			]);
		});

		it('reports an empty name even with invalid dice', () => {
			expect(validateTable({ ...table([], '2x6'), name: '' })).toEqual([
				{ kind: 'emptyName' },
				{ kind: 'invalidDice' }
			]);
		});

		it.each(['', '   '])('reports the entry text %j as empty', (text) => {
			expect(validateTable(table([entry('a', 2, 12, { text })]))).toEqual([
				{ kind: 'emptyText', entryId: 'a' }
			]);
		});
	});
});
