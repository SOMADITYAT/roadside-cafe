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
  adminMenuList: document.getElementById('adminMenuList'),
  adminUserBadge: document.getElementById('adminUserBadge'),
  superAdminNavLink: document.getElementById('superAdminNavLink'),
  adminLogoutBtn: document.getElementById('adminLogoutBtn'),
  addMenuForm: document.getElementById('addMenuForm'),
  newItemName: document.getElementById('newItemName'),
  newItemCategory: document.getElementById('newItemCategory'),
  newItemPrice: document.getElementById('newItemPrice'),
  newItemPrep: document.getElementById('newItemPrep'),
  newItemDesc: document.getElementById('newItemDesc'),
  menuAddMsg: document.getElementById('menuAddMsg')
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
      ({ table, targetUrl, dataUrl }) => {
        const tableNumPadded = String(table.id).padStart(2, '0');
        return `
      <article class="luxury-tent-card">
        <div style="font-size:11px; letter-spacing:0.12em; font-weight:800; color:rgba(246,213,159,0.85); text-transform:uppercase;">
          ☕ ${escapeHtml(adminState.cafe?.name || 'Roadside Cafe')}
        </div>
        <div class="tent-table-num">TABLE ${escapeHtml(tableNumPadded)}</div>
        <div style="font-size:12px; color:rgba(255,245,234,0.72);">${escapeHtml(table.area || 'Main Seating')}</div>
        <div class="tent-qr-frame">
          <img src="${escapeHtml(dataUrl)}" alt="QR for ${escapeHtml(table.label)}" />
        </div>
        <div style="font-size:12px; font-weight:800; color:#f6d59f;">SCAN TO ORDER AT YOUR TABLE</div>
        <div class="tent-steps">
          <span>1. Scan QR</span>
          <span>2. Use Voucher</span>
          <span>3. UPI / Cash</span>
          <span>4. Track Live</span>
        </div>
        <div class="no-print" style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap; margin-top:14px;">
          <a class="btn btn-gold" style="text-decoration:none; padding:6px 10px; font-size:11px;" href="/?table=${encodeURIComponent(table.id)}">
            Test Order Link
          </a>
          <a class="btn btn-outline" style="text-decoration:none; padding:6px 10px; font-size:11px; background:rgba(255,255,255,0.1); color:#fff; border-color:rgba(255,255,255,0.22);" href="${escapeHtml(dataUrl)}" download="table-${escapeHtml(table.id)}-qr.png">
            Download PNG
          </a>
          <button class="btn btn-danger remove-table-btn" data-id="${escapeHtml(table.id)}" style="padding:6px 10px; font-size:11px;">
            Remove
          </button>
        </div>
        <div class="no-print" style="font-size:10px; color:rgba(255,245,234,0.55); margin-top:8px; word-break:break-all;">
          ${escapeHtml(targetUrl)}
        </div>
      </article>
    `;
      }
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
        <div style="display:flex; gap:6px; align-items:center;">
          <button
            class="btn ${item.available ? 'btn-success' : 'btn-outline'} toggle-stock-btn"
            data-id="${escapeHtml(item.id)}"
            data-available="${item.available ? 'true' : 'false'}"
            style="padding:7px 11px; font-size:12px;"
          >
            ${item.available ? 'In Stock' : 'Sold Out'}
          </button>
          <button
            class="btn btn-danger delete-menu-btn"
            data-id="${escapeHtml(item.id)}"
            title="Delete item"
            style="padding:7px 9px; font-size:12px;"
          >
            ✕
          </button>
        </div>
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
      if (res.status === 401) {
        window.location.href = '/login?next=/admin';
        return;
      }
      if (res.ok) {
        const { item } = await res.json();
        const idx = adminState.menu.findIndex((m) => m.id === item.id);
        if (idx >= 0) adminState.menu[idx] = item;
        renderAdminMenu();
      }
    });
  });

  aEl.adminMenuList.querySelectorAll('.delete-menu-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Remove this menu item?')) return;
      const id = btn.dataset.id;
      const res = await fetch(`/api/menu/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        adminState.menu = adminState.menu.filter((m) => m.id !== id);
        renderAdminMenu();
      }
    });
  });
}

async function loadData() {
  const [meRes, menuRes, netRes] = await Promise.all([
    fetch('/api/auth/me'),
    fetch('/api/menu'),
    fetch('/api/network-info')
  ]);
  if (netRes.status === 401) {
    window.location.href = '/login?next=/admin';
    return;
  }
  const meData = await meRes.json();
  if (meData.user) {
    aEl.adminUserBadge.textContent = `${meData.user.name} (${meData.user.role === 'super_admin' ? 'Super Admin' : 'Admin'})`;
    if (meData.user.role === 'super_admin') {
      aEl.superAdminNavLink.classList.remove('hidden');
    }
  }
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

  aEl.adminLogoutBtn.addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  });

  aEl.addMenuForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    aEl.menuAddMsg.textContent = '';
    const res = await fetch('/api/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: aEl.newItemName.value.trim(),
        category: aEl.newItemCategory.value.trim(),
        price: Number(aEl.newItemPrice.value),
        prepMinutes: Number(aEl.newItemPrep.value) || 5,
        description: aEl.newItemDesc.value.trim()
      })
    });
    const out = await res.json();
    if (!res.ok) {
      aEl.menuAddMsg.style.color = 'var(--red)';
      aEl.menuAddMsg.textContent = out.error || 'Could not add menu item.';
      return;
    }
    adminState.menu.push(out.item);
    aEl.addMenuForm.reset();
    aEl.newItemCategory.value = 'Quick Bites';
    aEl.newItemPrep.value = '6';
    aEl.menuAddMsg.style.color = 'var(--green)';
    aEl.menuAddMsg.textContent = `✓ Added ${out.item.name} to live menu!`;
    renderAdminMenu();
  });

  loadData();
}

init();
