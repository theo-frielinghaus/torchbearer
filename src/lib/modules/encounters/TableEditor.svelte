<script lang="ts">
	import { diceRange, parseDice } from '$lib/dice';
	import type { EncounterTable } from '$lib/types';
	import { formatRange, parseRange, withPlayState } from './editor';
	import {
		createId,
		encounterView,
		removeTable,
		resetCountersOf,
		resetUsedOf,
		saveEditedTable
	} from './encounters.svelte';
	import type { TableIssue } from './validation';

	// The range is edited as text ("7", "6-8") and only parsed on save.
	interface DraftEntry {
		id: string;
		range: string;
		text: string;
		count: string;
		oneShot: boolean;
		used: boolean;
		timesConfirmed: number;
	}

	interface Draft {
		id: string;
		name: string;
		dice: string;
		entries: DraftEntry[];
	}

	const button =
		'min-h-14 rounded-xl border-2 border-stone-900 px-4 text-lg font-semibold active:bg-stone-200 disabled:border-stone-300 disabled:text-stone-400';
	const input = 'min-h-12 min-w-0 rounded-xl border-2 border-stone-300 px-3 text-lg';
	// One tap for the usual table dice; anything else can be typed.
	const commonDice = ['d6', 'd8', 'd10', 'd12', 'd20', 'd100', '2d6', '3d6'];
	const installed = window.matchMedia('(display-mode: standalone)').matches;

	function toDraft(table: EncounterTable): Draft {
		return {
			id: table.id,
			name: table.name,
			dice: table.dice,
			entries: table.entries.map((entry) => ({
				id: entry.id,
				range: formatRange(entry),
				text: entry.text,
				count: entry.count,
				oneShot: entry.oneShot,
				used: entry.used,
				timesConfirmed: entry.timesConfirmed
			}))
		};
	}

	function toTable(draft: Draft): EncounterTable {
		return {
			id: draft.id,
			name: draft.name,
			dice: draft.dice,
			entries: draft.entries.map(({ range, ...entry }) => ({
				...entry,
				// Unreadable input fails validation as an invalid range.
				...(parseRange(range) ?? { min: NaN, max: NaN })
			}))
		};
	}

	function stored(id: string): EncounterTable | undefined {
		return encounterView.tables.find((table) => table.id === id);
	}

	// Custom dice keep their own text: deriving it from the draft would empty
	// the field while typing "d60", as soon as "d6" matches a button.
	const customOf = (dice: string): string => (commonDice.includes(dice.trim()) ? '' : dice);

	let draft = $state<Draft>(toDraft($state.snapshot(encounterView.table)));
	let customDice = $state(customOf($state.snapshot(encounterView.table).dice));
	let issues = $state<TableIssue[]>([]);
	let saved = $state(false);
	// Destructive actions need a second tap within a few seconds.
	let armed = $state<string | null>(null);

	const isNew = $derived(stored(draft.id) === undefined);
	const dirty = $derived.by(() => {
		const table = stored(draft.id);
		return !table || JSON.stringify(toDraft(table)) !== JSON.stringify(draft);
	});
	const range = $derived.by(() => {
		const dice = parseDice(draft.dice);
		return dice ? formatRange(diceRange(dice)) : draft.dice;
	});
	const problemIds = $derived(
		new Set(issues.flatMap((issue) => ('entryId' in issue ? [issue.entryId] : [])))
	);

	function open(table: EncounterTable): void {
		draft = toDraft($state.snapshot(table));
		customDice = customOf(table.dice);
		issues = [];
		saved = false;
		armed = null;
	}

	function select(id: string): void {
		const table = stored(id);
		if (table) open(table);
	}

	function newTable(): void {
		// The frontend uses 2d6 for now; the data and the logic do not assume it.
		open({ id: createId('table'), name: 'New table', dice: '2d6', entries: [] });
	}

	function addEntry(): void {
		draft.entries.push({
			id: createId('entry'),
			range: '',
			text: '',
			count: '1',
			oneShot: false,
			used: false,
			timesConfirmed: 0
		});
		saved = false;
	}

	function removeEntry(id: string): void {
		draft.entries = draft.entries.filter((entry) => entry.id !== id);
		saved = false;
	}

	function save(): void {
		issues = saveEditedTable(toTable($state.snapshot(draft)));
		const table = stored(draft.id);
		if (issues.length === 0 && table) {
			open(table);
			saved = true;
		}
	}

	function discard(): void {
		const table = stored(draft.id);
		if (table) open(table);
		else select(encounterView.tables[0].id);
	}

	function confirmTap(key: string, action: () => void): void {
		if (armed !== key) {
			armed = key;
			setTimeout(() => {
				if (armed === key) armed = null;
			}, 3000);
			return;
		}
		armed = null;
		action();
	}

	/** Takes over the reset fields without touching unsaved edits. */
	function refreshPlayState(): void {
		const table = stored(draft.id);
		if (table) draft.entries = withPlayState($state.snapshot(draft.entries), table);
	}

	function label(entryId: string): string {
		const entry = draft.entries.find((e) => e.id === entryId);
		if (!entry) return 'An entry';
		return entry.text.trim() ? `"${entry.text.trim()}"` : `The entry on ${entry.range || '?'}`;
	}

	function describe(issue: TableIssue): string {
		switch (issue.kind) {
			case 'emptyName':
				return 'The table needs a name.';
			case 'invalidDice':
				return `The dice "${draft.dice}" cannot be read.`;
			case 'invalidRange':
				return `${label(issue.entryId)}: the range is not valid. Use e.g. 7 or 6-8.`;
			case 'outOfRange':
				return `${label(issue.entryId)}: the range reaches outside ${range}.`;
			case 'emptyText':
				return `${label(issue.entryId)} has no text.`;
			case 'invalidCount':
				return `${label(issue.entryId)}: the group size is not valid. Use a number or dice like 2d4.`;
			case 'gap':
				return `No entry covers ${formatRange(issue)}.`;
			case 'overlap':
				return `Several entries cover ${formatRange(issue)}.`;
		}
	}
</script>

<div class="flex flex-col gap-6">
	<div class="flex flex-col gap-2">
		<h3 class="text-lg font-bold">Encounter tables</h3>
		{#if !installed}
			<p class="rounded-xl bg-amber-100 p-3 text-amber-950">
				On iPhone, iPad and Mac, Safari can delete your tables if you don't open TorchBearer for 7
				days of using Safari. Add it to your Home Screen to keep them, then build your tables there.
				Tables made in Safari may not carry over.
			</p>
		{/if}
		<div class="flex gap-2">
			<select
				class="{input} flex-1"
				aria-label="Table to edit"
				value={draft.id}
				onchange={(event) => select(event.currentTarget.value)}
			>
				{#each encounterView.tables as table (table.id)}
					<option value={table.id}>{table.name}</option>
				{/each}
				{#if isNew}<option value={draft.id}>{draft.name} (not saved)</option>{/if}
			</select>
			<button type="button" class={button} onclick={newTable}>New table</button>
		</div>
		{#if dirty}<p class="text-stone-600">Unsaved changes.</p>{/if}
	</div>

	<label class="flex flex-col gap-1">
		<span class="font-semibold">Name</span>
		<input class={input} bind:value={draft.name} />
	</label>

	<div class="flex flex-col gap-2">
		<span class="font-semibold" id="dice-label">Dice</span>
		<div class="flex flex-wrap gap-2" role="group" aria-labelledby="dice-label">
			{#each commonDice as dice (dice)}
				{@const selected = customDice === '' && draft.dice.trim() === dice}
				<button
					type="button"
					class="min-h-12 min-w-14 rounded-lg text-lg active:bg-stone-200 {selected
						? 'border-4 border-stone-900 bg-stone-200 font-bold'
						: 'border-2 border-stone-900 font-semibold'}"
					aria-pressed={selected}
					onclick={() => {
						draft.dice = dice;
						customDice = '';
					}}
				>
					{dice}
				</button>
			{/each}
			<input
				class="min-h-12 w-24 rounded-lg px-2 text-lg {customDice !== ''
					? 'border-4 border-stone-900 bg-stone-200 font-bold'
					: 'border-2 border-stone-300'}"
				aria-label="Other dice"
				placeholder="other"
				autocapitalize="off"
				autocomplete="off"
				spellcheck="false"
				value={customDice}
				oninput={(event) => {
					customDice = event.currentTarget.value;
					draft.dice = customDice;
				}}
			/>
		</div>
	</div>

	<div class="flex flex-col gap-3">
		<h4 class="font-semibold">Entries ({draft.dice}: {range})</h4>
		{#each draft.entries as entry (entry.id)}
			<div
				class="flex flex-col gap-2 rounded-xl border-2 p-2 {problemIds.has(entry.id)
					? 'border-red-800'
					: 'border-stone-300'}"
			>
				<div class="flex gap-2">
					<input
						class="{input} w-20"
						aria-label="Range"
						placeholder="6-8"
						bind:value={entry.range}
					/>
					<input
						class="{input} flex-1 {entry.used ? 'line-through' : ''}"
						aria-label="Encounter"
						placeholder="Goblins"
						bind:value={entry.text}
					/>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<input
						class="{input} w-24"
						aria-label="Group size"
						placeholder="2d4"
						bind:value={entry.count}
					/>
					<label class="flex min-h-12 items-center gap-2 px-1 text-lg">
						<input type="checkbox" class="size-6" bind:checked={entry.oneShot} />
						Unique
					</label>
					<span class="flex-1 text-stone-600">
						{#if entry.used}used{/if}
						{#if entry.timesConfirmed > 0}· met {entry.timesConfirmed}×{/if}
					</span>
					<button
						type="button"
						class="min-h-12 min-w-12 rounded-lg border-2 border-stone-900 text-lg font-semibold active:bg-stone-200"
						aria-label="Remove entry"
						onclick={() => removeEntry(entry.id)}
					>
						✕
					</button>
				</div>
			</div>
		{/each}
		<button type="button" class={button} onclick={addEntry}>Add entry</button>
	</div>

	{#if issues.length > 0}
		<div class="rounded-xl bg-red-100 p-3 text-red-900" role="alert">
			<p class="font-semibold">Not saved:</p>
			<ul class="list-disc pl-6">
				{#each issues as issue, index (index)}
					<li>{describe(issue)}</li>
				{/each}
			</ul>
		</div>
	{/if}

	<div class="grid grid-cols-2 gap-2">
		<button type="button" class="{button} border-4" disabled={!dirty} onclick={save}>
			{saved && !dirty ? 'Saved' : 'Save'}
		</button>
		<button type="button" class={button} disabled={!dirty} onclick={discard}>
			Discard changes
		</button>
	</div>

	{#if !isNew}
		<div class="flex flex-col gap-2">
			<h4 class="font-semibold">Played so far</h4>
			<div class="grid grid-cols-2 gap-2">
				<button
					type="button"
					class={button}
					onclick={() =>
						confirmTap('used', () => {
							resetUsedOf(draft.id);
							refreshPlayState();
						})}
				>
					{armed === 'used' ? 'Tap again' : 'Reset used'}
				</button>
				<button
					type="button"
					class={button}
					onclick={() =>
						confirmTap('counters', () => {
							resetCountersOf(draft.id);
							refreshPlayState();
						})}
				>
					{armed === 'counters' ? 'Tap again' : 'Reset counters'}
				</button>
			</div>
			<button
				type="button"
				class="{button} border-red-800 text-red-800"
				onclick={() =>
					confirmTap('delete', () => {
						removeTable(draft.id);
						select(encounterView.tables[0].id);
					})}
			>
				{armed === 'delete' ? 'Tap again to delete' : 'Delete table'}
			</button>
		</div>
	{/if}
</div>
