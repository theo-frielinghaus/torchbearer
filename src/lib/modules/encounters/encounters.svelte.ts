import { session } from '$lib/stores/session.svelte';
import type { EncounterCheck, EncounterTable, RolledEncounter } from '$lib/types';
import * as logic from './encounter';
import { parseTables, serializeTables } from './storage';
import { confirmEncounter, unconfirmEncounter } from './table';

const STORAGE_KEY = 'torchbearer.encounterTables';

function loadTables(): EncounterTable[] {
	try {
		return parseTables(localStorage.getItem(STORAGE_KEY));
	} catch {
		// Storage can be blocked (private mode, site settings). Defaults still work.
		return parseTables(null);
	}
}

const state = $state({
	tables: loadTables(),
	rolled: null as RolledEncounter | null,
	// Set before rolling; a rolled or confirmed encounter carries its own.
	modifier: 0,
	// The encounter check that was already answered with a roll.
	handledCheck: null as EncounterCheck | null
});

// A counter instead of crypto.randomUUID(), which is missing on plain http.
let nextEncounterId = 0;

function saveTables(tables: EncounterTable[]): void {
	state.tables = tables;
	try {
		localStorage.setItem(STORAGE_KEY, serializeTables(tables));
	} catch {
		// Not saved; the tables still work for this session.
	}
}

function activeTable(): EncounterTable | undefined {
	return $state.snapshot(state.tables)[0];
}

function sameCheck(a: EncounterCheck | null, b: EncounterCheck | null): boolean {
	return a !== null && b !== null && a.round === b.round && a.roll === b.roll;
}

export const encounterView = {
	get table(): EncounterTable | undefined {
		return state.tables[0];
	},
	get rolled(): RolledEncounter | null {
		return state.rolled;
	},
	get modifier(): number {
		return state.modifier;
	},
	/** This round's check rolled an encounter that has not been rolled yet. */
	get checkPending(): boolean {
		const check = session.lastEncounterCheck;
		return (
			check !== null &&
			check.encounter &&
			check.round === session.round &&
			!sameCheck(check, state.handledCheck) &&
			state.rolled === null
		);
	}
};

export function rollNewEncounter(): void {
	const table = activeTable();
	if (!table) return;
	state.rolled = logic.rollEncounter(table, Math.random, state.modifier) ?? null;
	state.handledCheck = $state.snapshot(session.lastEncounterCheck);
}

export type Reroll = 'entry' | 'count' | 'distance' | 'reaction' | 'activity' | 'all';

export function reroll(what: Reroll): void {
	const table = activeTable();
	const rolled = $state.snapshot(state.rolled);
	if (!table || !rolled) return;
	const random = Math.random;
	const rerolls: Record<Reroll, () => RolledEncounter> = {
		entry: () => logic.rerollEntry(table, rolled, random),
		count: () => logic.rerollCount(rolled, random),
		distance: () => logic.rerollDistance(rolled, random),
		reaction: () => logic.rerollReaction(rolled, random),
		activity: () => logic.rerollActivity(rolled, random),
		all: () => logic.rerollAll(table, rolled, random)
	};
	state.rolled = rerolls[what]();
}

export function discardRolled(): void {
	state.rolled = null;
}

export function changePendingModifier(modifier: number): void {
	state.modifier = modifier;
}

export function changeRolledModifier(modifier: number): void {
	const rolled = $state.snapshot(state.rolled);
	if (rolled) state.rolled = logic.setReactionModifier(rolled, modifier);
}

export function changeActiveModifier(modifier: number): void {
	const encounter = $state.snapshot(session.encounter);
	if (encounter?.status === 'active') {
		session.encounter = logic.setReactionModifier(encounter, modifier);
	}
}

/** Replaces an active encounter; the RoundTracker notes the old one as over. */
export function confirmRolled(): void {
	const table = activeTable();
	const rolled = $state.snapshot(state.rolled);
	if (!table || !rolled) return;
	saveTables(
		$state
			.snapshot(state.tables)
			.map((t) => (t.id === table.id ? confirmEncounter(t, rolled.entry.id) : t))
	);
	session.encounter = logic.startEncounter(rolled, `encounter-${nextEncounterId++}`, table.id);
	state.rolled = null;
}

export function endActive(): void {
	const encounter = $state.snapshot(session.encounter);
	if (encounter) session.encounter = logic.endEncounter(encounter);
}

export function cancelActive(): void {
	const encounter = $state.snapshot(session.encounter);
	if (encounter?.status !== 'active') return;
	saveTables($state.snapshot(state.tables).map((t) => unconfirmEncounter(t, encounter)));
	session.encounter = logic.cancelEncounter(encounter);
}
