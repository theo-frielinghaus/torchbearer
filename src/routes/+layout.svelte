<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import StatusBar from '$lib/components/StatusBar.svelte';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>TorchBearer</title>
</svelte:head>

<div class="flex min-h-dvh flex-col bg-stone-50 text-stone-900">
	<StatusBar timer="60:00" round={1} dangerLevel="unsafe" combatMode={false} />
	{@render children?.()}
</div>
