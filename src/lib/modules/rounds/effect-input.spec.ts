import { describe, expect, it } from 'vitest';
import { counting, fixed, landOn, sequence } from '$lib/dice.fixtures';
import { isSameCharacter, parseDuration } from './effect-input';

// The duration field takes one line of text and never refuses it. What the text
// means decides what kind of effect it creates.
describe('parseDuration', () => {
	describe('rounds', () => {
		it.each([
			['3', 3],
			['  3  ', 3],
			['12', 12],
			['03', 3]
		])('reads %j as a number of rounds', (input, rounds) => {
			expect(parseDuration(input, fixed(0))).toEqual({ kind: 'rounds', rounds });
		});

		it.each(['', '   '])('reads %j as 1 round, so a quick add needs no duration', (input) => {
			expect(parseDuration(input, fixed(0))).toEqual({ kind: 'rounds', rounds: 1 });
		});

		it('reads 0 as 0 rounds, which is an effect that is expired right away', () => {
			expect(parseDuration('0', fixed(0))).toEqual({ kind: 'rounds', rounds: 0 });
		});
	});

	describe('dice', () => {
		it('rolls the dice and keeps the notation next to the result', () => {
			expect(parseDuration('1d6', fixed(landOn(4, 6)))).toEqual({
				kind: 'rounds',
				rounds: 4,
				notation: '1d6'
			});
		});

		it('sums several dice', () => {
			const random = sequence(landOn(2, 6), landOn(5, 6));
			expect(parseDuration('2d6', random)).toMatchObject({ rounds: 7, notation: '2d6' });
		});

		it('reads dice without a count, in any case, with spaces around', () => {
			expect(parseDuration('  D6 ', fixed(landOn(1, 6)))).toEqual({
				kind: 'rounds',
				rounds: 1,
				notation: 'D6'
			});
		});
	});

	describe('focus', () => {
		it.each([
			['Alice', 'Alice'],
			['  Sir Alice  ', 'Sir Alice'],
			['Éowyn', 'Éowyn'],
			['focus', 'focus'],
			['d', 'd'],
			['Dee', 'Dee'],
			['d6x', 'd6x']
		])('reads %j as a character starting a focus', (input, caster) => {
			expect(parseDuration(input, fixed(0))).toEqual({ kind: 'focus', caster });
		});
	});

	// No rejections: whatever is not understood is shown as typed and never ends
	// by itself. The GM edits it if it was a mistake.
	describe('free text', () => {
		it.each([
			'1 day',
			'2 days',
			'2d',
			'3 rounds',
			'3r',
			'2d6+1',
			'1d2000',
			'1d0',
			'0d6',
			'-1',
			'1.5',
			'!!!'
		])('reads %j as text', (input) => {
			expect(parseDuration(input, fixed(0))).toEqual({ kind: 'text', text: input });
		});

		it('trims the text', () => {
			expect(parseDuration('  2 days ', fixed(0))).toEqual({ kind: 'text', text: '2 days' });
		});
	});

	it.each(['', '3', '0', 'Alice', '2 days'])('rolls nothing for %j', (input) => {
		const random = counting();
		parseDuration(input, random);
		expect(random.calls).toBe(0);
	});
});

// Only a warning decides on this, so a false match costs one tap.
describe('isSameCharacter', () => {
	it.each([
		['Alice', 'Alice'],
		['alice', 'ALICE'],
		['  Alice ', 'Alice'],
		['Sir Alice!', 'siralice'],
		["D'Arc", 'darc'],
		['Bo', 'bo'],
		['Éowyn', 'éowyn']
	])('%j and %j are the same once normalized', (a, b) => {
		expect(isSameCharacter(a, b)).toBe(true);
	});

	it.each([
		['Alice', 'Alicee'],
		['Alice', 'Alce'],
		['Alice', 'Alize'],
		['Alice', 'Alcie'],
		['Anna', 'Anan'],
		['Anna', 'Hanna']
	])('%j and %j are one typo apart', (a, b) => {
		expect(isSameCharacter(a, b)).toBe(true);
	});

	it.each([
		['Alice', 'Bob'],
		['Alice', 'Alyse'],
		['Alice', 'Alicia'],
		['Alice', 'Ali'],
		['abcd', 'badc']
	])('%j and %j are different characters', (a, b) => {
		expect(isSameCharacter(a, b)).toBe(false);
	});

	it.each([
		['Bo', 'Jo'],
		['Tim', 'Tom'],
		['Anna', 'Ann'],
		['Ann', 'Anna']
	])('%j and %j must match exactly, because one side has 3 characters or fewer', (a, b) => {
		expect(isSameCharacter(a, b)).toBe(false);
	});
});
