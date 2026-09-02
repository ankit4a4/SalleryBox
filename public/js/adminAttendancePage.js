/**
 * Phase 4 — Admin attendance management: filterable attendance record
 * table (date/employee/department), selfie viewing links, and
 * correction request approve/reject. Loaded lazily the first time the
 * "Attendance" nav section is opened (see adminDashboardPage.js).
 */
document.addEventListener('DOMContentLoaded', () => {
  const tbody = document.getElementById('admin-attendance-tbody');
  const correctionsBody = document.getElementById('admin-corrections-tbody');
  const paginationRow = document.getElementById('attendance-pagination-row');

  const dateFilter = document.getElementById('attendance-date-filter');
  const employeeFilter = document.getElementById('attendance-employee-filter');
  const departmentFilter = document.getElementById('attendance-department-filter');
  const applyBtn = document.getElementById('attendance-filter-apply');
  const clearBtn = document.getElementById('attendance-filter-clear');

  // If this section's markup isn't on the page, nothing to wire up.
  if (!tbody) return;

  let state = { page: 1, limit: 20 };
  let loadedOnce = false;

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function formatTime(iso) {
    if (!iso) return '--';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '--';
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  function formatMinutes(mins) {
    if (mins === null || mins === undefined) return '--';
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    return `${h}h ${m}m`;
  }

  function buildQuery(params) {
    const query = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
    return query ? `?${query}` : '';
  }

  // ---------- Attendance table ----------

  async function loadAttendance() {
    tbody.innerHTML = `<tr><td colspan="9">Loading...</td></tr>`;
    try {
      const query = buildQuery({
        date: dateFilter.value || undefined,
        employeeId: employeeFilter.value.trim() || undefined,
        department: departmentFilter.value.trim() || undefined,
        page: state.page,
        limit: state.limit,
      });
      const { records, pagination } = await window.apiRequest('GET', `/admin/attendance${query}`);

      if (!records || !records.length) {
        tbody.innerHTML = `<tr><td colspan="9" class="empty-state">No attendance records found.</td></tr>`;
        paginationRow.innerHTML = '';
        return;
      }

      tbody.innerHTML = records
        .map((r) => {
          const empName = r.employee ? escapeHtml(r.employee.fullName) : 'Unknown';
          const empCode = r.employee && r.employee.employeeCode ? ` (${escapeHtml(r.employee.employeeCode)})` : '';
          const empIdSpan = r.employee && r.employee.id
            ? ` <span class="mongo-id" title="Click to copy" data-copy-id="${escapeHtml(r.employee.id)}">${escapeHtml(r.employee.id)}</span>`
            : '';
          const distIn = r.checkInDistanceMeters !== null && r.checkInDistanceMeters !== undefined
            ? `${r.checkInDistanceMeters}m` : '--';
          const distOut = r.checkOutDistanceMeters !== null && r.checkOutDistanceMeters !== undefined
            ? `${r.checkOutDistanceMeters}m` : '--';
          const selfieLinks = [
            r.hasCheckInSelfie
              ? `<a class="selfie-thumb-link" href="/api/admin/attendance/${r.id}/selfie/checkin" target="_blank" rel="noopener"><img class="selfie-thumb" src="/api/admin/attendance/${r.id}/selfie/checkin" alt="Check-in selfie" loading="lazy" /></a>`
              : null,
            r.hasCheckOutSelfie
              ? `<a class="selfie-thumb-link" href="/api/admin/attendance/${r.id}/selfie/checkout" target="_blank" rel="noopener"><img class="selfie-thumb" src="/api/admin/attendance/${r.id}/selfie/checkout" alt="Check-out selfie" loading="lazy" /></a>`
              : null,
          ].filter(Boolean).join('') || '--';

          return `
            <tr>
              <td>${empName}${empCode}${empIdSpan}</td>
              <td>${escapeHtml(r.date)}</td>
              <td>${formatTime(r.checkInTime)}</td>
              <td>${formatTime(r.checkOutTime)}</td>
              <td>${formatMinutes(r.totalWorkingMinutes)}</td>
              <td>${formatMinutes(r.breakMinutes)}</td>
              <td>${escapeHtml(r.status)}</td>
              <td>${distIn} / ${distOut}</td>
              <td>${selfieLinks}</td>
            </tr>
          `;
        })
        .join('');

      renderPagination(pagination);
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state">Couldn't load attendance: ${escapeHtml(err.message)}</td></tr>`;
      paginationRow.innerHTML = '';
    }
  }

  function renderPagination(pagination) {
    if (!pagination || pagination.pages <= 1) {
      paginationRow.innerHTML = '';
      return;
    }
    paginationRow.innerHTML = `
      <button type="button" id="attendance-prev-page-btn" ${pagination.page <= 1 ? 'disabled' : ''}>Prev</button>
      <span>Page ${pagination.page} of ${pagination.pages}</span>
      <button type="button" id="attendance-next-page-btn" ${pagination.page >= pagination.pages ? 'disabled' : ''}>Next</button>
    `;
    const prevBtn = document.getElementById('attendance-prev-page-btn');
    const nextBtn = document.getElementById('attendance-next-page-btn');
    if (prevBtn) prevBtn.addEventListener('click', () => { state.page -= 1; loadAttendance(); });
    if (nextBtn) nextBtn.addEventListener('click', () => { state.page += 1; loadAttendance(); });
  }

  applyBtn.addEventListener('click', () => { state.page = 1; loadAttendance(); });
  clearBtn.addEventListener('click', () => {
    dateFilter.value = '';
    employeeFilter.value = '';
    departmentFilter.value = '';
    state.page = 1;
    loadAttendance();
  });

  // ---------- Correction requests ----------

  function formatChange(change) {
    if (!change) return '--';
    return Object.entries(change)
      .map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`)
      .join(', ');
  }

  async function loadCorrections() {
    correctionsBody.innerHTML = `<tr><td colspan="6">Loading...</td></tr>`;
    try {
      const { corrections } = await window.apiRequest('GET', '/admin/attendance/corrections?status=pending');

      if (!corrections || !corrections.length) {
        correctionsBody.innerHTML = `<tr><td colspan="6" class="empty-state">No pending correction requests.</td></tr>`;
        return;
      }

      correctionsBody.innerHTML = corrections
        .map((c) => {
          const empName = c.employee && c.employee.fullName ? escapeHtml(c.employee.fullName) : 'Unknown';
          return `
            <tr>
              <td>${empName}</td>
              <td>${escapeHtml(c.date)}</td>
              <td>${escapeHtml(c.reason)}</td>
              <td>${formatChange(c.requestedChange)}</td>
              <td>${escapeHtml(c.status)}</td>
              <td>
                <button type="button" class="btn-small activate" data-action="approve" data-id="${c.id}">Approve</button>
                <button type="button" class="btn-small deactivate" data-action="reject" data-id="${c.id}">Reject</button>
              </td>
            </tr>
          `;
        })
        .join('');
    } catch (err) {
      correctionsBody.innerHTML = `<tr><td colspan="6" class="empty-state">Couldn't load corrections: ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  correctionsBody.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    const decision = btn.dataset.action === 'approve' ? 'approved' : 'rejected';

    btn.disabled = true;
    try {
      await window.apiRequest('PATCH', `/admin/attendance/corrections/${id}`, { decision });
      await loadCorrections();
      await loadAttendance();
    } catch (err) {
      alert(`Could not review correction: ${err.message}`);
      btn.disabled = false;
    }
  });

  // ---------- Public hook, called by adminDashboardPage.js on nav ----------
  window.loadAdminAttendanceSection = function loadAdminAttendanceSection() {
    loadAttendance();
    loadCorrections();
    loadedOnce = true;
  };
});
