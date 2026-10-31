import { describe, expect, it } from 'vitest';
import type { ModuleId } from './types';
import {
	DEFAULT_SETTINGS,
	MODULE_ORDER,
	activeModules,
	canSwitchOff,
	parseSettings,
	serializeSettings,
	setModuleActive,
	visibleModule,
	type Settings
} from './settings';

const settings = (torch: boolean, rounds: boolean, encounters: boolean): Settings => ({
	modules: { torch, rounds, encounters },
	keepScreenOn: true
});

const allOn = settings(true, true, true);
const torchOnly = settings(true, false, false);

describe('DEFAULT_SETTINGS', () => {
	it('has every module on', () => {
		expect(DEFAULT_SETTINGS).toEqual(allOn);
	});
});

// localStorage holds the settings as one JSON string. Data loss is accepted, so
// anything unreadable falls back to the defaults instead of breaking the app.
describe('serializeSettings / parseSettings', () => {
	it.each([allOn, torchOnly, settings(false, true, true), settings(true, false, true)])(
		'round-trips %j',
		(stored) => {
			expect(parseSettings(serializeSettings(stored))).toEqual(stored);
		}
	);

	it('returns the defaults when nothing is stored', () => {
		expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
	});

	it.each(['', 'not json', '{', '42', 'null', '[]', '{}', '{"modules":null}', '{"modules":[]}'])(
		'returns the defaults for %j',
		(raw) => {
			expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
		}
	);

	it('turns a missing module on', () => {
		const raw = JSON.stringify({ modules: { torch: false, rounds: true } });
		expect(parseSettings(raw)).toEqual(settings(false, true, true));
	});

	it.each([1, 0, 'false', null])('turns a module stored as %j on', (value) => {
		const raw = JSON.stringify({ modules: { torch: value, rounds: false, encounters: true } });
		expect(parseSettings(raw)).toEqual(settings(true, false, true));
	});

	it('ignores unknown modules', () => {
		const raw = JSON.stringify({
			modules: { torch: true, rounds: false, encounters: false, x: true }
		});
		expect(parseSettings(raw)).toEqual(torchOnly);
	});

	it('writes format version 1', () => {
		expect(JSON.parse(serializeSettings(torchOnly))).toEqual({ version: 1, ...torchOnly });
	});

	// Settings stored before 1.0 have no format version.
	it('reads settings without a format version as format version 1', () => {
		expect(parseSettings(JSON.stringify(torchOnly))).toEqual(torchOnly);
	});

	it.each([0, 2, '1', null])('returns the defaults for format version %j', (version) => {
		const raw = JSON.stringify({ version, ...torchOnly });
		expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
	});

	// At least one module stays on, also when the stored data says otherwise.
	it('turns every module on when none is stored as on', () => {
		expect(parseSettings(serializeSettings(settings(false, false, false)))).toEqual(allOn);
	});

	it('round-trips keepScreenOn switched off', () => {
		const stored = { ...torchOnly, keepScreenOn: false };
		expect(parseSettings(serializeSettings(stored))).toEqual(stored);
	});

	// Settings stored before this field existed still keep their module choices.
	it('turns a missing keepScreenOn on and keeps the modules', () => {
		const raw = JSON.stringify({ version: 1, modules: torchOnly.modules });
		expect(parseSettings(raw)).toEqual(torchOnly);
	});

	it.each([1, 0, 'false', null])('turns keepScreenOn stored as %j on', (value) => {
		const raw = JSON.stringify({ version: 1, modules: torchOnly.modules, keepScreenOn: value });
		expect(parseSettings(raw)).toEqual(torchOnly);
	});
});

describe('setModuleActive', () => {
	it('switches a module off', () => {
		expect(setModuleActive(allOn, 'rounds', false)).toEqual(settings(true, false, true));
	});

	it('switches a module on', () => {
		expect(setModuleActive(torchOnly, 'encounters', true)).toEqual(settings(true, false, true));
	});

	it('does not mutate the old settings', () => {
		const before = structuredClone(allOn);
		setModuleActive(allOn, 'torch', false);
		expect(allOn).toEqual(before);
	});

	it.each(MODULE_ORDER)('refuses to switch off %s when it is the last module on', (id) => {
		const only = settings(id === 'torch', id === 'rounds', id === 'encounters');
		expect(setModuleActive(only, id, false)).toEqual(only);
	});

	it('leaves a module that is already in that state unchanged', () => {
		expect(setModuleActive(allOn, 'torch', true)).toEqual(allOn);
		expect(setModuleActive(torchOnly, 'rounds', false)).toEqual(torchOnly);
	});
});

// The settings modal disables the toggle of the last module on.
describe('canSwitchOff', () => {
	it.each(MODULE_ORDER)('allows switching off %s while another module is on', (id) => {
		expect(canSwitchOff(allOn, id)).toBe(true);
	});

	it('refuses the last module on', () => {
		expect(canSwitchOff(torchOnly, 'torch')).toBe(false);
	});

	it('allows a module that is already off', () => {
		expect(canSwitchOff(torchOnly, 'rounds')).toBe(true);
	});
});

describe('activeModules', () => {
	it('lists the modules that are on in the fixed order', () => {
		expect(MODULE_ORDER).toEqual(['torch', 'rounds', 'encounters']);
		expect(activeModules(allOn)).toEqual(['torch', 'rounds', 'encounters']);
		expect(activeModules(settings(false, true, true))).toEqual(['rounds', 'encounters']);
		expect(activeModules(settings(true, false, true))).toEqual(['torch', 'encounters']);
	});
});

// The mobile tab bar shows one module at a time. When that module is switched
// off, the first module still on takes its place.
describe('visibleModule', () => {
	it.each(MODULE_ORDER)('keeps %s while it is on', (id: ModuleId) => {
		expect(visibleModule(allOn, id)).toBe(id);
	});

	it('falls back to the first module on', () => {
		expect(visibleModule(settings(false, true, true), 'torch')).toBe('rounds');
		expect(visibleModule(settings(true, false, true), 'rounds')).toBe('torch');
		expect(visibleModule(settings(false, false, true), 'rounds')).toBe('encounters');
	});
});
