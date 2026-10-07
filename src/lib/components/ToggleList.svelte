<script lang="ts" generics="T extends string">
	interface Item {
		id: T;
		label: string;
		on: boolean;
		disabled?: boolean;
	}

	interface Props {
		title: string;
		items: Item[];
		hint?: string; // shown while an item is disabled
		onchange: (id: T, on: boolean) => void;
	}

	let { title, items, hint, onchange }: Props = $props();
</script>

<div class="flex flex-col gap-2">
	<h3 class="text-lg font-bold">{title}</h3>
	{#each items as item (item.id)}
		<label
			class="flex min-h-14 items-center gap-3 rounded-xl border-2 px-4 text-lg font-semibold {item.disabled
				? 'border-stone-300 text-stone-400'
				: 'border-stone-900'}"
		>
			<input
				type="checkbox"
				class="size-6 accent-stone-900"
				checked={item.on}
				disabled={item.disabled}
				onchange={(event) => onchange(item.id, event.currentTarget.checked)}
			/>
			{item.label}
		</label>
	{/each}
	{#if hint && items.some((item) => item.disabled)}
		<p class="text-stone-600">{hint}</p>
	{/if}
</div>
