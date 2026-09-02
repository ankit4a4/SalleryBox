/**
 * Admin dashboard: overview stats, employee management (list/search/
 * filter/add/edit/activate/deactivate), and company settings.
 * Phase 3. Uses window.apiRequest (from authClient.js) for all
 * non-/auth endpoints.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const ADMIN_ROLES = ['super_admin', 'admin', 'hr', 'manager'];
  const userInfoEl = document.getElementById('user-info');
  const logoutBtn = document.getElementById('logout-btn');

  let currentUser = null;
  let employeesCache = []; // for populating the "Manager" select
  let listState = { page: 1, limit: 20 };
  let editingEmployeeId = null;

  // ---------- Auth guard ----------
  try {
    const { user } = await AuthClient.me();
    if (!ADMIN_ROLES.includes(user.role)) {
      window.location.href = '/dashboard';
      return;
    }
    currentUser = user;
    userInfoEl.innerHTML = `${user.mobile} &middot; ${user.role}`;
  } catch (err) {
    window.location.href = '/admin/login';
    return;
  }

  logoutBtn.addEventListener('click', async () => {
    try {
      await AuthClient.logout();
    } finally {
      window.location.href = '/admin/login';
    }
  });

  // ---------- Sidebar section switching ----------
  const navLinks = document.querySelectorAll('.admin-nav-link');
  const sectionPanels = document.querySelectorAll('[data-section-panel]');
  const sectionTitle = document.getElementById('section-title');
  const sectionTitles = {
    overview: 'Dashboard',
    employees: 'Employees',
    attendance: 'Attendance',
    leave: 'Leave Management',
    payroll: 'Payroll',
    settings: 'Company Settings',
  };

  function showSection(name) {
    navLinks.forEach((link) => link.classList.toggle('active', link.dataset.section === name));
    sectionPanels.forEach((panel) => {
      panel.style.display = panel.dataset.sectionPanel === name ? '' : 'none';
    });
    sectionTitle.textContent = sectionTitles[name] || 'Dashboard';

    if (name === 'overview') loadStats();
    if (name === 'employees') loadEmployees();
    if (name === 'settings') loadSettings();
    // Attendance section (Phase 4) is initialized by adminAttendancePage.js,
    // which registers this hook once the DOM is ready.
    if (name === 'attendance' && typeof window.loadAdminAttendanceSection === 'function') {
      window.loadAdminAttendanceSection();
    }
    // Leave section (Phase 5) is initialized by adminLeavePage.js.
    if (name === 'leave' && typeof window.loadAdminLeaveSection === 'function') {
      window.loadAdminLeaveSection();
    }
    // Payroll section (Phase 6) is initialized by adminPayrollPage.js.
    if (name === 'payroll' && typeof window.loadAdminPayrollSection === 'function') {
      window.loadAdminPayrollSection();
    }
  }

  navLinks.forEach((link) => {
    link.addEventListener('click', () => showSection(link.dataset.section));
  });

  // ================== Overview / stats ==================
  let dashToday = { present: [], late: [], onLeave: [], absent: [] };

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatHourMinute(h, m) {
    if (h == null || m == null) return '';
    const period = h >= 12 ? 'PM' : 'AM';
    const hour12 = ((h + 11) % 12) + 1;
    return `${hour12}:${pad2(m)} ${period}`;
  }

  function formatClock(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  // Animates the count-up text on a stat number span.
  function animateCount(el, target) {
    const from = Number(el.dataset.count || 0);
    const to = Number(target) || 0;
    el.dataset.count = to;
    const duration = 650;
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = Math.round(from + (to - from) * eased);
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // Sets the liquid-fill circle's water level (0-100) via clip-path.
  function setLiquidLevel(percent) {
    const clamped = Math.max(0, Math.min(100, percent));
    const level = document.getElementById('attendance-liquid-level');
    const percentEl = document.getElementById('attendance-liquid-percent');
    if (level) level.style.clipPath = `inset(${100 - clamped}% 0 0 0)`;
    if (percentEl) animateCount(percentEl, clamped);
    const wrap = document.getElementById('attendance-liquid');
    if (wrap) {
      wrap.classList.toggle('liquid-fill--empty', clamped === 0);
      wrap.classList.toggle('liquid-fill--full', clamped >= 100);
    }
  }

  async function loadStats() {
    const grid = document.getElementById('stats-grid');
    try {
      const { stats } = await window.apiRequest('GET', '/admin/dashboard-stats');
      dashToday = stats.today || { present: [], late: [], onLeave: [], absent: [] };

      setLiquidLevel(stats.attendanceRate ?? 0);
      animateCount(document.getElementById('dash-num-present'), stats.presentToday);
      animateCount(document.getElementById('dash-num-late'), stats.lateToday);
      animateCount(document.getElementById('dash-num-leave'), stats.onLeave);
      animateCount(document.getElementById('dash-num-absent'), stats.absentToday);

      const windowNote = document.getElementById('dash-window-note');
      if (windowNote && stats.loginWindow) {
        const dueBy = formatHourMinute(stats.loginWindow.lateAfterHour, stats.loginWindow.lateAfterMinute);
        const coFrom = stats.checkOutWindow
          ? formatHourMinute(stats.checkOutWindow.fromHour, stats.checkOutWindow.fromMinute)
          : '';
        const coTo = stats.checkOutWindow
          ? formatHourMinute(stats.checkOutWindow.toHour, stats.checkOutWindow.toMinute)
          : '';
        windowNote.innerHTML = `Login due by <strong>${dueBy}</strong> &middot; Check-out ${coFrom}–${coTo}`;
      }

      const cards = [
        ['Total Employees', stats.totalEmployees],
        ['Active', stats.activeEmployees],
        ['Inactive', stats.inactiveEmployees],
      ];
      grid.innerHTML = cards
        .map(
          ([label, value]) => `
        <div class="stat-card">
          <div class="stat-label">${label}</div>
          <div class="stat-value">${value}</div>
        </div>`
        )
        .join('');

      document.getElementById('attendance-note-panel').style.display = stats.attendanceModuleEnabled
        ? 'none'
        : 'block';
    } catch (err) {
      grid.innerHTML = `<div class="empty-state">Couldn't load dashboard stats: ${escapeHtml(err.message)}</div>`;
    }
  }

  // ---------- "Who's present/late/on leave/absent" popup ----------
  const peopleModalOverlay = document.getElementById('dash-people-modal-overlay');
  const peopleModalTitle = document.getElementById('dash-people-modal-title');
  const peopleList = document.getElementById('dash-people-list');

  function initials(name) {
    if (!name) return '?';
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');
  }

  function personRow(p, kind) {
    const avatar = p.profilePhoto
      ? `<img src="${escapeHtml(p.profilePhoto)}" alt="" class="dash-person-avatar" />`
      : `<span class="dash-person-avatar dash-person-avatar--initials">${escapeHtml(initials(p.fullName))}</span>`;

    let meta = p.department || p.designation || '';
    if (kind === 'present' || kind === 'late') {
      meta = `Checked in ${formatClock(p.checkInTime)}`;
    }

    return `
      <div class="dash-person-row">
        ${avatar}
        <div class="dash-person-info">
          <div class="dash-person-name">${escapeHtml(p.fullName)}${p.employeeCode ? ` <span class="dash-person-code">#${escapeHtml(p.employeeCode)}</span>` : ''}</div>
          <div class="dash-person-meta">${escapeHtml(meta)}</div>
        </div>
      </div>`;
  }

  function openPeopleModal(kind) {
    const config = {
      present: { title: 'Present Today', list: dashToday.present },
      late: { title: 'Late Today', list: dashToday.late },
      leave: { title: 'On Leave Today', list: dashToday.onLeave },
      absent: { title: 'Absent Today', list: dashToday.absent },
    }[kind];
    if (!config) return;

    peopleModalTitle.textContent = config.title;
    peopleList.innerHTML = config.list.length
      ? config.list.map((p) => personRow(p, kind)).join('')
      : `<p class="empty-state">Nobody in this list right now.</p>`;
    peopleModalOverlay.classList.add('visible');
  }

  document.getElementById('dash-pill-present').addEventListener('click', () => openPeopleModal('present'));
  document.getElementById('dash-pill-late').addEventListener('click', () => openPeopleModal('late'));
  document.getElementById('dash-pill-leave').addEventListener('click', () => openPeopleModal('leave'));
  document.getElementById('dash-pill-absent').addEventListener('click', () => openPeopleModal('absent'));
  document.getElementById('attendance-liquid').addEventListener('click', () => openPeopleModal('present'));
  document.getElementById('dash-people-modal-close').addEventListener('click', () => {
    peopleModalOverlay.classList.remove('visible');
  });
  peopleModalOverlay.addEventListener('click', (e) => {
    if (e.target === peopleModalOverlay) peopleModalOverlay.classList.remove('visible');
  });

  // ================== Employees: list/search/filter ==================
  const tableBody = document.getElementById('employee-table-body');
  const paginationRow = document.getElementById('pagination-row');
  const searchInput = document.getElementById('employee-search');
  const departmentFilter = document.getElementById('employee-department-filter');
  const statusFilter = document.getElementById('employee-status-filter');

  let searchDebounce = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      listState.page = 1;
      loadEmployees();
    }, 350);
  });
  departmentFilter.addEventListener('change', () => {
    listState.page = 1;
    loadEmployees();
  });
  statusFilter.addEventListener('change', () => {
    listState.page = 1;
    loadEmployees();
  });

  function statusLabel(status) {
    if (status === 'active') return 'Active';
    if (status === 'inactive') return 'Inactive';
    if (status === 'pending_setup') return 'Pending Setup';
    return status || '-';
  }

  async function loadEmployees() {
    tableBody.innerHTML = `<tr><td colspan="7" class="empty-state">Loading employees...</td></tr>`;
    const params = new URLSearchParams();
    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
    if (departmentFilter.value) params.set('department', departmentFilter.value);
    if (statusFilter.value) params.set('status', statusFilter.value);
    params.set('page', listState.page);
    params.set('limit', listState.limit);

    try {
      const { employees, pagination } = await window.apiRequest('GET', `/employees?${params.toString()}`);
      employeesCache = employees;
      populateDepartmentFilter(employees);
      populateManagerSelect(employees);

      if (!employees.length) {
        tableBody.innerHTML = `<tr><td colspan="7" class="empty-state">No employees found.</td></tr>`;
      } else {
        tableBody.innerHTML = employees
          .map((emp) => {
            const pillClass = emp.status === 'active' ? 'active' : 'inactive';
            return `
            <tr>
              <td>
                <span class="mongo-id" title="Click to copy" data-copy-id="${escapeHtml(emp.id)}">${escapeHtml(emp.id)}</span>
              </td>
              <td>${escapeHtml(emp.fullName)}</td>
              <td>${escapeHtml(emp.mobile || '-')}</td>
              <td>${escapeHtml(emp.department || '-')}</td>
              <td>${escapeHtml(emp.designation || '-')}</td>
              <td><span class="status-pill ${pillClass}">${statusLabel(emp.status)}</span></td>
              <td>
                <button type="button" class="btn-small edit" data-action="edit" data-id="${emp.id}">Edit</button>
                ${
                  emp.status === 'active'
                    ? `<button type="button" class="btn-small deactivate" data-action="deactivate" data-id="${emp.id}">Deactivate</button>`
                    : `<button type="button" class="btn-small activate" data-action="activate" data-id="${emp.id}">Activate</button>`
                }
                <button type="button" class="btn-small delete" data-action="delete" data-id="${emp.id}" data-name="${escapeHtml(emp.fullName)}">Delete</button>
              </td>
            </tr>`;
          })
          .join('');
      }

      renderPagination(pagination);
    } catch (err) {
      tableBody.innerHTML = `<tr><td colspan="7" class="empty-state">Couldn't load employees: ${escapeHtml(
        err.message
      )}</td></tr>`;
    }
  }

  function renderPagination(pagination) {
    if (!pagination || pagination.pages <= 1) {
      paginationRow.innerHTML = '';
      return;
    }
    paginationRow.innerHTML = `
      <button type="button" id="prev-page-btn" ${pagination.page <= 1 ? 'disabled' : ''}>Prev</button>
      <span>Page ${pagination.page} of ${pagination.pages}</span>
      <button type="button" id="next-page-btn" ${pagination.page >= pagination.pages ? 'disabled' : ''}>Next</button>
    `;
    const prevBtn = document.getElementById('prev-page-btn');
    const nextBtn = document.getElementById('next-page-btn');
    if (prevBtn) prevBtn.addEventListener('click', () => { listState.page = pagination.page - 1; loadEmployees(); });
    if (nextBtn) nextBtn.addEventListener('click', () => { listState.page = pagination.page + 1; loadEmployees(); });
  }

  function populateDepartmentFilter(employees) {
    const existing = new Set(Array.from(departmentFilter.options).map((o) => o.value));
    const current = departmentFilter.value;
    const departments = Array.from(new Set(employees.map((e) => e.department).filter(Boolean)));
    departments.forEach((dept) => {
      if (!existing.has(dept)) {
        const opt = document.createElement('option');
        opt.value = dept;
        opt.textContent = dept;
        departmentFilter.appendChild(opt);
      }
    });
    departmentFilter.value = current;
  }

  function populateManagerSelect(employees) {
    const select = document.getElementById('employee-manager');
    const currentValue = select.value;
    select.innerHTML = '<option value="">None</option>';
    employees
      .filter((e) => e.id !== editingEmployeeId)
      .forEach((emp) => {
        const opt = document.createElement('option');
        opt.value = emp.id;
        opt.textContent = `${emp.fullName}${emp.designation ? ' — ' + emp.designation : ''}`;
        select.appendChild(opt);
      });
    select.value = currentValue;
  }

  // Global click-to-copy for any Mongo ID chip rendered anywhere on this
  // page (employees table, attendance/leave/payroll rows, etc.) — one
  // delegated listener instead of repeating this in every admin*Page.js file.
  document.addEventListener('click', async (e) => {
    const copyEl = e.target.closest('[data-copy-id]');
    if (!copyEl) return;
    const id = copyEl.dataset.copyId;
    try {
      await navigator.clipboard.writeText(id);
      const original = copyEl.textContent;
      copyEl.textContent = 'Copied!';
      setTimeout(() => { copyEl.textContent = original; }, 900);
    } catch (err) {
      // Clipboard API may be unavailable (non-HTTPS, permissions, etc.)
      // — fall back to a manual copy so the id is still usable.
      window.prompt('Copy Employee ID:', id);
    }
  });

  tableBody.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;

    if (action === 'edit') {
      openEmployeeModal(id);
      return;
    }

    if (action === 'activate' || action === 'deactivate') {
      const newStatus = action === 'activate' ? 'active' : 'inactive';
      btn.disabled = true;
      try {
        await window.apiRequest('PATCH', `/employees/${id}/status`, { status: newStatus });
        await loadEmployees();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    }

    if (action === 'delete') {
      const name = btn.dataset.name || 'this employee';
      const confirmed = confirm(
        `Delete ${name} permanently? This cannot be undone. If they have attendance, leave, or payroll history, deletion will be blocked — deactivate them instead.`
      );
      if (!confirmed) return;

      btn.disabled = true;
      try {
        await window.apiRequest('DELETE', `/employees/${id}`);
        await loadEmployees();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    }
  });

  // ================== Add / Edit employee modal ==================
  const modalOverlay = document.getElementById('employee-modal-overlay');
  const modalTitle = document.getElementById('employee-modal-title');
  const employeeForm = document.getElementById('employee-form');
  const employeeFormError = document.getElementById('employee-form-error');

  document.getElementById('add-employee-btn').addEventListener('click', () => openEmployeeModal(null));
  document.getElementById('employee-modal-cancel').addEventListener('click', closeEmployeeModal);

  function openEmployeeModal(employeeId) {
    editingEmployeeId = employeeId;
    employeeFormError.classList.remove('visible');
    employeeForm.reset();
    document.getElementById('employee-mobile').disabled = false;

    if (employeeId) {
      modalTitle.textContent = 'Edit Employee';
      const emp = employeesCache.find((e) => e.id === employeeId);
      if (emp) fillEmployeeForm(emp);
      document.getElementById('employee-mobile').disabled = true; // mobile is the login identity; edit separately if needed
    } else {
      modalTitle.textContent = 'Add Employee';
    }

    populateManagerSelect(employeesCache);
    if (employeeId) document.getElementById('employee-manager').value =
      (employeesCache.find((e) => e.id === employeeId) || {}).manager?.id || '';

    modalOverlay.classList.add('visible');
  }

  function closeEmployeeModal() {
    modalOverlay.classList.remove('visible');
    editingEmployeeId = null;
  }

  function fillEmployeeForm(emp) {
    document.getElementById('employee-fullName').value = emp.fullName || '';
    document.getElementById('employee-mobile').value = emp.mobile || '';
    document.getElementById('employee-email').value = emp.email || '';
    document.getElementById('employee-employeeCode').value = emp.employeeCode || '';
    document.getElementById('employee-department').value = emp.department || '';
    document.getElementById('employee-designation').value = emp.designation || '';
    document.getElementById('employee-salary').value = emp.salary != null ? emp.salary : '';
    document.getElementById('employee-dob').value = emp.dateOfBirth ? emp.dateOfBirth.substring(0, 10) : '';
    document.getElementById('employee-doj').value = emp.dateOfJoining ? emp.dateOfJoining.substring(0, 10) : '';
    document.getElementById('employee-address-line1').value = (emp.address && emp.address.line1) || '';
    document.getElementById('employee-address-city').value = (emp.address && emp.address.city) || '';
    document.getElementById('employee-address-state').value = (emp.address && emp.address.state) || '';
    document.getElementById('employee-emergency-name').value = (emp.emergencyContact && emp.emergencyContact.name) || '';
    document.getElementById('employee-emergency-phone').value = (emp.emergencyContact && emp.emergencyContact.phone) || '';
  }

  employeeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    employeeFormError.classList.remove('visible');

    const payload = {
      fullName: document.getElementById('employee-fullName').value.trim(),
      email: document.getElementById('employee-email').value.trim() || undefined,
      employeeCode: document.getElementById('employee-employeeCode').value.trim() || undefined,
      department: document.getElementById('employee-department').value.trim() || undefined,
      designation: document.getElementById('employee-designation').value.trim() || undefined,
      manager: document.getElementById('employee-manager').value || undefined,
      salary: document.getElementById('employee-salary').value || undefined,
      dateOfBirth: document.getElementById('employee-dob').value || undefined,
      dateOfJoining: document.getElementById('employee-doj').value || undefined,
      address: {
        line1: document.getElementById('employee-address-line1').value.trim() || undefined,
        city: document.getElementById('employee-address-city').value.trim() || undefined,
        state: document.getElementById('employee-address-state').value.trim() || undefined,
      },
      emergencyContact: {
        name: document.getElementById('employee-emergency-name').value.trim() || undefined,
        phone: document.getElementById('employee-emergency-phone').value.trim() || undefined,
      },
    };

    const saveBtn = document.getElementById('employee-modal-save');
    saveBtn.disabled = true;

    try {
      if (editingEmployeeId) {
        await window.apiRequest('PUT', `/employees/${editingEmployeeId}`, payload);
      } else {
        payload.mobile = document.getElementById('employee-mobile').value.trim();
        await window.apiRequest('POST', '/employees', payload);
      }
      closeEmployeeModal();
      await loadEmployees();
    } catch (err) {
      employeeFormError.textContent = err.message;
      employeeFormError.classList.add('visible');
    } finally {
      saveBtn.disabled = false;
    }
  });

  // ================== Company settings ==================
  const settingsForm = document.getElementById('settings-form');
  const settingsError = document.getElementById('settings-error');
  const settingsSuccess = document.getElementById('settings-success');

  async function loadSettings() {
    settingsError.classList.remove('visible');
    settingsSuccess.classList.remove('visible');
    try {
      const { settings } = await window.apiRequest('GET', '/company-settings');
      document.getElementById('settings-company-name').value = settings.companyName || '';
      document.getElementById('settings-office-address').value = settings.officeAddress || '';
      document.getElementById('settings-lat').value = settings.officeLatitude ?? '';
      document.getElementById('settings-lng').value = settings.officeLongitude ?? '';
      document.getElementById('settings-radius').value = settings.allowedRadiusMeters ?? '';
      document.getElementById('settings-late-hour').value = settings.lateAfterHour ?? '';
      document.getElementById('settings-late-minute').value = settings.lateAfterMinute ?? '';
      document.getElementById('settings-checkout-from-hour').value = settings.checkOutFromHour ?? '';
      document.getElementById('settings-checkout-from-minute').value = settings.checkOutFromMinute ?? '';
      document.getElementById('settings-checkout-to-hour').value = settings.checkOutToHour ?? '';
      document.getElementById('settings-checkout-to-minute').value = settings.checkOutToMinute ?? '';
    } catch (err) {
      settingsError.textContent = err.message;
      settingsError.classList.add('visible');
    }
  }

  settingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    settingsError.classList.remove('visible');
    settingsSuccess.classList.remove('visible');

    const payload = {
      companyName: document.getElementById('settings-company-name').value.trim(),
      officeAddress: document.getElementById('settings-office-address').value.trim() || undefined,
      officeLatitude: document.getElementById('settings-lat').value || undefined,
      officeLongitude: document.getElementById('settings-lng').value || undefined,
      allowedRadiusMeters: document.getElementById('settings-radius').value || undefined,
      lateAfterHour: document.getElementById('settings-late-hour').value || undefined,
      lateAfterMinute: document.getElementById('settings-late-minute').value || undefined,
      checkOutFromHour: document.getElementById('settings-checkout-from-hour').value || undefined,
      checkOutFromMinute: document.getElementById('settings-checkout-from-minute').value || undefined,
      checkOutToHour: document.getElementById('settings-checkout-to-hour').value || undefined,
      checkOutToMinute: document.getElementById('settings-checkout-to-minute').value || undefined,
    };

    try {
      await window.apiRequest('PUT', '/company-settings', payload);
      settingsSuccess.textContent = 'Settings saved.';
      settingsSuccess.classList.add('visible');
    } catch (err) {
      settingsError.textContent = err.message;
      settingsError.classList.add('visible');
    }
  });

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------- Initial load ----------
  showSection('overview');
});