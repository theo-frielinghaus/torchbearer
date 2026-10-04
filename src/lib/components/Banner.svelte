<script lang="ts">
	interface Action {
		label: string;
		onclick: () => void;
	}

	interface Props {
		title: string;
		detail?: string;
		actions?: Action[];
		ondismiss: () => void;
	}

	let { title, detail, actions = [], ondismiss }: Props = $props();
</script>

<div class="flex items-center gap-3 bg-stone-900 py-2 pr-2 pl-4 text-white" role="status">
	<p class="flex-1 text-lg">
		<strong>{title}</strong>
		{#if detail}<span class="text-stone-300">{detail}</span>{/if}
	</p>
	{#each actions as action (action.label)}
		<button
			type="button"
			class="min-h-12 rounded-lg border-2 border-white px-3 font-semibold active:bg-white/20"
			onclick={action.onclick}
		>
			{action.label}
		</button>
	{/each}
	<button
		type="button"
		class="flex size-12 items-center justify-center rounded-lg text-2xl active:bg-white/20"
		aria-label="Dismiss"
		onclick={ondismiss}
	>
		×
	</button>
</div>
