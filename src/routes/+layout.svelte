<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import Banner from '$lib/components/Banner.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import ToggleList from '$lib/components/ToggleList.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { settings, switchKeepScreenOn, switchModule } from '$lib/stores/settings.svelte';
	import { keepScreenAwake, wakeLockAvailable } from '$lib/wake-lock.svelte';
	import { canSwitchOff, MODULE_ORDER } from '$lib/settings';
	import type { ModuleId } from '$lib/types';
	import { pauseTorch, torchView } from '$lib/modules/torch/torch.svelte';
	import TableEditor from '$lib/modules/encounters/TableEditor.svelte';
	import { getBannerEffects } from '$lib/modules/rounds/rounds';
	import { effectiveDanger } from '$lib/danger';

	let { children } = $props();

	keepScreenAwake();
	
	// Only when installed: in a browser tab some browsers would prompt for it.
	if (window.matchMedia('(display-mode: standalone)').matches) {
		void navigator.storage?.persist();
	}

	interface BannerItem {
		key: string;
		title: string;
		detail?: string;
		actions?: { label: string; onclick: () => void }[];
	}

	let settingsOpen = $state(false);

	const moduleLabels: Record<ModuleId, string> = {
		torch: 'Torch timer',
		rounds: 'Round tracker',
		encounters: 'Encounter generator'
	};

	const moduleToggles = $derived(
		MODULE_ORDER.map((id) => ({
			id,
			label: moduleLabels[id],
			on: settings.modules[id],
			disabled: !canSwitchOff(settings, id)
		}))
	);

	const screenToggles = $derived([
		{
			id: 'keepScreenOn',
			label: 'Keep screen on',
			on: wakeLockAvailable() && settings.keepScreenOn,
			disabled: !wakeLockAvailable()
		}
	]);

	function toggleModule(id: ModuleId, on: boolean): void {
		// A hidden torch would burn down unseen, and nothing ticks while it is off.
		if (id === 'torch' && !on) pauseTorch();
		switchModule(id, on);
	}

	// Banner key → round it was dismissed in, so it comes back on the next round.
	let dismissed = $state<Record<string, number>>({});

	// Derived from state. Only for notices that need the GM somewhere else than
	// where they happen; the encounter check lives in the RoundTracker.
	const banners = $derived.by(() => {
		const list: BannerItem[] = [];
		const expired = getBannerEffects(session.effects);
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

<!-- Browsers show their own text here. The export hint is in the RoundTracker. -->
<svelte:window onbeforeunload={(event) => event.preventDefault()} />

<div class="flex min-h-dvh flex-col bg-stone-50 text-stone-900">
	<StatusBar
		timer={settings.modules.torch ? torchView.remaining : null}
		round={settings.modules.rounds ? session.round : null}
		dangerLevel={effectiveDanger(session, settings.modules)}
		combatMode={settings.modules.rounds && session.combatMode}
		darkness={settings.modules.torch && session.torch.burnedOut}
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
	<div class="flex flex-col gap-8">
		<ToggleList
			title="Modules"
			items={moduleToggles}
			hint="At least one module stays on."
			onchange={toggleModule}
		/>
		<ToggleList
			title="Screen"
			items={screenToggles}
			hint="Not available in this browser."
			onchange={(_id, on) => switchKeepScreenOn(on)}
		/>
		<!-- Mounted only while open, so the editor starts from the current tables. -->
		{#if settingsOpen}<TableEditor />{/if}
		<p class="text-center text-sm text-stone-600">TorchBearer · v{__APP_VERSION__}</p>
	</div>
</Modal>
