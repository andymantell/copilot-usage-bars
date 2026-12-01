# Review

Outstanding review items. The extension is shared as a `.vsix` from this repository's GitHub releases, not published to the Marketplace. Items are removed once implemented.

## Code quality

19. **`refresh()` length.** At about 100 lines, it should be split into fetch, compute, baseline and render steps.
20. **Command titles.** Use the `"category": "Copilot Usage Bars"` field instead of prefixing every title.
21. **Webview.** The CSP, nonce and message validation are good. Also add `localResourceRoots: []`.

## Naming

- **Trademark.** "Copilot" is a GitHub/Microsoft trademark. A name like "Usage Pacer for Copilot", with "for" before the trademark, is the safer pattern.

## Manifest gaps

- Add a `CHANGELOG.md` and an `icon` (128×128 PNG).
- Add `repository` and `keywords`.
- Add `"capabilities": { "untrustedWorkspaces": { "supported": true }, "virtualWorkspaces": true }`.
