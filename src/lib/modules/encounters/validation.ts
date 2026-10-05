import { diceRange, parseDice } from '$lib/dice';
import type { EncounterEntry, EncounterTable } from '$lib/types';
import { isValidGroupSize } from './encounter';

export type TableIssue =
	| { kind: 'emptyName' }
	| { kind: 'invalidDice' }
	| { kind: 'invalidRange'; entryId: string }
	| { kind: 'outOfRange'; entryId: string }
	| { kind: 'emptyText'; entryId: string }
	| { kind: 'invalidCount'; entryId: string }
	| { kind: 'gap'; min: number; max: number }
	| { kind: 'overlap'; min: number; max: number };

function hasValidRange(entry: EncounterEntry): boolean {
	return Number.isInteger(entry.min) && Number.isInteger(entry.max) && entry.min <= entry.max;
}

/**
 * The name first, then entry problems in entry order, then gaps and overlaps
 * as runs of values in ascending order. An empty list means the table can be
 * saved.
 */
export function validateTable(table: EncounterTable): TableIssue[] {
	const issues: TableIssue[] = [];
	if (table.name.trim() === '') issues.push({ kind: 'emptyName' });

	const dice = parseDice(table.dice);
	if (!dice) return [...issues, { kind: 'invalidDice' }];
	const range = diceRange(dice);

	for (const entry of table.entries) {
		if (!hasValidRange(entry)) {
			issues.push({ kind: 'invalidRange', entryId: entry.id });
		} else if (entry.min < range.min || entry.max > range.max) {
			issues.push({ kind: 'outOfRange', entryId: entry.id });
		}
		if (entry.text.trim() === '') {
			issues.push({ kind: 'emptyText', entryId: entry.id });
		}
		if (!isValidGroupSize(entry.count)) {
			issues.push({ kind: 'invalidCount', entryId: entry.id });
		}
	}

	const covering = table.entries.filter(hasValidRange);
	let run: { kind: 'gap' | 'overlap'; min: number; max: number } | null = null;
	for (let value = range.min; value <= range.max; value++) {
		const hits = covering.filter((entry) => value >= entry.min && value <= entry.max).length;
		const kind = hits === 0 ? 'gap' : hits > 1 ? 'overlap' : null;
		if (run && run.kind === kind) {
			run.max = value;
			continue;
		}
		if (run) issues.push(run);
		run = kind ? { kind, min: value, max: value } : null;
	}
	if (run) issues.push(run);

	return issues;
}
