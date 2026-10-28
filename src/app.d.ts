// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	// The version from package.json, set by Vite at build time.
	const __APP_VERSION__: string;

	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
