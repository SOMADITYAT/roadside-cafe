const adminState = {
  baseUrl: window.location.origin,
  cafe: null,
  tables: [],
  tableStates: {},
  menu: []
};

const aEl = {
  backendPill: document.getElementById('backendPill'),
  supabaseHelpText: document.getElementById('supabaseHelpText'),
  baseUrlInput: document.getElementById('baseUrlInput'),
  applyBaseUrlBtn: document.getElementById('applyBaseUrlBtn'),
  lanHints: document.getElementById('lanHints'),
  cafeNameInput: document.getElementById('cafeNameInput'),
  upiIdInput: document.getElementById('upiIdInput'),
  saveCafeBtn: document.getElementById('saveCafeBtn'),
  cafeSavedMsg: document.getElementById('cafeSavedMsg'),
  newTableArea: document.getElementById('newTableArea'),
  newTableSeats: document.getElementById('newTableSeats'),
  addTableBtn: document.getElementById('addTableBtn'),
  printQrBtn: document.getElementById('printQrBtn'),
  qrGrid: document.getElementById('qrGrid'),
  adminMenuList: document.getElementById('adminMenuList')
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function renderQrCards() {
  const base = adminState.baseUrl.replace(/\/+$/, '');
  const cards = await Promise.all(
    adminState.tables.map(async (table) => {
      const res = await fetch(
        `/api/qr?table=${encodeURIComponent(table.id)}&baseUrl=${encodeURIComponent(base)}`
      );
      const data = await res.json();
      return { table, ...data };
    })
  );

  aEl.qrGrid.innerHTML = cards
    .map(({ table, targetUrl, dataUrl }) => {
      const numPadded = String(table.id).padStart(2, '0');
      const st = adminState.tableStates[String(table.id)] || { status: 'available' };
      const statusBadge =
        st.status === 'available'
          ? '<span class="badge badge-neutral">Vacant</span>'
          : st.status === 'ready'
            ? `<span class="badge badge-paid num">Ready #${st.orderNumber}</span>`
            : `<span class="badge badge-cash num">Active #${st.orderNumber}</span>`;

      return `
        <article class="table-stand-card">
          <div class="table-stand-top">
            <div>
              <div class="table-stand-brand">${escapeHtml(adminState.cafe?.name || 'Kettli')}</div>
              <div class="table-stand-num num">Table ${escapeHtml(numPadded)}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:11.5px; color:#d6d2cb;">${escapeHtml(table.area || 'Main Floor')}</div>
              <div class="num" style="font-size:11px; color:#9e9992;">${table.seats || 4} seats</div>
            </div>
          </div>

          <div class="table-stand-body">
            <div class="no-print" style="margin-bottom:10px; display:flex; justify-content:center;">
              ${statusBadge}
            </div>
            <div class="table-qr-box">
              <img src="${escapeHtml(dataUrl)}" alt="QR for ${escapeHtml(table.label)}" />
            </div>
            <div style="font-size:12px; font-weight:700; color:var(--ink);">Scan to view menu &amp; order</div>
            <div class="table-stand-steps">
              <span>Scan</span><span>·</span><span>Order</span><span>·</span><span>UPI / Cash</span>
            </div>

            <div class="no-print" style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap; margin-top:14px;">
              <a class="btn btn-dark" style="padding:6px 10px; font-size:11.5px;" href="/?table=${encodeURIComponent(table.id)}">
                Open
              </a>
              <a class="btn btn-outline" style="padding:6px 10px; font-size:11.5px;" href="${escapeHtml(dataUrl)}" download="kettli-table-${escapeHtml(numPadded)}.png">
                Download
              </a>
              <button class="btn btn-danger remove-table-btn" data-id="${escapeHtml(table.id)}" style="padding:6px 10px; font-size:11.5px;" type="button">
                Remove
              </button>
            </div>
            <div class="no-print" style="font-size:10.5px; color:var(--ink-muted); margin-top:8px; word-break:break-all;">
              ${escapeHtml(targetUrl)}
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  aEl.qrGrid.querySelectorAll('.remove-table-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const res = await fetch(`/api/tables/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        adminState.tables = data.tables;
        renderQrCards();
      }
    });
  });
}

function renderAdminMenu() {
  aEl.adminMenuList.innerHTML = adminState.menu
    .map(
      (item) => `
      <div style="border:1px solid var(--border); border-radius:12px; padding:12px; display:flex; justify-content:space-between; align-items:center; gap:10px;">
        <div>
          <strong style="font-size:13.5px;">${escapeHtml(item.name)}</strong>
          <div class="num" style="font-size:12px; color:var(--ink-muted);">₹${item.price} · ${escapeHtml(item.category)}</div>
        </div>
        <button
          type="button"
          class="btn ${item.available ? 'btn-success' : 'btn-outline'} toggle-stock-btn"
          data-id="${escapeHtml(item.id)}"
          data-available="${item.available ? 'true' : 'false'}"
          style="padding:6px 11px; font-size:12px;"
        >
          ${item.available ? 'In Stock' : 'Sold Out'}
        </button>
      </div>
    `
    )
    .join('');

  aEl.adminMenuList.querySelectorAll('.toggle-stock-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const currentlyAvailable = btn.dataset.available === 'true';
      const res = await fetch(`/api/menu/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ available: !currentlyAvailable })
      });
      if (res.ok) {
        const { item } = await res.json();
        const idx = adminState.menu.findIndex((m) => m.id === item.id);
        if (idx >= 0) adminState.menu[idx] = item;
        renderAdminMenu();
      }
    });
  });
}

async function loadData() {
  const [menuRes, netRes] = await Promise.all([fetch('/api/menu'), fetch('/api/network-info')]);
  const menuData = await menuRes.json();
  const netData = await netRes.json();

  adminState.cafe = menuData.cafe;
  adminState.tables = menuData.tables;
  adminState.tableStates = menuData.tableStates || {};
  adminState.menu = menuData.menu;

  if (netData.supabaseConfigured) {
    aEl.backendPill.className = 'badge badge-paid';
    aEl.backendPill.textContent = 'Supabase Connected';
    aEl.supabaseHelpText.textContent =
      'Connected to Supabase PostgreSQL. All orders, menu availability, tables, vouchers, and UPI intents are stored persistently in Supabase.';
  } else {
    aEl.backendPill.className = 'badge badge-cash';
    aEl.backendPill.textContent = 'Local Fallback Mode';
    aEl.supabaseHelpText.innerHTML =
      'Running with local JSON storage. To enable persistent Supabase Postgres across all devices and Vercel cold starts, run <code>supabase/schema.sql</code> in your Supabase SQL Editor and add <code>SUPABASE_URL</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code> to <code>.env</code> and Vercel Environment Variables.';
  }

  aEl.cafeNameInput.value = menuData.cafe.name || '';
  aEl.upiIdInput.value = menuData.cafe.upiId || '';

  if (netData.lanAddresses && netData.lanAddresses.length > 0 && window.location.hostname === 'localhost') {
    adminState.baseUrl = `http://${netData.lanAddresses[0].address}:${netData.port}`;
  }
  aEl.baseUrlInput.value = adminState.baseUrl;

  aEl.lanHints.innerHTML = (netData.lanAddresses || [])
    .map((lan) => {
      const url = `http://${lan.address}:${netData.port}`;
      return `<button type="button" class="chip lan-btn" data-url="${escapeHtml(url)}">${escapeHtml(lan.address)} (${escapeHtml(lan.interface)})</button>`;
    })
    .join('');

  aEl.lanHints.querySelectorAll('.lan-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      adminState.baseUrl = btn.dataset.url;
      aEl.baseUrlInput.value = adminState.baseUrl;
      renderQrCards();
    });
  });

  renderQrCards();
  renderAdminMenu();
}

function init() {
  aEl.applyBaseUrlBtn.addEventListener('click', () => {
    const val = aEl.baseUrlInput.value.trim();
    if (val) {
      adminState.baseUrl = val.replace(/\/+$/, '');
      renderQrCards();
    }
  });

  aEl.saveCafeBtn.addEventListener('click', async () => {
    aEl.cafeSavedMsg.textContent = '';
    const res = await fetch('/api/cafe', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: aEl.cafeNameInput.value,
        upiId: aEl.upiIdInput.value,
        upiPayeeName: aEl.cafeNameInput.value
      })
    });
    if (res.ok) {
      const data = await res.json();
      adminState.cafe = data.cafe;
      aEl.cafeSavedMsg.textContent = 'Saved';
      renderQrCards();
    }
  });

  aEl.addTableBtn.addEventListener('click', async () => {
    const res = await fetch('/api/tables', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        area: aEl.newTableArea.value,
        seats: Number(aEl.newTableSeats.value) || 4
      })
    });
    if (res.ok) {
      const data = await res.json();
      adminState.tables = data.tables;
      aEl.newTableArea.value = '';
      renderQrCards();
    }
  });

  aEl.printQrBtn.addEventListener('click', () => window.print());

  loadData();
}

init();
