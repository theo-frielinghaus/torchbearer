# TorchBearer

A small web app for game masters running a live [Shadowdark](https://www.thearcanelibrary.com/pages/shadowdark) session at the table. Built for a phone held in one hand.

TorchBearer is not a campaign manager: session data lives only in the open tab and is gone after a reload. Only settings and encounter tables are kept in the browser.

## Features

Three modules. Each can be switched off in the settings and works without the others.

- **Torch timer**: real-time countdown for the light source, 60 minutes or 30 minutes (blitz), with pause and corrections. When the torch goes out, it is dark and the danger level is deadly.
- **Round tracker**: rounds, danger level, combat mode, effects that count down, notes, undo, and the encounter check (d6 every few rounds, depending on the danger level). Notes export to the clipboard or a `.txt` file.
- **Encounter generator**: rolls on your own encounter tables (any dice) together with group size, distance, reaction and activity. One-shot entries are struck through once they happen. Tables are edited in the settings.

## Install it, especially on iPhone

TorchBearer can be installed as an app. Once you have opened it one time, it starts with no network, which helps in a cellar with no signal. A running session is still lost on a reload or when the browser closes the tab, installed or not.

- **iPhone and iPad:** open it in Safari, tap Share, then Add to Home Screen.
- **Android:** open it in Chrome, open the menu, then tap Add to Home screen or Install app.

**Without installing, your tables can be deleted.** Safari (iPhone, iPad and Mac) deletes everything TorchBearer stores after 7 days of Safari use without you opening the app: your encounter tables, struck-through entries, "met" counters, settings and the offline copy of the app. These are days you use Safari, not calendar days, so it may take longer, but it happens without warning and can't be undone. There is no backup or export.

Apps added to the Home Screen count only the days you actually use them, and Apple does not expect their data to be deleted. On iOS 27.2, Safari and the installed app keep encounter tables separately: tables created in Safari do not appear in the installed app, and tables created in the installed app do not appear in Safari. Install first and build your tables in the installed app.

Verified manually in the iOS 27.2 iPhone simulator: the tables were separate in both directions. After the installed app had been opened online, it could still be opened and used with the local preview server stopped. This confirms operation without the local server in the simulator; a real-device airplane-mode test remains unverified.

## Development

Requires Node.js 20.19 or later (CI uses 24).

```sh
npm install
npm run dev      # dev server
npm run check    # type check
npm run lint     # prettier and eslint
npm test         # unit tests (vitest)
npm run build    # static site in build/
```

## Deployment

`npm run build` writes a static single-page app to `build/`. Any static file host works; requests for unknown paths must fall back to `index.html`. It must be served over HTTPS, or the app cannot work offline. There is no backend.

## How this project is built

TorchBearer is built with agentic coding (Codex), test-first. [AGENTS.md](AGENTS.md) is the specification: new requirements go there first. For new logic, Codex writes the tests first; once they are reviewed and committed, the implementation follows.

## Versioning

Releases follow [Semantic Versioning](https://semver.org/). Every pull request needs exactly one of the labels `major`, `minor` or `patch`; merging it bumps the version, tags it and creates a GitHub release.

### major

The PR includes breaking changes:

- Changes to stored settings or encounter tables that drop or corrupt what users have stored in their browser
- Changes to import or export formats that users have to adapt to
- Changes to rules that change how game masters play, e.g. they have to adapt their playstyle
- Other technical changes that force users to change something (e.g. dropping support for a browser version)

### minor

The PR adds features without breaking anything.

### patch

The PR contains bug fixes, chores, styling or technical changes users do not notice.

## License

[GNU Affero General Public License v3.0](LICENSE)
