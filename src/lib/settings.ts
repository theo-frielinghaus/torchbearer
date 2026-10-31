import type { ModuleId } from './types';

export interface Settings {
	modules: Record<ModuleId, boolean>;
	keepScreenOn: boolean;
}

export const MODULE_ORDER: readonly ModuleId[] = ['torch', 'rounds', 'encounters'];

export const DEFAULT_SETTINGS: Settings = {
	modules: { torch: true, rounds: true, encounters: true },
	keepScreenOn: true
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const FORMAT_VERSION = 1;

export function serializeSettings(settings: Settings): string {
	return JSON.stringify({ version: FORMAT_VERSION, ...settings });
}

/** Anything unreadable is on, and at least one module always is. */
export function parseSettings(raw: string | null): Settings {
	let parsed: unknown = null;
	try {
		parsed = raw === null ? null : JSON.parse(raw);
	} catch {
		// Falls through to the defaults.
	}
	// Settings stored before 1.0 have no version and read as version 1.
	if (
		!isRecord(parsed) ||
		('version' in parsed && parsed.version !== FORMAT_VERSION) ||
		!isRecord(parsed.modules)
	) {
		return structuredClone(DEFAULT_SETTINGS);
	}
	const stored = parsed.modules;
	const modules = { ...DEFAULT_SETTINGS.modules };
	for (const id of MODULE_ORDER) {
		if (typeof stored[id] === 'boolean') modules[id] = stored[id];
	}
	const keepScreenOn =
		typeof parsed.keepScreenOn === 'boolean' ? parsed.keepScreenOn : DEFAULT_SETTINGS.keepScreenOn;
	const settings = { modules, keepScreenOn };
	return activeModules(settings).length > 0 ? settings : structuredClone(DEFAULT_SETTINGS);
}

export function activeModules(settings: Settings): ModuleId[] {
	return MODULE_ORDER.filter((id) => settings.modules[id]);
}

/** False only for the last module on. */
export function canSwitchOff(settings: Settings, id: ModuleId): boolean {
	return !settings.modules[id] || activeModules(settings).length > 1;
}

export function setModuleActive(settings: Settings, id: ModuleId, active: boolean): Settings {
	if (settings.modules[id] === active) return settings;
	if (!active && !canSwitchOff(settings, id)) return settings;
	return { ...settings, modules: { ...settings.modules, [id]: active } };
}

export function setKeepScreenOn(settings: Settings, keepScreenOn: boolean): Settings {
	return { ...settings, keepScreenOn };
}

/** The module to show on the mobile tab bar: the current one, or the first one on. */
export function visibleModule(settings: Settings, current: ModuleId): ModuleId {
	return settings.modules[current] ? current : activeModules(settings)[0];
}
