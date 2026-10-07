<script lang="ts">
	import type { Effect } from '$lib/types';
	import { visibleEffects } from './rounds';

	interface Props {
		effects: readonly Effect[];
		onadd: (name: string, rounds: number) => void;
		onremove: (id: string) => void;
	}

	let { effects, onadd, onremove }: Props = $props();

	let expanded = $state(false);
	const visible = $derived(visibleEffects(effects, expanded));
	// Counted collapsed, so "Show less" goes away once nothing would be hidden.
	const more = $derived(visibleEffects(effects, false).hidden);

	let name = $state('');
	let rounds = $state(1);

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		onadd(name, rounds);
		name = '';
		rounds = 1;
	}
</script>

<div class="flex flex-col gap-3">
	<h3 class="text-lg font-bold">Effects</h3>

	{#if effects.length > 0}
		<ul class="flex flex-col gap-2">
			{#each visible.shown as effect (effect.id)}
				<li
					class="flex items-center gap-3 rounded-xl border-2 py-1 pr-1 pl-4 {effect.remaining === 0
						? 'border-red-700 text-red-800'
						: 'border-stone-300'}"
				>
					<span class="flex-1 text-lg {effect.remaining === 0 ? 'line-through' : ''}">
						{effect.name}
					</span>
					<span class="font-semibold tabular-nums">
						{effect.remaining === 0
							? 'Expired'
							: effect.remaining === 1
								? '1 round'
								: `${effect.remaining} rounds`}
					</span>
					<button
						type="button"
						class="flex size-12 items-center justify-center rounded-lg text-2xl active:bg-stone-200"
						aria-label="Remove {effect.name}"
						onclick={() => onremove(effect.id)}
					>
						×
					</button>
				</li>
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
			placeholder="Effect, e.g. Bless"
			aria-label="Effect name"
			bind:value={name}
		/>
		<input
			class="min-h-14 w-20 rounded-xl border-2 border-stone-300 px-3 text-center text-lg"
			type="number"
			inputmode="numeric"
			min="1"
			step="1"
			aria-label="Rounds"
			bind:value={rounds}
		/>
		<button
			type="submit"
			class="min-h-14 rounded-xl border-2 border-stone-900 px-4 text-lg font-semibold active:bg-stone-200"
		>
			Add
		</button>
	</form>
</div>
