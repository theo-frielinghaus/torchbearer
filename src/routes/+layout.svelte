<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import Banner from '$lib/components/Banner.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { torchView } from '$lib/modules/torch/torch.svelte';
	import TableEditor from '$lib/modules/encounters/TableEditor.svelte';
	import { getExpiredEffects } from '$lib/modules/rounds/rounds';
	import { effectiveDanger } from '$lib/danger';

	let { children } = $props();

	interface BannerItem {
		key: string;
		title: string;
		detail?: string;
		actions?: { label: string; onclick: () => void }[];
	}

	let settingsOpen = $state(false);

	// Banner key → round it was dismissed in, so it comes back on the next round.
	let dismissed = $state<Record<string, number>>({});

	// Derived from state. Only for notices that need the GM somewhere else than
	// where they happen; the encounter check lives in the RoundTracker.
	const banners = $derived.by(() => {
		const list: BannerItem[] = [];
		const expired = getExpiredEffects(session.effects);
		if (expired.length > 0) {
			list.push({
				key: 'effects',
				title: 'Expired:',
				detail: expired.map((effect) => effect.name).join(', ')
			});
		}
		return list.filter((banner) => dismissed[banner.key] !== session.round);
	});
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
		onsettings={() => (settingsOpen = true)}
	/>
	{#each banners as banner (banner.key)}
		<Banner
			title={banner.title}
			detail={banner.detail}
			actions={banner.actions}
			ondismiss={() => (dismissed[banner.key] = session.round)}
		/>
	{/each}
	{@render children?.()}
</div>

<Modal title="Settings" open={settingsOpen} onclose={() => (settingsOpen = false)}>
	<!-- Mounted only while open, so the editor starts from the current tables. -->
	{#if settingsOpen}<TableEditor />{/if}
</Modal>
