import { session, writeTorch } from '$lib/stores/session.svelte';
import type { TorchStatus } from './torch';
import {
	adjust,
	formatRemaining,
	getRemainingMs,
	getStatus,
	pause,
	reset,
	start,
	tick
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
	const id = setInterval(() => {
		const now = Date.now();
		writeTorch(tick(session.torch, now));
		clock = now;
	}, TICK_MS);
	return () => clearInterval(id);
}

export function startTorch(): void {
	const now = Date.now();
	writeTorch(start(session.torch, now));
	clock = now;
}

export function pauseTorch(): void {
	const now = Date.now();
	writeTorch(pause(session.torch, now));
	clock = now;
}

export function resetTorch(): void {
	writeTorch(reset(session.torch));
	clock = Date.now();
}

export function adjustTorch(deltaMs: number): void {
	const now = Date.now();
	writeTorch(adjust(session.torch, deltaMs, now));
	clock = now;
}
