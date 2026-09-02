/**
 * Employee mobile dashboard: bottom-nav tab switching, profile/salary
 * summary loaded from the employee's own profile (/api/employees/me).
 * Attendance/leave/notifications are placeholders — future phases.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const logoutBtn = document.getElementById('logout-btn');

  // ---------- Auth guard ----------
  let user = null;
  try {
    const meResult = await AuthClient.me();
    user = meResult.user;

    if (user.role !== 'employee') {
      // An admin-side account landed on the employee dashboard; send
      // them to the portal that matches their role.
      window.location.href = '/admin/dashboard';
      return;
    }
  } catch (err) {
    window.location.href = '/login';
    return;
  }

  logoutBtn.addEventListener('click', async () => {
    try {
      await AuthClient.logout();
    } finally {
      window.location.href = '/login';
    }
  });

  // ---------- Greeting / date ----------
  document.getElementById('today-date').textContent = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // ---------- Bottom nav tab switching ----------
  const tabButtons = document.querySelectorAll('.bottom-nav button');
  const tabPanels = document.querySelectorAll('[data-tab-panel]');

  function switchTab(tabName) {
    tabButtons.forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
    tabPanels.forEach((panel) => panel.classList.toggle('active', panel.dataset.tabPanel === tabName));
    window.dispatchEvent(new CustomEvent('employee-tab-changed', { detail: { tab: tabName } }));
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Exposed so other page scripts (e.g. the Profile tab's "View
  // Attendance" card) can jump to a bottom-nav tab programmatically.
  window.switchEmployeeTab = switchTab;

  // ---------- Load own employee profile ----------
  function initials(name) {
    if (!name) return '?';
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }

  function formatDate(value) {
    if (!value) return '-';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleDateString();
  }

  function renderProfile(employee) {
    document.getElementById('greeting').textContent = `Hi, ${employee.fullName.split(' ')[0]}`;
    document.getElementById('profile-initials').textContent = initials(employee.fullName);

    document.getElementById('profile-header-name').textContent = employee.fullName;
    document.getElementById('profile-header-sub').textContent =
      `${employee.designation || 'No designation set'}${employee.department ? ' · ' + employee.department : ''}`;

    document.getElementById('profile-details').innerHTML = `
      <div class="card-row"><span class="label">Employee ID</span><span>${escapeHtml(employee.employeeCode || '-')}</span></div>
      <div class="card-row"><span class="label">Mobile</span><span>${escapeHtml(employee.mobile || '-')}</span></div>
      <div class="card-row"><span class="label">Email</span><span>${escapeHtml(employee.email || '-')}</span></div>
      <div class="card-row"><span class="label">Department</span><span>${escapeHtml(employee.department || '-')}</span></div>
      <div class="card-row"><span class="label">Designation</span><span>${escapeHtml(employee.designation || '-')}</span></div>
      <div class="card-row"><span class="label">Date of Birth</span><span>${formatDate(employee.dateOfBirth)}</span></div>
      <div class="card-row"><span class="label">Joining Date</span><span>${formatDate(employee.dateOfJoining)}</span></div>
      <div class="card-row"><span class="label">Status</span><span>${escapeHtml(employee.status)}</span></div>
    `;

    // Cached for profilePage.js so the edit-details modal can be
    // pre-filled without a second /employees/me round trip.
    window.__employeeProfileCache = employee;
  }

  // Lets profilePage.js refresh the header/details card in place right
  // after a successful "Save Details" submit, with no page reload.
  window.addEventListener('employee-profile-loaded', (e) => {
    if (e.detail && e.detail.employee) renderProfile(e.detail.employee);
  });

  try {
    const { employee } = await window.apiRequest('GET', '/employees/me');
    renderProfile(employee);
  } catch (err) {
    document.getElementById('profile-header-sub').textContent = "Couldn't load your profile.";
    document.getElementById('profile-details').textContent = "Couldn't load your profile.";
  }

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
});
