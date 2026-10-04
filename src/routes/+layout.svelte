<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import Banner from '$lib/components/Banner.svelte';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { torchView } from '$lib/modules/torch/torch.svelte';
	import { getExpiredEffects, isEncounterCheckDue } from '$lib/modules/rounds/rounds';
	import { rollCheck, skipCheck } from '$lib/modules/rounds/rounds.svelte';
	import { effectiveDanger } from '$lib/danger';

	let { children } = $props();

	interface BannerItem {
		key: string;
		title: string;
		detail?: string;
		actions?: { label: string; onclick: () => void }[];
	}

	// Banner key → round it was dismissed in, so it comes back on the next round.
	let dismissed = $state<Record<string, number>>({});

	// Derived from state, in the order encounter, torch, effects.
	const banners = $derived.by(() => {
		const list: BannerItem[] = [];
		if (isEncounterCheckDue(session.roundsSinceCheck, effectiveDanger(session))) {
			list.push({
				key: 'check-due',
				title: 'Encounter check due',
				actions: [
					{ label: 'Roll', onclick: rollCheck },
					{ label: 'Skip', onclick: skipCheck }
				]
			});
		}
		const check = session.lastEncounterCheck;
		if (check && check.round === session.round) {
			list.push({
				key: `check-${check.round}-${check.roll}`,
				title: check.encounter ? 'Encounter!' : 'No encounter',
				detail: `Rolled ${check.roll}`
			});
		}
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
