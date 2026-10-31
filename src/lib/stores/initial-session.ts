import type { SessionState } from '$lib/types';

export function createInitialSessionState(): SessionState {
	return {
		baseDangerLevel: 'unsafe',
		round: 1,
		combatMode: false,
		effects: [],
		notes: [],
		roundsSinceCheck: 0,
		lastEncounterCheck: null,
		torch: {
			mode: 'standard',
			endsAt: null,
			pausedRemainingMs: null,
			burnedOut: false,
			bearer: '',
			lastMishap: null
		},
		encounter: null,
		history: []
	};
}
