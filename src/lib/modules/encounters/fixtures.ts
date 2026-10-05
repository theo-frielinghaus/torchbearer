import type {
	ConfirmedEncounter,
	EncounterEntry,
	EncounterTable,
	RolledEncounter
} from '$lib/types';

// Test data shared by the encounter specs. Not used by the app.

export const entry = (
	id: string,
	min: number,
	max: number,
	overrides: Partial<EncounterEntry> = {}
): EncounterEntry => ({
	id,
	min,
	max,
	text: `Encounter ${id}`,
	count: '1',
	oneShot: false,
	used: false,
	timesConfirmed: 0,
	...overrides
});

export const table = (entries: EncounterEntry[], dice = '2d6'): EncounterTable => ({
	id: 't1',
	name: 'Crypt',
	dice,
	entries
});

// Covers 2–12 without gaps or overlaps: one wide range, single values, one-shot
// entries, single creatures and groups.
export const crypt = table([
	entry('a', 2, 2, { oneShot: true }),
	entry('b', 3, 5, { count: '1d6' }),
	entry('c', 6, 8, { count: '2d4' }),
	entry('d', 9, 11, { count: '1d4' }),
	entry('e', 12, 12, { oneShot: true })
]);

// Has a gap from 6 to 7.
export const gappy = table([entry('a', 2, 5), entry('b', 8, 12)]);

// A rolled encounter of entry c (6–8, 2d4) on table crypt.
export const rolled = (overrides: Partial<RolledEncounter> = {}): RolledEncounter => ({
	roll: 7,
	entry: crypt.entries[2],
	count: 5,
	distance: { roll: 3, range: 'near' },
	reaction: { roll: 7, modifier: 1, attitude: 'suspicious' },
	activity: { roll: 9, activity: 'socializing' },
	...overrides
});

export const confirmed = (overrides: Partial<ConfirmedEncounter> = {}): ConfirmedEncounter => ({
	...rolled(),
	id: 'enc-1',
	tableId: 't1',
	status: 'active',
	...overrides
});
