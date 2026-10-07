import type { ConfirmedEncounter, RoundState, SessionState, TorchState } from '$lib/types';
import { createInitialSessionState } from './initial-session';

type DeepReadonly<T> = T extends (infer U)[]
	? readonly DeepReadonly<U>[]
	: T extends object
		? { readonly [K in keyof T]: DeepReadonly<T[K]> }
		: T;

const state = $state(createInitialSessionState());

/**
 * Read-only for everyone. Each field has exactly one owner, which writes it
 * through its writer below; ESLint lets only the owner's folder import it.
 */
export const session: DeepReadonly<SessionState> = state;

export function writeTorch(torch: TorchState): void {
	state.torch = torch;
}

export function writeEncounter(encounter: ConfirmedEncounter | null): void {
	state.encounter = encounter;
}

/** A plain copy of the RoundTracker's fields, as input for its transitions. */
export function roundsSnapshot(): RoundState {
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { torch, encounter, ...rounds } = $state.snapshot(state);
	return rounds;
}

export function writeRounds(rounds: RoundState): void {
	Object.assign(state, rounds);
}
