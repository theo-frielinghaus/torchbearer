import { untrack } from 'svelte';
import { session } from '$lib/stores/session.svelte';
import type { ConfirmedEncounter, DangerLevel } from '$lib/types';
import * as logic from './rounds';

/**
 * Runs a transition on the session without its torch and encounter, so the
 * RoundTracker cannot write them, not even with an unchanged value.
 */
function apply(transition: (state: logic.RoundState) => logic.RoundState): void {
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { torch, encounter, ...state } = $state.snapshot(session);
	const next = transition(state);
	// Transitions return the same object when nothing changes; writing the
	// snapshot back would still replace every array in the session.
	if (next !== state) Object.assign(session, next);
}

// A counter instead of crypto.randomUUID(), which is missing on plain http,
// e.g. when the dev server is opened on a phone in the local network.
let nextEffectId = 0;

export function advanceRound(): void {
	apply(logic.nextRound);
}

export function undoRound(): void {
	apply(logic.undo);
}

export function changeDangerLevel(level: DangerLevel): void {
	apply((state) => logic.setBaseDangerLevel(state, level));
}

export function changeCombatMode(combatMode: boolean): void {
	apply((state) => logic.setCombatMode(state, combatMode));
}

export function rollCheck(): void {
	apply((state) => logic.rollEncounterCheck(state, Math.random));
}

export function skipCheck(): void {
	apply(logic.skipEncounterCheck);
}

export function startEffect(name: string, rounds: number): void {
	const id = `effect-${nextEffectId++}`;
	apply((state) => logic.addEffect(state, id, name, rounds));
}

export function endEffect(id: string): void {
	apply((state) => logic.removeEffect(state, id));
}

export function writeNote(text: string): void {
	apply((state) => logic.addNote(state, text));
}

let lastBurnedOut = session.torch.burnedOut;

/** Run inside an $effect: notes the torch going out and being relit. */
export function noteTorchChanges(): void {
	const isBurnedOut = session.torch.burnedOut;
	if (isBurnedOut === lastBurnedOut) return;
	const wasBurnedOut = lastBurnedOut;
	lastBurnedOut = isBurnedOut;
	// Untracked, so the effect depends on burnedOut only, not on the whole session.
	untrack(() => apply((state) => logic.noteTorchChange(state, wasBurnedOut, isBurnedOut)));
}

let lastEncounter: ConfirmedEncounter | null = $state.snapshot(session.encounter);

/** Run inside an $effect: notes an encounter being confirmed, changed, over or cancelled. */
export function noteEncounterChanges(): void {
	const current = $state.snapshot(session.encounter);
	const previous = lastEncounter;
	lastEncounter = current;
	// Untracked, so the effect depends on the encounter only, not on the whole session.
	untrack(() => apply((state) => logic.noteEncounterChange(state, previous, current)));
}
