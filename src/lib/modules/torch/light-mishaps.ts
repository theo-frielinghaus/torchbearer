import { rollDie, type RandomSource } from '$lib/dice';
import type { TorchState } from '$lib/types';
import { getStatus } from './torch';

export interface LightMishap {
	roll: number; // d6
	name: string;
	gmText: string; // shown to the GM
	logText: string; // written to the notes, followed by the torch bearer if there is one
}

// Light Mishaps, Shadowdark core rulebook p. 110.
export const LIGHT_MISHAPS: readonly LightMishap[] = [
	{
		roll: 1,
		name: 'Dud',
		gmText:
			'The light source suddenly goes out without a warning (magical ones too) and is expired. Replace or recast.',
		logText: 'Light mishap: The light source turns out to be a dud.'
	},
	{
		roll: 2,
		name: 'Burning Flare',
		gmText:
			'A sudden flare burns the hand of the bearer, even if light source is magical. 1 Damage. DC 18 DEX or drop light source.',
		logText: 'Light mishap: A sudden flare burns the hand of the bearer.'
	},
	{
		roll: 3,
		name: 'Gust of Wind',
		gmText:
			'A rogue wind or pocket of thin air threaten to blow out the flame. DC 15 DEX or flames go out.',
		logText: 'Light mishap: A gust of wind threatens to blow out the flame.'
	},
	{
		roll: 4,
		name: 'Drop of Water',
		gmText:
			'A sudden rain or water dropping from the ceiling threaten to douse the flame. DC 15 DEX or flames go out.',
		logText: 'Light mishap: A drop of water threatens to douse the flame.'
	},
	{
		roll: 5,
		name: 'Smothering Debris',
		gmText:
			'Falling rocks, mud, leaves or ash threaten to smother the flame. DC 12 DEX or flames go out.',
		logText: 'Light mishap: Debris threatens to smother the flame.'
	},
	{
		roll: 6,
		name: 'Igniting Spark',
		gmText:
			'If light source is open flame: Sparks fly over and ignite surrounding objects. 1d4 flammable objects around bearer ignite. DC 12 DEX to extinguish one object.',
		logText: 'Light mishap: Sparks from the open flame ignite surrounding objects.'
	}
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
		lastMishap: { id, roll, logText: mishap.logText, bearer: torch.bearer }
	};
}
