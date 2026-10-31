import { untrack } from 'svelte';
import { roundsSnapshot, session, writeRounds } from '$lib/stores/session.svelte';
import type { ConfirmedEncounter, DangerLevel, RolledLightMishap, RoundState } from '$lib/types';
import * as logic from './rounds';

/** Runs a transition on the RoundTracker's fields of the session. */
function apply(transition: (state: RoundState) => RoundState): void {
	const state = roundsSnapshot();
	const next = transition(state);
	// Transitions return the same object when nothing changes; writing the
	// snapshot back would still replace every array in the session.
	if (next !== state) writeRounds(next);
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

export function resetRoundTracker(): void {
	apply(logic.resetRounds);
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

export function startEffect(name: string, duration: string): void {
	const id = `effect-${nextEffectId++}`;
	apply((state) => logic.addEffectFromInput(state, id, name, duration, Math.random));
}

export function changeEffect(id: string, name: string, duration: string): void {
	apply((state) => logic.editEffect(state, id, name, duration, Math.random));
}

export function endEffect(id: string): void {
	apply((state) => logic.removeEffect(state, id));
}

export function passFocus(id: string): void {
	apply((state) => logic.passFocusCheck(state, id));
}

export function failFocus(id: string): void {
	apply((state) => logic.failFocusCheck(state, id));
}

export function restoreFocus(id: string): void {
	apply((state) => logic.restoreFocus(state, id));
}

export function keepNewFocus(id: string): void {
	apply((state) => logic.keepNewFocus(state, id));
}

export function acceptFocusConflict(id: string): void {
	apply((state) => logic.acceptFocusConflict(state, id));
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
	untrack(() =>
		apply((state) => logic.noteTorchChange(state, wasBurnedOut, isBurnedOut, session.torch.bearer))
	);
}

let lastMishap: RolledLightMishap | null = $state.snapshot(session.torch.lastMishap);

/** Run inside an $effect: notes a light mishap being rolled. */
export function noteLightMishaps(): void {
	const current = $state.snapshot(session.torch.lastMishap);
	const previous = lastMishap;
	lastMishap = current;
	// Untracked, so the effect depends on the mishap only, not on the whole session.
	untrack(() => apply((state) => logic.noteLightMishap(state, previous, current)));
}

let lastBearer = session.torch.bearer;

/** Run inside an $effect: notes the torch being passed on. */
export function noteBearerChanges(): void {
	const current = session.torch.bearer;
	const previous = lastBearer;
	lastBearer = current;
	// Untracked, so the effect depends on the bearer only, not on the whole session.
	untrack(() => apply((state) => logic.noteBearerChange(state, previous, current)));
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
