# Review

Outstanding review items. The extension is shared as a `.vsix` from this repository's GitHub releases, not published to the Marketplace. Items are removed once implemented.

## Correctness improvements

14. **`refreshMinutes` needs a reload.** Restart the interval when the setting changes.
16. **Setting scope.** Pruning and calendar toggles write only to user (Global) settings, so `extraDaysOff` entries in workspace settings are never pruned. Mark `extraDaysOff` and `bankHolidayRegion` as `"scope": "application"`.
17. **Noisy log.** The full quota snapshot is logged on every poll, indefinitely. Use `createOutputChannel(name, { log: true })` and log the snapshot at debug level.

## Code quality

18. **Tests.** Move the pure helpers (`workingDaysLeft`, `expandEntry`, the range merging in `toggleDay`, `bar`, `pastel`) into their own module and unit test them with `node --test`. The range merging and the month-end and reset-date edge cases carry the most risk.
19. **`refresh()` length.** At about 100 lines, it should be split into fetch, compute, baseline and render steps.
20. **Command titles.** Use the `"category": "Copilot Usage Bars"` field instead of prefixing every title.
21. **Webview.** The CSP, nonce and message validation are good. Also add `localResourceRoots: []`.

## Naming

- **Trademark.** "Copilot" is a GitHub/Microsoft trademark. A name like "Usage Pacer for Copilot", with "for" before the trademark, is the safer pattern.

## Manifest gaps

- Add a `CHANGELOG.md` and an `icon` (128×128 PNG).
- Add `repository` and `keywords`.
- Add `"capabilities": { "untrustedWorkspaces": { "supported": true }, "virtualWorkspaces": true }`.