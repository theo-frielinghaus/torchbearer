import { session, writeTorch } from '$lib/stores/session.svelte';
import { findLightMishap, rollLightMishap, type LightMishap } from './light-mishaps';
import type { TorchStatus } from './torch';
import {
	adjust,
	formatRemaining,
	getRemainingMs,
	getStatus,
	pause,
	putOut,
	reset,
	setBearer,
	start,
	tick
} from './torch';

const TICK_MS = 250;

let clock = $state(Date.now());

// A counter instead of crypto.randomUUID(), which is missing on plain http.
let nextMishapId = 0;

export const torchView = {
	get mishap(): LightMishap | undefined {
		const rolled = session.torch.lastMishap;
		return rolled ? findLightMishap(rolled.roll) : undefined;
	},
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

export function rollMishap(): void {
	const now = Date.now();
	writeTorch(rollLightMishap(session.torch, `mishap-${nextMishapId++}`, Math.random, now));
	clock = now;
}

export function putOutTorch(): void {
	const now = Date.now();
	writeTorch(putOut(session.torch, now));
	clock = now;
}

export function changeBearer(name: string): void {
	writeTorch(setBearer(session.torch, name));
}
