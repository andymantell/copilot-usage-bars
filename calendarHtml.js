function calendarHtml(nonce) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<style nonce="${nonce}">
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 16px; }
  .nav { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
  #title { min-width: 11em; text-align: center; font-size: 1.2em; }
  #grid { display: grid; grid-template-columns: repeat(7, 3em); gap: 4px; }
  button { font: inherit; color: inherit; background: var(--vscode-button-secondaryBackground); border: 1px solid transparent; border-radius: 4px; padding: 6px 0; cursor: pointer; }
  button:hover:not(:disabled) { background: var(--vscode-button-secondaryHoverBackground); }
  button:disabled { cursor: default; opacity: 0.4; }
  #grid button.h { font-size: 0.85em; padding: 3px 0; }
  #grid button.h.rest, #grid button.rest { background: transparent; opacity: 0.3; }
  #grid button.rest:hover:not(:disabled) { opacity: 0.7; }
  #grid button.rest:disabled { opacity: 0.15; }
  #grid button.off { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
  #grid button.bank { background: var(--vscode-charts-purple); color: var(--vscode-button-foreground); }
  #grid button.extra { border: 1px dashed var(--vscode-foreground); }
  #grid button.extra.on-bank { border-color: var(--vscode-charts-purple); }
  #grid button.today { border: 1px solid var(--vscode-focusBorder); }
  .key { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 14px; font-size: 0.85em; }
  .key span { display: inline-flex; align-items: center; gap: 6px; }
  .swatch { display: inline-block; width: 1.2em; height: 1.2em; border-radius: 3px; border: 1px solid transparent; box-sizing: border-box; }
  .swatch.work { background: var(--vscode-button-secondaryBackground); }
  .swatch.rest { border-color: var(--vscode-foreground); opacity: 0.3; }
  .swatch.off { background: var(--vscode-button-background); }
  .swatch.bank { background: var(--vscode-charts-purple); }
  .swatch.extra { background: var(--vscode-button-secondaryBackground); border: 1px dashed var(--vscode-foreground); }
  .swatch.today { border-color: var(--vscode-focusBorder); }
  .legend { margin-top: 10px; opacity: 0.7; font-size: 0.85em; max-width: 40em; }
  .legend p { margin: 4px 0; }
</style>
</head>
<body>
  <div class="nav">
    <button id="prev">&lt;</button>
    <div id="title"></div>
    <button id="next">&gt;</button>
    <button id="now">Today</button>
  </div>
  <div id="grid"></div>
  <div class="key">
    <span><i class="swatch work"></i>Working day</span>
    <span><i class="swatch rest"></i>Rest day</span>
    <span><i class="swatch off"></i>Day off</span>
    <span><i class="swatch bank"></i>Bank holiday</span>
    <span><i class="swatch extra"></i>Working on a rest day or bank holiday</span>
    <span><i class="swatch today"></i>Today</span>
  </div>
  <div class="legend">
    <p>Click a weekday heading to set your standard working week.</p>
    <p>Click a date to switch it between working and off: book leave, or mark a rest day or bank holiday you are working. Click again to undo. Past days can't be changed.</p>
  </div>
<script nonce="${nonce}">
  const api = acquireVsCodeApi();
  let st = { today: '', workingDays: new Set(), bank: new Set(), extraWorking: new Set(), off: new Set() };
  let view = new Date();
  view.setDate(1);
  const pad = (n) => String(n).padStart(2, '0');
  const key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const title = document.getElementById('title');
  const grid = document.getElementById('grid');

  function render() {
    title.textContent = view.toLocaleString('en-GB', { month: 'long', year: 'numeric' });
    grid.replaceChildren();
    const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].forEach((day) => {
      const h = document.createElement('button');
      const working = st.workingDays.has(day);
      h.className = 'h' + (working ? '' : ' rest');
      h.textContent = day[0].toUpperCase() + day.slice(1);
      h.title = working ? 'Working day - click to make it a rest day' : 'Rest day - click to make it a working day';
      h.onclick = () => api.postMessage({ type: 'toggleWeekday', day });
      grid.appendChild(h);
    });
    const lead = (view.getDay() + 6) % 7;
    for (let i = 0; i < lead; i++) grid.appendChild(document.createElement('div'));
    const count = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    for (let n = 1; n <= count; n++) {
      const d = new Date(view.getFullYear(), view.getMonth(), n);
      const k = key(d);
      const rest = !st.workingDays.has(WEEKDAYS[d.getDay()]);
      const bank = st.bank.has(k);
      const b = document.createElement('button');
      b.textContent = n;
      if (st.off.has(k)) {
        b.classList.add('off');
        b.title = 'Day off';
      } else if ((rest || bank) && st.extraWorking.has(k)) {
        b.classList.add('extra');
        if (bank) b.classList.add('on-bank');
        b.title = (bank ? 'Bank holiday' : 'Rest day') + ', working';
      } else if (bank) {
        b.classList.add('bank');
        b.title = 'Bank holiday';
      } else if (rest) {
        b.classList.add('rest');
        b.title = 'Rest day';
      }
      if (k === st.today) b.classList.add('today');
      if (k < st.today) b.disabled = true;
      else b.onclick = () => api.postMessage({ type: 'toggle', date: k });
      grid.appendChild(b);
    }
  }

  document.getElementById('prev').onclick = () => { view.setMonth(view.getMonth() - 1); render(); };
  document.getElementById('next').onclick = () => { view.setMonth(view.getMonth() + 1); render(); };
  document.getElementById('now').onclick = () => { view = new Date(); view.setDate(1); render(); };

  window.addEventListener('message', (e) => {
    if (e.data.type !== 'state') return;
    st = { today: e.data.today, workingDays: new Set(e.data.workingDays), bank: new Set(e.data.bank), extraWorking: new Set(e.data.extraWorking), off: new Set(e.data.off) };
    render();
  });
  api.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}

module.exports = { calendarHtml };
