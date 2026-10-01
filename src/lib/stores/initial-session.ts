import type { SessionState } from '$lib/types';

export function createInitialSessionState(): SessionState {
	return {
		dangerLevel: 'unsafe',
		round: 1,
		combatMode: false,
		effects: [],
		notes: [],
		roundsSinceCheck: 0,
		torch: { mode: 'standard', endsAt: null, pausedRemainingMs: null },
		history: []
	};
}
