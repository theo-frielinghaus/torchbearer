<script lang="ts">
	import type { ModuleId } from '$lib/types';
	import TabBar from '$lib/components/TabBar.svelte';
	import TorchTimer from '$lib/modules/torch/TorchTimer.svelte';
	import RoundTracker from '$lib/modules/rounds/RoundTracker.svelte';
	import EncounterRoller from '$lib/modules/encounters/EncounterRoller.svelte';

	import { torchView } from '$lib/modules/torch/torch.svelte';

	const tabs: { id: ModuleId; label: string; alert?: boolean }[] = $derived([
		{ id: 'torch', label: 'Torch', alert: torchView.status === 'expired' },
		{ id: 'rounds', label: 'Rounds' },
		{ id: 'encounters', label: 'Encounters' }
	]);

	let active = $state<ModuleId>('torch');
</script>

<main class="flex-1 pb-20 lg:grid lg:grid-cols-3 lg:divide-x lg:divide-stone-300 lg:pb-0">
	<div class={active === 'torch' ? 'block' : 'hidden lg:block'}><TorchTimer /></div>
	<div class={active === 'rounds' ? 'block' : 'hidden lg:block'}><RoundTracker /></div>
	<div class={active === 'encounters' ? 'block' : 'hidden lg:block'}><EncounterRoller /></div>
</main>

<div class="fixed inset-x-0 bottom-0 lg:hidden">
	<TabBar {tabs} {active} onselect={(id) => (active = id)} />
</div>
