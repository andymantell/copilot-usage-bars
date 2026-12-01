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
  .h { text-align: center; opacity: 0.6; font-size: 0.85em; }
  button { font: inherit; color: inherit; background: var(--vscode-button-secondaryBackground); border: 1px solid transparent; border-radius: 4px; padding: 6px 0; cursor: pointer; }
  button:hover:not(:disabled) { background: var(--vscode-button-secondaryHoverBackground); }
  button:disabled { cursor: default; opacity: 0.4; }
  #grid button.off { background: var(--vscode-button-background); color: var(--vscode-button-foreground); opacity: 1; }
  #grid button.weekend { background: transparent; }
  #grid button.bank { background: var(--vscode-charts-purple); color: var(--vscode-button-foreground); }
  #grid button.bank.worked { background: var(--vscode-button-secondaryBackground); color: inherit; border: 1px dashed var(--vscode-charts-purple); }
  #grid button.today { border: 1px solid var(--vscode-focusBorder); }
  .key { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 14px; font-size: 0.85em; }
  .key span { display: inline-flex; align-items: center; gap: 6px; }
  .swatch { display: inline-block; width: 1.2em; height: 1.2em; border-radius: 3px; border: 1px solid transparent; box-sizing: border-box; }
  .swatch.work { background: var(--vscode-button-secondaryBackground); }
  .swatch.off { background: var(--vscode-button-background); }
  .swatch.bank { background: var(--vscode-charts-purple); }
  .swatch.worked { background: var(--vscode-button-secondaryBackground); border: 1px dashed var(--vscode-charts-purple); }
  .swatch.today { border-color: var(--vscode-focusBorder); }
  .legend { margin-top: 10px; opacity: 0.7; font-size: 0.85em; }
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
    <span><i class="swatch off"></i>Day off</span>
    <span><i class="swatch bank"></i>Bank holiday (day off)</span>
    <span><i class="swatch worked"></i>Bank holiday you are working</span>
    <span><i class="swatch today"></i>Today</span>
  </div>
  <div class="legend">Click a working day to mark it as a day off. Bank holidays count as days off; click one to mark it as worked if you are working it, and click again to undo. Weekends and past days are not selectable.</div>
<script nonce="${nonce}">
  const api = acquireVsCodeApi();
  let st = { today: '', bank: new Set(), worked: new Set(), off: new Set() };
  let view = new Date();
  view.setDate(1);
  const pad = (n) => String(n).padStart(2, '0');
  const key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const title = document.getElementById('title');
  const grid = document.getElementById('grid');

  function render() {
    title.textContent = view.toLocaleString('en-GB', { month: 'long', year: 'numeric' });
    grid.replaceChildren();
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((n) => {
      const h = document.createElement('div');
      h.className = 'h';
      h.textContent = n;
      grid.appendChild(h);
    });
    const lead = (view.getDay() + 6) % 7;
    for (let i = 0; i < lead; i++) grid.appendChild(document.createElement('div'));
    const count = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    for (let n = 1; n <= count; n++) {
      const d = new Date(view.getFullYear(), view.getMonth(), n);
      const k = key(d);
      const weekend = d.getDay() === 0 || d.getDay() === 6;
      const bank = !weekend && st.bank.has(k);
      const off = st.off.has(k);
      const b = document.createElement('button');
      b.textContent = n;
      if (weekend) b.classList.add('weekend');
      if (off) b.classList.add('off');
      else if (bank) {
        const worked = st.worked.has(k);
        b.classList.add('bank');
        if (worked) b.classList.add('worked');
        b.title = worked ? 'Bank holiday (working) - click to make it a day off' : 'Bank holiday - click if you are working it';
      }
      if (k === st.today) b.classList.add('today');
      if (weekend || k < st.today) b.disabled = true;
      else b.onclick = () => api.postMessage({ type: 'toggle', date: k });
      grid.appendChild(b);
    }
  }

  document.getElementById('prev').onclick = () => { view.setMonth(view.getMonth() - 1); render(); };
  document.getElementById('next').onclick = () => { view.setMonth(view.getMonth() + 1); render(); };
  document.getElementById('now').onclick = () => { view = new Date(); view.setDate(1); render(); };

  window.addEventListener('message', (e) => {
    if (e.data.type !== 'state') return;
    st = { today: e.data.today, bank: new Set(e.data.bank), worked: new Set(e.data.worked), off: new Set(e.data.off) };
    render();
  });
  api.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}

module.exports = { calendarHtml };
