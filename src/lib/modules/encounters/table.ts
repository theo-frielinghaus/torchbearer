import { diceRange, parseDice, rollDice, type RandomSource } from '$lib/dice';
import type { ConfirmedEncounter, EncounterEntry, EncounterTable } from '$lib/types';
import { DEFAULT_TABLES } from './default-tables';

/**
 * The table with the remembered id, else the first table, else the default
 * table, so the generator can always roll.
 */
export function findTable(tables: EncounterTable[], id: string | null): EncounterTable {
	return tables.find((table) => table.id === id) ?? tables[0] ?? structuredClone(DEFAULT_TABLES[0]);
}

/**
 * A roll below or above all entries takes the lowest or highest entry. A roll
 * in a gap between entries finds nothing.
 */
export function findEntry(table: EncounterTable, roll: number): EncounterEntry | undefined {
	const valid = table.entries.filter((entry) => entry.min <= entry.max);
	if (valid.length === 0) return undefined;
	const lowest = Math.min(...valid.map((entry) => entry.min));
	const highest = Math.max(...valid.map((entry) => entry.max));
	const clamped = Math.min(Math.max(roll, lowest), highest);
	return table.entries.find((entry) => clamped >= entry.min && clamped <= entry.max);
}

function distance(entry: EncounterEntry, roll: number): number {
	if (roll < entry.min) return entry.min - roll;
	if (roll > entry.max) return roll - entry.max;
	return 0;
}

function nearestEntry(table: EncounterTable, roll: number): EncounterEntry {
	return table.entries.reduce((nearest, entry) =>
		distance(entry, roll) < distance(nearest, roll) ? entry : nearest
	);
}

export function canRoll(table: EncounterTable): boolean {
	return table.entries.length > 0 && parseDice(table.dice) !== null;
}

/**
 * Rolls the table dice and rerolls gaps until it lands on an entry. Gives no
 * result only for an empty table (or dice it cannot read).
 */
export function rollOnTable(
	table: EncounterTable,
	random: RandomSource
): { roll: number; entry: EncounterEntry } | undefined {
	const dice = parseDice(table.dice);
	if (!dice || !canRoll(table)) return undefined;

	const { min, max } = diceRange(dice);
	let reachable = false;
	for (let value = min; value <= max && !reachable; value++) {
		reachable = findEntry(table, value) !== undefined;
	}
	// Rerolling would never end, so the nearest entry has to do.
	if (!reachable) {
		const roll = rollDice(dice, random);
		return { roll, entry: nearestEntry(table, roll) };
	}

	for (;;) {
		const roll = rollDice(dice, random);
		const entry = findEntry(table, roll);
		if (entry) return { roll, entry };
	}
}

function mapEntry(
	table: EncounterTable,
	entryId: string,
	change: (entry: EncounterEntry) => EncounterEntry
): EncounterTable {
	return {
		...table,
		entries: table.entries.map((entry) => (entry.id === entryId ? change(entry) : entry))
	};
}

export function confirmEncounter(table: EncounterTable, entryId: string): EncounterTable {
	return mapEntry(table, entryId, (entry) => ({
		...entry,
		used: entry.used || entry.oneShot,
		timesConfirmed: entry.timesConfirmed + 1
	}));
}

/** Takes back confirmEncounter when an encounter is cancelled. */
export function unconfirmEncounter(
	table: EncounterTable,
	encounter: ConfirmedEncounter
): EncounterTable {
	if (table.id !== encounter.tableId) return table;
	return mapEntry(table, encounter.entry.id, (entry) => ({
		...entry,
		used: encounter.entry.used,
		timesConfirmed: Math.max(0, entry.timesConfirmed - 1)
	}));
}

export function resetUsed(table: EncounterTable): EncounterTable {
	return { ...table, entries: table.entries.map((entry) => ({ ...entry, used: false })) };
}

export function resetCounters(table: EncounterTable): EncounterTable {
	return { ...table, entries: table.entries.map((entry) => ({ ...entry, timesConfirmed: 0 })) };
}
