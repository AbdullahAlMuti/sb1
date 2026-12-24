// order_sync_control.js — the small order sync button on eBay Seller Hub.
//
// It keeps no sync state of its own: every tab draws what the engine wrote to
// extension storage, so all tabs always show the same thing. It never starts a sync
// by itself, sends nothing to eBay, and sits in a closed shadow root that eBay's page
// cannot read or click.
(function () {
  'use strict';

  if (window.top !== window || window.SSOrderSyncControl) return;

  const View = window.SSOrderSyncView;
  const KEYS = ['orderSync', 'orderSyncProgress', 'orderSyncControl', 'orderPages'];
  const SIZE = 44;
  const DRAG_FROM = 5;
  const HOURS = [1, 2, 3, 4, 6, 8, 12, 24];
  const MAX_TIMES = 12;
  const ICONS = {
    sync: ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16', 'M8 16H3v5'],
    off: ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16', 'M8 16H3v5', 'M3 3l18 18'],
    check: ['M20 6 9 17l-5-5'],
    alert: ['m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3', 'M12 9v4', 'M12 17h.01'],
    close: ['M18 6 6 18', 'M6 6l12 12'],
  };
  const LOOK_ICON = { idle: 'sync', off: 'off', syncing: 'sync', busy: 'sync', done: 'check', alert: 'alert' };

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; }
    [hidden] { display: none !important; }
    @media print { .root { display: none; } }
    .root { position: fixed; inset: 0; pointer-events: none; z-index: 2147483000; color: #0f172a; font-size: 13px; line-height: 1.5; }
    button, select, input { font: inherit; color: inherit; }
    button { cursor: pointer; }
    :focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }

    .tab { position: absolute; right: 0; display: flex; align-items: center; justify-content: center; gap: 8px;
      height: ${SIZE}px; width: 28px; padding: 0; background: #fff; border: 1px solid #cbd5e1; border-right-width: 0;
      border-radius: 10px 0 0 10px; pointer-events: auto; touch-action: none; user-select: none; white-space: nowrap;
      font-weight: 500; transition: width .15s ease, background-color .15s ease; }
    .left .tab { right: auto; left: 0; border-right-width: 1px; border-left-width: 0; border-radius: 0 10px 10px 0; }
    .tab:hover, .tab:focus-visible, .open .tab { width: ${SIZE}px; }
    .tab.wide { width: auto; padding: 0 14px; }
    .tab.away:not(:hover):not(:focus-visible) { width: 8px; padding: 0; overflow: hidden; }
    .tab.away:not(:hover):not(:focus-visible) > * { visibility: hidden; }
    .dragging .tab { cursor: grabbing; transition: none; border-width: 1px; border-radius: 10px; width: ${SIZE}px; padding: 0; }
    .dragging .label { display: none; }
    svg { width: 18px; height: 18px; flex: none; }
    .tab svg { color: #334155; }
    .tab.off svg { color: #64748b; }
    .tab.off { background: #f1f5f9; }
    .tab.done svg { color: #047857; }
    .tab.alert { background: #fffbeb; border-color: #b45309; }
    .tab.alert svg { color: #b45309; }
    .turn svg { animation: turn 1.2s linear infinite; }
    @keyframes turn { to { transform: rotate(360deg); } }

    .panel { position: absolute; right: 12px; width: 296px; max-width: calc(100vw - 24px); max-height: calc(100vh - 24px);
      overflow: auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 14px 16px;
      box-shadow: 0 8px 24px rgba(15, 23, 42, .14); pointer-events: auto; }
    .left .panel { right: auto; left: 12px; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 36px; }
    h2 { margin: 0; font-size: 14px; font-weight: 600; }
    p { margin: 0; }
    .muted { color: #475569; }
    .lines { margin: 2px 0 12px; }
    .part { border-top: 1px solid #e2e8f0; margin-top: 12px; padding-top: 8px; }
    .order:not([hidden]) + .lines { border-top: 1px solid #e2e8f0; margin-top: 14px; padding-top: 10px; }
    .icon { display: grid; place-items: center; width: 28px; height: 28px; margin-right: -6px; padding: 0; border: 0; border-radius: 6px; background: none; color: #475569; }
    .icon:hover, .plain:hover { background: #f1f5f9; }
    .icon svg { width: 16px; height: 16px; }
    .main, .second { width: 100%; height: 36px; border-radius: 8px; font-weight: 500; }
    .main { background: #2563eb; border: 1px solid #2563eb; color: #fff; }
    .main:hover { background: #1d4ed8; }
    .second { background: #fff; border: 1px solid #cbd5e1; margin-top: 8px; }
    .second:hover { background: #f8fafc; }
    .main.calm:not([aria-disabled=true]) { background: #fff; border-color: #cbd5e1; color: #0f172a; }
    .main.calm:not([aria-disabled=true]):hover { background: #f8fafc; }
    .main:disabled, .main[aria-disabled=true] { background: #e2e8f0; border-color: #e2e8f0; color: #475569; cursor: default; }
    .plain { border: 0; background: none; padding: 4px 6px; margin: 0 -6px; border-radius: 6px; color: #334155; text-align: left; }
    select, input[type=time] { height: 32px; padding: 0 8px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; }
    .switch { appearance: none; position: relative; flex: none; width: 36px; height: 20px; margin: 0; border-radius: 10px; background: #94a3b8; cursor: pointer; }
    .switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left .12s ease; }
    .switch:checked { background: #2563eb; }
    .switch:checked::after { left: 18px; }
    .times { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 8px; }
    .time { display: flex; align-items: center; }
    .time .icon { margin: 0; }
    .consent { margin: 8px 0; font-size: 12px; }
    .error { color: #b91c1c; margin-top: 8px; }
    summary { cursor: pointer; padding: 4px 0; color: #475569; }
    .options { display: flex; flex-direction: column; align-items: flex-start; }
    @media (prefers-reduced-motion: reduce) { .tab, .switch::after { transition: none; } .turn svg { animation: none; } }
  `;

  // ── Small helpers ─────────────────────────────────────────────────────────

  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key.startsWith('aria-') || key === 'role' || key === 'for') node.setAttribute(key, value);
      else node[key] = value;
    }
    node.append(...kids);
    return node;
  }

  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    const attrs = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
    for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
    for (const d of ICONS[name]) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }

  // Only the seller's own hands count: events made by scripts are ignored.
  const on = (node, type, work, options) =>
    node.addEventListener(type, (e) => { if (e.isTrusted) work(e); }, options);

  async function ask(cmd, extra = {}) {
    try {
      return (await chrome.runtime.sendMessage({ action: 'ORDER_SYNC_CONTROL', cmd, ...extra }))
        || { ok: false, error: 'SellerSuit did not answer. Please try again.' };
    } catch (_) {
      return { ok: false, error: 'SellerSuit was updated. Refresh this page and try again.' };
    }
  }

  // ── State ─────────────────────────────────────────────────────────────────

  let data = {};
  let prefs = { side: 'right', y: 0.7 };
  let flash = null;
  let flashTimer = null;
  let checkTimer = null;
  let isOpen = false;
  let error = '';
  let saving = false;
  let loaded = false; // until then we do not know if the seller hid the button
  let orderOpen = false; // this page shows one order
  let draft = null; // the seller's unsaved schedule choices
  let ui = null;

  const saved = () => data.orderSync?.schedule;
  const fromSaved = () => ({
    on: !!saved()?.enabled,
    mode: saved()?.mode || 'interval',
    everyHours: saved()?.everyHours || 6,
    times: saved()?.times?.length ? [...saved().times] : ['09:00'],
  });

  function showFlash(message, ms = 4000) {
    if (!message) return;
    clearTimeout(flashTimer);
    flash = message;
    flashTimer = setTimeout(() => { flash = null; render(); }, ms);
    render();
  }

  function savePrefs(change) {
    prefs = { ...prefs, ...change };
    chrome.storage.local.set({ orderSyncControl: prefs }).catch(() => {});
    render();
  }

  // ── Building it once ──────────────────────────────────────────────────────

  function build() {
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];

    const tab = el('button', { type: 'button', className: 'tab', 'aria-haspopup': 'dialog' });
    const label = el('span', { className: 'label' });
    const close = el('button', { type: 'button', className: 'icon', 'aria-label': 'Close' }, icon('close'));
    const lines = el('div', { className: 'lines muted', role: 'status' });
    const sync = el('button', { type: 'button', className: 'main' });
    const fix = el('button', { type: 'button', className: 'second' });
    const auto = el('input', { type: 'checkbox', className: 'switch', id: 'auto', role: 'switch' });
    const every = el('select', { id: 'every' },
      ...HOURS.map((h) => el('option', { value: String(h) }, h === 1 ? 'Every hour' : `Every ${h} hours`)),
      el('option', { value: 'times' }, 'At set times'));
    const everyRow = el('div', { className: 'row' }, el('label', { for: 'every' }, 'How often'), every);
    const times = el('div', { className: 'times' });
    const consent = el('p', { className: 'consent muted' },
      'When a sync is due, SellerSuit uses your eBay sign-in to download your orders from the last 90 days and saves them to your account. '
      + 'This includes buyer names, usernames and shipping addresses. A tab may open in the background for a few seconds. Chrome has to be open.');
    const save = el('button', { type: 'button', className: 'main' });
    const next = el('p', { className: 'muted' });
    const problem = el('p', { className: 'error', role: 'alert' });
    const schedule = el('div', { className: 'part' },
      el('div', { className: 'row' }, el('label', { for: 'auto' }, 'Automatic sync'), auto),
      everyRow, times, consent, save, next);
    const orderText = el('p', { className: 'consent muted' });
    const agree = el('button', { type: 'button', className: 'main' }, 'Agree and save');
    const refuse = el('button', { type: 'button', className: 'second' });
    const order = el('div', { className: 'part order' }, el('h2', {}, 'Orders you open'), orderText, agree, refuse);
    const orders = el('button', { type: 'button', className: 'plain' }, 'View orders in SellerSuit');
    const swap = el('button', { type: 'button', className: 'plain' });
    const later = el('button', { type: 'button', className: 'plain' }, 'Hide until tomorrow');
    const never = el('button', { type: 'button', className: 'plain', title: 'Turn it back on from the SellerSuit side panel' }, 'Hide on eBay');
    const options = el('details', {}, el('summary', {}, 'Button options'),
      el('div', { className: 'options' }, swap, later, never,
        el('p', { className: 'muted consent' }, 'Hiding the button does not stop automatic sync. You can show it again from the SellerSuit side panel.')));
    const panel = el('div', { className: 'panel', role: 'dialog', 'aria-labelledby': 'title', hidden: true },
      el('div', { className: 'row' }, el('h2', { id: 'title' }, 'Order sync'), close),
      order, lines, sync, fix, problem, schedule,
      el('div', { className: 'part' }, orders, options));
    const box = el('div', { className: 'root' }, tab, panel);
    shadow.append(box);

    on(close, 'click', () => setOpen(false, true));
    on(sync, 'click', syncNow);
    on(fix, 'click', () => ask('open', { page: fix.dataset.open }));
    on(agree, 'click', () => saveOrderChoice(true));
    on(refuse, 'click', () => saveOrderChoice(false));
    on(orders, 'click', () => ask('open', { page: 'orders' }));
    on(swap, 'click', () => savePrefs({ side: prefs.side === 'left' ? 'right' : 'left' }));
    on(later, 'click', () => savePrefs({ hideUntil: View.tomorrow(Date.now()) }));
    on(never, 'click', () => savePrefs({ hidden: true }));
    on(options, 'toggle', place);
    on(auto, 'change', () => {
      draft = { ...(draft || fromSaved()), on: auto.checked };
      if (!auto.checked && saved()?.enabled) saveSchedule(); // stopping never needs a second click
      else render();
    });
    on(every, 'change', () => {
      const v = every.value;
      draft = { ...(draft || fromSaved()), ...(v === 'times' ? { mode: 'times' } : { mode: 'interval', everyHours: Number(v) }) };
      drawTimes();
      render();
    });
    on(save, 'click', saveSchedule);
    makeMovable(tab, box);

    ui = { host, box, tab, label, panel, lines, sync, fix, auto, every, everyRow, times, consent, save, next, problem, schedule, swap, order, orderText, agree, refuse };
    tab.append(label);
    document.documentElement.append(host);
  }

  function drawTimes() {
    const list = (draft || fromSaved()).times;
    const change = (next) => { draft = { ...(draft || fromSaved()), times: next }; };
    ui.times.replaceChildren(...list.map((t, i) => {
      const input = el('input', { type: 'time', value: t, 'aria-label': `Sync time ${i + 1}` });
      on(input, 'change', () => { change((draft || fromSaved()).times.map((x, j) => (j === i ? input.value : x))); render(); });
      const row = el('span', { className: 'time' }, input);
      if (list.length > 1) {
        const remove = el('button', { type: 'button', className: 'icon', 'aria-label': `Remove sync time ${i + 1}` }, icon('close'));
        on(remove, 'click', () => { change(list.filter((_, j) => j !== i)); drawTimes(); render(); });
        row.append(remove);
      }
      return row;
    }));
    if (list.length < MAX_TIMES) {
      const add = el('button', { type: 'button', className: 'plain' }, 'Add time');
      on(add, 'click', () => {
        change([...(draft || fromSaved()).times, '']);
        drawTimes();
        render();
        [...ui.times.querySelectorAll('input')].at(-1).focus();
      });
      ui.times.append(add);
    }
  }

  // ── Drawing ───────────────────────────────────────────────────────────────

  function render() {
    const now = Date.now();
    if (View.isHidden(prefs, now)) {
      if (ui) { ui.host.remove(); ui = null; }
      isOpen = false;
      return;
    }
    if (!ui) build();
    const progress = data.orderSyncProgress || null;
    const choice = orderOpen ? View.orderChoice(data) : null;
    const v = View.view({ state: data.orderSync || null, progress, flash, askOrder: choice === 'ask' }, now);

    ui.box.className = `root ${prefs.side} ${isOpen ? 'open' : ''}`;
    const away = ui.tab.classList.contains('away');
    ui.tab.className = `tab ${v.look} ${v.text ? 'wide' : ''} ${v.look === 'syncing' ? 'turn' : ''} ${away ? 'away' : ''}`;
    if (ui.shown !== v.look) {
      ui.tab.querySelector('svg')?.remove();
      ui.tab.prepend(icon(LOOK_ICON[v.look]));
      ui.shown = v.look;
    }
    ui.label.textContent = v.text;
    ui.label.hidden = !v.text;
    ui.tab.setAttribute('aria-label', `Order sync${v.text ? `: ${v.text}` : v.syncing ? ': syncing' : ''}. Arrow keys move this button.`);
    ui.tab.setAttribute('aria-expanded', String(isOpen));
    ui.tab.title = isOpen || v.text ? '' : 'Order sync';

    ui.panel.hidden = !isOpen;
    if (isOpen) {
      const text = v.lines.join('\n');
      if (ui.lines.dataset.text !== text) {
        ui.lines.dataset.text = text;
        ui.lines.replaceChildren(...v.lines.map((l) => el('p', {}, l)));
      }
      ui.sync.textContent = v.syncing ? 'Syncing…' : 'Sync now';
      // Not `disabled`: that would drop the keyboard focus in the middle of a sync.
      ui.sync.setAttribute('aria-disabled', String(!v.canSync));
      ui.sync.hidden = !!v.signedOut;
      ui.fix.hidden = !v.fix;
      if (v.fix) {
        ui.fix.textContent = v.fix.label;
        ui.fix.dataset.open = v.fix.open;
      }
      ui.problem.textContent = error;
      ui.problem.hidden = !error;

      ui.order.hidden = !choice;
      ui.orderText.textContent = choice === 'yes'
        ? 'SellerSuit saves the orders you open on eBay to your account.'
        : 'When you open an order on eBay, SellerSuit can read its number, dates, photo, SKU, quantity, amounts, earnings and transaction ID, '
          + 'and save them to your SellerSuit account. This keeps your profit correct. Nothing is read or saved until you agree.';
      ui.agree.hidden = choice === 'yes';
      ui.refuse.hidden = choice === 'no';
      ui.refuse.textContent = choice === 'yes' ? 'Stop saving' : 'No, thanks';
      ui.agree.disabled = ui.refuse.disabled = saving;

      const d = draft || fromSaved();
      const change = View.changedSchedule(d, saved());
      const starting = d.on && !saved()?.enabled;
      ui.schedule.hidden = !!v.signedOut;
      ui.auto.checked = d.on;
      ui.auto.disabled = saving;
      ui.everyRow.hidden = !d.on;
      ui.every.value = d.mode === 'times' ? 'times' : String(d.everyHours);
      ui.times.hidden = !d.on || d.mode !== 'times';
      ui.consent.hidden = !starting;
      ui.save.hidden = !change || !d.on;
      ui.save.disabled = saving;
      ui.sync.classList.toggle('calm', !ui.save.hidden || choice === 'ask'); // one main button at a time
      ui.agree.classList.toggle('calm', choice !== 'ask');
      ui.save.textContent = saving ? 'Saving…' : starting ? 'Agree and turn on' : 'Save';
      ui.next.textContent = v.next || '';
      ui.next.hidden = !v.next || (!!change && d.on);
      ui.swap.textContent = prefs.side === 'left' ? 'Move to the right side' : 'Move to the left side';
    }
    place();

    // If Chrome stopped the extension mid-sync, a question wakes it and it tidies up.
    // This runs only while a sync is on show.
    if (progress && !checkTimer) checkTimer = setInterval(() => { if (!document.hidden) ask('status'); }, 45_000);
    if (!progress && checkTimer) { clearInterval(checkTimer); checkTimer = null; }
  }

  /** Puts the button at its saved height and the panel beside it, always on screen. */
  function place() {
    if (!ui) return;
    const y = Math.round((window.innerHeight - SIZE) * prefs.y);
    ui.tab.style.top = `${y}px`;
    if (!isOpen) return;
    const h = ui.panel.offsetHeight;
    const above = y - h - 8;
    const below = y + SIZE + 8;
    const top = above >= 12 ? above : below;
    ui.panel.style.top = `${Math.max(12, Math.min(top, window.innerHeight - h - 12))}px`;
  }

  function setOpen(open, focusBack = false) {
    if (isOpen === open) return;
    isOpen = open;
    error = '';
    draft = null;
    if (open) {
      drawTimes();
      ask('status');
    } else if (data.orderSync?.newOrders) {
      ask('seen'); // counted as seen once the seller has had it on screen
    }
    render();
    const first = orderOpen && View.orderChoice(data) === 'ask' ? ui.agree : ui.sync.hidden ? ui.panel.querySelector('button') : ui.sync;
    if (open) first.focus({ preventScroll: true });
    else if (focusBack) ui.tab.focus({ preventScroll: true });
  }

  // ── What the seller does ──────────────────────────────────────────────────

  async function syncNow() {
    if (ui.sync.getAttribute('aria-disabled') === 'true') return;
    error = '';
    ui.sync.setAttribute('aria-disabled', 'true');
    const res = await ask('sync');
    // The engine writes its own result; this is only for when it could not.
    if (!res.ok && !res.status) error = res.error;
    render();
  }

  async function saveSchedule() {
    const schedule = View.changedSchedule(draft || fromSaved(), saved());
    if (!schedule || saving) return;
    saving = true;
    error = '';
    render();
    const res = await ask('save', { schedule });
    saving = false;
    if (res.ok) {
      Object.assign(data, await chrome.storage.local.get(KEYS));
      draft = null;
    } else {
      error = res.error;
      if (schedule.mode === 'off') draft = null; // it is still on: say so
    }
    if (ui) { drawTimes(); render(); }
  }

  async function saveOrderChoice(yes) {
    if (saving) return;
    saving = true;
    error = '';
    render();
    const res = await ask('orderPages', { on: yes });
    saving = false;
    if (res.ok) Object.assign(data, await chrome.storage.local.get(KEYS));
    else error = res.error;
    render();
  }

  function makeMovable(tab, box) {
    let from = null;
    let moved = false;
    on(tab, 'pointerdown', (e) => {
      if (e.button !== 0) return;
      from = { x: e.clientX, y: e.clientY, top: tab.getBoundingClientRect().top };
      moved = false;
      tab.setPointerCapture(e.pointerId);
    });
    on(tab, 'pointermove', (e) => {
      if (!from) return;
      if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_FROM) return;
      if (!moved) {
        moved = true;
        setOpen(false);
        box.classList.add('dragging');
      }
      const max = window.innerHeight - SIZE;
      tab.style.top = `${Math.max(0, Math.min(max, from.top + e.clientY - from.y))}px`;
      tab.style.left = `${Math.max(0, Math.min(window.innerWidth - SIZE, e.clientX - SIZE / 2))}px`;
      tab.style.right = 'auto';
    });
    const drop = (e, keep) => {
      if (!from) return;
      from = null;
      if (!moved) return;
      const top = parseFloat(tab.style.top);
      box.classList.remove('dragging');
      tab.style.left = tab.style.right = '';
      if (keep) savePrefs({ side: e.clientX < window.innerWidth / 2 ? 'left' : 'right', y: top / Math.max(1, window.innerHeight - SIZE) });
      else render();
    };
    on(tab, 'pointerup', (e) => drop(e, true));
    on(tab, 'pointercancel', (e) => drop(e, false));
    on(tab, 'click', () => {
      const wasDrag = moved;
      moved = false;
      if (!wasDrag) setOpen(!isOpen, true);
    });
    on(tab, 'keydown', (e) => {
      const step = { ArrowUp: -0.05, ArrowDown: 0.05 }[e.key];
      const side = { ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
      if (step) savePrefs({ y: Math.max(0, Math.min(1, prefs.y + step)) });
      else if (side) savePrefs({ side });
      else return;
      e.preventDefault();
    });
  }

  // ── Listening ─────────────────────────────────────────────────────────────

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !KEYS.some((k) => k in changes)) return;
    const before = data.orderSync?.lastResult?.at;
    for (const key of KEYS) if (key in changes) data[key] = changes[key].newValue;
    if ('orderSyncControl' in changes) prefs = { ...prefs, hidden: false, hideUntil: 0, ...data.orderSyncControl };
    const result = data.orderSync?.lastResult;
    if (result && result.at !== before && Date.now() - result.at < 10_000 && !document.hidden) showFlash(View.ending(result));
    if (!saving && !draft && ui && isOpen) drawTimes();
    render();
  });

  window.addEventListener('resize', place);
  on(document, 'pointerdown', (e) => {
    if (isOpen && ui && !e.composedPath().includes(ui.host)) setOpen(false);
  }, true);
  on(document, 'keydown', (e) => {
    if (e.key === 'Escape' && isOpen) setOpen(false, true);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  // Never sit on top of the thing the seller has just moved to with the keyboard.
  document.addEventListener('focusin', (e) => {
    if (!ui || !(e.target instanceof Element)) return;
    if (e.target === ui.host) return;
    const a = e.target.getBoundingClientRect();
    ui.tab.classList.remove('away');
    const b = ui.tab.getBoundingClientRect();
    const covers = a.width < window.innerWidth * 0.9 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    ui.tab.classList.toggle('away', covers);
  });

  // The order page's own saver uses this instead of putting a second box on the page.
  window.SSOrderSyncControl = {
    note: (text, look = 'done') => showFlash({ look, text }),
    orderPage: (open) => { orderOpen = open; if (loaded) render(); },
  };

  chrome.storage.local.get(KEYS).then((stored) => {
    data = stored;
    prefs = { ...prefs, ...stored.orderSyncControl };
    loaded = true;
    render();
    if (data.orderSyncProgress) ask('status');
  }).catch(() => {});
})();
