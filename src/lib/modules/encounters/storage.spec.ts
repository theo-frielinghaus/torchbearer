import { describe, expect, it } from 'vitest';
import { entry, table, crypt, gappy } from './fixtures';
import { parseTables, serializeTables } from './storage';
import { DEFAULT_TABLES } from './default-tables';
import { findEntry, confirmEncounter } from './table';
import { validateTable } from './validation';

// localStorage holds the tables as one JSON string. Data loss is accepted, so
// anything unreadable falls back to the default tables instead of breaking the
// app.
describe('serializeTables / parseTables', () => {
	it('round-trips tables, including used and timesConfirmed', () => {
		const tables = [
			confirmEncounter(crypt, 'a'),
			{ ...table([entry('x', 1, 20)], '1d20'), id: 't2' }
		];
		expect(parseTables(serializeTables(tables))).toEqual(tables);
	});

	// There is always at least one table, so the generator and the counters
	// never meet a table that is not stored.
	it('returns the default tables for an empty list', () => {
		expect(parseTables(serializeTables([]))).toEqual(DEFAULT_TABLES);
	});

	it('returns the default tables when nothing is stored', () => {
		expect(parseTables(null)).toEqual(DEFAULT_TABLES);
	});

	it.each(['', 'not json', '{', '{"id":"t1"}', '42', 'null'])(
		'returns the default tables for %j',
		(raw) => {
			expect(parseTables(raw)).toEqual(DEFAULT_TABLES);
		}
	);

	it('drops a malformed table and keeps the others', () => {
		const raw = JSON.stringify([crypt, { id: 't2', name: 'Broken' }]);
		expect(parseTables(raw)).toEqual([crypt]);
	});

	const swamp = { ...table([entry('x', 2, 12)]), id: 't2', name: 'Swamp' };

	it('drops a table with a malformed entry', () => {
		const broken = { ...crypt, entries: [...crypt.entries, { id: 'z', min: '2' }] };
		expect(parseTables(JSON.stringify([broken, swamp]))).toEqual([swamp]);
	});

	it.each([
		['count', 3],
		['count', null],
		['timesConfirmed', '2'],
		['timesConfirmed', undefined]
	])('drops a table whose entry has %s %j', (field, value) => {
		const broken = { ...crypt, entries: [{ ...crypt.entries[0], [field]: value }] };
		expect(parseTables(JSON.stringify([broken, swamp]))).toEqual([swamp]);
	});

	// There is always at least one table, also when nothing stored is readable.
	it('returns the default tables when every table is malformed', () => {
		const broken = { ...crypt, entries: [{ id: 'z', min: '2' }] };
		expect(parseTables(JSON.stringify([broken, { id: 't2' }]))).toEqual(DEFAULT_TABLES);
	});

	it('writes format version 1', () => {
		expect(JSON.parse(serializeTables([crypt]))).toEqual({ version: 1, tables: [crypt] });
	});

	// Tables stored before 1.0 are a bare list without a format version.
	it('reads a list without a format version as format version 1', () => {
		expect(parseTables(JSON.stringify([crypt, swamp]))).toEqual([crypt, swamp]);
	});

	it.each([0, 2, '1', null])('returns the default tables for format version %j', (version) => {
		const raw = JSON.stringify({ version, tables: [crypt] });
		expect(parseTables(raw)).toEqual(DEFAULT_TABLES);
	});

	it.each(['{"version":1}', '{"version":1,"tables":null}', '{"version":1,"tables":{}}'])(
		'returns the default tables for %j',
		(raw) => {
			expect(parseTables(raw)).toEqual(DEFAULT_TABLES);
		}
	);

	it('drops a malformed table in a versioned list and keeps the others', () => {
		const raw = JSON.stringify({ version: 1, tables: [crypt, { id: 't2', name: 'Broken' }] });
		expect(parseTables(raw)).toEqual([crypt]);
	});

	// Gaps and overlaps are the editor's job, not the parser's.
	it('keeps a well-formed table even if it has gaps', () => {
		expect(parseTables(JSON.stringify([gappy]))).toEqual([gappy]);
	});

	// Hand-edited storage, and later imports, can be well-typed and still wrong.
	// A table is only dropped for what the editor cannot show or repair: dropping
	// it loses it for good on the next save.
	describe('values of the right type', () => {
		it.each([
			['min', 2.5],
			['max', 2.5],
			['timesConfirmed', 1.5],
			['timesConfirmed', -1]
		])('drops a table whose entry has %s %j', (field, value) => {
			const broken = { ...crypt, entries: [{ ...crypt.entries[0], [field]: value }] };
			expect(parseTables(JSON.stringify([broken, swamp]))).toEqual([swamp]);
		});

		// JSON.parse reads 1e999 as Infinity, which JSON.stringify writes as null:
		// the table would load now and be malformed after the next save.
		it.each(['min', 'max', 'timesConfirmed'])('drops a table whose entry has %s 1e999', (field) => {
			const broken = { ...crypt, entries: [{ ...crypt.entries[0], [field]: 999 }] };
			const raw = JSON.stringify([broken, swamp]).replace('999', '1e999');
			expect(parseTables(raw)).toEqual([swamp]);
		});

		// Svelte's keyed lists throw on duplicate keys, also in production, so the
		// app would break on every load until the storage is cleared.
		it('drops a table with two entries of the same id', () => {
			const broken = table([entry('a', 2, 6), entry('a', 7, 12)]);
			expect(parseTables(JSON.stringify([broken, swamp]))).toEqual([swamp]);
		});

		it('keeps the first of two tables with the same id', () => {
			const copy = { ...crypt, name: 'Copy of Crypt' };
			expect(parseTables(JSON.stringify([crypt, copy, swamp]))).toEqual([crypt, swamp]);
		});

		it('does not let a dropped table take the id of a good one', () => {
			const broken = { ...crypt, entries: [{ id: 'z', min: '2' }] };
			expect(parseTables(JSON.stringify([broken, crypt]))).toEqual([crypt]);
		});

		it('allows the same entry id in different tables', () => {
			const other = { ...swamp, entries: [entry('a', 2, 12)] };
			expect(parseTables(JSON.stringify([crypt, other]))).toEqual([crypt, other]);
		});

		it.each([
			['unreadable dice', { ...crypt, dice: 'banana' }],
			['dice over the limit', { ...crypt, dice: '50d100' }],
			['no entries', table([])],
			['an empty name', { ...crypt, name: '' }],
			['an empty entry text', table([entry('a', 2, 12, { text: '' })])],
			['an unreadable group size', table([entry('a', 2, 12, { count: 'banana' })])],
			['reversed range ends', table([entry('a', 12, 2)])],
			['a range outside the dice', table([entry('a', 1, 13)])],
			['overlapping entries', table([entry('a', 2, 8), entry('b', 6, 12)])]
		])('keeps a table with %s, since the editor can repair it', (_, repairable) => {
			expect(parseTables(JSON.stringify([repairable]))).toEqual([repairable]);
		});
	});
});

describe('DEFAULT_TABLES', () => {
	const [defaults] = DEFAULT_TABLES;

	it('is a single 2d6 table', () => {
		expect(DEFAULT_TABLES).toHaveLength(1);
		expect(defaults.dice).toBe('2d6');
	});

	it('passes validation', () => {
		expect(validateTable(defaults)).toEqual([]);
	});

	it('survives a round trip through storage', () => {
		expect(parseTables(serializeTables(DEFAULT_TABLES))).toEqual(DEFAULT_TABLES);
	});

	it('has a single one-shot dragon on 2', () => {
		const dragon = findEntry(defaults, 2);
		expect(dragon).toMatchObject({ min: 2, max: 2, oneShot: true, count: '1' });
		expect(dragon?.text).toMatch(/dragon/i);
	});

	it('has a single one-shot wizard on 12', () => {
		const wizard = findEntry(defaults, 12);
		expect(wizard).toMatchObject({ min: 12, max: 12, oneShot: true, count: '1' });
		expect(wizard?.text).toMatch(/wizard/i);
	});

	it('starts with no entry used or confirmed', () => {
		expect(defaults.entries.every((e) => !e.used && e.timesConfirmed === 0)).toBe(true);
	});

	it('has unique ids', () => {
		const ids = [defaults.id, ...defaults.entries.map((e) => e.id)];
		expect(new Set(ids).size).toBe(ids.length);
	});
});
