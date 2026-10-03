<script lang="ts">
	import type { DangerLevel } from '$lib/types';

	interface Props {
		timer: string;
		round: number;
		dangerLevel: DangerLevel;
		combatMode: boolean;
		darkness: boolean;
	}

	let { timer, round, dangerLevel, combatMode, darkness }: Props = $props();

	const tint: Record<DangerLevel, string> = {
		safe: 'bg-emerald-700',
		unsafe: 'bg-amber-600',
		risky: 'bg-orange-700',
		deadly: 'bg-red-800'
	};
</script>

<header
	class="flex items-center gap-4 px-4 pt-[env(safe-area-inset-top)] text-white {tint[dangerLevel]}"
>
	{#if darkness}
		<span
			class="flex min-h-14 items-center gap-2 py-3 text-2xl font-bold motion-safe:animate-darkness"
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
				aria-hidden="true"
			>
				<!-- extinguished torch: handle, head, smoke -->
				<path d="M7 21l5-8" />
				<path d="M10.5 12.5l4.5-2.5 1.5 2.5-4.5 2.5z" />
				<path d="M15 7c-1.2-1.2 1.2-2.3 0-4" />
				<path d="M18.5 8c-1.2-1.2 1.2-2.3 0-4" />
			</svg>
			Darkness
		</span>
	{:else}
		<span class="min-h-14 py-3 font-mono text-2xl font-bold tabular-nums">{timer}</span>
	{/if}
	<span class="text-lg font-semibold">Round {round}</span>
	<span class="text-lg font-semibold capitalize">{dangerLevel}</span>
	{#if combatMode}
		<span class="text-2xl" role="img" aria-label="Combat mode">⚔</span>
	{/if}
	<button
		type="button"
		class="ml-auto flex size-12 items-center justify-center rounded-full hover:bg-white/20"
		aria-label="Settings"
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
