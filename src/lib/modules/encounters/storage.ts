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

export function serializeTables(tables: EncounterTable[]): string {
	return JSON.stringify(tables);
}

/**
 * Anything unreadable, and an empty list, falls back to the default tables; a
 * malformed table is dropped. Only the shape is checked, saved tables passed
 * validation.
 */
export function parseTables(raw: string | null): EncounterTable[] {
	if (raw === null) return structuredClone(DEFAULT_TABLES);
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return structuredClone(DEFAULT_TABLES);
	}
	if (!Array.isArray(parsed) || parsed.length === 0) return structuredClone(DEFAULT_TABLES);
	return parsed.filter(isTable);
}
