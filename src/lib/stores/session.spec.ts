import { ESLint } from 'eslint';
import { beforeAll, describe, expect, expectTypeOf, it } from 'vitest';
import type { ConfirmedEncounter, Effect, Note, TorchState } from '$lib/types';
import { createInitialSessionState } from './initial-session';

// Every field in the session has exactly one module that may set it. Readers
// get the session read-only (checked by `npm run check`), and each owner gets
// a writer that ESLint lets only its own module import (checked here).

type Writer = 'writeTorch' | 'writeRounds' | 'writeEncounter';

const owner: Record<Writer, string> = {
	writeTorch: 'src/lib/modules/torch',
	writeRounds: 'src/lib/modules/rounds',
	writeEncounter: 'src/lib/modules/encounters'
};

const writers = Object.keys(owner) as Writer[];

// The writers must stay out of reach for everything else too.
const otherPlaces = ['src/routes', 'src/lib/components', 'src/lib'];

let eslint: ESLint;

beforeAll(() => {
	// Relative paths resolve against the working directory, the project root.
	eslint = new ESLint();
});

/** The no-restricted-imports messages for `code` placed in `dir`. */
async function restrictedImports(code: string, dir: string): Promise<string[]> {
	const [result] = await eslint.lintText(code, { filePath: `${dir}/boundary-check.ts` });
	return result.messages
		.filter((message) => message.ruleId === 'no-restricted-imports')
		.map((message) => message.message);
}

const importing = (writer: Writer, from = '$lib/stores/session.svelte') =>
	`import { ${writer} } from '${from}';\n${writer};\n`;

describe('session writers (lint)', { timeout: 30_000 }, () => {
	it.each(writers)('lets the owning module import %s', async (writer) => {
		expect(await restrictedImports(importing(writer), owner[writer])).toEqual([]);
	});

	const foreign = writers.flatMap((writer) =>
		writers.filter((other) => other !== writer).map((other) => [writer, owner[other]] as const)
	);

	it.each(foreign)('refuses %s in %s', async (writer, dir) => {
		expect(await restrictedImports(importing(writer), dir)).toHaveLength(1);
	});

	const outside = writers.flatMap((writer) => otherPlaces.map((dir) => [writer, dir] as const));

	it.each(outside)('refuses %s in %s', async (writer, dir) => {
		expect(await restrictedImports(importing(writer), dir)).toHaveLength(1);
	});

	it('refuses a writer imported by a relative path', async () => {
		const code = importing('writeTorch', '../../stores/session.svelte');
		expect(await restrictedImports(code, owner.writeRounds)).toHaveLength(1);
	});

	it('refuses a namespace import, which would reach every writer', async () => {
		const code = `import * as store from '$lib/stores/session.svelte';\nstore;\n`;
		expect(await restrictedImports(code, owner.writeTorch)).not.toEqual([]);
	});

	it('lets every module and route read the session', async () => {
		const code = `import { session } from '$lib/stores/session.svelte';\nsession;\n`;
		for (const dir of [...Object.values(owner), ...otherPlaces]) {
			expect(await restrictedImports(code, dir)).toEqual([]);
		}
	});
});

type Store = typeof import('./session.svelte');
declare const store: Store;

// Never called: these lines are checked by `npm run check`, not at runtime. A
// write that becomes allowed turns its @ts-expect-error into a type error.
function typeChecks(effect: Effect, note: Note, torch: TorchState, encounter: ConfirmedEncounter) {
	const { session } = store;

	expectTypeOf(session.round).toEqualTypeOf<number>();
	expectTypeOf(session.torch.burnedOut).toEqualTypeOf<boolean>();

	// @ts-expect-error a top-level field is read-only
	session.round = 2;
	// @ts-expect-error a field of a nested object is read-only
	session.torch.endsAt = 1;
	// @ts-expect-error an array cannot grow
	session.notes.push(note);
	// @ts-expect-error an array element is read-only
	session.effects[0].remaining = 1;
	// @ts-expect-error a snapshot in the history is read-only
	session.history[0].round = 1;
	if (session.encounter) {
		// @ts-expect-error the encounter is read-only
		session.encounter.status = 'over';
	}

	store.writeTorch(torch);
	store.writeEncounter(encounter);
	store.writeEncounter(null);

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { torch: _torch, encounter: _encounter, ...rounds } = createInitialSessionState();
	store.writeRounds(rounds);
	store.writeRounds({ ...rounds, effects: [effect] });
	// @ts-expect-error the RoundTracker cannot write the torch
	store.writeRounds({ ...rounds, torch });
	// @ts-expect-error the RoundTracker cannot write the encounter
	store.writeRounds({ ...rounds, encounter });
}

describe('session (types)', () => {
	it('is read-only for readers, with one typed writer per owner', () => {
		expect(typeChecks).toBeTypeOf('function');
	});
});
