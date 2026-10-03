<script lang="ts" generics="T extends string">
	interface Tab {
		id: T;
		label: string;
		alert?: boolean;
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
		</button>
	{/each}
</nav>
