import { parseDice, rollDice, type RandomSource } from '$lib/dice';

export type ParsedDuration =
	| { kind: 'rounds'; rounds: number; notation?: string }
	| { kind: 'text'; text: string }
	| { kind: 'focus'; caster: string };

/** Reads the duration field. Never refuses: what is not understood stays as typed. */
export function parseDuration(input: string, random: RandomSource): ParsedDuration {
	const text = input.trim();
	if (text === '') return { kind: 'rounds', rounds: 1 };
	if (/^\d+$/.test(text)) return { kind: 'rounds', rounds: Number(text) };
	const dice = parseDice(text);
	if (dice) return { kind: 'rounds', rounds: rollDice(dice, random), notation: text };
	if (/^\p{L}/u.test(text)) return { kind: 'focus', caster: text };
	return { kind: 'text', text };
}

function normalizeName(name: string): string {
	return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function oneSwapOrChangeApart(a: string, b: string): boolean {
	const differing = [...a].flatMap((char, i) => (char === b[i] ? [] : [i]));
	if (differing.length === 1) return true;
	if (differing.length !== 2) return false;
	const [first, second] = differing;
	return second === first + 1 && a[first] === b[second] && a[second] === b[first];
}

function oneCharacterMissing(shorter: string, longer: string): boolean {
	if (longer.length - shorter.length !== 1) return false;
	let i = 0;
	while (i < shorter.length && shorter[i] === longer[i]) i++;
	return shorter.slice(i) === longer.slice(i + 1);
}

/** Exact once normalized, or one typo apart unless a name is too short to tell. */
export function isSameCharacter(a: string, b: string): boolean {
	const first = normalizeName(a);
	const second = normalizeName(b);
	if (first === second) return true;
	if (first.length <= 3 || second.length <= 3) return false;
	if (first.length === second.length) return oneSwapOrChangeApart(first, second);
	return first.length < second.length
		? oneCharacterMissing(first, second)
		: oneCharacterMissing(second, first);
}
