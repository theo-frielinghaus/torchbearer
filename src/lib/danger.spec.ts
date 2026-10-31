import { describe, expect, it } from 'vitest';
import type { DangerLevel, TorchState } from '$lib/types';
import { effectiveDanger } from './danger';

const torch = (burnedOut: boolean): TorchState => ({
	mode: 'standard',
	endsAt: null,
	pausedRemainingMs: null,
	burnedOut,
	holder: '',
	lastMishap: null
});

const levels: DangerLevel[] = ['safe', 'unsafe', 'risky', 'deadly'];

describe('effectiveDanger', () => {
	it.each(levels)('is the base level %s while the torch is not out', (base) => {
		expect(effectiveDanger({ baseDangerLevel: base, torch: torch(false) })).toBe(base);
	});

	it.each(levels)('is deadly while the torch is out, whatever the base level (%s)', (base) => {
		expect(effectiveDanger({ baseDangerLevel: base, torch: torch(true) })).toBe('deadly');
	});

	it('returns to the base level once the torch is no longer out (relit)', () => {
		expect(effectiveDanger({ baseDangerLevel: 'risky', torch: torch(true) })).toBe('deadly');
		expect(effectiveDanger({ baseDangerLevel: 'risky', torch: torch(false) })).toBe('risky');
	});
});

// The second argument says which modules are on, as stored in the settings.
describe('effectiveDanger with modules switched off', () => {
	const modules = (torch: boolean, rounds: boolean) => ({ torch, rounds, encounters: true });

	// With the TorchTimer switched off nobody can relight the torch, so a torch
	// that is out must not keep the level at deadly.
	it.each(levels)('ignores a torch that is out while the TorchTimer is off (%s)', (base) => {
		const state = { baseDangerLevel: base, torch: torch(true) };
		expect(effectiveDanger(state, modules(false, true))).toBe(base);
	});

	it('is deadly again when the TorchTimer is switched back on while the torch is out', () => {
		const state = { baseDangerLevel: 'safe' as const, torch: torch(true) };
		expect(effectiveDanger(state, modules(false, true))).toBe('safe');
		expect(effectiveDanger(state, modules(true, true))).toBe('deadly');
	});

	// Only the RoundTracker knows how the GM runs the game, so without it the
	// base level means nothing and there is no level: the status bar is neutral.
	it.each(levels)('has no level while the RoundTracker is off and the torch burns (%s)', (base) => {
		const state = { baseDangerLevel: base, torch: torch(false) };
		expect(effectiveDanger(state, modules(true, false))).toBeNull();
	});

	// Darkness is deadly whatever the GM would have set.
	it.each(levels)('is deadly while the RoundTracker is off and the torch is out (%s)', (base) => {
		const state = { baseDangerLevel: base, torch: torch(true) };
		expect(effectiveDanger(state, modules(true, false))).toBe('deadly');
	});

	it.each(levels)('has no level while both are off, even with the torch out (%s)', (base) => {
		const state = { baseDangerLevel: base, torch: torch(true) };
		expect(effectiveDanger(state, modules(false, false))).toBeNull();
	});

	it('returns to the base level when the RoundTracker is switched back on', () => {
		const state = { baseDangerLevel: 'risky' as const, torch: torch(false) };
		expect(effectiveDanger(state, modules(true, false))).toBeNull();
		expect(effectiveDanger(state, modules(true, true))).toBe('risky');
	});
});
