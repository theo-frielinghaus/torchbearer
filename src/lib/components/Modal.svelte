<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		open: boolean;
		onclose: () => void;
		children: Snippet;
	}

	let { title, open, onclose, children }: Props = $props();

	let dialog: HTMLDialogElement;

	// The native dialog brings focus trapping and closing with Escape.
	$effect(() => {
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	});
</script>

<!-- Full screen on phones, a centered panel on wide screens. -->
<dialog
	bind:this={dialog}
	{onclose}
	class="m-0 h-dvh max-h-none w-full max-w-none bg-stone-50 text-stone-900 backdrop:bg-black/50 lg:m-auto lg:h-auto lg:max-h-[90dvh] lg:max-w-3xl lg:rounded-xl"
>
	<div class="flex min-h-full flex-col">
		<header
			class="sticky top-0 z-10 flex items-center gap-4 border-b-2 border-stone-300 bg-stone-50 px-4 pt-[env(safe-area-inset-top)]"
		>
			<h2 class="flex-1 py-3 text-xl font-bold">{title}</h2>
			<button
				type="button"
				class="min-h-12 rounded-xl border-2 border-stone-900 px-4 text-lg font-semibold active:bg-stone-200"
				onclick={onclose}
			>
				Close
			</button>
		</header>
		<div class="flex-1 p-4">
			{@render children()}
		</div>
	</div>
</dialog>
