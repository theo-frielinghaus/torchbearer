<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import type { ModuleId } from '$lib/types';
	import TabBar from '$lib/components/TabBar.svelte';
	import TorchTimer from '$lib/modules/torch/TorchTimer.svelte';
	import RoundTracker from '$lib/modules/rounds/RoundTracker.svelte';
	import EncounterGenerator from '$lib/modules/encounters/EncounterGenerator.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { encounterView, rollNewEncounter } from '$lib/modules/encounters/encounters.svelte';
	import { effectiveDanger } from '$lib/danger';
	import { dueFocusChecks, focusConflicts, isEncounterCheckDue } from '$lib/modules/rounds/rounds';
	import { activeModules, visibleModule } from '$lib/settings';

	const checkDue = $derived.by(() => {
		const level = effectiveDanger(session, settings.modules);
		return level !== null && isEncounterCheckDue(session.roundsSinceCheck, level);
	});

	const roundsBadge = $derived(
		[
			checkDue ? 'encounter check due' : '',
			dueFocusChecks(session.effects).length > 0 ? 'focus check due' : '',
			focusConflicts(session.effects).length > 0 ? 'focus conflict' : ''
		]
			.filter(Boolean)
			.join(', ') || undefined
	);

	let selected = $state<ModuleId>('torch');
	// The selected tab's module may have been switched off since.
	const active = $derived(visibleModule(settings, selected));
	const modules = $derived(activeModules(settings));

	function rollEncounterFromCheck(): void {
		rollNewEncounter();
		selected = 'encounters';
	}

	const allTabs: { id: ModuleId; label: string; alert?: boolean; badge?: string }[] = $derived([
		{ id: 'torch', label: 'Torch', alert: session.torch.burnedOut },
		{ id: 'rounds', label: 'Rounds', badge: roundsBadge },
		{ id: 'encounters', label: 'Encounters' }
	]);
	const tabs = $derived(allTabs.filter((tab) => settings.modules[tab.id]));

	// Tailwind's lg. CSS alone cannot decide this: the effect limit depends on the lanes too.
	const wide = new MediaQuery('min-width: 64rem');
	const lanes = $derived.by((): 1 | 2 | 3 => {
		if (!wide.current || modules.length === 3) return 1;
		return modules.length === 1 ? 3 : 2;
	});
	// Next to another module, the RoundTracker takes two of three columns.
	const sharesWithRounds = $derived(settings.modules.rounds && modules.length === 2);

	// Literal class names, so Tailwind finds them.
	const columns = ['', 'lg:grid-cols-1', 'lg:grid-cols-2', 'lg:grid-cols-3'];

	const column = (id: ModuleId): string =>
		id === active ? 'flex flex-1 flex-col' : 'hidden lg:flex lg:flex-col';
</script>

<main
	class="flex flex-1 flex-col lg:grid lg:divide-x lg:divide-stone-300 lg:pb-0 {columns[
		sharesWithRounds ? 3 : modules.length
	]} {modules.length > 1 ? 'pb-20' : ''}"
>
	{#if settings.modules.torch}
		<div class={column('torch')}>
			<TorchTimer />
		</div>
	{/if}
	{#if settings.modules.rounds}
		<div class="{column('rounds')} {sharesWithRounds ? 'lg:col-span-2' : ''}">
			<RoundTracker
				{lanes}
				onrollencounter={settings.modules.encounters && encounterView.checkPending
					? rollEncounterFromCheck
					: undefined}
			/>
		</div>
	{/if}
	{#if settings.modules.encounters}
		<div class={column('encounters')}>
			<EncounterGenerator />
		</div>
	{/if}
</main>

<!-- With one module there is nothing to switch to. -->
{#if modules.length > 1}
	<div class="fixed inset-x-0 bottom-0 lg:hidden">
		<TabBar {tabs} {active} onselect={(id) => (selected = id)} />
	</div>
{/if}
