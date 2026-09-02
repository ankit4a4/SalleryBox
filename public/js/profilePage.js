/**
 * Employee Profile tab — menu cards (Profile / View Attendance /
 * Salary & Payslips / Notifications) and the "+" personal-details editor.
 * The Salary and Notifications sections reuse the exact same markup/IDs
 * that salaryPage.js and notificationsPage.js already populate — this
 * file only controls which collapsible section is visible.
 */
document.addEventListener('DOMContentLoaded', () => {
  const menuCards = document.querySelectorAll('.profile-menu-card[data-toggle-target]');
  const navCards = document.querySelectorAll('.profile-menu-card[data-nav-tab]');
  const collapsibles = document.querySelectorAll('.profile-collapsible');

  function closeAllSections() {
    collapsibles.forEach((el) => { el.style.display = 'none'; });
    menuCards.forEach((btn) => btn.classList.remove('active'));
  }

  menuCards.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.toggleTarget;
      const targetEl = document.getElementById(targetId);
      if (!targetEl) return;

      const isOpen = targetEl.style.display !== 'none';
      closeAllSections();
      if (!isOpen) {
        targetEl.style.display = 'block';
        btn.classList.add('active');
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  });

  navCards.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (typeof window.switchEmployeeTab === 'function') {
        window.switchEmployeeTab(btn.dataset.navTab);
      }
    });
  });

  // ---------- Edit personal details modal ----------
  const editBtn = document.getElementById('edit-profile-btn');
  const overlay = document.getElementById('edit-profile-modal-overlay');
  const cancelBtn = document.getElementById('edit-profile-modal-cancel');
  const form = document.getElementById('edit-profile-form');
  const formError = document.getElementById('edit-profile-form-error');

  if (!editBtn || !overlay || !form) return;

  const fields = {
    dob: document.getElementById('profile-dob'),
    email: document.getElementById('profile-email'),
    emName: document.getElementById('profile-emergency-name'),
    emPhone: document.getElementById('profile-emergency-phone'),
    emRelation: document.getElementById('profile-emergency-relation'),
    addr1: document.getElementById('profile-address-line1'),
    addr2: document.getElementById('profile-address-line2'),
    city: document.getElementById('profile-address-city'),
    state: document.getElementById('profile-address-state'),
    postal: document.getElementById('profile-address-postal'),
    country: document.getElementById('profile-address-country'),
  };

  function toDateInputValue(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  }

  function populateForm(employee) {
    if (!employee) return;
    fields.dob.value = toDateInputValue(employee.dateOfBirth);
    fields.email.value = employee.email || '';
    const ec = employee.emergencyContact || {};
    fields.emName.value = ec.name || '';
    fields.emPhone.value = ec.phone || '';
    fields.emRelation.value = ec.relation || '';
    const addr = employee.address || {};
    fields.addr1.value = addr.line1 || '';
    fields.addr2.value = addr.line2 || '';
    fields.city.value = addr.city || '';
    fields.state.value = addr.state || '';
    fields.postal.value = addr.postalCode || '';
    fields.country.value = addr.country || '';
  }

  function openModal() {
    formError.style.display = 'none';
    populateForm(window.__employeeProfileCache);
    overlay.classList.add('visible');
  }

  function closeModal() {
    overlay.classList.remove('visible');
  }

  editBtn.addEventListener('click', openModal);
  cancelBtn.addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.style.display = 'none';

    const payload = {
      dateOfBirth: fields.dob.value || null,
      email: fields.email.value.trim() || null,
      emergencyContact: {
        name: fields.emName.value.trim() || null,
        phone: fields.emPhone.value.trim() || null,
        relation: fields.emRelation.value.trim() || null,
      },
      address: {
        line1: fields.addr1.value.trim() || null,
        line2: fields.addr2.value.trim() || null,
        city: fields.city.value.trim() || null,
        state: fields.state.value.trim() || null,
        postalCode: fields.postal.value.trim() || null,
        country: fields.country.value.trim() || null,
      },
    };

    try {
      const { employee } = await window.apiRequest('PATCH', '/employees/me', payload);
      window.__employeeProfileCache = employee;
      window.dispatchEvent(new CustomEvent('employee-profile-loaded', { detail: { employee } }));
      closeModal();
    } catch (err) {
      formError.textContent = err.message || 'Failed to save your details.';
      formError.style.display = 'block';
    }
  });
});
