<script lang="ts">
	import type { ModuleId } from '$lib/types';
	import TabBar from '$lib/components/TabBar.svelte';
	import TorchTimer from '$lib/modules/torch/TorchTimer.svelte';
	import RoundTracker from '$lib/modules/rounds/RoundTracker.svelte';
	import EncounterGenerator from '$lib/modules/encounters/EncounterGenerator.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { effectiveDanger } from '$lib/danger';
	import { isEncounterCheckDue } from '$lib/modules/rounds/rounds';

	const checkDue = $derived(
		isEncounterCheckDue(session.roundsSinceCheck, effectiveDanger(session))
	);

	const tabs: { id: ModuleId; label: string; alert?: boolean; badge?: string }[] = $derived([
		{ id: 'torch', label: 'Torch', alert: session.torch.burnedOut },
		{ id: 'rounds', label: 'Rounds', badge: checkDue ? 'encounter check due' : undefined },
		{ id: 'encounters', label: 'Encounters' }
	]);

	let active = $state<ModuleId>('torch');
</script>

<main
	class="flex flex-1 flex-col pb-20 lg:grid lg:grid-cols-3 lg:divide-x lg:divide-stone-300 lg:pb-0"
>
	<div class={active === 'torch' ? 'flex flex-1 flex-col' : 'hidden lg:flex lg:flex-col'}>
		<TorchTimer />
	</div>
	<div class={active === 'rounds' ? 'flex flex-1 flex-col' : 'hidden lg:flex lg:flex-col'}>
		<RoundTracker />
	</div>
	<div class={active === 'encounters' ? 'flex flex-1 flex-col' : 'hidden lg:flex lg:flex-col'}>
		<EncounterGenerator />
	</div>
</main>

<div class="fixed inset-x-0 bottom-0 lg:hidden">
	<TabBar {tabs} {active} onselect={(id) => (active = id)} />
</div>
