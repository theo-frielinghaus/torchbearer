<script lang="ts">
	import type { DangerLevel } from '$lib/types';

	interface Props {
		timer: string | null; // null hides the timer slot
		round: number | null; // null hides the round
		dangerLevel: DangerLevel | null; // null hides the level, the bar turns neutral
		combatMode: boolean;
		darkness: boolean;
		onsettings: () => void;
	}

	let { timer, round, dangerLevel, combatMode, darkness, onsettings }: Props = $props();

	const tint: Record<DangerLevel, string> = {
		safe: 'bg-emerald-700',
		unsafe: 'bg-amber-600',
		risky: 'bg-orange-700',
		deadly: 'bg-red-800'
	};
</script>

<header
	class="flex min-h-14 items-center gap-4 px-4 pt-[env(safe-area-inset-top)] text-white {dangerLevel
		? tint[dangerLevel]
		: 'bg-stone-600'}"
>
	{#if darkness}
		<span
			class="flex min-h-14 items-center gap-2 py-3 text-2xl font-bold motion-safe:animate-attention"
		>
			<!-- Material Icons "visibility_off", Apache License 2.0 -->
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 24 24"
				fill="currentColor"
				class="size-7"
				aria-hidden="true"
			>
				<path
					d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z"
				/>
			</svg>
			<span class="sr-only lg:not-sr-only">Darkness</span>
		</span>
	{:else if timer !== null}
		<span class="min-h-14 py-3 font-mono text-2xl font-bold tabular-nums">{timer}</span>
	{/if}
	{#if combatMode}
		<span
			class="flex min-h-14 items-center gap-2 py-3 text-2xl font-bold motion-safe:animate-attention"
		>
			<span class="flex size-7 items-center justify-center" aria-hidden="true">⚔</span>
			<span class="sr-only lg:not-sr-only">Combat</span>
		</span>
	{/if}
	{#if round !== null}
		<span class="text-lg font-semibold">Round {round}</span>
	{/if}
	{#if dangerLevel}
		<span class="text-lg font-semibold capitalize">{dangerLevel}</span>
	{/if}
	<button
		type="button"
		class="ml-auto flex size-12 items-center justify-center rounded-full hover:bg-white/20"
		aria-label="Settings"
		onclick={onsettings}
	>
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			class="size-7"
		>
			<circle cx="12" cy="12" r="3" />
			<path
				d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
			/>
		</svg>
	</button>
</header>
