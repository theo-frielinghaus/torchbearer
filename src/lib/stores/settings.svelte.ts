import { parseSettings, serializeSettings, setModuleActive } from '$lib/settings';
import type { ModuleId } from '$lib/types';

const STORAGE_KEY = 'torchbearer.settings';

function load() {
	try {
		return parseSettings(localStorage.getItem(STORAGE_KEY));
	} catch {
		// Storage can be blocked (private mode, site settings). Defaults still work.
		return parseSettings(null);
	}
}

export const settings = $state(load());

export function switchModule(id: ModuleId, active: boolean): void {
	const current = $state.snapshot(settings);
	const next = setModuleActive(current, id, active);
	if (next === current) return;
	Object.assign(settings, next);
	try {
		localStorage.setItem(STORAGE_KEY, serializeSettings(next));
	} catch {
		// Not saved; the choice still holds for this session.
	}
}
