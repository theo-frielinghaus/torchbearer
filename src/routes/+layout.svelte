<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { torchView } from '$lib/modules/torch/torch.svelte';
	import { effectiveDanger } from '$lib/danger';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>TorchBearer</title>
</svelte:head>

<div class="flex min-h-dvh flex-col bg-stone-50 text-stone-900">
	<StatusBar
		timer={torchView.remaining}
		round={session.round}
		dangerLevel={effectiveDanger(session)}
		combatMode={session.combatMode}
		darkness={session.torch.burnedOut}
	/>
	{@render children?.()}
</div>
