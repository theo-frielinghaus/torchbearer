<script lang="ts">
	import { session } from '$lib/stores/session.svelte';
	import {
		adjustTorch,
		pauseTorch,
		resetTorch,
		startTicking,
		startTorch,
		torchView
	} from './torch.svelte';

	const DARKNESS_TEXT = 'The torch is out. Total darkness.';

	const MIN = 60_000;
	const adjustments = [
		{ label: '−5', deltaMs: -5 * MIN },
		{ label: '−1', deltaMs: -MIN },
		{ label: '+1', deltaMs: MIN },
		{ label: '+5', deltaMs: 5 * MIN }
	];

	const statusText = {
		idle: 'Not lit',
		running: 'Burning',
		paused: 'Paused',
		expired: DARKNESS_TEXT
	};

	$effect(() => startTicking());

	const dark = $derived(session.torch.burnedOut);
	const button = $derived(
		`min-h-14 rounded-xl border-2 text-lg font-semibold ${
			dark ? 'border-stone-100 active:bg-stone-800' : 'border-stone-900 active:bg-stone-200'
		}`
	);
</script>

<section class="flex flex-1 flex-col gap-6 p-4 {dark ? 'bg-stone-950 text-stone-100' : ''}">
	<h2 class="text-xl font-bold">Torch Timer</h2>

	<div class="text-center">
		<p class="font-mono text-7xl font-bold tabular-nums">{torchView.remaining}</p>
		<p class="mt-2 text-lg font-semibold">{dark ? DARKNESS_TEXT : statusText[torchView.status]}</p>
	</div>

	{#if torchView.status === 'idle'}
		<button type="button" class={button} onclick={startTorch}>Light torch</button>
	{:else if torchView.status === 'running'}
		<button type="button" class={button} onclick={pauseTorch}>Pause</button>
	{:else if torchView.status === 'paused'}
		<button type="button" class={button} onclick={startTorch}>Resume</button>
	{/if}

	{#if torchView.status === 'running' || torchView.status === 'paused'}
		<div class="grid grid-cols-4 gap-2" role="group" aria-label="Adjust minutes">
			{#each adjustments as { label, deltaMs } (label)}
				<button
					type="button"
					class={button}
					aria-label="{deltaMs > 0 ? 'Add' : 'Subtract'} {Math.abs(deltaMs / MIN)} min"
					onclick={() => adjustTorch(deltaMs)}
				>
					{label}
				</button>
			{/each}
		</div>
	{/if}

	{#if torchView.status !== 'idle'}
		<button type="button" class={button} onclick={resetTorch}>
			{torchView.status === 'expired' ? 'New torch' : 'Reset'}
		</button>
	{/if}
</section>
