import { describe, expect, it } from 'vitest';
import { diceRange, parseDice, rollDice, rollDie } from './dice';
import { counting, fixed, landOn, sequence } from './dice.fixtures';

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

describe('parseDice', () => {
	it.each([
		['2d6', { count: 2, sides: 6 }],
		['1d20', { count: 1, sides: 20 }],
		['3d4', { count: 3, sides: 4 }],
		['10d10', { count: 10, sides: 10 }]
	])('reads %s', (notation, dice) => {
		expect(parseDice(notation)).toEqual(dice);
	});

	it('reads a missing count as one die', () => {
		expect(parseDice('d20')).toEqual({ count: 1, sides: 20 });
	});

	it('ignores case and surrounding whitespace', () => {
		expect(parseDice(' 2D6 ')).toEqual({ count: 2, sides: 6 });
	});

	it.each(['', '2d', 'd', '6', 'abc', '0d6', '2d0', '-1d6', '2d6+1', '1.5d6', '2 d 6'])(
		'rejects %j',
		(notation) => {
			expect(parseDice(notation)).toBeNull();
		}
	);
});

// The highest roll is at most 1000. Every loop over the dice or their range
// stays small, so a GM typing 20 digits cannot hang the app.
describe('parseDice limits', () => {
	it.each([
		['10d100', { count: 10, sides: 100 }],
		['1d1000', { count: 1, sides: 1000 }],
		['1000d1', { count: 1000, sides: 1 }]
	])('accepts %s, which reaches 1000', (notation, dice) => {
		expect(parseDice(notation)).toEqual(dice);
	});

	it.each(['50d100', '1d1001', '2d501', '1001d1'])(
		'rejects %s, which reaches over 1000',
		(notation) => {
			expect(parseDice(notation)).toBeNull();
		}
	);

	it.each([
		['a 20-digit count', '99999999999999999999d6'],
		['20-digit sides', 'd99999999999999999999'],
		['sides beyond any number', `d${'9'.repeat(400)}`]
	])('rejects %s', (_, notation) => {
		expect(parseDice(notation)).toBeNull();
	});
});

describe('diceRange', () => {
	it.each([
		[
			{ count: 2, sides: 6 },
			{ min: 2, max: 12 }
		],
		[
			{ count: 1, sides: 20 },
			{ min: 1, max: 20 }
		],
		[
			{ count: 3, sides: 4 },
			{ min: 3, max: 12 }
		]
	])('%o spans %o', (dice, range) => {
		expect(diceRange(dice)).toEqual(range);
	});
});

describe('rollDice', () => {
	it('sums one roll per die', () => {
		expect(rollDice({ count: 2, sides: 6 }, sequence(landOn(3, 6), landOn(5, 6)))).toBe(8);
	});

	it('draws exactly one value from the random source per die', () => {
		const random = counting();
		rollDice({ count: 3, sides: 6 }, random);
		expect(random.calls).toBe(3);
	});

	it('reaches the lowest and highest sum of the dice', () => {
		expect(rollDice({ count: 2, sides: 6 }, fixed(0))).toBe(2);
		expect(rollDice({ count: 2, sides: 6 }, fixed(0.999_999))).toBe(12);
	});

	it('works with a single die', () => {
		expect(rollDice({ count: 1, sides: 20 }, fixed(landOn(17, 20)))).toBe(17);
	});
});
