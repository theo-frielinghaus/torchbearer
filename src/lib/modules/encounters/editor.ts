import type { EncounterTable } from '$lib/types';
import { DEFAULT_TABLES } from './default-tables';
import { validateTable, type TableIssue } from './validation';

/** "7" or "6-8". Phone keyboards' dashes count as hyphens. */
export function parseRange(input: string): { min: number; max: number } | null {
	const match = /^\s*(\d+)\s*(?:[-–—]\s*(\d+)\s*)?$/.exec(input);
	if (!match) return null;
	const first = Number(match[1]);
	const second = match[2] === undefined ? first : Number(match[2]);
	// Forgiving: the order of the ends is obvious.
	return { min: Math.min(first, second), max: Math.max(first, second) };
}

export function formatRange({ min, max }: { min: number; max: number }): string {
	return min === max ? `${min}` : `${min}-${max}`;
}

interface PlayState {
	id: string;
	used: boolean;
	timesConfirmed: number;
}

/** Takes over used and timesConfirmed from the stored table; edits stay. */
export function withPlayState<T extends PlayState>(
	entries: readonly T[],
	table: EncounterTable
): T[] {
	return entries.map((entry) => {
		const current = table.entries.find((e) => e.id === entry.id);
		return current
			? { ...entry, used: current.used, timesConfirmed: current.timesConfirmed }
			: entry;
	});
}

export type SaveResult =
	| { ok: true; tables: EncounterTable[] }
	| { ok: false; issues: TableIssue[] };

/** Saves the draft only if it passes validation once trimmed and sorted. */
export function saveTable(tables: EncounterTable[], draft: EncounterTable): SaveResult {
	const table: EncounterTable = {
		...draft,
		name: draft.name.trim(),
		dice: draft.dice.trim(),
		entries: draft.entries
			.map((entry) => ({ ...entry, text: entry.text.trim(), count: entry.count.trim() }))
			.sort((a, b) => a.min - b.min)
	};
	const issues = validateTable(table);
	if (issues.length > 0) return { ok: false, issues };

	const exists = tables.some((t) => t.id === table.id);
	return {
		ok: true,
		tables: exists ? tables.map((t) => (t.id === table.id ? table : t)) : [...tables, table]
	};
}

/** There is always at least one table: deleting the last leaves the default. */
export function deleteTable(tables: EncounterTable[], id: string): EncounterTable[] {
	const remaining = tables.filter((table) => table.id !== id);
	return remaining.length > 0 ? remaining : structuredClone(DEFAULT_TABLES);
}
