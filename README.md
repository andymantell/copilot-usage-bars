# Copilot Usage Bars

A VS Code extension that shows how much of your GitHub Copilot premium request allowance you have used,
and paces it across the working days left before it resets.

![Status bar showing the monthly usage and daily limit bars](docs/images/statusbar.png)

Two bars sit in the status bar:

- **Monthly usage**: how much of this period's premium request allowance you have used.
- **Daily limit**: how much of today's fair share you have used. Today's share is what you had left at the
  start of the day, divided by the working days left before your allowance resets.

## Contents

- [Install](#install)
- [Monthly usage](#monthly-usage)
- [Daily limit](#daily-limit)
- [Working pattern and days off](#working-pattern-and-days-off)
- [Signing in and other states](#signing-in-and-other-states)
- [When usage refreshes](#when-usage-refreshes)
- [Commands](#commands)
- [Settings](#settings)
- [Privacy and limitations](#privacy-and-limitations)
- [Development](#development)

## Install

1. Download the `.vsix` from the latest release on this repository's GitHub Releases page.
2. Either run `code --install-extension copilot-usage-bars-<version>.vsix`, or in VS Code run
   **Extensions: Install from VSIX...** from the Command Palette.
3. Click **Copilot usage** in the status bar and sign in with the GitHub account that has your Copilot licence.

Installs from a `.vsix` don't auto-update. To upgrade, install a newer release the same way.

The extension runs on your own machine, including in Remote SSH, WSL and Dev Container windows, so you only
need to install it once.

## Monthly usage

![Monthly usage tooltip](docs/images/tooltip-month.png)

The bar shows the percentage of your allowance used. Hover for the number used, the total, what's left and
the date your allowance resets. The bar turns red once the allowance is used up.

If GitHub only reports a percentage for your plan, figures are shown as percentages instead of request counts.

## Daily limit

![Daily limit tooltip](docs/images/tooltip-day.png)

The bar compares what you have used today with today's budget:

- **Today's budget** is what you had left at the start of the day, divided by the working days left until your
  allowance resets, including today if it's a working day.
- **Start of the day** is the last reading taken before today. Usage while VS Code was closed, such as over a
  weekend, counts towards today.
- **Working days** follow your [working pattern](#working-pattern-and-days-off).

The text colour moves from green to red as you use the day's budget, and the bar turns red once you go over it:

![Daily limit at 10%, 42% and 135% of the day's budget](docs/images/daily-states.png)

Going over one day just leaves a smaller share for the days that follow; nothing is blocked.

## Working pattern and days off

Run **Copilot Usage Bars: Days Off Calendar** to open the calendar:

![Days Off Calendar](docs/images/calendar.png)

- **Standard working week**: click a weekday heading to switch it between a working day and a rest day.
  The default is Monday to Friday. Rest days are greyed out.
- **Days off**: click a working day to book it off (blue). Click again to undo.
- **Bank holidays** (purple) count as days off. They come from gov.uk for your chosen UK region.
- **Working on a day that would be off**: click a rest day or bank holiday to mark it as worked (dashed
  border). Click again to undo.
- Past days can't be changed, and past entries are removed from your settings automatically.

Changes update the daily limit straight away. You can also add days off by typing them, with
**Add Days Off** (a single `YYYY-MM-DD` or a range `YYYY-MM-DD/YYYY-MM-DD`), and remove them with
**Remove Days Off**.

## Signing in and other states

![Sign-in prompt in the status bar](docs/images/signin.png)

- **Not signed in**: the bar shows **Copilot usage** with a sign-in icon. Click it to sign in with VS Code's
  built-in GitHub sign-in.
- **Sign-in rejected**: if GitHub rejects your token (for example, it has been revoked), the bar asks you to
  sign in again. Scheduled refreshes don't retry the rejected token in the meantime.
- **Unlimited plans**: if your plan has no premium request limit, the bar says so and the daily limit is hidden.

  ![Unlimited plan note in the status bar](docs/images/unlimited.png)

- **Errors**: if a refresh fails, the bar shows a warning icon. Hover for the error and run **Show Log** for
  details. Requests time out after 15 seconds.

## When usage refreshes

- Every `refreshMinutes` minutes (5 by default).
- When you click either bar, if the last reading is over a minute old.
- When you sign in or out of GitHub.
- When settings change.

All open VS Code windows share one reading, so GitHub is called about once per interval however many
windows you have open. Focusing a window picks up a reading fetched by another window.

GitHub's usage figures can lag behind your actual use, so the bars may not move straight after a chat.

## Commands

All are in the Command Palette under **Copilot Usage Bars**:

| Command | What it does |
|---------|--------------|
| Refresh | Fetch usage now (same as clicking a bar) |
| Sign in to GitHub | Sign in, or sign in again after GitHub rejected your token |
| Days Off Calendar | Set your working week, book days off, and mark rest days or bank holidays you are working |
| Add Days Off | Add a day (`YYYY-MM-DD`) or range (`YYYY-MM-DD/YYYY-MM-DD`) |
| Remove Days Off | Remove booked days off |
| Show Log | Open the output log. Set its level to Debug (gear icon in the Output panel) to include the full quota response |

## Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `copilotUsageBars.alignment` | `right` | Status bar side: `left` or `right` |
| `copilotUsageBars.priority` | `0` | Position within that side; higher is further left |
| `copilotUsageBars.refreshMinutes` | `5` | How often to fetch usage |
| `copilotUsageBars.quotaKey` | `premium_interactions` | Quota to track. The log lists the quotas available on your plan |
| `copilotUsageBars.bankHolidayRegion` | `england-and-wales` | Also `scotland` or `northern-ireland` |
| `copilotUsageBars.workingDays` | `["mon", ..., "fri"]` | Standard working week, set from the calendar headings |
| `copilotUsageBars.extraDaysOff` | `[]` | Booked days off, edited from the calendar and the days off commands |
| `copilotUsageBars.extraWorkingDays` | `[]` | Rest days or bank holidays you are working, edited from the calendar |

All settings apply without a reload. The working pattern settings (`bankHolidayRegion`, `workingDays`,
`extraDaysOff`, `extraWorkingDays`) can only be set in user settings, not workspace settings.

## Privacy and limitations

- Usage comes from `https://api.github.com/copilot_internal/user`, called with your GitHub token from VS Code's
  built-in GitHub sign-in. The endpoint is internal to GitHub and undocumented, so it may change or stop working.
- Bank holidays are fetched from `https://www.gov.uk/bank-holidays.json` and cached for a week. If the fetch
  fails, the cached list is used.
- Only UK bank holidays are supported.
- Readings, the cached bank holidays and the start-of-day figure are kept in VS Code's extension storage on
  your machine. Nothing is sent anywhere else.

## Development

Press **F5** (Run Extension) to open an Extension Development Host window running this source. In that
window the local source replaces any installed release; other windows are unaffected. Changes need the
development window reloaded (**Developer: Reload Window**).

Run the unit tests (Node 22) with:

```powershell
node --test
```

### Build locally

```powershell
npx --yes @vscode/vsce package --allow-missing-repository
code --install-extension copilot-usage-bars-<version>.vsix --force
```

### CI and releases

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

### Screenshots

The screenshots in `docs/images` are mock-ups: bar text, colours and tooltips come from running the extension
against a stubbed VS Code API, drawn in a VS Code dark theme status bar. The calendar is the real webview HTML.
