/**
 * Phase 5 — Employee leave + holidays tab.
 * Uses window.apiRequest (from authClient.js) for all /api/leaves and
 * /api/holidays calls. Requires an authenticated employee session.
 */
document.addEventListener('DOMContentLoaded', () => {
  const els = {
    balanceSummary: document.getElementById('leave-balance-summary'),
    requestError: document.getElementById('leave-request-error'),
    requestsList: document.getElementById('leave-requests-list'),
    holidaysList: document.getElementById('holidays-list'),

    applyBtn: document.getElementById('apply-leave-btn'),
    viewPendingBtn: document.getElementById('leave-view-pending-btn'),
    viewHistoryBtn: document.getElementById('leave-view-history-btn'),
    modalOverlay: document.getElementById('leave-modal-overlay'),
    modalCancel: document.getElementById('leave-modal-cancel'),
    form: document.getElementById('leave-form'),
    formError: document.getElementById('leave-form-error'),
    typeSelect: document.getElementById('leave-type-select'),
    startDate: document.getElementById('leave-start-date'),
    endDate: document.getElementById('leave-end-date'),
    reason: document.getElementById('leave-reason'),
  };

  // If the leave tab markup isn't on this page (defensive), bail out.
  if (!els.balanceSummary || !els.form) return;

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function formatDate(value) {
    if (!value) return '-';
    const d = new Date(`${value}T00:00:00`);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString();
  }

  function statusPillClass(status) {
    return {
      pending: 'pending_setup',
      approved: 'active',
      rejected: 'inactive',
      cancelled: 'inactive',
    }[status] || 'pending_setup';
  }

  // ---------- Leave types (for the Apply form) ----------
  let leaveTypesCache = [];

  async function loadLeaveTypes() {
    try {
      const { leaveTypes } = await window.apiRequest('GET', '/leaves/types');
      leaveTypesCache = leaveTypes;
      els.typeSelect.innerHTML = leaveTypes
        .map((t) => `<option value="${t.id}">${escapeHtml(t.name)}${t.paid ? '' : ' (Unpaid)'}</option>`)
        .join('') || '<option value="">No leave types available</option>';
    } catch (err) {
      els.typeSelect.innerHTML = '<option value="">Failed to load leave types</option>';
    }
  }

  // ---------- Balance ----------
  async function loadBalance() {
    try {
      const { balances } = await window.apiRequest('GET', '/leaves/balance');
      if (!balances.length) {
        els.balanceSummary.innerHTML = '<p class="coming-soon">No leave balance set up yet.</p>';
        return;
      }
      els.balanceSummary.innerHTML = balances
        .map(
          (b) => `
        <div class="card-row">
          <span class="label">${escapeHtml(b.leaveType ? b.leaveType.name : '-')}</span>
          <span>${b.remaining} remaining <span style="color:#8a94a1; font-size:12px;">(of ${b.allocated}, ${b.pending} pending)</span></span>
        </div>`
        )
        .join('');
    } catch (err) {
      els.balanceSummary.textContent = "Couldn't load your leave balance.";
    }
  }

  // ---------- My requests ----------
  // 'pending' shows requests still awaiting a decision (the requirement's
  // "recent/pending" section); 'history' shows everything already
  // decided (approved/rejected) or cancelled.
  let leaveView = 'pending';
  let requestsCache = [];

  function renderRequests() {
    const records = requestsCache.filter((r) =>
      leaveView === 'pending' ? r.status === 'pending' : r.status !== 'pending'
    );

    if (!records.length) {
      els.requestsList.innerHTML = leaveView === 'pending'
        ? '<p class="coming-soon">No pending leave requests.</p>'
        : '<p class="coming-soon">No leave history yet.</p>';
      return;
    }

    els.requestsList.innerHTML = records
        .map((r) => {
          const cancellable = r.status === 'pending' || r.status === 'approved';
          return `
        <div class="card-row" style="flex-direction:column; align-items:flex-start; gap:6px; padding:10px 0;">
          <div style="display:flex; justify-content:space-between; width:100%;">
            <strong>${escapeHtml(r.leaveType ? r.leaveType.name : '-')}</strong>
            <span class="status-pill ${statusPillClass(r.status)}">${escapeHtml(r.status)}</span>
          </div>
          <div style="font-size:12px; color:#5f6a76;">
            ${formatDate(r.startDate)} &ndash; ${formatDate(r.endDate)} &middot; ${r.totalDays} day(s)
          </div>
          <div style="font-size:12px; color:#5f6a76;">${escapeHtml(r.reason)}</div>
          ${r.adminRemark ? `<div style="font-size:12px; color:#8a94a1;">Admin remark: ${escapeHtml(r.adminRemark)}</div>` : ''}
          ${cancellable ? `<button type="button" class="btn-outline cancel-leave-btn" data-id="${r.id}" style="padding:4px 12px; font-size:12px;">Cancel</button>` : ''}
        </div>`;
        })
        .join('');

    els.requestsList.querySelectorAll('.cancel-leave-btn').forEach((btn) => {
      btn.addEventListener('click', () => cancelRequest(btn.dataset.id));
    });
  }

  async function loadRequests() {
    try {
      const { records } = await window.apiRequest('GET', '/leaves');
      requestsCache = records || [];
      renderRequests();
    } catch (err) {
      els.requestsList.textContent = "Couldn't load your leave requests.";
    }
  }

  function setLeaveView(view) {
    leaveView = view;
    els.viewPendingBtn.classList.toggle('active', view === 'pending');
    els.viewHistoryBtn.classList.toggle('active', view === 'history');
    renderRequests();
  }

  if (els.viewPendingBtn && els.viewHistoryBtn) {
    els.viewPendingBtn.addEventListener('click', () => setLeaveView('pending'));
    els.viewHistoryBtn.addEventListener('click', () => setLeaveView('history'));
  }

  async function cancelRequest(id) {
    els.requestError.style.display = 'none';
    try {
      await window.apiRequest('PATCH', `/leaves/${id}/cancel`);
      await Promise.all([loadRequests(), loadBalance()]);
    } catch (err) {
      els.requestError.textContent = err.message || 'Failed to cancel leave request.';
      els.requestError.style.display = 'block';
    }
  }

  // ---------- Holidays ----------
  async function loadHolidays() {
    try {
      const { upcoming, past } = await window.apiRequest('GET', '/holidays');
      const rows = (list) =>
        list.map((h) => `<div class="card-row"><span class="label">${escapeHtml(h.name)}</span><span>${formatDate(h.date)}</span></div>`).join('');

      if (!upcoming.length && !past.length) {
        els.holidaysList.innerHTML = '<p class="coming-soon">No holidays configured yet.</p>';
        return;
      }
      els.holidaysList.innerHTML = `
        ${upcoming.length ? `<div style="font-size:12px; font-weight:600; color:#5f6a76; margin:8px 0 4px;">Upcoming</div>${rows(upcoming)}` : ''}
        ${past.length ? `<div style="font-size:12px; font-weight:600; color:#5f6a76; margin:12px 0 4px;">Past</div>${rows(past)}` : ''}
      `;
    } catch (err) {
      els.holidaysList.textContent = "Couldn't load holidays.";
    }
  }

  // ---------- Apply Leave modal ----------
  function openModal() {
    els.formError.style.display = 'none';
    els.form.reset();
    els.modalOverlay.classList.add('visible');
  }
  function closeModal() {
    els.modalOverlay.classList.remove('visible');
  }

  els.applyBtn.addEventListener('click', openModal);
  els.modalCancel.addEventListener('click', closeModal);
  els.modalOverlay.addEventListener('click', (e) => {
    if (e.target === els.modalOverlay) closeModal();
  });

  els.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.formError.style.display = 'none';

    const payload = {
      leaveTypeId: els.typeSelect.value,
      startDate: els.startDate.value,
      endDate: els.endDate.value,
      reason: els.reason.value.trim(),
    };

    if (!payload.leaveTypeId || !payload.startDate || !payload.endDate || !payload.reason) {
      els.formError.textContent = 'Please fill in all fields.';
      els.formError.style.display = 'block';
      return;
    }

    try {
      await window.apiRequest('POST', '/leaves', payload);
      closeModal();
      await Promise.all([loadRequests(), loadBalance()]);
    } catch (err) {
      els.formError.textContent = err.message || 'Failed to submit leave request.';
      els.formError.style.display = 'block';
    }
  });

  // ---------- Init ----------
  loadLeaveTypes();
  loadBalance();
  loadRequests();
  loadHolidays();
});
