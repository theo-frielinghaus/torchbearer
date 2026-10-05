import type { RandomSource } from './dice';

// Random sources for tests. A random source is a function like Math.random,
// not a list of rolls: each call returns the next number in [0, 1), and a 2d6
// roll calls it twice. These fakes make the dice land on known faces.

/** Always returns the same value. */
export const fixed =
	(value: number): RandomSource =>
	() =>
		value;

/** Returns the given values in order, one per call. */
export const sequence = (...values: number[]): RandomSource => {
	let i = 0;
	return () => values[i++];
};

/** The random value that makes a die with the given sides land on `face`. */
export const landOn = (face: number, sides: number): number => (face - 1) / sides;

/** Always returns 0 and counts how often it was called. */
export const counting = (): RandomSource & { calls: number } => {
	const random = () => {
		random.calls++;
		return 0;
	};
	random.calls = 0;
	return random;
};
