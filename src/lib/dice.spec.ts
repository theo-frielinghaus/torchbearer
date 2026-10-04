import { describe, expect, it } from 'vitest';
import { rollDie } from './dice';

// The random source behaves like Math.random: a number in [0, 1).
const fixed = (value: number) => () => value;

describe('rollDie', () => {
	it('maps the lowest random value to 1', () => {
		expect(rollDie(6, fixed(0))).toBe(1);
	});

	it('maps the highest random value to the number of sides', () => {
		expect(rollDie(6, fixed(0.999_999))).toBe(6);
		expect(rollDie(20, fixed(0.999_999))).toBe(20);
	});

	it('splits the random range into equal parts, one per face', () => {
		for (let face = 1; face <= 6; face++) {
			expect(rollDie(6, fixed((face - 1) / 6))).toBe(face);
			expect(rollDie(6, fixed(face / 6 - 0.000_001))).toBe(face);
		}
	});

	it('draws exactly one value from the random source per roll', () => {
		let calls = 0;
		rollDie(6, () => {
			calls++;
			return 0.5;
		});
		expect(calls).toBe(1);
	});
});
