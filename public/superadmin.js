const saEl = {
  superUserMeta: document.getElementById('superUserMeta'),
  logoutBtn: document.getElementById('logoutBtn'),
  dbModeLabel: document.getElementById('dbModeLabel'),
  dbModeSub: document.getElementById('dbModeSub'),
  refreshSuperBtn: document.getElementById('refreshSuperBtn'),
  saRevenue: document.getElementById('saRevenue'),
  saOrders: document.getElementById('saOrders'),
  saActiveOrders: document.getElementById('saActiveOrders'),
  saMenuCount: document.getElementById('saMenuCount'),
  saUserCount: document.getElementById('saUserCount'),
  createUserForm: document.getElementById('createUserForm'),
  newUserName: document.getElementById('newUserName'),
  newUserEmail: document.getElementById('newUserEmail'),
  newUserPassword: document.getElementById('newUserPassword'),
  newUserRole: document.getElementById('newUserRole'),
  userFormMsg: document.getElementById('userFormMsg'),
  changePassForm: document.getElementById('changePassForm'),
  curPassInput: document.getElementById('curPassInput'),
  newPassInput: document.getElementById('newPassInput'),
  passFormMsg: document.getElementById('passFormMsg'),
  usersList: document.getElementById('usersList'),
  addVoucherForm: document.getElementById('addVoucherForm'),
  vCode: document.getElementById('vCode'),
  vTitle: document.getElementById('vTitle'),
  vType: document.getElementById('vType'),
  vValue: document.getElementById('vValue'),
  vMinOrder: document.getElementById('vMinOrder'),
  voucherFormMsg: document.getElementById('voucherFormMsg'),
  vouchersList: document.getElementById('vouchersList'),
  recentOrdersList: document.getElementById('recentOrdersList')
};

let currentUserId = null;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function loadOverview() {
  const [meRes, ovRes] = await Promise.all([fetch('/api/auth/me'), fetch('/api/superadmin/overview')]);
  if (ovRes.status === 401 || ovRes.status === 403) {
    window.location.href = '/login?next=/superadmin';
    return;
  }
  const me = await meRes.json();
  const data = await ovRes.json();

  if (me.user) {
    currentUserId = me.user.id;
    saEl.superUserMeta.textContent = `Signed in as ${me.user.name} (${me.user.email})`;
  }

  const st = data.storage || {};
  if (st.mode === 'mongodb_atlas' && st.connected) {
    saEl.dbModeLabel.innerHTML = `<span class="badge badge-paid">MongoDB Atlas Connected (${esc(st.database)})</span>`;
    saEl.dbModeSub.textContent = 'All users, orders, menu items, tables & vouchers are persisted in MongoDB Atlas.';
  } else if (st.mode === 'mongodb_atlas') {
    saEl.dbModeLabel.innerHTML = `<span class="badge badge-cancelled">MongoDB Atlas Error</span>`;
    saEl.dbModeSub.textContent = st.error || 'Could not reach MongoDB Atlas cluster.';
  } else {
    saEl.dbModeLabel.innerHTML = `<span class="badge badge-cash">Local Storage (${esc(st.mode || 'local_file')})</span>`;
    saEl.dbModeSub.textContent = 'Set MONGODB_URI in environment variables to persist data on MongoDB Atlas.';
  }

  saEl.saRevenue.textContent = `₹${data.stats.totalRevenue || 0}`;
  saEl.saOrders.textContent = String(data.stats.totalOrders || 0);
  saEl.saActiveOrders.textContent = String(data.stats.activeOrders || 0);
  saEl.saMenuCount.textContent = String(data.stats.menuCount || 0);
  saEl.saUserCount.textContent = String(data.stats.userCount || 0);

  renderUsers(data.users || []);
  renderVouchers(data.vouchers || []);
  renderOrders(data.recentOrders || []);
}

function renderUsers(users) {
  saEl.usersList.innerHTML = users
    .map((u) => {
      const isSelf = u.id === currentUserId;
      const roleBadge =
        u.role === 'super_admin'
          ? '<span class="badge badge-popular">SUPER ADMIN</span>'
          : '<span class="badge badge-preparing">ADMIN</span>';
      const activeBadge = u.active
        ? '<span class="badge badge-paid">Active</span>'
        : '<span class="badge badge-cancelled">Disabled</span>';

      return `
        <div style="border:1px solid var(--border); border-radius:14px; padding:12px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <strong>${esc(u.name)}</strong>
              ${roleBadge}
              ${activeBadge}
              ${isSelf ? '<span class="badge badge-served">You</span>' : ''}
            </div>
            <div style="font-size:12px; color:var(--muted); margin-top:3px;">${esc(u.email)}</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button class="btn btn-outline reset-pass-btn" data-id="${esc(u.id)}" data-email="${esc(u.email)}" style="padding:6px 10px; font-size:12px;">
              Reset Password
            </button>
            ${
              !isSelf
                ? `<button class="btn btn-outline toggle-user-btn" data-id="${esc(u.id)}" data-active="${u.active}" style="padding:6px 10px; font-size:12px;">
                    ${u.active ? 'Disable' : 'Enable'}
                  </button>
                  <button class="btn btn-danger delete-user-btn" data-id="${esc(u.id)}" style="padding:6px 10px; font-size:12px;">
                    Delete
                  </button>`
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');

  saEl.usersList.querySelectorAll('.reset-pass-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const newPass = window.prompt(`Enter new password (min 6 chars) for ${btn.dataset.email}:`);
      if (!newPass) return;
      const res = await fetch(`/api/superadmin/users/${encodeURIComponent(btn.dataset.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPass })
      });
      const out = await res.json();
      if (!res.ok) {
        alert(out.error || 'Could not reset password.');
        return;
      }
      alert('Password updated successfully.');
    });
  });

  saEl.usersList.querySelectorAll('.toggle-user-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const isActive = btn.dataset.active === 'true';
      const res = await fetch(`/api/superadmin/users/${encodeURIComponent(btn.dataset.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !isActive })
      });
      if (res.ok) loadOverview();
    });
  });

  saEl.usersList.querySelectorAll('.delete-user-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!window.confirm('Delete this admin account permanently?')) return;
      const res = await fetch(`/api/superadmin/users/${encodeURIComponent(btn.dataset.id)}`, {
        method: 'DELETE'
      });
      if (res.ok) loadOverview();
    });
  });
}

function renderVouchers(vouchers) {
  saEl.vouchersList.innerHTML = vouchers
    .map(
      (v) => `
      <div style="border:1px solid var(--border); border-radius:14px; padding:12px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div>
          <strong style="font-size:13px;">${esc(v.code)}</strong>
          <div style="font-size:12px; color:var(--muted);">${esc(v.description)}</div>
        </div>
        <button class="btn ${v.active ? 'btn-success' : 'btn-outline'} toggle-voucher-btn" data-code="${esc(v.code)}" data-active="${v.active}" style="padding:6px 10px; font-size:11px;">
          ${v.active ? 'Active' : 'Paused'}
        </button>
      </div>
    `
    )
    .join('');

  saEl.vouchersList.querySelectorAll('.toggle-voucher-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const isActive = btn.dataset.active === 'true';
      const res = await fetch(`/api/vouchers/${encodeURIComponent(btn.dataset.code)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !isActive })
      });
      if (res.ok) loadOverview();
    });
  });
}

function renderOrders(orders) {
  if (!orders.length) {
    saEl.recentOrdersList.innerHTML = '<div style="font-size:13px; color:var(--muted);">No orders placed yet.</div>';
    return;
  }
  saEl.recentOrdersList.innerHTML = orders
    .map(
      (o) => `
      <div style="border:1px solid var(--border); border-radius:12px; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <strong>#${esc(o.orderNumber)} • Table ${esc(o.tableNumber)}</strong>
          <span style="font-size:12px; color:var(--muted); margin-left:6px;">${esc(o.customerName || 'Guest')}</span>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <strong>₹${o.totalAmount}</strong>
          <span class="badge ${o.paymentStatus === 'paid' ? 'badge-paid' : 'badge-cash'}">${esc(o.paymentStatus)}</span>
          <span class="badge badge-${esc(o.status)}">${esc(o.status)}</span>
        </div>
      </div>
    `
    )
    .join('');
}

saEl.createUserForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  saEl.userFormMsg.textContent = '';
  const res = await fetch('/api/superadmin/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: saEl.newUserName.value.trim(),
      email: saEl.newUserEmail.value.trim(),
      password: saEl.newUserPassword.value,
      role: saEl.newUserRole.value
    })
  });
  const out = await res.json();
  if (!res.ok) {
    saEl.userFormMsg.style.color = 'var(--red)';
    saEl.userFormMsg.textContent = out.error || 'Could not create user.';
    return;
  }
  saEl.userFormMsg.style.color = 'var(--green)';
  saEl.userFormMsg.textContent = `Account created for ${out.user.email}`;
  saEl.createUserForm.reset();
  loadOverview();
});

saEl.changePassForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  saEl.passFormMsg.textContent = '';
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      currentPassword: saEl.curPassInput.value,
      newPassword: saEl.newPassInput.value
    })
  });
  const out = await res.json();
  if (!res.ok) {
    saEl.passFormMsg.style.color = 'var(--red)';
    saEl.passFormMsg.textContent = out.error || 'Could not change password.';
    return;
  }
  saEl.passFormMsg.style.color = 'var(--green)';
  saEl.passFormMsg.textContent = 'Password updated successfully!';
  saEl.changePassForm.reset();
});

saEl.addVoucherForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  saEl.voucherFormMsg.textContent = '';
  const res = await fetch('/api/vouchers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: saEl.vCode.value.trim(),
      title: saEl.vTitle.value.trim(),
      type: saEl.vType.value,
      value: Number(saEl.vValue.value),
      minOrder: Number(saEl.vMinOrder.value) || 0
    })
  });
  const out = await res.json();
  if (!res.ok) {
    saEl.voucherFormMsg.style.color = 'var(--red)';
    saEl.voucherFormMsg.textContent = out.error || 'Could not create voucher.';
    return;
  }
  saEl.voucherFormMsg.style.color = 'var(--green)';
  saEl.voucherFormMsg.textContent = `Voucher ${out.voucher.code} added!`;
  saEl.addVoucherForm.reset();
  loadOverview();
});

saEl.refreshSuperBtn.addEventListener('click', loadOverview);
saEl.logoutBtn.addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.href = '/login';
});

loadOverview();
