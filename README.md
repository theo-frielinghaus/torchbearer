# torchbearer

Small, light-weight PWA that helps you run your Shadowdark games.

This application is done with agentic coding (Claude Code) in TDD.
If new requirements/feats should be added the Claude.MD needs to be updated first.
For new features Claude is setup to add tests first. The tests are the req. specs.
After reviewing and commiting the tests, the implementation follows.

## Semantic Versioning:

-- use according tags for PRs.

### major

The PR includes breaking changes:

- Changes to settings that might remove user local storage silently or corrupt it
- Changes to import/export formats so users have to adapt
- Changes to business rules that affect user interactions e.g. Game Master have adapt their playstyle.
- Further technical changes that might force user to update or change something (e.g. unsupported Browser Version)

### minor

The PR includes new features that are non-breaking.

### patch

The PR includes bugfixes, chores, styling or general non-breaking technical changes that are invisible for user.
