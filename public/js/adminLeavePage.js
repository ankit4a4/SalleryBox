/**
 * Phase 5 — Admin leave management: leave requests (filter/approve/
 * reject), leave type management, holiday management, and leave
 * balance view/allocation. Loaded lazily the first time the "Leave"
 * nav section is opened (see adminDashboardPage.js).
 */
document.addEventListener('DOMContentLoaded', () => {
  const requestsTbody = document.getElementById('leave-requests-tbody');
  const typesTbody = document.getElementById('leave-types-tbody');
  const holidaysTbody = document.getElementById('holidays-tbody');
  const balancesTbody = document.getElementById('leave-balances-tbody');

  // If this section's markup isn't on the page, nothing to wire up.
  if (!requestsTbody) return;

  const countsBox = document.getElementById('leave-counts');
  const requestsPaginationRow = document.getElementById('leave-requests-pagination-row');
  const statusFilter = document.getElementById('leave-status-filter');
  const typeFilter = document.getElementById('leave-type-filter');
  const employeeFilter = document.getElementById('leave-employee-filter');
  const filterApplyBtn = document.getElementById('leave-filter-apply');
  const filterClearBtn = document.getElementById('leave-filter-clear');

  const balanceTypeFilter = document.getElementById('balance-type-filter');
  const balanceEmployeeFilter = document.getElementById('balance-employee-filter');
  const balanceYearFilter = document.getElementById('balance-year-filter');
  const balanceApplyBtn = document.getElementById('balance-filter-apply');
  const balanceClearBtn = document.getElementById('balance-filter-clear');

  let requestState = { page: 1, limit: 20 };
  let leaveTypesCache = [];
  let loadedOnce = false;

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

  function buildQuery(params) {
    const query = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
    return query ? `?${query}` : '';
  }

  function statusPillClass(status) {
    return { pending: 'pending_setup', approved: 'active', rejected: 'inactive', cancelled: 'inactive' }[status] || 'pending_setup';
  }

  // ================== Leave Requests ==================

  async function loadRequests() {
    requestsTbody.innerHTML = '<tr><td colspan="8">Loading...</td></tr>';
    try {
      const query = buildQuery({
        status: statusFilter.value,
        leaveTypeId: typeFilter.value,
        employeeId: employeeFilter.value.trim(),
        page: requestState.page,
        limit: requestState.limit,
      });
      const { records, counts, pagination } = await window.apiRequest('GET', `/admin/leave-requests${query}`);

      countsBox.textContent = `Pending: ${counts.pending} · Approved: ${counts.approved} · Rejected: ${counts.rejected}`;

      if (!records.length) {
        requestsTbody.innerHTML = '<tr><td colspan="8" class="empty-state">No leave requests found.</td></tr>';
        requestsPaginationRow.innerHTML = '';
        return;
      }

      requestsTbody.innerHTML = records
        .map((r) => {
          const emp = r.employee
            ? `${escapeHtml(r.employee.fullName)}${r.employee.employeeCode ? ` (${escapeHtml(r.employee.employeeCode)})` : ''}${
                r.employee.id
                  ? ` <span class="mongo-id" title="Click to copy" data-copy-id="${escapeHtml(r.employee.id)}">${escapeHtml(r.employee.id)}</span>`
                  : ''
              }`
            : '-';
          const actions =
            r.status === 'pending'
              ? `<button type="button" class="btn-secondary review-btn" data-id="${r.id}" data-decision="approve" style="padding:4px 10px; font-size:12px;">Approve</button>
                 <button type="button" class="btn-outline review-btn" data-id="${r.id}" data-decision="reject" style="padding:4px 10px; font-size:12px;">Reject</button>`
              : '-';
          return `
            <tr>
              <td>${emp}</td>
              <td>${escapeHtml(r.leaveType ? r.leaveType.name : '-')}</td>
              <td>${formatDate(r.startDate)} &ndash; ${formatDate(r.endDate)}</td>
              <td>${r.totalDays}</td>
              <td>${escapeHtml(r.reason)}</td>
              <td><span class="status-pill ${statusPillClass(r.status)}">${escapeHtml(r.status)}</span></td>
              <td>${escapeHtml(r.adminRemark || '-')}</td>
              <td>${actions}</td>
            </tr>`;
        })
        .join('');

      requestsTbody.querySelectorAll('.review-btn').forEach((btn) => {
        btn.addEventListener('click', () => openReviewModal(btn.dataset.id, btn.dataset.decision));
      });

      renderRequestsPagination(pagination);
    } catch (err) {
      requestsTbody.innerHTML = `<tr><td colspan="8" class="empty-state">Couldn't load leave requests: ${escapeHtml(err.message)}</td></tr>`;
      requestsPaginationRow.innerHTML = '';
    }
  }

  function renderRequestsPagination(pagination) {
    if (!pagination || pagination.pages <= 1) {
      requestsPaginationRow.innerHTML = '';
      return;
    }
    requestsPaginationRow.innerHTML = `
      <button type="button" id="leave-prev-page-btn" ${pagination.page <= 1 ? 'disabled' : ''}>Prev</button>
      <span>Page ${pagination.page} of ${pagination.pages}</span>
      <button type="button" id="leave-next-page-btn" ${pagination.page >= pagination.pages ? 'disabled' : ''}>Next</button>
    `;
    const prevBtn = document.getElementById('leave-prev-page-btn');
    const nextBtn = document.getElementById('leave-next-page-btn');
    if (prevBtn) prevBtn.addEventListener('click', () => { requestState.page -= 1; loadRequests(); });
    if (nextBtn) nextBtn.addEventListener('click', () => { requestState.page += 1; loadRequests(); });
  }

  filterApplyBtn.addEventListener('click', () => { requestState.page = 1; loadRequests(); });
  filterClearBtn.addEventListener('click', () => {
    statusFilter.value = '';
    typeFilter.value = '';
    employeeFilter.value = '';
    requestState.page = 1;
    loadRequests();
  });

  // ---------- Review (approve/reject) modal ----------
  const reviewOverlay = document.getElementById('leave-review-modal-overlay');
  const reviewForm = document.getElementById('leave-review-form');
  const reviewTitle = document.getElementById('leave-review-modal-title');
  const reviewError = document.getElementById('leave-review-form-error');
  const reviewIdInput = document.getElementById('leave-review-id');
  const reviewDecisionInput = document.getElementById('leave-review-decision');
  const reviewRemarkInput = document.getElementById('leave-review-remark');

  function openReviewModal(id, decision) {
    reviewError.style.display = 'none';
    reviewForm.reset();
    reviewIdInput.value = id;
    reviewDecisionInput.value = decision;
    reviewTitle.textContent = decision === 'approve' ? 'Approve Leave Request' : 'Reject Leave Request';
    reviewOverlay.classList.add('visible');
  }
  function closeReviewModal() {
    reviewOverlay.classList.remove('visible');
  }
  document.getElementById('leave-review-modal-cancel').addEventListener('click', closeReviewModal);
  reviewOverlay.addEventListener('click', (e) => { if (e.target === reviewOverlay) closeReviewModal(); });

  reviewForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    reviewError.style.display = 'none';
    const id = reviewIdInput.value;
    const decision = reviewDecisionInput.value;
    const path = decision === 'approve' ? `/admin/leave-requests/${id}/approve` : `/admin/leave-requests/${id}/reject`;
    try {
      await window.apiRequest('PATCH', path, { adminRemark: reviewRemarkInput.value.trim() || undefined });
      closeReviewModal();
      await loadRequests();
    } catch (err) {
      reviewError.textContent = err.message || 'Failed to review leave request.';
      reviewError.style.display = 'block';
    }
  });

  // ================== Leave Types ==================

  async function loadLeaveTypes() {
    typesTbody.innerHTML = '<tr><td colspan="6">Loading...</td></tr>';
    try {
      const { leaveTypes } = await window.apiRequest('GET', '/admin/leave-types');
      leaveTypesCache = leaveTypes;

      const optionsHtml = '<option value="">All leave types</option>' + leaveTypes.map((t) => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('');
      typeFilter.innerHTML = optionsHtml;
      balanceTypeFilter.innerHTML = optionsHtml;

      if (!leaveTypes.length) {
        typesTbody.innerHTML = '<tr><td colspan="6" class="empty-state">No leave types yet.</td></tr>';
        return;
      }

      typesTbody.innerHTML = leaveTypes
        .map(
          (t) => `
        <tr>
          <td>${escapeHtml(t.name)}</td>
          <td>${t.annualAllocation}</td>
          <td>${t.paid ? 'Yes' : 'No'}</td>
          <td>${t.requiresApproval ? 'Yes' : 'No'}</td>
          <td><span class="status-pill ${t.active ? 'active' : 'inactive'}">${t.active ? 'active' : 'inactive'}</span></td>
          <td>
            <button type="button" class="btn-outline edit-leave-type-btn" data-id="${t.id}" style="padding:4px 10px; font-size:12px;">Edit</button>
            <button type="button" class="btn-outline toggle-leave-type-btn" data-id="${t.id}" data-active="${t.active}" style="padding:4px 10px; font-size:12px;">${t.active ? 'Deactivate' : 'Activate'}</button>
          </td>
        </tr>`
        )
        .join('');

      typesTbody.querySelectorAll('.edit-leave-type-btn').forEach((btn) => {
        btn.addEventListener('click', () => openLeaveTypeModal(leaveTypesCache.find((t) => t.id === btn.dataset.id)));
      });
      typesTbody.querySelectorAll('.toggle-leave-type-btn').forEach((btn) => {
        btn.addEventListener('click', () => toggleLeaveTypeStatus(btn.dataset.id, btn.dataset.active !== 'true'));
      });
    } catch (err) {
      typesTbody.innerHTML = `<tr><td colspan="6" class="empty-state">Couldn't load leave types: ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function toggleLeaveTypeStatus(id, active) {
    try {
      await window.apiRequest('PATCH', `/admin/leave-types/${id}/status`, { active });
      await loadLeaveTypes();
    } catch (err) {
      window.alert(err.message || 'Failed to update leave type status.');
    }
  }

  const typeOverlay = document.getElementById('leave-type-modal-overlay');
  const typeForm = document.getElementById('leave-type-form');
  const typeModalTitle = document.getElementById('leave-type-modal-title');
  const typeFormError = document.getElementById('leave-type-form-error');
  const typeIdInput = document.getElementById('leave-type-id');
  const typeNameInput = document.getElementById('leave-type-name');
  const typeDescInput = document.getElementById('leave-type-description');
  const typeAllocationInput = document.getElementById('leave-type-allocation');
  const typePaidInput = document.getElementById('leave-type-paid');
  const typeRequiresApprovalInput = document.getElementById('leave-type-requires-approval');

  function openLeaveTypeModal(existing) {
    typeFormError.style.display = 'none';
    typeForm.reset();
    if (existing) {
      typeModalTitle.textContent = 'Edit Leave Type';
      typeIdInput.value = existing.id;
      typeNameInput.value = existing.name;
      typeDescInput.value = existing.description || '';
      typeAllocationInput.value = existing.annualAllocation;
      typePaidInput.value = String(existing.paid);
      typeRequiresApprovalInput.value = String(existing.requiresApproval);
    } else {
      typeModalTitle.textContent = 'Add Leave Type';
      typeIdInput.value = '';
    }
    typeOverlay.classList.add('visible');
  }
  function closeLeaveTypeModal() {
    typeOverlay.classList.remove('visible');
  }
  document.getElementById('add-leave-type-btn').addEventListener('click', () => openLeaveTypeModal(null));
  document.getElementById('leave-type-modal-cancel').addEventListener('click', closeLeaveTypeModal);
  typeOverlay.addEventListener('click', (e) => { if (e.target === typeOverlay) closeLeaveTypeModal(); });

  typeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    typeFormError.style.display = 'none';
    const payload = {
      name: typeNameInput.value.trim(),
      description: typeDescInput.value.trim() || undefined,
      annualAllocation: Number(typeAllocationInput.value),
      paid: typePaidInput.value === 'true',
      requiresApproval: typeRequiresApprovalInput.value === 'true',
    };
    const id = typeIdInput.value;
    try {
      if (id) {
        await window.apiRequest('PUT', `/admin/leave-types/${id}`, payload);
      } else {
        await window.apiRequest('POST', '/admin/leave-types', payload);
      }
      closeLeaveTypeModal();
      await loadLeaveTypes();
    } catch (err) {
      typeFormError.textContent = err.message || 'Failed to save leave type.';
      typeFormError.style.display = 'block';
    }
  });

  // ================== Holidays ==================

  async function loadHolidays() {
    holidaysTbody.innerHTML = '<tr><td colspan="5">Loading...</td></tr>';
    try {
      const { holidays } = await window.apiRequest('GET', '/admin/holidays');
      if (!holidays.length) {
        holidaysTbody.innerHTML = '<tr><td colspan="5" class="empty-state">No holidays yet.</td></tr>';
        return;
      }
      holidaysTbody.innerHTML = holidays
        .map(
          (h) => `
        <tr>
          <td>${escapeHtml(h.name)}</td>
          <td>${formatDate(h.date)}</td>
          <td>${escapeHtml(h.description || '-')}</td>
          <td><span class="status-pill ${h.active ? 'active' : 'inactive'}">${h.active ? 'active' : 'inactive'}</span></td>
          <td>
            <button type="button" class="btn-outline edit-holiday-btn" data-id="${h.id}" style="padding:4px 10px; font-size:12px;">Edit</button>
            <button type="button" class="btn-outline delete-holiday-btn" data-id="${h.id}" style="padding:4px 10px; font-size:12px;">Delete</button>
          </td>
        </tr>`
        )
        .join('');

      holidaysTbody.querySelectorAll('.edit-holiday-btn').forEach((btn) => {
        const h = holidays.find((x) => x.id === btn.dataset.id);
        btn.addEventListener('click', () => openHolidayModal(h));
      });
      holidaysTbody.querySelectorAll('.delete-holiday-btn').forEach((btn) => {
        btn.addEventListener('click', () => deleteHoliday(btn.dataset.id));
      });
    } catch (err) {
      holidaysTbody.innerHTML = `<tr><td colspan="5" class="empty-state">Couldn't load holidays: ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function deleteHoliday(id) {
    if (!window.confirm('Delete this holiday?')) return;
    try {
      await window.apiRequest('DELETE', `/admin/holidays/${id}`);
      await loadHolidays();
    } catch (err) {
      window.alert(err.message || 'Failed to delete holiday.');
    }
  }

  const holidayOverlay = document.getElementById('holiday-modal-overlay');
  const holidayForm = document.getElementById('holiday-form');
  const holidayModalTitle = document.getElementById('holiday-modal-title');
  const holidayFormError = document.getElementById('holiday-form-error');
  const holidayIdInput = document.getElementById('holiday-id');
  const holidayNameInput = document.getElementById('holiday-name');
  const holidayDateInput = document.getElementById('holiday-date');
  const holidayDescInput = document.getElementById('holiday-description');

  function openHolidayModal(existing) {
    holidayFormError.style.display = 'none';
    holidayForm.reset();
    if (existing) {
      holidayModalTitle.textContent = 'Edit Holiday';
      holidayIdInput.value = existing.id;
      holidayNameInput.value = existing.name;
      holidayDateInput.value = existing.date;
      holidayDescInput.value = existing.description || '';
    } else {
      holidayModalTitle.textContent = 'Add Holiday';
      holidayIdInput.value = '';
    }
    holidayOverlay.classList.add('visible');
  }
  function closeHolidayModal() {
    holidayOverlay.classList.remove('visible');
  }
  document.getElementById('add-holiday-btn').addEventListener('click', () => openHolidayModal(null));
  document.getElementById('holiday-modal-cancel').addEventListener('click', closeHolidayModal);
  holidayOverlay.addEventListener('click', (e) => { if (e.target === holidayOverlay) closeHolidayModal(); });

  holidayForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    holidayFormError.style.display = 'none';
    const payload = {
      name: holidayNameInput.value.trim(),
      date: holidayDateInput.value,
      description: holidayDescInput.value.trim() || undefined,
    };
    const id = holidayIdInput.value;
    try {
      if (id) {
        await window.apiRequest('PUT', `/admin/holidays/${id}`, payload);
      } else {
        await window.apiRequest('POST', '/admin/holidays', payload);
      }
      closeHolidayModal();
      await loadHolidays();
    } catch (err) {
      holidayFormError.textContent = err.message || 'Failed to save holiday.';
      holidayFormError.style.display = 'block';
    }
  });

  // ================== Leave Balances ==================

  async function loadBalances() {
    balancesTbody.innerHTML = '<tr><td colspan="8">Loading...</td></tr>';
    try {
      const query = buildQuery({
        employeeId: balanceEmployeeFilter.value.trim(),
        leaveTypeId: balanceTypeFilter.value,
        year: balanceYearFilter.value,
      });
      const { balances } = await window.apiRequest('GET', `/admin/leave-balances${query}`);
      if (!balances.length) {
        balancesTbody.innerHTML = '<tr><td colspan="8" class="empty-state">No leave balances found.</td></tr>';
        return;
      }
      balancesTbody.innerHTML = balances
        .map(
          (b) => `
        <tr>
          <td>${b.employee ? escapeHtml(b.employee.fullName) : '-'}</td>
          <td>${b.leaveType ? escapeHtml(b.leaveType.name) : '-'}</td>
          <td>${b.year}</td>
          <td>${b.allocated}</td>
          <td>${b.used}</td>
          <td>${b.pending}</td>
          <td>${b.remaining}</td>
          <td><button type="button" class="btn-outline set-allocation-btn" data-employee="${b.employee ? b.employee.id : ''}" data-type="${b.leaveType ? b.leaveType.id : ''}" data-year="${b.year}" data-allocated="${b.allocated}" style="padding:4px 10px; font-size:12px;">Set Allocation</button></td>
        </tr>`
        )
        .join('');

      balancesTbody.querySelectorAll('.set-allocation-btn').forEach((btn) => {
        btn.addEventListener('click', () => setAllocation(btn.dataset));
      });
    } catch (err) {
      balancesTbody.innerHTML = `<tr><td colspan="8" class="empty-state">Couldn't load balances: ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function setAllocation(data) {
    const value = window.prompt('New annual allocation (days):', data.allocated);
    if (value === null) return;
    const allocated = Number(value);
    if (Number.isNaN(allocated) || allocated < 0) {
      window.alert('Please enter a valid non-negative number.');
      return;
    }
    try {
      await window.apiRequest('PUT', '/admin/leave-balances', {
        employeeId: data.employee,
        leaveTypeId: data.type,
        year: Number(data.year),
        allocated,
      });
      await loadBalances();
    } catch (err) {
      window.alert(err.message || 'Failed to update allocation.');
    }
  }

  balanceApplyBtn.addEventListener('click', loadBalances);
  balanceClearBtn.addEventListener('click', () => {
    balanceEmployeeFilter.value = '';
    balanceTypeFilter.value = '';
    balanceYearFilter.value = '';
    loadBalances();
  });

  // ================== Section entry point ==================

  window.loadAdminLeaveSection = function loadAdminLeaveSection() {
    loadedOnce = true;
    loadLeaveTypes().then(loadRequests);
    loadHolidays();
    loadBalances();
  };

  if (loadedOnce) window.loadAdminLeaveSection();
});
