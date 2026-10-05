/** A number in [0, 1), like Math.random. */
export type RandomSource = () => number;

/**
 * The highest roll dice may reach. Keeps every loop over dice or their range
 * small, whatever is typed in.
 */
export const DICE_LIMIT = 1000;

export interface Dice {
	count: number;
	sides: number;
}

export function rollDie(sides: number, random: RandomSource): number {
	return Math.floor(random() * sides) + 1;
}

/** Reads notation like '2d6' or 'd20'. Modifiers ('2d6+1') are not supported. */
export function parseDice(notation: string): Dice | null {
	const match = /^(\d*)d(\d+)$/i.exec(notation.trim());
	if (!match) return null;
	const count = match[1] === '' ? 1 : Number(match[1]);
	const sides = Number(match[2]);
	if (count < 1 || sides < 1 || count * sides > DICE_LIMIT) return null;
	return { count, sides };
}

export function diceRange(dice: Dice): { min: number; max: number } {
	return { min: dice.count, max: dice.count * dice.sides };
}

export function rollDice(dice: Dice, random: RandomSource): number {
	let sum = 0;
	for (let i = 0; i < dice.count; i++) sum += rollDie(dice.sides, random);
	return sum;
}
