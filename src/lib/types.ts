export type DangerLevel = 'safe' | 'unsafe' | 'risky' | 'deadly';

export type TorchMode = 'standard' | 'blitz'; // 60 min / 30 min

export interface TorchState {
	mode: TorchMode;
	endsAt: number | null; // epoch ms, set while running
	pausedRemainingMs: number | null; // set while paused
	burnedOut: boolean; // set on expiry or when put out, cleared when a torch is lit
	bearer: string; // who holds the torch, '' when nobody is set
	lastMishap: RolledLightMishap | null; // until the next roll, a reset or the torch going out
}

export interface RolledLightMishap {
	id: string; // tells two identical rolls in a row apart
	roll: number; // d6
	logText: string; // carried here because the RoundTracker cannot read the torch's table
	bearer: string; // at the time of the roll
}

export interface FocusState {
	caster: string; // as typed
	checkDue: boolean;
	missedChecks: number; // rounds that started with the check unanswered
	conflict: 'none' | 'open' | 'accepted'; // 'open' marks the new effect of a conflict
	startLogged: boolean; // false while an open conflict holds back the start note
}

export interface Effect {
	id: string;
	name: string;
	remaining: number | null; // rounds left, null for no round limit
	durationText?: string; // free text duration, shown as typed
	focus?: FocusState;
}

export interface Note {
	round: number;
	text: string;
	kind: 'gm' | 'auto'; // written by the GM or added by the RoundTracker
	encounterId?: string; // set on the RoundTracker's notes about an encounter
	effectId?: string; // set on "lost focus" notes, so restoring a focus can remove them
}

export interface EncounterCheck {
	round: number; // round the check was rolled in
	roll: number; // d6
	encounter: boolean; // roll was a 1, so readers never apply the rule themselves
}

export type Distance = 'close' | 'near' | 'far';
export type Attitude = 'hostile' | 'suspicious' | 'neutral' | 'curious' | 'friendly';
export type Activity = 'hunting' | 'eating' | 'nesting' | 'socializing' | 'guarding' | 'sleeping';

export interface RolledEncounter {
	roll: number; // on the table dice
	entry: EncounterEntry; // as it was when rolled
	count: number; // group size, 1 for a single creature
	distance: { roll: number; range: Distance };
	reaction: { roll: number; modifier: number; attitude: Attitude };
	activity: { roll: number; activity: Activity };
}

export interface ConfirmedEncounter extends RolledEncounter {
	id: string;
	tableId: string;
	status: 'active' | 'over' | 'cancelled';
}

export interface SessionState {
	baseDangerLevel: DangerLevel;
	round: number;
	combatMode: boolean;
	effects: Effect[];
	notes: Note[];
	roundsSinceCheck: number;
	lastEncounterCheck: EncounterCheck | null;
	torch: TorchState;
	encounter: ConfirmedEncounter | null;
	history: Omit<SessionState, 'history' | 'torch' | 'encounter'>[]; // snapshots for undo
}

/** The session without the torch and the encounter, which the RoundTracker never writes. */
export type RoundState = Omit<SessionState, 'torch' | 'encounter'>;

export interface EncounterEntry {
	id: string;
	min: number;
	max: number;
	text: string;
	count: string; // group size: dice ('2d4') or fixed ('3'); '1' for a single creature
	oneShot: boolean; // struck through after confirmation
	used: boolean;
	timesConfirmed: number; // how often this encounter happened
}

export interface EncounterTable {
	id: string;
	name: string;
	dice: string; // e.g. '2d6'
	entries: EncounterEntry[];
}

export type ModuleId = 'torch' | 'rounds' | 'encounters';
