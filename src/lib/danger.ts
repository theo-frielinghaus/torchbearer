import type { DangerLevel, SessionState } from '$lib/types';

export function effectiveDanger(
	state: Pick<SessionState, 'baseDangerLevel' | 'torch'>
): DangerLevel {
	return state.torch.burnedOut ? 'deadly' : state.baseDangerLevel;
}
