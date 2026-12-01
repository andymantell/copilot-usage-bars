# Copilot Usage Bars

VS Code extension adding two status bar progress bars for GitHub Copilot premium requests:

- **Monthly usage** — share of this month's premium request allowance used so far. Hover for used, total,
  remaining and the reset date.
- **Daily limit** — usage today against an even share of what was left at the start of the day, spread over
  the working days remaining this month. Text turns from green to red as the day's budget is used, with an
  error background once it is exceeded.

Working days follow your standard working week (Monday to Friday by default), minus UK bank holidays
(from `gov.uk`) and any days off you book. Set all of this in the Days Off Calendar: click weekday headings
to change your standard week, and click dates to book leave or to mark a rest day or bank holiday you are working.
Click either bar to refresh.

## Install

Download the `.vsix` from the latest release on the repository's GitHub Releases page, then either run
`code --install-extension copilot-usage-bars-<version>.vsix`, or in VS Code use
**Extensions: Install from VSIX...**.

Installs from a `.vsix` don't auto-update; install a newer release the same way.

On first start the bars show **Copilot usage** with a sign-in icon. Click it and sign in with the GitHub
account that has your Copilot licence.

## Commands

All are in the Command Palette under **Copilot Usage Bars**:

| Command | Does |
|---------|------|
| Refresh | Fetch usage now |
| Sign in to GitHub | Prompt for GitHub sign-in |
| Days Off Calendar | Set your standard working week, book days off, and mark rest days or bank holidays you are working |
| Add Days Off | Add a day (`YYYY-MM-DD`) or range (`YYYY-MM-DD/YYYY-MM-DD`) |
| Remove Days Off | Remove registered days off |
| Show Log | Open the output log. Set its level to Debug (gear icon in the Output panel) to include the raw quota response |

## Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `copilotUsageBars.alignment` | `right` | Status bar side: `left` or `right` |
| `copilotUsageBars.priority` | `0` | Position within that side; higher is further left |
| `copilotUsageBars.refreshMinutes` | `5` | Poll interval |
| `copilotUsageBars.quotaKey` | `premium_interactions` | Quota to track. Available keys are in the log |
| `copilotUsageBars.bankHolidayRegion` | `england-and-wales` | Also `scotland` or `northern-ireland` |
| `copilotUsageBars.workingDays` | `["mon", ..., "fri"]` | Standard working week, set from the calendar headings |
| `copilotUsageBars.extraDaysOff` | `[]` | Days off, edited by the days off commands. Past entries are removed automatically |
| `copilotUsageBars.extraWorkingDays` | `[]` | Rest days or bank holidays you are working, toggled from the calendar. Past entries are removed automatically |

Open windows share one reading, so GitHub is called about once per interval however many windows are open.
Clicking a bar fetches a new reading if the shared one is over a minute old; focusing a window picks up
readings fetched by other windows.

## Privacy and limitations

- Usage comes from `https://api.github.com/copilot_internal/user`, called with your GitHub token from VS Code's
  built-in GitHub sign-in. The endpoint is internal to GitHub and undocumented, so it may change or stop working.
- Bank holidays are fetched from `https://www.gov.uk/bank-holidays.json` and cached for a week.
- The daily baseline is the last reading from an earlier day, so usage between your last reading one day
  and your first the next (e.g. over a weekend) counts towards the next day.

## Development

Press **F5** (Run Extension) to open an Extension Development Host window running this source. In that
window the local source replaces any installed release; other windows are unaffected. Changes need the
development window reloaded (**Developer: Reload Window**).

Run the unit tests (Node 22) with:

```powershell
node --test
```

## Build locally

```powershell
npx --yes @vscode/vsce package --allow-missing-repository
code --install-extension copilot-usage-bars-<version>.vsix --force
```

## CI and releases

- `.github/workflows/build.yml` packages the extension on every push to `main` and on pull requests,
  and uploads the `.vsix` as a workflow artifact.
- `.github/workflows/release.yml` runs when a `vX.Y.Z` tag is pushed, including tags created by
  publishing a release in the GitHub UI. It sets the version in `package.json` to match the tag (in CI
  only, not committed), packages the extension and attaches the `.vsix` to the tag's GitHub release,
  creating the release if it doesn't exist. Add the release to `CHANGELOG.md` first, then either publish a
  release in the GitHub UI, or:

  ```powershell
  git tag v0.1.0
  git push origin v0.1.0
  ```
