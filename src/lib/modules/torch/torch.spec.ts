import { describe, expect, it } from 'vitest';
import { createInitialSessionState } from '$lib/stores/initial-session';
import type { RolledLightMishap, TorchState } from '$lib/types';
import {
	TORCH_DURATION_MS,
	adjust,
	formatRemaining,
	getRemainingMs,
	getStatus,
	pause,
	putOut,
	reset,
	setHolder,
	setMode,
	start,
	tick
} from './torch';

const MIN = 60_000;
// Stands in for a Date.now() timestamp (epoch ms). Its value is arbitrary; tests
// only rely on offsets from it, and most of them pass it as `now`.
const T0 = 1_000_000;

const idle = (mode: TorchState['mode'] = 'standard'): TorchState => ({
	mode,
	endsAt: null,
	pausedRemainingMs: null,
	burnedOut: false,
	holder: '',
	lastMishap: null
});
const running = (endsAt: number, mode: TorchState['mode'] = 'standard'): TorchState => ({
	mode,
	endsAt,
	pausedRemainingMs: null,
	burnedOut: false,
	holder: '',
	lastMishap: null
});
const paused = (remaining: number, mode: TorchState['mode'] = 'standard'): TorchState => ({
	mode,
	endsAt: null,
	pausedRemainingMs: remaining,
	burnedOut: false,
	holder: '',
	lastMishap: null
});
// Expired is a running torch whose endsAt has passed, with `burnedOut` set as the
// tick leaves it. This one ran out a minute before T0, so pass T0 as `now`.
const expired = (mode: TorchState['mode'] = 'standard'): TorchState => ({
	...running(T0 - MIN, mode),
	burnedOut: true
});

describe('durations', () => {
	it('standard is 60 minutes, blitz is 30 minutes', () => {
		expect(TORCH_DURATION_MS.standard).toBe(60 * MIN);
		expect(TORCH_DURATION_MS.blitz).toBe(30 * MIN);
	});
});

describe('getStatus', () => {
	it('is idle when neither endsAt nor pausedRemainingMs is set', () => {
		expect(getStatus(idle(), T0)).toBe('idle');
	});

	it('is running while endsAt is in the future', () => {
		expect(getStatus(running(T0 + 1), T0)).toBe('running');
	});

	it('is expired exactly at endsAt', () => {
		expect(getStatus(running(T0), T0)).toBe('expired');
	});

	it('is expired after endsAt', () => {
		expect(getStatus(running(T0), T0 + 5 * MIN)).toBe('expired');
	});

	it('is paused when pausedRemainingMs is set', () => {
		expect(getStatus(paused(10 * MIN), T0)).toBe('paused');
	});
});

describe('getRemainingMs', () => {
	it('is the full duration of the mode while idle', () => {
		expect(getRemainingMs(idle('standard'), T0)).toBe(60 * MIN);
		expect(getRemainingMs(idle('blitz'), T0)).toBe(30 * MIN);
	});

	it('is computed from now while running', () => {
		expect(getRemainingMs(running(T0 + 10 * MIN), T0)).toBe(10 * MIN);
		expect(getRemainingMs(running(T0 + 10 * MIN), T0 + 4 * MIN)).toBe(6 * MIN);
	});

	it('never goes below 0 after expiry', () => {
		expect(getRemainingMs(running(T0), T0 + 5 * MIN)).toBe(0);
	});

	it('is frozen while paused, regardless of now', () => {
		expect(getRemainingMs(paused(7 * MIN), T0)).toBe(7 * MIN);
		expect(getRemainingMs(paused(7 * MIN), T0 + 30 * MIN)).toBe(7 * MIN);
	});
});

// Lights an idle torch and resumes a paused one: both burn from where they stand.
describe('start', () => {
	it('from idle: sets endsAt to now plus the full duration of the mode', () => {
		expect(start(idle('standard'), T0)).toEqual(running(T0 + 60 * MIN, 'standard'));
		expect(start(idle('blitz'), T0)).toEqual(running(T0 + 30 * MIN, 'blitz'));
	});

	it('from paused: continues from the paused remaining time, keeping the mode', () => {
		expect(start(paused(6 * MIN), T0)).toEqual(running(T0 + 6 * MIN));
		expect(start(paused(6 * MIN, 'blitz'), T0)).toEqual(running(T0 + 6 * MIN, 'blitz'));
	});

	it('does not count time spent paused', () => {
		const pausedTorch = pause(running(T0 + 10 * MIN), T0 + 4 * MIN);
		const continued = start(pausedTorch, T0 + 50 * MIN);
		expect(getRemainingMs(continued, T0 + 50 * MIN)).toBe(6 * MIN);
	});

	it('expires immediately when started from paused at 0', () => {
		expect(getStatus(start(paused(0), T0), T0)).toBe('expired');
	});

	it('from idle after a burned-out torch: clears burnedOut, ending the darkness', () => {
		expect(start({ ...idle(), burnedOut: true }, T0)).toEqual(running(T0 + 60 * MIN));
	});

	it('does nothing while running', () => {
		const torch = running(T0 + 10 * MIN);
		expect(start(torch, T0)).toEqual(torch);
	});

	it('does nothing when expired (reset first)', () => {
		const torch = expired();
		expect(start(torch, T0)).toEqual(torch);
	});
});

describe('pause', () => {
	it('stores the remaining time and clears endsAt', () => {
		expect(pause(running(T0 + 10 * MIN), T0 + 4 * MIN)).toEqual(paused(6 * MIN));
	});

	it('keeps the mode', () => {
		expect(pause(running(T0 + 10 * MIN, 'blitz'), T0)).toEqual(paused(10 * MIN, 'blitz'));
	});

	it('does nothing when idle', () => {
		expect(pause(idle(), T0)).toEqual(idle());
	});

	it('does nothing when already paused', () => {
		const torch = paused(5 * MIN);
		expect(pause(torch, T0)).toEqual(torch);
	});

	it('does nothing when expired, including exactly at endsAt', () => {
		expect(pause(running(T0), T0)).toEqual(running(T0));
		expect(pause(running(T0), T0 + MIN)).toEqual(running(T0));
	});
});

describe('reset', () => {
	it.each([
		['idle', idle('blitz')],
		['running', running(T0 + 10 * MIN, 'blitz')],
		['paused', paused(10 * MIN, 'blitz')],
		['expired', expired('blitz')]
	])('returns to idle from %s, keeping the mode and burnedOut', (_, torch) => {
		expect(reset(torch)).toEqual({ ...idle('blitz'), burnedOut: torch.burnedOut });
	});

	it('keeps burnedOut, so it stays dark until the new torch is lit', () => {
		expect(reset(expired())).toEqual({ ...idle(), burnedOut: true });
	});
});

describe('setMode', () => {
	it('changes the mode while idle', () => {
		expect(setMode(idle('standard'), 'blitz', T0)).toEqual(idle('blitz'));
	});

	it.each([
		['running', running(T0 + 10 * MIN)],
		['paused', paused(10 * MIN)],
		['expired', expired()]
	])('does nothing while %s', (_, torch) => {
		expect(setMode(torch, 'blitz', T0)).toEqual(torch);
	});
});

// A meta correction by the GM (e.g. forgot to pause), not an in-game effect.
// The UI offers ±1 and ±5 minutes; the function accepts any amount.
describe('adjust', () => {
	describe('while running', () => {
		it('subtracts time', () => {
			const adjusted = adjust(running(T0 + 25 * MIN), -5 * MIN, T0);
			expect(adjusted).toEqual(running(T0 + 20 * MIN));
			expect(getRemainingMs(adjusted, T0)).toBe(20 * MIN);
		});

		it('adds time', () => {
			expect(adjust(running(T0 + 25 * MIN), MIN, T0)).toEqual(running(T0 + 26 * MIN));
		});

		it('caps at the full duration of the mode', () => {
			expect(adjust(running(T0 + 58 * MIN), 5 * MIN, T0)).toEqual(running(T0 + 60 * MIN));
			expect(adjust(running(T0 + 28 * MIN, 'blitz'), 5 * MIN, T0)).toEqual(
				running(T0 + 30 * MIN, 'blitz')
			);
		});

		it('pauses at 0 when subtracting exactly the remaining time', () => {
			expect(adjust(running(T0 + 5 * MIN), -5 * MIN, T0)).toEqual(paused(0));
		});

		it('pauses at 0 when subtracting more than the remaining time, keeping the mode', () => {
			expect(adjust(running(T0 + 3 * MIN, 'blitz'), -5 * MIN, T0)).toEqual(paused(0, 'blitz'));
		});

		it('does not expire the torch when reaching 0', () => {
			const adjusted = adjust(running(T0 + 3 * MIN), -5 * MIN, T0);
			expect(getStatus(adjusted, T0)).toBe('paused');
			expect(tick(adjusted, T0 + MIN).burnedOut).toBe(false);
		});
	});

	describe('while paused', () => {
		it('subtracts and adds time', () => {
			expect(adjust(paused(25 * MIN), -5 * MIN, T0)).toEqual(paused(20 * MIN));
			expect(adjust(paused(25 * MIN), MIN, T0)).toEqual(paused(26 * MIN));
		});

		it('caps at the full duration of the mode', () => {
			expect(adjust(paused(58 * MIN), 5 * MIN, T0)).toEqual(paused(60 * MIN));
			expect(adjust(paused(28 * MIN, 'blitz'), 5 * MIN, T0)).toEqual(paused(30 * MIN, 'blitz'));
		});

		it('stops at 0', () => {
			expect(adjust(paused(3 * MIN), -5 * MIN, T0)).toEqual(paused(0));
		});

		it('can add time back after reaching 0', () => {
			expect(adjust(paused(0), 5 * MIN, T0)).toEqual(paused(5 * MIN));
		});
	});

	it('does nothing when idle', () => {
		expect(adjust(idle(), -5 * MIN, T0)).toEqual(idle());
	});

	it('does nothing when expired (no in-game way to restore a torch)', () => {
		const torch = expired();
		expect(adjust(torch, 5 * MIN, T0)).toEqual(torch);
	});
});

// The tick sets `burnedOut` on expiry, so modules without a clock can read it.
// Only lighting a new torch (start) clears it.
describe('tick', () => {
	it('sets burnedOut exactly at endsAt', () => {
		expect(tick(running(T0), T0)).toEqual({ ...running(T0), burnedOut: true });
	});

	it('sets burnedOut after endsAt, also after a long gap (e.g. phone was locked)', () => {
		expect(tick(running(T0), T0 + 30 * MIN).burnedOut).toBe(true);
	});

	it('keeps burnedOut set on later ticks', () => {
		const torch = expired();
		expect(tick(torch, T0)).toEqual(torch);
		expect(tick(torch, T0 + 10 * MIN)).toEqual(torch);
	});

	it('leaves burnedOut unset while burning, including just before endsAt', () => {
		expect(tick(running(T0), T0 - 1)).toEqual(running(T0));
	});

	it.each([
		['idle', idle()],
		['paused', paused(10 * MIN)],
		['paused at 0', paused(0)]
	])('leaves burnedOut unset while %s', (_, torch) => {
		expect(tick(torch, T0 + 120 * MIN)).toEqual(torch);
	});

	it('never clears burnedOut, e.g. after reset to a new, unlit torch', () => {
		const torch = { ...idle(), burnedOut: true };
		expect(tick(torch, T0)).toEqual(torch);
	});
});

describe('initial torch', () => {
	it('is idle, with no holder and no light mishap', () => {
		expect(createInitialSessionState().torch).toEqual(idle());
	});
});

// The GM's call after a light mishap. Dark but paused, so the torch can burn on
// from where it stood, or be replaced by a new one.
describe('putOut', () => {
	const dark = (remaining: number, mode: TorchState['mode'] = 'standard'): TorchState => ({
		...paused(remaining, mode),
		burnedOut: true
	});

	it('from running: goes dark, keeping the remaining time', () => {
		expect(putOut(running(T0 + 10 * MIN), T0 + 4 * MIN)).toEqual(dark(6 * MIN));
	});

	it('from paused: goes dark, keeping the remaining time', () => {
		expect(putOut(paused(6 * MIN), T0)).toEqual(dark(6 * MIN));
	});

	it('keeps the mode', () => {
		expect(putOut(paused(6 * MIN, 'blitz'), T0)).toEqual(dark(6 * MIN, 'blitz'));
	});

	it('keeps the holder', () => {
		expect(putOut({ ...paused(6 * MIN), holder: 'Mira' }, T0).holder).toBe('Mira');
	});

	it('does nothing when idle', () => {
		expect(putOut(idle(), T0)).toEqual(idle());
	});

	it('does nothing when expired, including exactly at endsAt', () => {
		expect(putOut(running(T0), T0)).toEqual(running(T0));
		expect(putOut(expired(), T0)).toEqual(expired());
	});

	it('does nothing when already dark', () => {
		const torch = dark(6 * MIN);
		expect(putOut(torch, T0)).toEqual(torch);
	});

	it('stays dark on later ticks and does not burn down', () => {
		const torch = dark(6 * MIN);
		expect(tick(torch, T0 + 120 * MIN)).toEqual(torch);
		expect(getRemainingMs(torch, T0 + 120 * MIN)).toBe(6 * MIN);
	});

	it('can be relit, ending the darkness and burning on with the remaining time', () => {
		expect(start(dark(6 * MIN), T0)).toEqual(running(T0 + 6 * MIN));
	});

	it('can be replaced: stays dark after reset, until the new torch is lit at full duration', () => {
		const replaced = reset(dark(6 * MIN));
		expect(replaced).toEqual({ ...idle(), burnedOut: true });
		expect(start(replaced, T0)).toEqual(running(T0 + 60 * MIN));
	});

	it('can still be adjusted, staying dark', () => {
		expect(adjust(dark(6 * MIN), MIN, T0)).toEqual(dark(7 * MIN));
		expect(adjust(dark(6 * MIN), -10 * MIN, T0)).toEqual(dark(0));
	});
});

// Written when the field loses focus, so the session never sees half a name.
describe('setHolder', () => {
	it('sets the holder', () => {
		expect(setHolder(idle(), 'Mira')).toEqual({ ...idle(), holder: 'Mira' });
	});

	it('trims the name', () => {
		expect(setHolder(idle(), '  Mira  ').holder).toBe('Mira');
	});

	it('replaces the previous holder', () => {
		expect(setHolder({ ...idle(), holder: 'Mira' }, 'Tobin').holder).toBe('Tobin');
	});

	it.each([
		['empty', ''],
		['blank', '   ']
	])('clears the holder with %s text', (_, name) => {
		expect(setHolder({ ...idle(), holder: 'Mira' }, name).holder).toBe('');
	});

	it('returns the same object when the name does not change, also after trimming', () => {
		const torch = { ...idle(), holder: 'Mira' };
		expect(setHolder(torch, 'Mira')).toBe(torch);
		expect(setHolder(torch, ' Mira ')).toBe(torch);
	});

	it.each([
		['idle', idle()],
		['running', running(T0 + 10 * MIN)],
		['paused', paused(10 * MIN)],
		['expired', expired()]
	])('works while %s, changing nothing else', (_, torch) => {
		expect(setHolder(torch, 'Mira')).toEqual({ ...torch, holder: 'Mira' });
	});
});

describe('holder', () => {
	it('survives reset, because the same person usually lights the next torch', () => {
		expect(reset({ ...expired(), holder: 'Mira' }).holder).toBe('Mira');
	});

	it('survives lighting, pausing, adjusting and expiring', () => {
		const lit = start({ ...idle(), holder: 'Mira' }, T0);
		expect(lit.holder).toBe('Mira');
		expect(pause(lit, T0).holder).toBe('Mira');
		expect(adjust(lit, MIN, T0).holder).toBe('Mira');
		expect(tick(lit, T0 + 120 * MIN).holder).toBe('Mira');
	});
});

// The result of a light mishap stays until the next roll, a reset or the torch
// going out.
describe('lastMishap', () => {
	const mishap: RolledLightMishap = {
		id: 'm1',
		roll: 4,
		logText: 'Light mishap: Water',
		holder: 'Mira'
	};

	it('is cleared by reset', () => {
		expect(reset({ ...running(T0 + 10 * MIN), lastMishap: mishap }).lastMishap).toBeNull();
	});

	it('is cleared when the torch expires', () => {
		expect(tick({ ...running(T0), lastMishap: mishap }, T0).lastMishap).toBeNull();
	});

	it('is cleared when the torch is put out', () => {
		expect(putOut({ ...running(T0 + 10 * MIN), lastMishap: mishap }, T0).lastMishap).toBeNull();
	});

	it('stays while the torch burns on', () => {
		const torch = { ...running(T0 + 10 * MIN), lastMishap: mishap };
		expect(tick(torch, T0)).toBe(torch);
	});

	it('stays when pausing, resuming and adjusting', () => {
		const torch = { ...running(T0 + 10 * MIN), lastMishap: mishap };
		const pausedTorch = pause(torch, T0);
		expect(pausedTorch.lastMishap).toEqual(mishap);
		expect(start(pausedTorch, T0).lastMishap).toEqual(mishap);
		expect(adjust(torch, MIN, T0).lastMishap).toEqual(mishap);
	});
});

describe('formatRemaining', () => {
	it('formats minutes and seconds as mm:ss', () => {
		expect(formatRemaining(60 * MIN)).toBe('60:00');
		expect(formatRemaining(9 * MIN + 5000)).toBe('09:05');
	});

	it('rounds partial seconds up, so 00:00 only shows at expiry', () => {
		expect(formatRemaining(59 * MIN + 59_001)).toBe('60:00');
		expect(formatRemaining(1)).toBe('00:01');
	});

	it('shows 00:00 at 0', () => {
		expect(formatRemaining(0)).toBe('00:00');
	});
});
