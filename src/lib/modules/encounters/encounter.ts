import { DICE_LIMIT, parseDice, rollDice, rollDie, type Dice, type RandomSource } from '$lib/dice';
import type {
	Activity,
	Attitude,
	ConfirmedEncounter,
	Distance,
	EncounterCheck,
	EncounterTable,
	RolledEncounter
} from '$lib/types';
import { confirmEncounter, rollOnTable, unconfirmEncounter } from './table';

const TWO_D6: Dice = { count: 2, sides: 6 };

export function encounterDistance(roll: number): Distance {
	if (roll <= 1) return 'close';
	if (roll <= 4) return 'near';
	return 'far';
}

/** Takes the total of roll and modifier, which can leave 2–12. */
export function reactionAttitude(total: number): Attitude {
	if (total <= 6) return 'hostile';
	if (total <= 8) return 'suspicious';
	if (total <= 9) return 'neutral';
	if (total <= 11) return 'curious';
	return 'friendly';
}

export function encounterActivity(roll: number): Activity {
	if (roll <= 4) return 'hunting';
	if (roll <= 6) return 'eating';
	if (roll <= 8) return 'nesting';
	if (roll <= 10) return 'socializing';
	if (roll <= 11) return 'guarding';
	return 'sleeping';
}

function fixedGroupSize(count: string): number | null {
	if (!/^\d+$/.test(count)) return null;
	const size = Number(count);
	return size >= 1 && size <= DICE_LIMIT ? size : null;
}

export function isValidGroupSize(count: string): boolean {
	return fixedGroupSize(count) !== null || parseDice(count) !== null;
}

/** Dice notation is rolled, a fixed number is taken as it is. */
export function rollGroupSize(count: string, random: RandomSource): number {
	const fixed = fixedGroupSize(count);
	if (fixed !== null) return fixed;
	const dice = parseDice(count);
	// Saved tables passed validation; a single creature beats failing mid-game.
	return dice ? rollDice(dice, random) : 1;
}

function rollDistance(random: RandomSource): RolledEncounter['distance'] {
	const roll = rollDie(6, random);
	return { roll, range: encounterDistance(roll) };
}

function reaction(roll: number, modifier: number): RolledEncounter['reaction'] {
	return { roll, modifier, attitude: reactionAttitude(roll + modifier) };
}

function rollActivity(random: RandomSource): RolledEncounter['activity'] {
	const roll = rollDice(TWO_D6, random);
	return { roll, activity: encounterActivity(roll) };
}

/**
 * Rolls in a fixed order: table, group size, distance, reaction, activity.
 * Gives no result only for an empty table or dice that cannot be read.
 */
export function rollEncounter(
	table: EncounterTable,
	random: RandomSource,
	modifier = 0
): RolledEncounter | undefined {
	const result = rollOnTable(table, random);
	if (!result) return undefined;
	return {
		roll: result.roll,
		entry: result.entry,
		count: rollGroupSize(result.entry.count, random),
		distance: rollDistance(random),
		reaction: reaction(rollDice(TWO_D6, random), modifier),
		activity: rollActivity(random)
	};
}

/** Works before and after confirmation, so it keeps whatever else is there. */
export function setReactionModifier<T extends RolledEncounter>(encounter: T, modifier: number): T {
	return { ...encounter, reaction: reaction(encounter.reaction.roll, modifier) };
}

/** Also rerolls the group size, since the new entry may have other dice. */
export function rerollEntry(
	table: EncounterTable,
	encounter: RolledEncounter,
	random: RandomSource
): RolledEncounter {
	const result = rollOnTable(table, random);
	if (!result) return encounter;
	return {
		...encounter,
		roll: result.roll,
		entry: result.entry,
		count: rollGroupSize(result.entry.count, random)
	};
}

export function rerollCount(encounter: RolledEncounter, random: RandomSource): RolledEncounter {
	return { ...encounter, count: rollGroupSize(encounter.entry.count, random) };
}

export function rerollDistance(encounter: RolledEncounter, random: RandomSource): RolledEncounter {
	return { ...encounter, distance: rollDistance(random) };
}

export function rerollReaction(encounter: RolledEncounter, random: RandomSource): RolledEncounter {
	return {
		...encounter,
		reaction: reaction(rollDice(TWO_D6, random), encounter.reaction.modifier)
	};
}

export function rerollActivity(encounter: RolledEncounter, random: RandomSource): RolledEncounter {
	return { ...encounter, activity: rollActivity(random) };
}

/** Keeps the modifier, since it is not a roll. */
export function rerollAll(
	table: EncounterTable,
	encounter: RolledEncounter,
	random: RandomSource
): RolledEncounter {
	return rollEncounter(table, random, encounter.reaction.modifier) ?? encounter;
}

export function startEncounter(
	encounter: RolledEncounter,
	id: string,
	tableId: string
): ConfirmedEncounter {
	return { ...encounter, id, tableId, status: 'active' };
}

export function endEncounter(encounter: ConfirmedEncounter): ConfirmedEncounter {
	return encounter.status === 'active' ? { ...encounter, status: 'over' } : encounter;
}

export function cancelEncounter(encounter: ConfirmedEncounter): ConfirmedEncounter {
	return encounter.status === 'active' ? { ...encounter, status: 'cancelled' } : encounter;
}

/** An encounter that is over or cancelled is history. */
export function setActiveReactionModifier(
	encounter: ConfirmedEncounter,
	modifier: number
): ConfirmedEncounter {
	return encounter.status === 'active' ? setReactionModifier(encounter, modifier) : encounter;
}

/** Marks the entry on its table and starts the encounter, always together. */
export function confirmRolled(
	tables: EncounterTable[],
	tableId: string,
	rolled: RolledEncounter,
	id: string
): { tables: EncounterTable[]; encounter: ConfirmedEncounter } {
	return {
		tables: tables.map((t) => (t.id === tableId ? confirmEncounter(t, rolled.entry.id) : t)),
		encounter: startEncounter(rolled, id, tableId)
	};
}

/** Takes back confirmRolled. Only an active encounter can be cancelled. */
export function cancelActive(
	tables: EncounterTable[],
	encounter: ConfirmedEncounter
): { tables: EncounterTable[]; encounter: ConfirmedEncounter } {
	if (encounter.status !== 'active') return { tables, encounter };
	return {
		tables: tables.map((t) => unconfirmEncounter(t, encounter)),
		encounter: cancelEncounter(encounter)
	};
}

function sameCheck(a: EncounterCheck, b: EncounterCheck | null): boolean {
	return b !== null && a.round === b.round && a.roll === b.roll;
}

/** This round's check rolled an encounter that has not been rolled yet. */
export function isCheckPending(
	check: EncounterCheck | null,
	round: number,
	handled: EncounterCheck | null,
	rolled: RolledEncounter | null
): boolean {
	return (
		check !== null &&
		check.encounter &&
		check.round === round &&
		!sameCheck(check, handled) &&
		rolled === null
	);
}
