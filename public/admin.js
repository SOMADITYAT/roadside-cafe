const adminState = {
  baseUrl: window.location.origin,
  cafe: null,
  tables: [],
  menu: []
};

const aEl = {
  baseUrlInput: document.getElementById('baseUrlInput'),
  applyBaseUrlBtn: document.getElementById('applyBaseUrlBtn'),
  lanHints: document.getElementById('lanHints'),
  cafeNameInput: document.getElementById('cafeNameInput'),
  upiIdInput: document.getElementById('upiIdInput'),
  saveCafeBtn: document.getElementById('saveCafeBtn'),
  cafeSavedMsg: document.getElementById('cafeSavedMsg'),
  newTableArea: document.getElementById('newTableArea'),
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
    .map(
      ({ table, targetUrl, dataUrl }) => `
      <article class="qr-card">
        <div style="font-size:12px; font-weight:700; color:var(--accent); text-transform:uppercase;">
          ${escapeHtml(adminState.cafe?.name || 'Roadside Cafe')}
        </div>
        <h3 style="margin:4px 0 2px;">${escapeHtml(table.label)}</h3>
        <div style="font-size:12px; color:var(--muted);">${escapeHtml(table.area || '')}</div>
        <img src="${escapeHtml(dataUrl)}" alt="QR for ${escapeHtml(table.label)}" />
        <div style="font-size:12px; font-weight:700; margin-bottom:6px;">Scan with Phone Camera to Order</div>
        <div class="no-print" style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-top:8px;">
          <a class="btn btn-outline" style="text-decoration:none; padding:6px 10px; font-size:12px;" href="/?table=${encodeURIComponent(table.id)}">
            Open Link
          </a>
          <a class="btn btn-outline" style="text-decoration:none; padding:6px 10px; font-size:12px;" href="${escapeHtml(dataUrl)}" download="table-${escapeHtml(table.id)}-qr.png">
            Download PNG
          </a>
          <button class="btn btn-danger remove-table-btn" data-id="${escapeHtml(table.id)}" style="padding:6px 10px; font-size:12px;">
            Remove
          </button>
        </div>
        <div class="no-print" style="font-size:11px; color:var(--muted); margin-top:6px; word-break:break-all;">
          ${escapeHtml(targetUrl)}
        </div>
      </article>
    `
    )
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
          <strong>${escapeHtml(item.name)}</strong>
          <div style="font-size:12px; color:var(--muted);">₹${item.price} • ${escapeHtml(item.category)}</div>
        </div>
        <button
          class="btn ${item.available ? 'btn-success' : 'btn-outline'} toggle-stock-btn"
          data-id="${escapeHtml(item.id)}"
          data-available="${item.available ? 'true' : 'false'}"
          style="padding:7px 11px; font-size:12px;"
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
  adminState.menu = menuData.menu;

  aEl.cafeNameInput.value = menuData.cafe.name || '';
  aEl.upiIdInput.value = menuData.cafe.upiId || '';

  if (netData.lanAddresses && netData.lanAddresses.length > 0 && window.location.hostname === 'localhost') {
    adminState.baseUrl = `http://${netData.lanAddresses[0].address}:${netData.port}`;
  }
  aEl.baseUrlInput.value = adminState.baseUrl;

  aEl.lanHints.innerHTML = (netData.lanAddresses || [])
    .map((lan) => {
      const url = `http://${lan.address}:${netData.port}`;
      return `<button type="button" class="chip lan-btn" data-url="${escapeHtml(url)}">Use ${escapeHtml(lan.address)} (${escapeHtml(lan.interface)})</button>`;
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
      aEl.cafeSavedMsg.textContent = '✓ Saved cafe & UPI settings.';
      renderQrCards();
    }
  });

  aEl.addTableBtn.addEventListener('click', async () => {
    const res = await fetch('/api/tables', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ area: aEl.newTableArea.value })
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
