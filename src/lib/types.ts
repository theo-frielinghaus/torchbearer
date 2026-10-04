export type DangerLevel = 'safe' | 'unsafe' | 'risky' | 'deadly';

export type TorchMode = 'standard' | 'blitz'; // 60 min / 30 min

export interface TorchState {
	mode: TorchMode;
	endsAt: number | null; // epoch ms, set while running
	pausedRemainingMs: number | null; // set while paused
	burnedOut: boolean; // set on expiry, cleared when a new torch is lit
}

export interface Effect {
	id: string;
	name: string;
	remaining: number; // rounds left
}

export interface Note {
	round: number;
	text: string;
	kind: 'gm' | 'auto'; // written by the GM or added by the RoundTracker
}

export interface EncounterCheck {
	round: number; // round the check was rolled in
	roll: number; // d6
	encounter: boolean; // roll was a 1, so readers never apply the rule themselves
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
	history: Omit<SessionState, 'history' | 'torch'>[]; // snapshots for undo
}

export interface EncounterEntry {
	id: string;
	min: number;
	max: number;
	text: string;
	oneShot: boolean; // struck through after confirmation
	used: boolean;
}

export interface EncounterTable {
	id: string;
	name: string;
	dice: string; // e.g. '2d6'
	entries: EncounterEntry[];
}

export type ModuleId = 'torch' | 'rounds' | 'encounters';
