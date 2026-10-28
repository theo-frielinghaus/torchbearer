# TorchBearer

A small web app for game masters running a live [Shadowdark](https://www.thearcanelibrary.com/pages/shadowdark) session at the table. Built for a phone held in one hand.

TorchBearer is not a campaign manager: session data lives only in the open tab and is gone after a reload. Only settings and encounter tables are kept in the browser.

## Features

Three modules. Each can be switched off in the settings and works without the others.

- **Torch timer**: real-time countdown for the light source, 60 minutes or 30 minutes (blitz), with pause and corrections. When the torch goes out, it is dark and the danger level is deadly.
- **Round tracker**: rounds, danger level, combat mode, effects that count down, notes, undo, and the encounter check (d6 every few rounds, depending on the danger level). Notes export to the clipboard or a `.txt` file.
- **Encounter generator**: rolls on your own encounter tables (any dice) together with group size, distance, reaction and activity. One-shot entries are struck through once they happen. Tables are edited in the settings.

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

`npm run build` writes a static single-page app to `build/`. Any static file host works; requests for unknown paths must fall back to `index.html`. There is no backend.

## How this project is built

TorchBearer is built with agentic coding (Claude Code), test-first. [CLAUDE.md](CLAUDE.md) is the specification: new requirements go there first. For new logic, Claude writes the tests first; once they are reviewed and committed, the implementation follows.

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
