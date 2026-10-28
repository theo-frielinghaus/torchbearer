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
		const tables = [confirmEncounter(crypt, 'a'), table([entry('x', 1, 20)], '1d20')];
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

	// Saved tables passed validation; parsing only checks the shape.
	it('keeps a well-formed table even if it has gaps', () => {
		expect(parseTables(JSON.stringify([gappy]))).toEqual([gappy]);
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
