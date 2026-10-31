import { settings } from '$lib/stores/settings.svelte';

let lock: WakeLockSentinel | null = null;

export function wakeLockAvailable(): boolean {
	return 'wakeLock' in navigator;
}

function wanted(): boolean {
	return settings.keepScreenOn && document.visibilityState === 'visible';
}

async function acquire(): Promise<void> {
	try {
		const next = await navigator.wakeLock.request('screen');
		// The setting or the visibility can have changed while waiting. Overlapping
		// requests are harmless: the newer lock replaces the older one.
		if (wanted()) {
			void lock?.release();
			lock = next;
		} else {
			void next.release();
		}
	} catch {
		// Refused, e.g. low battery. The next visibility change or switch tries again.
	}
}

function sync(): void {
	if (!wakeLockAvailable()) return;
	if (!wanted()) {
		void lock?.release();
		lock = null;
	} else if (!lock || lock.released) {
		void acquire();
	}
}

/** Call once from a component: follows the setting and the app's visibility. */
export function keepScreenAwake(): void {
	$effect(() => {
		sync();
		document.addEventListener('visibilitychange', sync);
		return () => document.removeEventListener('visibilitychange', sync);
	});
}
