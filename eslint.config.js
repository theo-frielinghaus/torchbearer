import prettier from 'eslint-config-prettier';
import { includeIgnoreFile } from '@eslint/compat';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import { fileURLToPath } from 'node:url';
import ts from 'typescript-eslint';
import svelteConfig from './svelte.config.js';

const gitignorePath = fileURLToPath(new URL('./.gitignore', import.meta.url));

// Each part of the session has one writer, which only its owning module may
// import. A namespace import would reach all of them.
const sessionWriters = {
	torch: 'writeTorch',
	rounds: 'writeRounds',
	encounters: 'writeEncounter'
};

function restrictSessionWriters(owner) {
	const message = 'Only the owning module writes this part of the session.';
	return [
		'error',
		{
			patterns: [
				{
					regex: '(^|/)stores/session\\.svelte(\\.ts)?$',
					importNames: Object.entries(sessionWriters)
						.filter(([module]) => module !== owner)
						.map(([, writer]) => writer),
					message
				}
			]
		}
	];
}

export default ts.config(
	includeIgnoreFile(gitignorePath),
	js.configs.recommended,
	...ts.configs.recommended,
	...svelte.configs.recommended,
	prettier,
	...svelte.configs.prettier,
	{
		languageOptions: {
			globals: { ...globals.browser, ...globals.node }
		},
		rules: {
			// typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
			// see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
			'no-undef': 'off'
		}
	},
	{
		files: ['src/**/*.{js,ts,svelte}'],
		rules: { 'no-restricted-imports': restrictSessionWriters(null) }
	},
	...Object.keys(sessionWriters).map((owner) => ({
		files: [`src/lib/modules/${owner}/**/*.{js,ts,svelte}`],
		rules: { 'no-restricted-imports': restrictSessionWriters(owner) }
	})),
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				parser: ts.parser,
				svelteConfig
			}
		}
	}
);
