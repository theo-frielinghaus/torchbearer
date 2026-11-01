<script lang="ts">
	import type { Effect } from '$lib/types';
	import {
		canRestoreFocus,
		dueFocusChecks,
		durationInput,
		focusConflicts,
		visibleEffects
	} from './rounds';

	interface Props {
		effects: readonly Effect[];
		round: number;
		limit?: number; // running effects shown before the list collapses
		onadd: (name: string, duration: string) => void;
		onedit: (id: string, name: string, duration: string) => void;
		onremove: (id: string) => void;
		onpass: (id: string) => void;
		onfail: (id: string) => void;
		onrestore: (id: string) => void;
		onkeepnew: (id: string) => void;
		onaccept: (id: string) => void;
	}

	let {
		effects,
		round,
		limit,
		onadd,
		onedit,
		onremove,
		onpass,
		onfail,
		onrestore,
		onkeepnew,
		onaccept
	}: Props = $props();

	let expanded = $state(false);
	const visible = $derived(visibleEffects(effects, expanded, limit));
	// Counted collapsed, so "Show less" goes away once nothing would be hidden.
	const more = $derived(visibleEffects(effects, false, limit).hidden);

	const dueChecks = $derived(dueFocusChecks(effects));
	const conflicts = $derived(focusConflicts(effects));
	const inConflict = $derived(
		new Set(conflicts.flatMap(({ effect, matches }) => [effect, ...matches].map((e) => e.id)))
	);

	let name = $state('');
	let duration = $state('');
	let nameField = $state<HTMLInputElement>();

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		if (name.trim() === '') return;
		onadd(name, duration);
		name = '';
		duration = '';
		// Only after Enter in a field: a tap on "Add" must not bring the phone keyboard back.
		if (document.activeElement instanceof HTMLInputElement) nameField?.focus();
	}

	// Remembers its round, so "Next round" closes the editor without saving.
	let editing = $state<{ id: string; round: number; name: string; duration: string } | null>(null);
	const editor = $derived(editing?.round === round ? editing : null);
	// Forgets it too, or undoing back to that round would reopen the old editor.
	$effect(() => {
		if (editing && editing.round !== round) editing = null;
	});

	// A prompt replaces its card to keep the list short. While that effect is being
	// edited it is the other way round, because the editor lives in the list.
	const promptedChecks = $derived(dueChecks.filter((effect) => effect.id !== editor?.id));
	const listed = $derived(
		visible.shown.filter((effect) => !promptedChecks.some((due) => due.id === effect.id))
	);

	function openEditor(effect: Effect): void {
		editing = { id: effect.id, round, name: effect.name, duration: durationInput(effect) };
	}

	function submitEdit(event: SubmitEvent): void {
		event.preventDefault();
		if (!editor || editor.name.trim() === '') return;
		onedit(editor.id, editor.name, editor.duration);
		editing = null;
	}

	function cardColor(effect: Effect): string {
		if (inConflict.has(effect.id)) {
			return 'border-red-700 bg-red-50 text-red-900 motion-safe:animate-attention';
		}
		if (effect.remaining === 0) return 'border-red-700 text-red-800';
		return effect.focus ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-stone-300';
	}

	function durationLabel(effect: Effect): string {
		if (effect.remaining === 0) return 'Expired';
		if (effect.remaining === 1) return '1 round';
		if (effect.remaining !== null) return `${effect.remaining} rounds`;
		return effect.durationText ?? '';
	}

	const barButton =
		'min-h-12 flex-1 rounded-lg border-2 border-stone-900 bg-white px-3 font-semibold active:bg-stone-200';
</script>

<div class="flex flex-col gap-3">
	<h3 class="text-lg font-bold">Effects</h3>

	{#each conflicts as { effect, matches } (effect.id)}
		<div class="flex flex-col gap-2 rounded-xl border-2 border-red-700 bg-red-50 p-3 text-red-900">
			<p class="text-lg">
				{matches[0].focus?.caster} is already focusing on: {matches.map((m) => m.name).join(', ')}.
				New: {effect.name}
			</p>
			<div class="flex flex-wrap gap-2">
				<button type="button" class={barButton} onclick={() => onremove(effect.id)}>
					Keep old
				</button>
				<button type="button" class={barButton} onclick={() => onkeepnew(effect.id)}>
					Keep new
				</button>
				<button type="button" class={barButton} onclick={() => onaccept(effect.id)}>
					Ignore
				</button>
			</div>
		</div>
	{/each}

	{#each promptedChecks as effect (effect.id)}
		<div
			class="flex flex-col gap-2 rounded-xl border-2 border-blue-600 bg-blue-50 p-3 text-blue-900"
		>
			<!-- Stands in for the hidden card, so it also edits and removes the effect. -->
			<div class="flex items-center gap-2">
				<button
					type="button"
					class="min-h-12 min-w-0 flex-1 text-left text-lg wrap-break-word"
					onclick={() => openEditor(effect)}
				>
					<span class="sr-only">Edit</span>
					{effect.focus?.caster}: focus check for <strong>{effect.name}</strong>{effect.focus
						?.missedChecks
						? ` (${effect.focus.missedChecks} missed)`
						: ''}
				</button>
				<button
					type="button"
					class="flex size-12 shrink-0 items-center justify-center rounded-lg text-2xl active:bg-blue-100"
					aria-label="Remove {effect.name}"
					onclick={() => onremove(effect.id)}
				>
					×
				</button>
			</div>
			<div class="flex gap-2">
				<button type="button" class={barButton} onclick={() => onpass(effect.id)}>Success</button>
				<button type="button" class={barButton} onclick={() => onfail(effect.id)}>Failure</button>
			</div>
		</div>
	{/each}

	{#if effects.length > 0}
		<ul class="flex flex-col gap-2">
			{#each listed as effect (effect.id)}
				{#if editor?.id === effect.id}
					<li class="rounded-xl border-2 border-stone-900 p-2">
						<form class="flex flex-wrap gap-2" onsubmit={submitEdit}>
							<input
								class="min-h-12 w-full rounded-lg border-2 border-stone-300 px-3 text-lg"
								aria-label="Effect name"
								bind:value={editor.name}
							/>
							<input
								class="min-h-12 w-full rounded-lg border-2 border-stone-300 px-3 text-lg"
								placeholder="1, 1d6, 2 days, Name"
								aria-label="Duration, or who is focusing"
								bind:value={editor.duration}
							/>
							<button
								type="submit"
								class="min-h-12 flex-1 rounded-lg border-2 border-stone-900 px-4 font-semibold active:bg-stone-200"
							>
								Save
							</button>
							<button
								type="button"
								class="min-h-12 flex-1 rounded-lg border-2 border-stone-300 px-4 font-semibold active:bg-stone-200"
								onclick={() => (editing = null)}
							>
								Cancel
							</button>
						</form>
					</li>
				{:else}
					<li
						class="flex items-center gap-2 rounded-xl border-2 py-1 pr-1 pl-4 {cardColor(effect)}"
					>
						<button
							type="button"
							class="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left"
							onclick={() => openEditor(effect)}
						>
							<span class="sr-only">Edit</span>
							<span
								class="min-w-0 flex-1 text-lg wrap-break-word {effect.remaining === 0
									? 'line-through'
									: ''}"
							>
								{#if effect.focus}
									{effect.focus.caster} focuses on: <strong>{effect.name}</strong>
								{:else}
									{effect.name}
								{/if}
							</span>
							<span class="min-w-0 font-semibold wrap-break-word tabular-nums">
								{durationLabel(effect)}
							</span>
						</button>
						{#if canRestoreFocus(effects, effect.id)}
							<button
								type="button"
								class="min-h-12 rounded-lg px-2 font-semibold underline active:bg-stone-200"
								aria-label="Undo lost focus on {effect.name}"
								onclick={() => onrestore(effect.id)}
							>
								Undo
							</button>
						{/if}
						<button
							type="button"
							class="flex size-12 shrink-0 items-center justify-center rounded-lg text-2xl active:bg-stone-200"
							aria-label="Remove {effect.name}"
							onclick={() => onremove(effect.id)}
						>
							×
						</button>
					</li>
				{/if}
			{/each}
		</ul>
		{#if more > 0}
			<button
				type="button"
				class="min-h-12 rounded-xl border-2 border-stone-300 px-4 text-lg font-semibold active:bg-stone-200"
				aria-expanded={expanded}
				onclick={() => (expanded = !expanded)}
			>
				{expanded ? 'Show less' : `Show ${more} more`}
			</button>
		{/if}
	{/if}

	<form class="flex gap-2" onsubmit={submit}>
		<input
			class="min-h-14 min-w-0 flex-1 rounded-xl border-2 border-stone-300 px-3 text-lg"
			placeholder="e.g. Invisibility"
			aria-label="Effect name"
			bind:this={nameField}
			bind:value={name}
		/>
		<input
			class="min-h-14 w-32 rounded-xl border-2 border-stone-300 px-3 text-lg placeholder:text-base"
			placeholder="3, 1d6, Name"
			aria-label="Duration, or who is focusing"
			bind:value={duration}
		/>
		<button
			type="submit"
			class="min-h-14 rounded-xl border-2 border-stone-900 px-4 text-lg font-semibold active:bg-stone-200"
		>
			Add
		</button>
	</form>
</div>
