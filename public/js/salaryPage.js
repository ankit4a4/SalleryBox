/**
 * Phase 6 — Employee salary tab: current salary breakdown, salary
 * history, finalized payroll history, and a link to view/print a
 * payslip for a chosen month. Uses window.apiRequest (from
 * authClient.js) for /api/salary and /api/payroll calls. Requires an
 * authenticated employee session.
 */
document.addEventListener('DOMContentLoaded', () => {
  const currentSummary = document.getElementById('salary-current-summary');
  const historyList = document.getElementById('salary-history-list');
  const payrollHistoryList = document.getElementById('payroll-history-list');
  const payslipYear = document.getElementById('payslip-year');
  const payslipMonth = document.getElementById('payslip-month');
  const payslipViewBtn = document.getElementById('payslip-view-btn');

  // If the salary tab markup isn't on this page (defensive), bail out.
  if (!currentSummary || !historyList) return;

  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function money(n) {
    const v = Number(n || 0);
    return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  const now = new Date();
  payslipYear.value = now.getFullYear();
  payslipMonth.innerHTML = MONTH_NAMES.map((name, idx) => `<option value="${idx + 1}">${name}</option>`).join('');
  payslipMonth.value = String(now.getMonth() + 1);

  async function loadCurrentSalary() {
    try {
      const { structure } = await window.apiRequest('GET', '/salary/me');
      if (!structure) {
        currentSummary.innerHTML = '<p class="coming-soon">Your salary hasn\'t been set up yet.</p>';
        return;
      }
      const allowanceRows = (structure.allowances || [])
        .map((a) => `<div class="card-row"><span class="label">${escapeHtml(a.name)}</span><span>${money(a.amount)}</span></div>`)
        .join('');
      currentSummary.innerHTML = `
        <div class="card-row"><span class="label">Basic Salary</span><span>${money(structure.basicSalary)}</span></div>
        ${allowanceRows}
        <div class="card-row"><span class="label"><strong>Gross Fixed</strong></span><span><strong>${money(structure.grossFixed)}</strong></span></div>
      `;
    } catch (err) {
      currentSummary.innerHTML = `<p class="coming-soon">Couldn't load your salary: ${escapeHtml(err.message)}</p>`;
    }
  }

  async function loadSalaryHistory() {
    try {
      const { history } = await window.apiRequest('GET', '/salary/me/history');
      if (!history.length) {
        historyList.innerHTML = '<p class="coming-soon">No salary history yet.</p>';
        return;
      }
      historyList.innerHTML = history
        .map((h) => `
          <div class="card-row">
            <span class="label">${new Date(h.effectiveFrom).toLocaleDateString()}</span>
            <span>Basic ${money(h.basicSalary)}${h.reason ? ' &middot; ' + escapeHtml(h.reason) : ''}</span>
          </div>`)
        .join('');
    } catch (err) {
      historyList.innerHTML = `<p class="coming-soon">Couldn't load salary history: ${escapeHtml(err.message)}</p>`;
    }
  }

  async function loadPayrollHistory() {
    try {
      const { payroll } = await window.apiRequest('GET', '/payroll/me');
      if (!payroll.length) {
        payrollHistoryList.innerHTML = '<p class="coming-soon">No finalized payslips yet.</p>';
        return;
      }
      payrollHistoryList.innerHTML = payroll
        .map((p) => `
          <div class="card-row">
            <span class="label">${MONTH_NAMES[p.month - 1]} ${p.year}</span>
            <span>Net ${money(p.netSalary)} &middot; <a href="/payslip?year=${p.year}&month=${p.month}" target="_blank">View</a></span>
          </div>`)
        .join('');
    } catch (err) {
      payrollHistoryList.innerHTML = `<p class="coming-soon">Couldn't load payroll history: ${escapeHtml(err.message)}</p>`;
    }
  }

  payslipViewBtn.addEventListener('click', () => {
    if (!payslipYear.value || !payslipMonth.value) return;
    window.open(`/payslip?year=${payslipYear.value}&month=${payslipMonth.value}`, '_blank');
  });

  // ---------- Init ----------
  loadCurrentSalary();
  loadSalaryHistory();
  loadPayrollHistory();
});
