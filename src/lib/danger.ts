import type { DangerLevel, ModuleId, SessionState } from '$lib/types';

const ALL_ON: Record<ModuleId, boolean> = { torch: true, rounds: true, encounters: true };

/**
 * `null` means there is no level: only the RoundTracker knows how the GM runs
 * the game, so without it only darkness gives one. A torch that is out counts
 * only while the TorchTimer is on, since nobody else can relight it.
 */
export function effectiveDanger(
	state: Pick<SessionState, 'baseDangerLevel' | 'torch'>,
	modules: Record<ModuleId, boolean> = ALL_ON
): DangerLevel | null {
	if (modules.torch && state.torch.burnedOut) return 'deadly';
	return modules.rounds ? state.baseDangerLevel : null;
}
