<script lang="ts">
	import SwordsIcon from '$lib/components/SwordsIcon.svelte';
	import { effectiveDanger } from '$lib/danger';
	import { session } from '$lib/stores/session.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import type { DangerLevel, Note } from '$lib/types';
	import EffectList from './EffectList.svelte';
	import {
		ENCOUNTER_CHECK_INTERVAL,
		formatNotes,
		isEncounterCheckDue,
		wideEffectLimit
	} from './rounds';
	import {
		acceptFocusConflict,
		advanceRound,
		changeCombatMode,
		changeDangerLevel,
		changeEffect,
		endEffect,
		failFocus,
		keepNewFocus,
		noteEncounterChanges,
		noteBearerChanges,
		noteLightMishaps,
		noteTorchChanges,
		passFocus,
		restoreFocus,
		rollCheck,
		skipCheck,
		startEffect,
		resetRoundTracker,
		undoRound,
		writeNote
	} from './rounds.svelte';

	interface Props {
		/**
		 * Set by the page while another module can roll what the encounter is.
		 * The RoundTracker does not know which module that is.
		 */
		onrollencounter?: () => void;
		/** How many columns the page has room for. */
		lanes: 1 | 2 | 3;
	}

	let { onrollencounter, lanes }: Props = $props();

	// Literal class names, so Tailwind finds them. A lane is as wide as a capped module.
	const laneLayout = {
		1: 'flex flex-col lg:mx-auto lg:w-full lg:max-w-2xl',
		// The second row takes the height of long notes, so the effects stay put.
		2: 'grid grid-cols-[repeat(2,minmax(0,40rem))] grid-rows-[auto_1fr] justify-center gap-x-8',
		3: 'grid grid-cols-[repeat(3,minmax(0,40rem))] justify-center gap-x-8'
	};

	const levels: DangerLevel[] = ['safe', 'unsafe', 'risky', 'deadly'];
	const button =
		'min-h-14 rounded-xl border-2 border-stone-900 px-4 text-lg font-semibold active:bg-stone-200 disabled:border-stone-300 disabled:text-stone-400';
	// Toggles look like normal buttons; the active one gets a thick border and a light fill.
	const toggle = (active: boolean): string =>
		`min-h-14 rounded-xl text-lg border-stone-900 active:bg-stone-200 ${
			active ? 'border-4 bg-stone-200 font-bold' : 'border-2 font-semibold'
		}`;

	$effect(noteTorchChanges);
	$effect(noteLightMishaps);
	$effect(noteBearerChanges);
	$effect(noteEncounterChanges);

	// The RoundTracker is on, so there always is a level.
	const level = $derived(effectiveDanger(session, settings.modules) ?? session.baseDangerLevel);
	// The torch overrides the base level, which comes back once it is relit.
	const overridden = $derived(level !== session.baseDangerLevel);
	const due = $derived(isEncounterCheckDue(session.roundsSinceCheck, level));

	const checkStatus = $derived.by(() => {
		if (due) return 'Encounter check due';
		const interval = ENCOUNTER_CHECK_INTERVAL[level];
		if (interval === null) return 'No checks while safe';
		if (session.combatMode) return 'Check count paused during combat';
		const left = interval - session.roundsSinceCheck;
		return left === 1 ? 'Next check in 1 round' : `Next check in ${left} rounds`;
	});

	// Newest round first: during play the latest notes matter most.
	const noteGroups = $derived.by(() => {
		const groups: { round: number; notes: Note[] }[] = [];
		for (const note of session.notes) {
			const last = groups.at(-1);
			if (last?.round === note.round) last.notes.push(note);
			else groups.push({ round: note.round, notes: [note] });
		}
		return groups.reverse();
	});

	// Undo cannot bring a reset back, so it takes a second tap.
	let resetArmed = $state(false);

	function tapReset(): void {
		if (!resetArmed) {
			resetArmed = true;
			setTimeout(() => (resetArmed = false), 3000);
			return;
		}
		resetArmed = false;
		resetRoundTracker();
	}

	let noteText = $state('');
	let copyResult = $state<'copied' | 'failed' | null>(null);

	function submitNote(event: SubmitEvent): void {
		event.preventDefault();
		writeNote(noteText);
		noteText = '';
	}

	async function copyNotes(): Promise<void> {
		try {
			await navigator.clipboard.writeText(formatNotes(session.notes));
			copyResult = 'copied';
		} catch {
			// The clipboard needs https or localhost. The download still works.
			copyResult = 'failed';
		}
		setTimeout(() => (copyResult = null), 2000);
	}

	function downloadNotes(): void {
		const blob = new Blob([formatNotes(session.notes)], { type: 'text/plain' });
		const link = document.createElement('a');
		link.href = URL.createObjectURL(blob);
		link.download = 'torchbearer-notes.txt';
		link.click();
		// Revoking right away cancels the download in some mobile browsers.
		setTimeout(() => URL.revokeObjectURL(link.href), 1000);
	}
</script>

<section class="flex-1 gap-6 p-4 {laneLayout[lanes]}">
	<div class="flex flex-col gap-6">
		<h2 class="text-xl font-bold">Round Tracker</h2>

		<div class="flex gap-2">
			<button
				type="button"
				class="min-h-20 flex-1 rounded-xl bg-stone-900 text-2xl font-bold text-white active:bg-stone-700"
				onclick={advanceRound}
			>
				Next round
			</button>
			<button
				type="button"
				class={button}
				disabled={session.history.length === 0}
				onclick={undoRound}
			>
				Undo
			</button>
		</div>

		<div class="flex flex-col gap-2">
			<h3 class="text-lg font-bold">Danger level</h3>
			<div class="grid grid-cols-4 gap-2" role="group" aria-label="Danger level">
				{#each levels as option (option)}
					{@const isBase = overridden && option === session.baseDangerLevel}
					<!-- Tapping always sets the base level, so aria-pressed follows the base. -->
					<button
						type="button"
						class="{toggle(option === level)} capitalize {isBase ? 'border-dashed' : ''}"
						aria-pressed={option === session.baseDangerLevel}
						onclick={() => changeDangerLevel(option)}
					>
						{option}
						{#if isBase}<span class="block text-xs font-normal normal-case">base</span>{/if}
					</button>
				{/each}
			</div>
			{#if overridden}
				<p class="font-semibold">
					Deadly while the torch is out. Back to {session.baseDangerLevel} when relit.
				</p>
			{/if}
		</div>

		<button
			type="button"
			class="{toggle(session.combatMode)} flex items-center justify-center gap-2"
			aria-pressed={session.combatMode}
			onclick={() => changeCombatMode(!session.combatMode)}
		>
			<SwordsIcon class="size-5" />
			Combat mode: {session.combatMode ? 'on' : 'off'}
		</button>

		<div class="flex flex-col gap-2">
			<h3 class="text-lg font-bold">Encounter check</h3>
			<p class={due ? 'font-bold text-red-800' : 'text-stone-600'}>{checkStatus}</p>
			<div class="flex gap-2">
				<button type="button" class="{button} flex-1" onclick={rollCheck}
					>Roll encounter check</button
				>
				{#if due}
					<button type="button" class={button} onclick={skipCheck}>Skip</button>
				{/if}
			</div>
			<!-- Only the current round: older results would read as if they still applied. -->
			{#if session.lastEncounterCheck?.round === session.round}
				{@const check = session.lastEncounterCheck}
				<p class="text-lg">
					This round: rolled {check.roll},
					{#if check.encounter}
						<strong class="text-red-800">encounter!</strong>
					{:else}
						no encounter
					{/if}
				</p>
				{#if check.encounter && onrollencounter}
					<button type="button" class="{button} self-end" onclick={onrollencounter}>
						Roll encounter
					</button>
				{/if}
			{/if}
		</div>
	</div>

	<EffectList
		effects={session.effects}
		round={session.round}
		limit={lanes === 3 ? wideEffectLimit(session.effects) : undefined}
		onadd={startEffect}
		onedit={changeEffect}
		onremove={endEffect}
		onpass={passFocus}
		onfail={failFocus}
		onrestore={restoreFocus}
		onkeepnew={keepNewFocus}
		onaccept={acceptFocusConflict}
	/>

	<div class="flex flex-col gap-6 {lanes === 2 ? 'col-start-2 row-span-2 row-start-1' : ''}">
		<div class="flex flex-col gap-3">
			<h3 class="text-lg font-bold">Notes</h3>

			<form class="flex gap-2" onsubmit={submitNote}>
				<input
					class="min-h-14 min-w-0 flex-1 rounded-xl border-2 border-stone-300 px-3 text-lg"
					placeholder="Note for round {session.round}"
					aria-label="Note"
					bind:value={noteText}
				/>
				<button type="submit" class={button}>Add</button>
			</form>

			{#each noteGroups as group (group.round)}
				<div>
					<h4 class="font-semibold text-stone-600">Round {group.round}</h4>
					<ul class="list-disc pl-6">
						{#each group.notes as note, index (index)}
							<li class="whitespace-pre-line {note.kind === 'auto' ? 'text-stone-600 italic' : ''}">
								{note.text}
							</li>
						{/each}
					</ul>
				</div>
			{/each}

			<div class="grid grid-cols-2 gap-2">
				<button
					type="button"
					class={button}
					disabled={session.notes.length === 0}
					onclick={copyNotes}
				>
					{copyResult === 'copied'
						? 'Copied'
						: copyResult === 'failed'
							? 'Copy failed'
							: 'Copy notes'}
				</button>
				<button
					type="button"
					class={button}
					disabled={session.notes.length === 0}
					onclick={downloadNotes}
				>
					Download .txt
				</button>
			</div>
			<p class="text-stone-600">
				Notes are lost when this tab closes or reloads. Export to keep them.
			</p>
		</div>

		<div class="mt-6 flex flex-col gap-2 border-t-2 border-stone-300 pt-6">
			<p class="text-stone-600">
				Starts over at round 1 and clears notes and effects. Export the notes first.
			</p>
			<button
				type="button"
				class="{button} self-start {resetArmed ? 'border-red-800 text-red-800' : ''}"
				onclick={tapReset}
			>
				{resetArmed ? 'Tap again to reset' : 'Reset rounds'}
			</button>
		</div>
	</div>
</section>
