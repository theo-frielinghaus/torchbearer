import { describe, expect, it } from 'vitest';
import { fixed, landOn } from '$lib/dice.fixtures';
import type { RolledLightMishap, TorchState } from '$lib/types';
import { LIGHT_MISHAPS, findLightMishap, rollLightMishap } from './light-mishaps';

const MIN = 60_000;
const T0 = 1_000_000;

const torch = (overrides: Partial<TorchState> = {}): TorchState => ({
	mode: 'standard',
	endsAt: T0 + 10 * MIN,
	pausedRemainingMs: null,
	burnedOut: false,
	holder: '',
	lastMishap: null,
	...overrides
});
const paused = (overrides: Partial<TorchState> = {}): TorchState =>
	torch({ endsAt: null, pausedRemainingMs: 10 * MIN, ...overrides });

const onFace = (face: number) => fixed(landOn(face, 6));

// The texts are left to the GM's copy of the book, so only the table's shape is a rule.
describe('LIGHT_MISHAPS', () => {
	it('is the d6 table, in the order of the rules', () => {
		expect(LIGHT_MISHAPS.map(({ roll, name }) => [roll, name])).toEqual([
			[1, 'Dud'],
			[2, 'Burning Flare'],
			[3, 'Gust of Wind'],
			[4, 'Drop of Water'],
			[5, 'Smothering Debris'],
			[6, 'Igniting Spark']
		]);
	});

	it.each(LIGHT_MISHAPS.map((mishap) => [mishap.name, mishap] as const))(
		'%s has a text for the GM and one for the log',
		(_, mishap) => {
			expect(mishap.gmText.trim()).not.toBe('');
			expect(mishap.logText.trim()).not.toBe('');
		}
	);
});

describe('findLightMishap', () => {
	it.each([1, 2, 3, 4, 5, 6])('finds the entry for a %i', (roll) => {
		expect(findLightMishap(roll)?.roll).toBe(roll);
	});

	it.each([0, 7])('finds nothing for a %i', (roll) => {
		expect(findLightMishap(roll)).toBeUndefined();
	});
});

// The app never rolls by itself: this runs when the GM taps "Light mishap". It
// only reports: whether the torch goes out is the GM's call, see putOut.
describe('rollLightMishap', () => {
	it.each(LIGHT_MISHAPS.map((mishap) => [mishap.roll, mishap] as const))(
		'stores the log text of the entry on a %i',
		(face, mishap) => {
			expect(rollLightMishap(torch(), 'm1', onFace(face), T0).lastMishap).toEqual({
				id: 'm1',
				roll: face,
				logText: mishap.logText,
				holder: ''
			});
		}
	);

	it('rolls a d6', () => {
		expect(rollLightMishap(torch(), 'm1', fixed(0), T0).lastMishap?.roll).toBe(1);
		expect(rollLightMishap(torch(), 'm1', fixed(0.999_999), T0).lastMishap?.roll).toBe(6);
	});

	it('stores the holder at the time of the roll', () => {
		const rolled = rollLightMishap(torch({ holder: 'Mira' }), 'm1', onFace(4), T0);
		expect(rolled.lastMishap?.holder).toBe('Mira');
	});

	it('can be rolled while paused', () => {
		expect(rollLightMishap(paused(), 'm1', onFace(4), T0).lastMishap?.roll).toBe(4);
	});

	it('replaces the previous result', () => {
		const first = rollLightMishap(torch(), 'm1', onFace(2), T0);
		const second = rollLightMishap(first, 'm2', onFace(5), T0);
		expect(second.lastMishap?.id).toBe('m2');
		expect(second.lastMishap?.roll).toBe(5);
	});

	it('changes nothing but lastMishap, so the torch keeps burning', () => {
		const before = torch({ mode: 'blitz', holder: 'Mira' });
		const rolled = rollLightMishap(before, 'm1', onFace(6), T0);
		const mishap = rolled.lastMishap as RolledLightMishap;
		expect(rolled).toEqual({ ...before, lastMishap: mishap });
	});

	it.each([
		['idle', torch({ endsAt: null })],
		['expired exactly at endsAt', torch({ endsAt: T0 })],
		['expired', torch({ endsAt: T0 - MIN, burnedOut: true })],
		['put out', paused({ burnedOut: true })],
		['idle in the dark, after a reset', torch({ endsAt: null, burnedOut: true })]
	])('does nothing while %s', (_, state) => {
		expect(rollLightMishap(state, 'm1', onFace(4), T0)).toEqual(state);
	});

	it('does not mutate the input', () => {
		const before = torch();
		const copy = structuredClone(before);
		rollLightMishap(before, 'm1', onFace(4), T0);
		expect(before).toEqual(copy);
	});
});
