import { session } from '$lib/stores/session.svelte';
import type { TorchStatus } from './torch';
import {
	adjust,
	expiredBetween,
	formatRemaining,
	getRemainingMs,
	getStatus,
	pause,
	reset,
	start
} from './torch';

const TICK_MS = 250;

let clock = $state(Date.now());

export const torchView = {
	get status(): TorchStatus {
		return getStatus(session.torch, clock);
	},
	get remaining(): string {
		return formatRemaining(getRemainingMs(session.torch, clock));
	}
};

/** Starts the tick loop and returns the cleanup function. */
export function startTicking(): () => void {
	// Only the tick moves lastTick. If actions moved it, starting a torch paused
	// at 0 would set endsAt = lastTick, and expiredBetween would miss it.
	let lastTick = Date.now();
	const id = setInterval(() => {
		const now = Date.now();
		if (expiredBetween(session.torch, lastTick, now)) session.dangerLevel = 'deadly';
		lastTick = now;
		clock = now;
	}, TICK_MS);
	return () => clearInterval(id);
}

export function startTorch(): void {
	const now = Date.now();
	session.torch = start(session.torch, now);
	clock = now;
}

export function pauseTorch(): void {
	const now = Date.now();
	session.torch = pause(session.torch, now);
	clock = now;
}

export function resetTorch(): void {
	session.torch = reset(session.torch);
	clock = Date.now();
}

export function adjustTorch(deltaMs: number): void {
	const now = Date.now();
	session.torch = adjust(session.torch, deltaMs, now);
	clock = now;
}
