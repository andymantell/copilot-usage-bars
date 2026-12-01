const vscode = require('vscode');
const { randomBytes } = require('crypto');
const { calendarHtml } = require('./calendarHtml');

const BAR_WIDTH = 10;
const HOLIDAY_TTL_MS = 7 * 24 * 3600 * 1000;
const MIN_REFRESH_MS = 60_000;
const FETCH_TIMEOUT_MS = 15_000;
const NON_BUDGET_KEYS = new Set(['chat', 'completions']);

function bar(frac) {
  const n = Math.round(Math.max(0, Math.min(1, frac)) * BAR_WIDTH);
  return '▰'.repeat(n) + '▱'.repeat(BAR_WIDTH - n);
}

function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const CALENDAR_KEYS = ['workingDays', 'extraDaysOff', 'extraWorkingDays', 'bankHolidayRegion'];

// cal: { workingDays: Set<'mon'..>, bank: Set<date>, extraWorking: Set<date>, extraOff: Set<date> }
function isWorkingDay(d, cal) {
  const k = ymd(d);
  if (cal.extraOff.has(k)) return false;
  if (cal.extraWorking.has(k)) return true;
  return cal.workingDays.has(WEEKDAYS[d.getDay()]) && !cal.bank.has(k);
}

// Counts today if it is a working day, up to the day before the quota resets.
// Falls back to month end when the reset date is missing, unparseable or not in the future.
function workingDaysLeft(now, cal, resetDate) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const reset = resetDate && parseDate(String(resetDate).slice(0, 10));
  const end = reset && reset > today ? new Date(reset.getFullYear(), reset.getMonth(), reset.getDate() - 1)
    : new Date(now.getFullYear(), now.getMonth() + 1, 0);
  let n = 0;
  for (const d = new Date(today); d <= end; d.setDate(d.getDate() + 1)) {
    if (isWorkingDay(d, cal)) n++;
  }
  return n;
}

function resetLabel(now, resetDate) {
  const reset = resetDate && parseDate(String(resetDate).slice(0, 10));
  return reset && reset > now ? `until reset on ${ymd(reset)}` : 'this month';
}

const fmt = (n) => Math.round(n).toLocaleString('en-GB');

function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// Hue sweeps green (120) to red (0) as frac goes 0 to 1.
const pastel = (frac) => hslToHex(120 * (1 - Math.max(0, Math.min(1, frac))), 55, 78);

function parseDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : undefined;
}

// Accepts "YYYY-MM-DD" or "YYYY-MM-DD/YYYY-MM-DD"; returns [] if invalid.
function expandEntry(entry) {
  const [a, b = a] = String(entry).split('/').map((s) => s.trim());
  const start = parseDate(a);
  const end = parseDate(b);
  if (!start || !end || end < start) return [];
  const days = [];
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) days.push(ymd(d));
  return days;
}

function activate(context) {
  const cfg = () => vscode.workspace.getConfiguration('copilotUsageBars');
  const out = vscode.window.createOutputChannel('Copilot Usage Bars', { log: true });

  let monthItem;
  let dayItem;
  let dayVisible = true;
  // Alignment and priority are fixed at creation, so position changes recreate the items, carrying their state over.
  function createItems() {
    const align = cfg().get('alignment') === 'left' ? vscode.StatusBarAlignment.Left : vscode.StatusBarAlignment.Right;
    const priority = cfg().get('priority');
    const prev = [monthItem, dayItem];
    monthItem = vscode.window.createStatusBarItem('copilotUsageBars.month', align, priority);
    // Higher priority sits further left on both sides; the fraction keeps the pair adjacent.
    dayItem = vscode.window.createStatusBarItem('copilotUsageBars.day', align, priority - 0.001);
    monthItem.name = 'Copilot monthly usage';
    dayItem.name = 'Copilot daily limit';
    monthItem.text = 'Monthly usage …';
    dayItem.text = 'Daily limit …';
    monthItem.command = dayItem.command = 'copilotUsageBars.refresh';
    [monthItem, dayItem].forEach((it, i) => {
      const old = prev[i];
      if (old) {
        for (const k of ['text', 'tooltip', 'color', 'backgroundColor', 'command']) it[k] = old[k];
        old.dispose();
      }
    });
    monthItem.show();
    if (dayVisible) dayItem.show();
  }
  createItems();
  context.subscriptions.push(out, { dispose: () => { monthItem.dispose(); dayItem.dispose(); } });

  let busy = false;
  let latest;
  let authRejected = false;
  let loggedQuotas;

  async function bankHolidays() {
    const region = cfg().get('bankHolidayRegion');
    let data = context.globalState.get('bankHolidays');
    if (!data || Date.now() - data.at > HOLIDAY_TTL_MS) {
      try {
        const r = await fetch('https://www.gov.uk/bank-holidays.json', { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        const byRegion = {};
        for (const [k, v] of Object.entries(j)) byRegion[k] = v.events.map((e) => e.date);
        data = { at: Date.now(), byRegion };
        await context.globalState.update('bankHolidays', data);
      } catch (e) {
        out.warn(`bank holiday fetch failed: ${e.message}${data ? ' (using stale cache)' : ''}`);
      }
    }
    return data?.byRegion?.[region] ?? [];
  }

  function extraOffDays() {
    return (cfg().get('extraDaysOff') ?? []).flatMap(expandEntry);
  }

  function extraWorkingDays() {
    return (cfg().get('extraWorkingDays') ?? []).filter((d) => parseDate(d));
  }

  function workingWeekdays() {
    return (cfg().get('workingDays') ?? []).filter((d) => WEEKDAYS.includes(d));
  }

  async function workCalendar() {
    return {
      workingDays: new Set(workingWeekdays()),
      bank: new Set(await bankHolidays()),
      extraWorking: new Set(extraWorkingDays()),
      extraOff: new Set(extraOffDays()),
    };
  }

  async function setExtraOffDays(days) {
    const invalid = (cfg().get('extraDaysOff') ?? []).filter((e) => !expandEntry(e).length);
    const ranges = [];
    for (const d of [...days].sort()) {
      const last = ranges[ranges.length - 1];
      const next = last && parseDate(last.end);
      if (next) next.setDate(next.getDate() + 1);
      if (next && ymd(next) === d) last.end = d;
      else ranges.push({ start: d, end: d });
    }
    const entries = ranges.map((r) => (r.start === r.end ? r.start : `${r.start}/${r.end}`));
    await cfg().update('extraDaysOff', [...invalid, ...entries], vscode.ConfigurationTarget.Global);
  }

  async function toggleDay(date) {
    const d = parseDate(date);
    if (!d || date < ymd(new Date())) return;
    const cal = await workCalendar();
    // Off by default: not in the standard week, or a bank holiday.
    const defaultOff = !cal.workingDays.has(WEEKDAYS[d.getDay()]) || cal.bank.has(date);
    let offChanged = false;
    if (isWorkingDay(d, cal)) {
      if (defaultOff) cal.extraWorking.delete(date);
      else {
        cal.extraOff.add(date);
        offChanged = true;
      }
    } else {
      offChanged = cal.extraOff.delete(date);
      // A booked day off on a day that is off anyway reverts to the default first.
      if (defaultOff && !offChanged) cal.extraWorking.add(date);
    }
    // Overrides that now match the default are redundant.
    if (!defaultOff) cal.extraWorking.delete(date);
    if (offChanged) await setExtraOffDays(cal.extraOff);
    await cfg().update('extraWorkingDays', [...cal.extraWorking].sort(), vscode.ConfigurationTarget.Global);
  }

  async function toggleWeekday(day) {
    if (!WEEKDAYS.includes(day)) return;
    const days = new Set(workingWeekdays());
    if (!days.delete(day)) days.add(day);
    if (!days.size) return;
    await cfg().update('workingDays', WEEKDAYS.filter((w) => days.has(w)), vscode.ConfigurationTarget.Global);
  }

  let calendarPanel;
  function openCalendar() {
    if (calendarPanel) {
      calendarPanel.reveal();
      return;
    }
    const panel = vscode.window.createWebviewPanel('copilotUsageBarsCalendar', 'Copilot Days Off', vscode.ViewColumn.Active, { enableScripts: true });
    calendarPanel = panel;
    panel.webview.html = calendarHtml(randomBytes(16).toString('hex'));
    const post = async () =>
      panel.webview.postMessage({
        type: 'state',
        today: ymd(new Date()),
        workingDays: workingWeekdays(),
        bank: await bankHolidays(),
        extraWorking: extraWorkingDays(),
        off: extraOffDays(),
      });
    const cfgSub = vscode.workspace.onDidChangeConfiguration((e) => {
      if (CALENDAR_KEYS.some((k) => e.affectsConfiguration(`copilotUsageBars.${k}`))) post();
    });
    panel.webview.onDidReceiveMessage((m) => {
      if (m.type === 'ready') post();
      else if (m.type === 'toggle') toggleDay(m.date);
      else if (m.type === 'toggleWeekday') toggleWeekday(m.day);
    });
    panel.onDidDispose(() => {
      cfgSub.dispose();
      calendarPanel = undefined;
    });
  }

  async function pruneDaysOff() {
    const list = cfg().get('extraDaysOff') ?? [];
    const today = ymd(new Date());
    // Unparseable entries are kept so they stay visible in settings.
    const kept = list.filter((e) => {
      const days = expandEntry(e);
      return !days.length || days[days.length - 1] >= today;
    });
    if (kept.length !== list.length) {
      await cfg().update('extraDaysOff', kept, vscode.ConfigurationTarget.Global);
    }
    const worked = cfg().get('extraWorkingDays') ?? [];
    const keptWorked = worked.filter((d) => !parseDate(d) || d >= today);
    if (keptWorked.length !== worked.length) {
      await cfg().update('extraWorkingDays', keptWorked, vscode.ConfigurationTarget.Global);
    }
  }

  async function addDaysOff() {
    const v = await vscode.window.showInputBox({
      prompt: 'Day off (YYYY-MM-DD) or range (YYYY-MM-DD/YYYY-MM-DD)',
      placeHolder: ymd(new Date()),
      validateInput: (t) => (expandEntry(t).length ? undefined : 'Use YYYY-MM-DD or START/END, END on or after START'),
    });
    if (!v) return;
    const entry = v.split('/').map((s) => s.trim()).join('/');
    const list = cfg().get('extraDaysOff') ?? [];
    if (list.includes(entry)) return;
    await cfg().update('extraDaysOff', [...list, entry].sort(), vscode.ConfigurationTarget.Global);
  }

  async function removeDaysOff() {
    const list = cfg().get('extraDaysOff') ?? [];
    if (!list.length) {
      vscode.window.showInformationMessage('No extra days off registered.');
      return;
    }
    const picked = await vscode.window.showQuickPick(list, { canPickMany: true, placeHolder: 'Select entries to remove' });
    if (!picked?.length) return;
    await cfg().update('extraDaysOff', list.filter((x) => !picked.includes(x)), vscode.ConfigurationTarget.Global);
  }

  async function getToken(interactive) {
    const options = !interactive ? { silent: true }
      : authRejected ? { forceNewSession: { detail: 'GitHub rejected the previous sign-in for Copilot usage.' } }
      : { createIfNone: true };
    try {
      const session = await vscode.authentication.getSession('github', ['user:email'], options);
      return session?.accessToken;
    } catch (e) {
      // Thrown when the user cancels the sign-in prompt.
      out.warn(`sign-in failed: ${e.message}`);
      return undefined;
    }
  }

  function showSignIn(tip) {
    showMessage('$(sign-in) Copilot usage', tip);
    monthItem.command = 'copilotUsageBars.signIn';
  }

  function pickSnapshot(data) {
    const snaps = data.quota_snapshots ?? {};
    const key = cfg().get('quotaKey');
    if (snaps[key]) return [key, snaps[key]];
    for (const [k, v] of Object.entries(snaps)) {
      if (!NON_BUDGET_KEYS.has(k) && v && !v.unlimited) return [k, v];
    }
    return [undefined, undefined];
  }

  function showMessage(text, tip) {
    for (const it of [monthItem, dayItem]) {
      it.text = text;
      it.tooltip = tip;
      it.backgroundColor = undefined;
      it.color = undefined;
    }
    monthItem.show();
    dayVisible = false;
    latest = undefined;
    dayItem.hide();
  }

  const refreshMs = () => Math.max(1, cfg().get('refreshMinutes')) * 60_000;

  // Usage is shared between windows through globalState: a window only calls the API when the
  // shared reading is older than maxAge, so N windows make roughly one call per interval.
  async function refresh({ interactive = false, maxAge = refreshMs() } = {}) {
    if (busy) return;
    busy = true;
    try {
      // A rejected token stays cached by VS Code, so don't retry it until the user signs in again.
      const token = authRejected && !interactive ? undefined : await getToken(interactive);
      if (!token) {
        showSignIn(authRejected ? 'GitHub rejected the sign-in. Click to sign in again' : 'Click to sign in to GitHub');
        return;
      }
      monthItem.command = 'copilotUsageBars.refresh';

      const shared = context.globalState.get('lastFetch');
      let data;
      if (shared && Date.now() - shared.at < Math.max(maxAge, 0)) {
        data = shared.data;
      } else {
        const r = await fetch('https://api.github.com/copilot_internal/user', {
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'User-Agent': 'copilot-usage-bars' },
        });
        if (r.status === 401 || r.status === 403) {
          authRejected = true;
          await context.globalState.update('lastFetch', undefined);
          out.warn(`copilot_internal/user returned HTTP ${r.status}; sign-in needed`);
          showSignIn(
            `GitHub rejected the sign-in (HTTP ${r.status}). Click to sign in again, with the account that has Copilot.`
          );
          return;
        }
        if (!r.ok) throw new Error(`copilot_internal/user returned HTTP ${r.status}`);
        data = await r.json();
        await context.globalState.update('lastFetch', { at: Date.now(), data });
        out.debug(
          `quota response ${JSON.stringify({
            copilot_plan: data.copilot_plan,
            token_based_billing: data.token_based_billing,
            quota_reset_date: data.quota_reset_date,
            quota_snapshots: data.quota_snapshots,
          })}`
        );
      }
      // Logged once per change at info level, so the available quotaKey values are visible without debug logging.
      const quotas = `plan ${data.copilot_plan ?? 'unknown'}, quotas: ${Object.keys(data.quota_snapshots ?? {}).join(', ') || 'none'}`;
      if (quotas !== loggedQuotas) out.info((loggedQuotas = quotas));
      authRejected = false;

      const [key, snap] = pickSnapshot(data);
      if (!snap || snap.unlimited) {
        // Nothing to pace against, so show a neutral note rather than an error.
        const plan = data.copilot_plan ? ` (plan: ${data.copilot_plan})` : '';
        showMessage(
          snap ? 'Copilot usage: unlimited' : 'Copilot usage: no limit',
          snap
            ? `Your Copilot plan has unlimited "${key}"${plan}, so there is no usage to pace.`
            : `No premium request limit found for your Copilot account${plan}. See "Copilot Usage Bars: Show Log" for the available quotas.`
        );
        return;
      }

      const hasEntitlement = typeof snap.entitlement === 'number' && snap.entitlement > 0;
      const total = hasEntitlement ? snap.entitlement : 100;
      // `remaining`/`percent_remaining` lag behind `credits_used`, so prefer the latter.
      const remaining = hasEntitlement && typeof snap.credits_used === 'number' ? total - snap.credits_used
        : typeof snap.remaining === 'number' ? snap.remaining
        : typeof snap.percent_remaining === 'number' ? (snap.percent_remaining / 100) * total
        : undefined;
      if (remaining === undefined) throw new Error(`Snapshot "${key}" has no remaining/percent_remaining`);
      const unit = hasEntitlement ? '' : '%';
      const used = total - remaining;

      monthItem.text = `Monthly usage ${bar(used / total)} ${Math.round((used / total) * 100)}%`;
      monthItem.tooltip = new vscode.MarkdownString(
        `**Monthly Copilot usage**\n\n${fmt(used)}${unit} of ${fmt(total)}${unit} used, ${fmt(remaining)}${unit} left` +
          (data.quota_reset_date ? `\n\nResets ${data.quota_reset_date}` : '')
      );
      monthItem.backgroundColor = remaining <= 0 ? new vscode.ThemeColor('statusBarItem.errorBackground') : undefined;
      monthItem.show();

      const now = new Date();
      const today = ymd(now);
      let base = context.globalState.get('dayBaseline');
      const last = context.globalState.get('lastReading');
      if (!base || base.date !== today) {
        // Yesterday's final reading is the true start of today; fall back to now on first ever run.
        const start = last && last.remaining >= remaining ? last.remaining : remaining;
        base = { date: today, remaining: start };
        await context.globalState.update('dayBaseline', base);
      } else if (remaining > base.remaining) {
        base = { date: today, remaining };
        await context.globalState.update('dayBaseline', base);
      }
      await context.globalState.update('lastReading', { date: today, remaining });
      latest = { remaining, unit, resetDate: data.quota_reset_date };
      await renderDay();
    } catch (e) {
      out.error(e);
      showMessage('$(warning) Copilot usage', `${e.message}\n\nSee "Copilot Usage Bars: Show Log"`);
    } finally {
      busy = false;
    }
  }

  // Recomputes the daily bar from the last reading, so working pattern changes show without waiting for the API cooldown.
  async function renderDay() {
    if (!latest) return;
    const { remaining, unit, resetDate } = latest;
    const now = new Date();
    const base = context.globalState.get('dayBaseline');
    if (!base || base.date !== ymd(now)) return refresh();
    await pruneDaysOff();
    const cal = await workCalendar();
    const daysLeft = workingDaysLeft(now, cal, resetDate);
    const workingToday = isWorkingDay(now, cal);
    const budget = Math.max(base.remaining, 0) / Math.max(daysLeft, 1);
    const usedToday = Math.max(0, base.remaining - remaining);
    const frac = budget > 0 ? usedToday / budget : usedToday > 0 ? 1 : 0;

    dayItem.text = `Daily limit ${bar(frac)} ${Math.round(frac * 100)}% (${fmt(usedToday)}${unit} / ${fmt(budget)}${unit})`;
    dayItem.tooltip = new vscode.MarkdownString(
      `**Daily limit**\n\n${fmt(usedToday)}${unit} used today of a ${fmt(budget)}${unit} budget\n\n` +
        `Start-of-day remaining ${fmt(base.remaining)}${unit} / ${daysLeft} working day${daysLeft === 1 ? '' : 's'} left ${resetLabel(now, resetDate)}` +
        `${workingToday ? ' (incl. today)' : ' (today is a rest day)'}\n\n` +
        `Today starts from the last reading before today, so usage while VS Code was closed (e.g. over a weekend) counts towards today.`
    );
    dayItem.backgroundColor = frac > 1 ? new vscode.ThemeColor('statusBarItem.errorBackground') : undefined;
    // Over budget: drop the pastel so the theme's error foreground stays legible.
    dayItem.color = frac > 1 ? undefined : pastel(frac);
    dayVisible = true;
    dayItem.show();
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('copilotUsageBars.refresh', () => refresh({ maxAge: MIN_REFRESH_MS })),
    vscode.commands.registerCommand('copilotUsageBars.signIn', () => refresh({ interactive: true, maxAge: 0 })),
    vscode.commands.registerCommand('copilotUsageBars.showLog', () => out.show()),
    vscode.commands.registerCommand('copilotUsageBars.addDaysOff', addDaysOff),
    vscode.commands.registerCommand('copilotUsageBars.removeDaysOff', removeDaysOff),
    vscode.commands.registerCommand('copilotUsageBars.openCalendar', openCalendar),
    // Picks up readings fetched by other windows while this one was in the background.
    vscode.window.onDidChangeWindowState((s) => {
      if (s.focused) refresh();
    }),
    vscode.authentication.onDidChangeSessions((e) => {
      if (e.provider.id !== 'github') return;
      authRejected = false;
      refresh({ maxAge: MIN_REFRESH_MS });
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('copilotUsageBars.alignment') || e.affectsConfiguration('copilotUsageBars.priority')) createItems();
      else if (CALENDAR_KEYS.some((k) => e.affectsConfiguration(`copilotUsageBars.${k}`))) renderDay();
      else if (e.affectsConfiguration('copilotUsageBars.refreshMinutes')) startTimer();
      else if (e.affectsConfiguration('copilotUsageBars')) refresh();
    })
  );

  let timer;
  const startTimer = () => {
    clearInterval(timer);
    timer = setInterval(() => refresh(), refreshMs());
  };
  startTimer();
  context.subscriptions.push({ dispose: () => clearInterval(timer) });

  refresh();
}

function deactivate() {}

module.exports = { activate, deactivate };
