<script lang="ts">
	import { parseDice } from '$lib/dice';
	import { ACTIVITY_LABELS, ATTITUDE_LABELS, DISTANCE_LABELS } from '$lib/labels';
	import type { RolledEncounter } from '$lib/types';
	import type { Reroll } from './encounters.svelte';

	interface Props {
		encounter: RolledEncounter;
		/** Left out once confirmed: a confirmed encounter has no rerolls. */
		onreroll?: (what: Reroll) => void;
		onmodifier: (modifier: number) => void;
	}

	let { encounter, onreroll, onmodifier }: Props = $props();

	const small =
		'min-h-12 min-w-12 rounded-lg border-2 border-stone-900 px-2 text-lg font-semibold active:bg-stone-200';

	const entry = $derived(encounter.entry);
	// An entry that is always one creature reads better without the number.
	const title = $derived(entry.count === '1' ? entry.text : `${encounter.count} ${entry.text}`);
	const modifier = $derived(encounter.reaction.modifier);
	const signed = (value: number): string => (value > 0 ? `+${value}` : `${value}`);
</script>

{#snippet rerollButton(what: Reroll, label: string)}
	{#if onreroll}
		<button type="button" class={small} aria-label="Reroll {label}" onclick={() => onreroll(what)}>
			↻
		</button>
	{/if}
{/snippet}

<div class="flex flex-col gap-3 rounded-xl border-2 border-stone-900 p-3">
	<div class="flex items-start gap-2">
		<div class="flex-1">
			<p class="text-2xl font-bold {entry.used ? 'line-through' : ''}">{title}</p>
			<p class="text-stone-600">
				Rolled {encounter.roll}
				{#if entry.timesConfirmed > 0}· met {entry.timesConfirmed}× before{/if}
				{#if entry.used}· <strong class="text-red-800">already used</strong>{/if}
			</p>
		</div>
		{@render rerollButton('entry', 'encounter')}
	</div>

	<dl class="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 text-lg">
		<dt class="text-stone-600">Group</dt>
		<dd>{encounter.count} <span class="text-stone-500">({entry.count})</span></dd>
		<dd>
			<!-- A fixed group size has nothing to reroll. -->
			{#if parseDice(entry.count)}{@render rerollButton('count', 'group size')}{/if}
		</dd>

		<dt class="text-stone-600">Distance</dt>
		<dd class="capitalize">
			{DISTANCE_LABELS[encounter.distance.range]}
			<span class="text-stone-500 normal-case">(d6: {encounter.distance.roll})</span>
		</dd>
		<dd>{@render rerollButton('distance', 'distance')}</dd>

		<dt class="text-stone-600">Reaction</dt>
		<dd class="capitalize">
			<strong>{ATTITUDE_LABELS[encounter.reaction.attitude]}</strong>
			<span class="text-stone-500 normal-case">
				(2d6: {encounter.reaction.roll}{#if modifier !== 0}
					{signed(modifier)} = {encounter.reaction.roll + modifier}{/if})
			</span>
		</dd>
		<dd>{@render rerollButton('reaction', 'reaction')}</dd>

		<dt class="text-stone-600">CHA</dt>
		<dd class="col-span-2 flex items-center gap-2">
			<button
				type="button"
				class={small}
				aria-label="Lower CHA modifier"
				onclick={() => onmodifier(modifier - 1)}
			>
				−
			</button>
			<span class="min-w-10 text-center font-semibold">{signed(modifier)}</span>
			<button
				type="button"
				class={small}
				aria-label="Raise CHA modifier"
				onclick={() => onmodifier(modifier + 1)}
			>
				+
			</button>
		</dd>

		<dt class="text-stone-600">Activity</dt>
		<dd class="capitalize">
			{ACTIVITY_LABELS[encounter.activity.activity]}
			<span class="text-stone-500 normal-case">(2d6: {encounter.activity.roll})</span>
		</dd>
		<dd>{@render rerollButton('activity', 'activity')}</dd>
	</dl>
</div>
