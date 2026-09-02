/**
 * Drives the tabbed login / first-time-setup / forgot-password UI.
 * Configured per-page via data attributes on <body>:
 *   data-portal="employee" | "admin"   -> sent to /api/auth/login, and picks the post-login redirect
 *   data-allow-setup="true" | "false"  -> whether the "First-time setup" tab is shown (admins are seeded, not self-setup)
 */
document.addEventListener('DOMContentLoaded', () => {
  const portal = document.body.dataset.portal;
  const dashboardUrl = portal === 'admin' ? '/admin/dashboard' : '/dashboard';

  // ---------- Tab switching ----------
  const tabButtons = document.querySelectorAll('.auth-tab-btn');
  const panels = document.querySelectorAll('.auth-panel');

  function switchTab(tabName) {
    tabButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));
    panels.forEach((panel) => panel.classList.toggle('active', panel.dataset.panel === tabName));
    clearAlerts();
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll('[data-switch-tab]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      switchTab(el.dataset.switchTab);
    });
  });

  // ---------- Alerts ----------
  function clearAlerts() {
    document.querySelectorAll('.alert').forEach((el) => {
      el.classList.remove('visible');
      el.textContent = '';
    });
  }

  function showAlert(panelEl, type, message) {
    const alertEl = panelEl.querySelector(`.alert-${type}`);
    if (!alertEl) return;
    alertEl.textContent = message;
    alertEl.classList.add('visible');
  }

  function showError(panelEl, message) {
    const errorEl = panelEl.querySelector('.alert-error');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.classList.add('visible');
    }
  }

  function setLoading(button, isLoading, defaultText) {
    button.disabled = isLoading;
    button.textContent = isLoading ? 'Please wait...' : defaultText;
  }

  // ---------- Step switching within a multi-step panel ----------
  function goToStep(panelEl, stepName) {
    panelEl.querySelectorAll('.auth-step').forEach((step) => {
      step.classList.toggle('active', step.dataset.step === stepName);
    });
  }

  // ---------- Normal login ----------
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const panelEl = loginForm.closest('.auth-panel');
      clearAlerts();
      const mobile = document.getElementById('login-mobile').value.trim();
      const password = document.getElementById('login-password').value;
      const submitBtn = loginForm.querySelector('button[type="submit"]');

      setLoading(submitBtn, true, 'Log In');
      try {
        await AuthClient.login(mobile, password, portal);
        window.location.href = dashboardUrl;
      } catch (err) {
        showError(panelEl, err.message);
        setLoading(submitBtn, false, 'Log In');
      }
    });
  }

  // ---------- Generic mobile-match flow (used by setup + forgot-password) ----------
  // No OTP: step 1 just checks the mobile number matches an
  // admin-added account, then goes straight to the (4-digit) password step.
  function wireMobileFlow({ prefix, purpose, onComplete }) {
    const panelEl = document.querySelector(`.auth-panel[data-panel="${prefix}"]`);
    if (!panelEl) return;

    let currentMobile = '';

    // Step 1: check mobile number matches an account
    const mobileForm = document.getElementById(`${prefix}-mobile-form`);
    mobileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlerts();
      const mobile = document.getElementById(`${prefix}-mobile`).value.trim();
      const btn = mobileForm.querySelector('button[type="submit"]');
      setLoading(btn, true, 'Continue');
      try {
        await AuthClient.checkMobile(mobile, purpose);
        currentMobile = mobile;
        goToStep(panelEl, 'password');
      } catch (err) {
        showError(panelEl, err.message);
      } finally {
        setLoading(btn, false, 'Continue');
      }
    });

    // Step 2: set/reset the 4-digit password
    const passwordForm = document.getElementById(`${prefix}-password-form`);
    passwordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlerts();
      const password = document.getElementById(`${prefix}-password`).value;
      const confirmPassword = document.getElementById(`${prefix}-confirm-password`).value;
      const btn = passwordForm.querySelector('button[type="submit"]');

      if (!/^[0-9]{4}$/.test(password)) {
        showError(panelEl, 'Password must be exactly 4 digits.');
        return;
      }
      if (password !== confirmPassword) {
        showError(panelEl, 'Passwords do not match.');
        return;
      }

      setLoading(btn, true, 'Continue');
      try {
        await onComplete({ mobile: currentMobile, password });
      } catch (err) {
        showError(panelEl, err.message);
        setLoading(btn, false, 'Continue');
      }
    });
  }

  if (document.querySelector('.auth-panel[data-panel="setup"]')) {
    wireMobileFlow({
      prefix: 'setup',
      purpose: 'signup',
      onComplete: async ({ mobile, password }) => {
        await AuthClient.setPassword(mobile, password);
        window.location.href = dashboardUrl;
      },
    });
  }

  if (document.querySelector('.auth-panel[data-panel="forgot"]')) {
    wireMobileFlow({
      prefix: 'forgot',
      purpose: 'forgot_password',
      onComplete: async ({ mobile, password }) => {
        await AuthClient.resetPassword(mobile, password);
        switchTab('login');
        const loginPanel = document.querySelector('.auth-panel[data-panel="login"]');
        showAlert(loginPanel, 'success', 'Password reset. Please log in with your new password.');
      },
    });
  }
});
