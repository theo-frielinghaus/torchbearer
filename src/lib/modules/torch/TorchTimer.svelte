<script lang="ts">
	import { session } from '$lib/stores/session.svelte';
	import {
		adjustTorch,
		changeBearer,
		pauseTorch,
		putOutTorch,
		resetTorch,
		rollMishap,
		startTicking,
		startTorch,
		torchView
	} from './torch.svelte';

	// Rendered as HTML, so lists, bold text and line breaks work. Safe because it
	// is a constant: if this ever comes from user settings, sanitize it first.
	const DARKNESS_HTML =
		'<strong>The torch is out.</strong> Total darkness.<p>' +
		'<ul> - <strong>Encounter check</strong> every crawling round.</ul>' +
		'<ul> - <strong>Disadvantage</strong> on all tasks that require sight.</ul>' +
		'<ul> - <strong>DEX check DC 12</strong> to ignite a torch in the dark.</ul>';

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
		expired: 'The torch is out.' // only until the next tick sets burnedOut
	};

	$effect(() => startTicking());

	const dark = $derived(session.torch.burnedOut);
	const button = $derived(
		`min-h-14 rounded-xl border-2 text-lg font-semibold ${
			dark ? 'border-stone-100 active:bg-stone-800' : 'border-stone-900 active:bg-stone-200'
		}`
	);
	const canRollMishap = $derived(
		!dark && (torchView.status === 'running' || torchView.status === 'paused')
	);

	// The session only gets the name when the field loses focus, so the RoundTracker
	// never sees half a name.
	let bearerDraft = $state(session.torch.bearer);

	function commitBearer(): void {
		changeBearer(bearerDraft);
		bearerDraft = session.torch.bearer;
	}
</script>

<section class="flex-1 p-4 {dark ? 'bg-stone-950 text-stone-100' : ''}">
	<!-- Inside the section, so the dark area still fills the whole column. -->
	<div class="flex flex-col gap-6 lg:mx-auto lg:max-w-160">
		<h2 class="text-xl font-bold">Torch Timer</h2>

		<div class="text-center">
			<p class="font-mono text-7xl font-bold tabular-nums">{torchView.remaining}</p>
			{#if dark}
				<!-- Tailwind resets list and paragraph styles, so restore them for the HTML. -->
				<div
					class="mt-2 text-lg [&_ol]:inline-block [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:text-left [&_p+p]:mt-2 [&_ul]:inline-block [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-left"
				>
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- trusted constant, see DARKNESS_HTML -->
					{@html DARKNESS_HTML}
				</div>
			{:else}
				<p class="mt-2 text-lg font-semibold">{statusText[torchView.status]}</p>
			{/if}
		</div>

		<label class="flex flex-col gap-1 text-lg font-semibold">
			Torch bearer
			<input
				type="text"
				class="min-h-14 rounded-xl border-2 bg-transparent px-3 font-normal {dark
					? 'border-stone-100'
					: 'border-stone-900'}"
				autocomplete="off"
				enterkeyhint="done"
				placeholder="Name"
				bind:value={bearerDraft}
				onblur={commitBearer}
				onkeydown={(event) => {
					if (event.key === 'Enter') event.currentTarget.blur();
				}}
			/>
		</label>

		{#if torchView.status === 'idle'}
			<button type="button" class={button} onclick={startTorch}>Light torch</button>
		{:else if torchView.status === 'running'}
			<button type="button" class={button} onclick={pauseTorch}>Pause</button>
		{:else if torchView.status === 'paused'}
			<button type="button" class={button} onclick={startTorch}
				>{dark ? 'Relight' : 'Resume'}</button
			>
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
				{dark || torchView.status === 'expired' ? 'New torch' : 'Reset'}
			</button>
		{/if}

		{#if canRollMishap}
			<button
				type="button"
				class="min-h-11 self-center rounded-lg border border-stone-900 px-4 active:bg-stone-200"
				onclick={rollMishap}
			>
				Light mishap
			</button>

			{#if torchView.mishap}
				<div class="flex flex-col gap-2 rounded-xl border-2 border-stone-900 p-3">
					<p class="text-lg font-bold">{torchView.mishap.roll}: {torchView.mishap.name}</p>
					<p class="whitespace-pre-line">{torchView.mishap.gmText}</p>
					<button type="button" class={button} onclick={putOutTorch}>Put torch out</button>
				</div>
			{/if}
		{/if}
	</div>
</section>
