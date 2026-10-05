import { session } from '$lib/stores/session.svelte';
import type { EncounterCheck, EncounterTable, RolledEncounter } from '$lib/types';
import * as logic from './encounter';
import { deleteTable, saveTable } from './editor';
import { parseTables, serializeTables } from './storage';
import { confirmEncounter, findTable, resetCounters, resetUsed, unconfirmEncounter } from './table';
import type { TableIssue } from './validation';

const STORAGE_KEY = 'torchbearer.encounterTables';
const ACTIVE_TABLE_KEY = 'torchbearer.activeTable';

function loadTables(): EncounterTable[] {
	try {
		return parseTables(localStorage.getItem(STORAGE_KEY));
	} catch {
		// Storage can be blocked (private mode, site settings). Defaults still work.
		return parseTables(null);
	}
}

function loadActiveTableId(): string | null {
	try {
		return localStorage.getItem(ACTIVE_TABLE_KEY);
	} catch {
		return null;
	}
}

const state = $state({
	tables: loadTables(),
	activeTableId: loadActiveTableId(),
	rolled: null as RolledEncounter | null,
	// Set before rolling; a rolled or confirmed encounter carries its own.
	modifier: 0,
	// The encounter check that was already answered with a roll.
	handledCheck: null as EncounterCheck | null
});

// A counter instead of crypto.randomUUID(), which is missing on plain http.
let nextEncounterId = 0;
let nextStoredId = 0;

/**
 * Table and entry ids are stored across sessions, so a counter alone would
 * repeat after a reload; the time keeps them apart.
 */
export function createId(prefix: string): string {
	return `${prefix}-${Date.now().toString(36)}-${(nextStoredId++).toString(36)}`;
}

function saveTables(tables: EncounterTable[]): void {
	state.tables = tables;
	try {
		localStorage.setItem(STORAGE_KEY, serializeTables(tables));
	} catch {
		// Not saved; the tables still work for this session.
	}
}

function activeTable(): EncounterTable {
	return findTable($state.snapshot(state.tables), state.activeTableId);
}

function updateTable(id: string, change: (table: EncounterTable) => EncounterTable): void {
	saveTables($state.snapshot(state.tables).map((t) => (t.id === id ? change(t) : t)));
}

function sameCheck(a: EncounterCheck | null, b: EncounterCheck | null): boolean {
	return a !== null && b !== null && a.round === b.round && a.roll === b.roll;
}

export const encounterView = {
	get table(): EncounterTable {
		return findTable(state.tables, state.activeTableId);
	},
	get tables(): EncounterTable[] {
		return state.tables;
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
	state.rolled = logic.rollEncounter(table, Math.random, state.modifier) ?? null;
	state.handledCheck = $state.snapshot(session.lastEncounterCheck);
}

export type Reroll = 'entry' | 'count' | 'distance' | 'reaction' | 'activity' | 'all';

export function reroll(what: Reroll): void {
	const table = activeTable();
	const rolled = $state.snapshot(state.rolled);
	if (!rolled) return;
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
	if (!rolled) return;
	updateTable(table.id, (t) => confirmEncounter(t, rolled.entry.id));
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

/** A rolled result belongs to its table, so switching tables discards it. */
export function selectTable(id: string): void {
	state.activeTableId = id;
	state.rolled = null;
	try {
		localStorage.setItem(ACTIVE_TABLE_KEY, id);
	} catch {
		// Not remembered; the first table is used after a reload.
	}
}

/** Returns the issues; an empty list means the table was saved. */
export function saveEditedTable(draft: EncounterTable): TableIssue[] {
	const result = saveTable($state.snapshot(state.tables), draft);
	if (!result.ok) return result.issues;
	saveTables(result.tables);
	return [];
}

export function removeTable(id: string): void {
	saveTables(deleteTable($state.snapshot(state.tables), id));
}

export function resetUsedOf(id: string): void {
	updateTable(id, resetUsed);
}

export function resetCountersOf(id: string): void {
	updateTable(id, resetCounters);
}
