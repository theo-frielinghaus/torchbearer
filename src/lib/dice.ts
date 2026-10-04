/** A number in [0, 1), like Math.random. */
export type RandomSource = () => number;

export function rollDie(sides: number, random: RandomSource): number {
	return Math.floor(random() * sides) + 1;
}
