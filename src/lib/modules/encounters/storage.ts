import type { EncounterEntry, EncounterTable } from '$lib/types';
import { DEFAULT_TABLES } from './default-tables';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isEntry(value: unknown): value is EncounterEntry {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.min === 'number' &&
		typeof value.max === 'number' &&
		typeof value.text === 'string' &&
		typeof value.count === 'string' &&
		typeof value.oneShot === 'boolean' &&
		typeof value.used === 'boolean' &&
		typeof value.timesConfirmed === 'number'
	);
}

function isTable(value: unknown): value is EncounterTable {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.name === 'string' &&
		typeof value.dice === 'string' &&
		Array.isArray(value.entries) &&
		value.entries.every(isEntry)
	);
}

const FORMAT_VERSION = 1;

export function serializeTables(tables: EncounterTable[]): string {
	return JSON.stringify({ version: FORMAT_VERSION, tables });
}

// Tables stored before 1.0 are a bare list and read as version 1.
function storedList(parsed: unknown): unknown[] {
	if (Array.isArray(parsed)) return parsed;
	if (isRecord(parsed) && parsed.version === FORMAT_VERSION && Array.isArray(parsed.tables)) {
		return parsed.tables;
	}
	return [];
}

/**
 * A malformed table is dropped; when no table is left, the default tables
 * load. Only the shape is checked, saved tables passed validation.
 */
export function parseTables(raw: string | null): EncounterTable[] {
	if (raw === null) return structuredClone(DEFAULT_TABLES);
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return structuredClone(DEFAULT_TABLES);
	}
	const tables = storedList(parsed).filter(isTable);
	// There is always at least one table.
	return tables.length > 0 ? tables : structuredClone(DEFAULT_TABLES);
}
