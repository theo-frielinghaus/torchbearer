import type { TorchMode, TorchState } from '$lib/types';

export type TorchStatus = 'idle' | 'running' | 'paused' | 'expired';

const MINUTE_MS = 60_000;

export const TORCH_DURATION_MS: Record<TorchMode, number> = {
	standard: 60 * MINUTE_MS,
	blitz: 30 * MINUTE_MS
};

export function getStatus(torch: TorchState, now: number): TorchStatus {
	if (torch.endsAt !== null) return torch.endsAt <= now ? 'expired' : 'running';
	if (torch.pausedRemainingMs !== null) return 'paused';
	return 'idle';
}

export function getRemainingMs(torch: TorchState, now: number): number {
	if (torch.endsAt !== null) return Math.max(0, torch.endsAt - now);
	if (torch.pausedRemainingMs !== null) return torch.pausedRemainingMs;
	return TORCH_DURATION_MS[torch.mode];
}

/** Lights an idle torch (ending any darkness) or resumes a paused one. */
export function start(torch: TorchState, now: number): TorchState {
	const status = getStatus(torch, now);
	if (status !== 'idle' && status !== 'paused') return torch;
	return {
		...torch,
		endsAt: now + getRemainingMs(torch, now),
		pausedRemainingMs: null,
		burnedOut: false
	};
}

export function pause(torch: TorchState, now: number): TorchState {
	if (getStatus(torch, now) !== 'running') return torch;
	return { ...torch, endsAt: null, pausedRemainingMs: getRemainingMs(torch, now) };
}

export function reset(torch: TorchState): TorchState {
	return {
		mode: torch.mode,
		endsAt: null,
		pausedRemainingMs: null,
		burnedOut: torch.burnedOut,
		holder: torch.holder,
		lastMishap: null
	};
}

/**
 * The GM's call after a light mishap. Stays paused with the remaining time, so
 * start relights it and reset replaces it.
 */
export function putOut(torch: TorchState, now: number): TorchState {
	const status = getStatus(torch, now);
	if (torch.burnedOut || (status !== 'running' && status !== 'paused')) return torch;
	return {
		...torch,
		endsAt: null,
		pausedRemainingMs: getRemainingMs(torch, now),
		burnedOut: true,
		lastMishap: null
	};
}

export function setHolder(torch: TorchState, name: string): TorchState {
	const holder = name.trim();
	if (holder === torch.holder) return torch;
	return { ...torch, holder };
}

export function setMode(torch: TorchState, mode: TorchMode, now: number): TorchState {
	if (getStatus(torch, now) !== 'idle') return torch;
	return { ...torch, mode };
}

/**
 * Meta correction by the GM, capped at the full duration of the mode.
 * Reaching 0 pauses instead of expiring, so an accidental tap can be undone.
 */
export function adjust(torch: TorchState, deltaMs: number, now: number): TorchState {
	const status = getStatus(torch, now);
	if (status !== 'running' && status !== 'paused') return torch;

	const remaining = Math.min(getRemainingMs(torch, now) + deltaMs, TORCH_DURATION_MS[torch.mode]);
	if (remaining <= 0) return { ...torch, endsAt: null, pausedRemainingMs: 0 };
	if (status === 'paused') return { ...torch, pausedRemainingMs: remaining };
	return { ...torch, endsAt: now + remaining };
}

/**
 * Sets burnedOut on expiry, so other modules can read it without a clock.
 * Never clears it: that is up to start. Returns the same object when nothing
 * changed.
 */
export function tick(torch: TorchState, now: number): TorchState {
	if (torch.burnedOut || getStatus(torch, now) !== 'expired') return torch;
	return { ...torch, burnedOut: true, lastMishap: null };
}

/** mm:ss, rounding up so 00:00 only shows once the torch has expired. */
export function formatRemaining(ms: number): string {
	const totalSeconds = Math.ceil(ms / 1000);
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
