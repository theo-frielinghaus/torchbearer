<script lang="ts" generics="T extends string">
	interface Tab {
		id: T;
		label: string;
		alert?: boolean;
		badge?: string; // shown as a dot, the text is for screen readers
	}

	interface Props {
		tabs: Tab[];
		active: T;
		onselect: (id: T) => void;
	}

	let { tabs, active, onselect }: Props = $props();
</script>

<nav class="flex border-t border-stone-300 bg-white pb-[env(safe-area-inset-bottom)]">
	{#each tabs as tab (tab.id)}
		<button
			type="button"
			class="min-h-14 flex-1 border-t-4 text-base font-semibold {tab.id === active
				? 'border-stone-900'
				: 'border-transparent'} {tab.alert
				? 'text-red-700'
				: tab.id === active
					? 'text-stone-900'
					: 'text-stone-500'}"
			aria-current={tab.id === active ? 'page' : undefined}
			onclick={() => onselect(tab.id)}
		>
			{tab.label}
			{#if tab.badge}
				<span class="ml-1 inline-block size-3 rounded-full bg-red-700 align-super"></span>
				<span class="sr-only">({tab.badge})</span>
			{/if}
		</button>
	{/each}
</nav>
