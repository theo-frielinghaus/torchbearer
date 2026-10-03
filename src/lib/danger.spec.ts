import { describe, expect, it } from 'vitest';
import type { DangerLevel, TorchState } from '$lib/types';
import { effectiveDanger } from './danger';

const torch = (burnedOut: boolean): TorchState => ({
	mode: 'standard',
	endsAt: null,
	pausedRemainingMs: null,
	burnedOut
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
