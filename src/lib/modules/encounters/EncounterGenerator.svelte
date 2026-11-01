<script lang="ts">
	import { session } from '$lib/stores/session.svelte';
	import EncounterCard from './EncounterCard.svelte';
	import {
		cancelActive,
		changeActiveModifier,
		changePendingModifier,
		changeRolledModifier,
		confirmRolled,
		discardRolled,
		encounterView,
		endActive,
		reroll,
		rollNewEncounter,
		selectTable
	} from './encounters.svelte';

	const button =
		'min-h-14 rounded-xl border-2 border-stone-900 px-4 text-lg font-semibold active:bg-stone-200 disabled:border-stone-300 disabled:text-stone-400';
	const small =
		'min-h-12 min-w-12 rounded-lg border-2 border-stone-900 px-2 text-lg font-semibold active:bg-stone-200';
	const signed = (value: number): string => (value > 0 ? `+${value}` : `${value}`);

	const active = $derived(session.encounter?.status === 'active' ? session.encounter : null);
</script>

<section class="flex flex-1 flex-col gap-6 p-4 lg:mx-auto lg:w-full lg:max-w-2xl">
	<h2 class="text-xl font-bold">Encounter Generator</h2>

	{#if encounterView.tables.length > 1}
		<select
			class="min-h-14 rounded-xl border-2 border-stone-900 px-3 text-lg font-semibold"
			aria-label="Encounter table"
			value={encounterView.table.id}
			onchange={(event) => selectTable(event.currentTarget.value)}
		>
			{#each encounterView.tables as table (table.id)}
				<option value={table.id}>{table.name}</option>
			{/each}
		</select>
	{/if}

	{#if encounterView.table.entries.length === 0}
		<p class="text-stone-600">This table has no entries yet. Add some in the settings.</p>
	{:else if !encounterView.canRoll}
		<p class="text-stone-600">
			The dice "{encounterView.table.dice}" of this table cannot be read. Fix them in the settings.
		</p>
	{:else}
		{#if encounterView.checkPending}
			<p class="rounded-xl bg-red-100 p-3 text-lg font-semibold text-red-900">
				The encounter check rolled an encounter. Roll what it is.
			</p>
		{/if}

		{#if active}
			<div class="flex flex-col gap-2">
				<h3 class="text-lg font-bold">Active encounter</h3>
				<EncounterCard encounter={active} onmodifier={changeActiveModifier} />
				<button type="button" class={button} onclick={endActive}>End encounter</button>
				<!-- Less prominent: cancelling removes the encounter from the log. -->
				<button
					type="button"
					class="min-h-12 rounded-xl border-2 border-dashed border-stone-400 text-stone-600 active:bg-stone-200"
					onclick={cancelActive}
				>
					Cancel encounter (confirmed by mistake)
				</button>
			</div>
		{/if}

		<div class="flex flex-col gap-2">
			{#if active}<h3 class="text-lg font-bold">New encounter</h3>{/if}
			{#if encounterView.rolled}
				<EncounterCard
					encounter={encounterView.rolled}
					onreroll={reroll}
					onmodifier={changeRolledModifier}
				/>
				<div class="grid grid-cols-3 gap-2">
					<button type="button" class={button} onclick={() => reroll('all')}>Reroll all</button>
					<button type="button" class="{button} border-4" onclick={confirmRolled}>Confirm</button>
					<button type="button" class={button} onclick={discardRolled}>Discard</button>
				</div>
				{#if active}
					<p class="text-stone-600">Confirming ends the active encounter.</p>
				{/if}
			{:else}
				<button type="button" class={button} onclick={rollNewEncounter}>Roll encounter</button>
				<div class="flex items-center gap-2 text-lg">
					<span class="text-stone-600">CHA modifier</span>
					<button
						type="button"
						class={small}
						aria-label="Lower CHA modifier"
						onclick={() => changePendingModifier(encounterView.modifier - 1)}
					>
						−
					</button>
					<span class="min-w-10 text-center font-semibold">{signed(encounterView.modifier)}</span>
					<button
						type="button"
						class={small}
						aria-label="Raise CHA modifier"
						onclick={() => changePendingModifier(encounterView.modifier + 1)}
					>
						+
					</button>
				</div>
			{/if}
		</div>
	{/if}
</section>
