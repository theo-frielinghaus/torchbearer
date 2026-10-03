<script lang="ts">
	import {
		adjustTorch,
		pauseTorch,
		resetTorch,
		startTicking,
		startTorch,
		torchView
	} from './torch.svelte';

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
		expired: 'The torch is out'
	};

	$effect(() => startTicking());

	const button =
		'min-h-14 rounded-xl border-2 border-stone-900 text-lg font-semibold active:bg-stone-200';
</script>

<section class="flex flex-col gap-6 p-4">
	<h2 class="text-xl font-bold">Torch Timer</h2>

	<div class="text-center">
		<p
			class="font-mono text-7xl font-bold tabular-nums {torchView.status === 'expired'
				? 'text-red-700'
				: ''}"
		>
			{torchView.remaining}
		</p>
		<p class="mt-2 text-lg font-semibold {torchView.status === 'expired' ? 'text-red-700' : ''}">
			{statusText[torchView.status]}
		</p>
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
