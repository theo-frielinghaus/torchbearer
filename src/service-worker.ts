/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
/// <reference types="@sveltejs/kit" />
import { base, build, files, version } from '$service-worker';

const sw = self as unknown as ServiceWorkerGlobalScope;

const CACHE_PREFIX = 'torchbearer-';
const CACHE = `${CACHE_PREFIX}${version}`;
// The root and not /index.html: some static hosts redirect that one, and a
// navigation cannot be answered with a redirected response.
const APP = `${base}/`;
const ASSETS = new Set([...build, ...files, APP]);
// SvelteKit leaves build empty in development, where a cached app would hide changes.
const DEV = build.length === 0;

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE).then((cache) =>
			// Past the HTTP cache: a stale page would point at files of an older version.
			cache.addAll([...ASSETS].map((asset) => new Request(asset, { cache: 'reload' })))
		)
	);
});

// No skipWaiting: this only runs once every tab of the old version has closed,
// so taking over can never reload a running session.
sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys
						.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
						.map((key) => caches.delete(key))
				)
			)
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (event) => {
	if (DEV || event.request.method !== 'GET') return;
	const url = new URL(event.request.url);
	if (url.origin !== sw.location.origin) return;

	const asset = ASSETS.has(url.pathname)
		? url.pathname
		: event.request.mode === 'navigate'
			? APP
			: null;
	if (asset === null) return;

	event.respondWith(
		caches.match(asset, { cacheName: CACHE }).then((cached) => cached ?? fetch(event.request))
	);
});
