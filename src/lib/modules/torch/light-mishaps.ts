import { rollDie, type RandomSource } from '$lib/dice';
import type { TorchState } from '$lib/types';
import { getStatus } from './torch';

export interface LightMishap {
	roll: number; // d6
	name: string;
	gmText: string; // shown to the GM
	logText: string; // written to the notes, followed by the torch holder if there is one
}

// Light Mishaps, Shadowdark core rulebook p. 110.
export const LIGHT_MISHAPS: readonly LightMishap[] = [
	{ roll: 1, name: 'Dud', gmText: 'TODO', logText: 'Light mishap: Dud' },
	{ roll: 2, name: 'Fire', gmText: 'TODO', logText: 'Light mishap: Fire' },
	{ roll: 3, name: 'Air', gmText: 'TODO', logText: 'Light mishap: Air' },
	{ roll: 4, name: 'Water', gmText: 'TODO', logText: 'Light mishap: Water' },
	{ roll: 5, name: 'Earth', gmText: 'TODO', logText: 'Light mishap: Earth' },
	{ roll: 6, name: 'Spark', gmText: 'TODO', logText: 'Light mishap: Spark' }
];

export function findLightMishap(roll: number): LightMishap | undefined {
	return LIGHT_MISHAPS.find((mishap) => mishap.roll === roll);
}

/** Only reports: whether the torch goes out is the GM's call, see putOut. */
export function rollLightMishap(
	torch: TorchState,
	id: string,
	random: RandomSource,
	now: number
): TorchState {
	const status = getStatus(torch, now);
	if (torch.burnedOut || (status !== 'running' && status !== 'paused')) return torch;

	const roll = rollDie(6, random);
	const mishap = findLightMishap(roll);
	if (!mishap) return torch;
	return {
		...torch,
		lastMishap: { id, roll, logText: mishap.logText, holder: torch.holder }
	};
}
