/**
 * Phase 6 — Payslip view/print page. Works from two entry points:
 *  - Admin: /payslip?payrollId=<id>  -> GET /api/admin/payroll/:id/payslip
 *  - Employee: /payslip?year=&month= -> GET /api/payroll/me/payslip
 * Print-to-PDF is handled by the browser's native print dialog
 * (see the "Print / Save as PDF" button + @media print rules in
 * public/payslip/index.html) rather than a server-generated PDF, to
 * avoid adding a heavy PDF dependency for a Phase 6 nice-to-have.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const sheet = document.getElementById('payslip-sheet');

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

  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  function renderPayslip(p) {
    const allowanceRows = (p.allowances || [])
      .map((a) => `<tr><td>${escapeHtml(a.name)}</td><td>${money(a.amount)}</td></tr>`)
      .join('');
    const deductionRows = (p.recurringDeductions || [])
      .map((d) => `<tr><td>${escapeHtml(d.name)}</td><td>${money(d.amount)}</td></tr>`)
      .join('');

    sheet.innerHTML = `
      <div class="payslip-header">
        <div>
          ${p.company.logo ? `<img src="${escapeHtml(p.company.logo)}" alt="Logo" />` : ''}
          <div class="payslip-company-name">${escapeHtml(p.company.name)}</div>
          ${p.company.address ? `<div class="payslip-company-address">${escapeHtml(p.company.address)}</div>` : ''}
        </div>
        <div>
          <div class="payslip-title">Payslip</div>
          <div class="payslip-period">${MONTH_NAMES[p.month - 1]} ${p.year}</div>
          <div class="payslip-period">Status: ${escapeHtml(p.status)}</div>
        </div>
      </div>

      <div class="payslip-grid">
        <div class="payslip-block">
          <h4>Employee</h4>
          <div class="card-row"><span class="label">Name</span><span>${escapeHtml(p.employee.fullName)}</span></div>
          <div class="card-row"><span class="label">Employee ID</span><span>${escapeHtml(p.employee.employeeCode || '-')}</span></div>
          <div class="card-row"><span class="label">Department</span><span>${escapeHtml(p.employee.department || '-')}</span></div>
          <div class="card-row"><span class="label">Designation</span><span>${escapeHtml(p.employee.designation || '-')}</span></div>
        </div>
        <div class="payslip-block">
          <h4>Attendance</h4>
          <div class="card-row"><span class="label">Working Days</span><span>${p.attendance.workingDays}</span></div>
          <div class="card-row"><span class="label">Present Days</span><span>${p.attendance.presentDays}</span></div>
          <div class="card-row"><span class="label">Paid Leave</span><span>${p.attendance.paidLeaveDays}</span></div>
          <div class="card-row"><span class="label">Unpaid Leave</span><span>${p.attendance.unpaidLeaveDays}</span></div>
          <div class="card-row"><span class="label">Absent Days</span><span>${p.attendance.absentDays}</span></div>
        </div>
      </div>

      <div class="payslip-grid">
        <div class="payslip-block">
          <h4>Earnings</h4>
          <table class="payslip-table">
            <tr><td>Basic Salary</td><td>${money(p.basicSalary)}</td></tr>
            ${allowanceRows}
            <tr><td>Adjustments (bonus/incentive/etc.)</td><td>${money(p.adjustmentEarnings)}</td></tr>
          </table>
        </div>
        <div class="payslip-block">
          <h4>Deductions</h4>
          <table class="payslip-table">
            ${deductionRows}
            <tr><td>Unpaid Leave / Absence</td><td>${money(p.unpaidLeaveDeduction)}</td></tr>
            <tr><td>Adjustments (advance/loan/etc.)</td><td>${money(p.adjustmentDeductions)}</td></tr>
          </table>
        </div>
      </div>

      <div class="payslip-totals">
        <div class="card-row"><span class="label">Gross Salary</span><span>${money(p.grossSalary)}</span></div>
        <div class="card-row"><span class="label">Total Deductions</span><span>${money(p.totalDeductions)}</span></div>
        <div class="card-row payslip-net"><span class="label">Net Salary</span><span>${money(p.netSalary)}</span></div>
      </div>
    `;
  }

  const params = new URLSearchParams(window.location.search);
  const payrollId = params.get('payrollId');
  const year = params.get('year');
  const month = params.get('month');

  try {
    await AuthClient.me();
  } catch (err) {
    window.location.href = '/login';
    return;
  }

  try {
    let payslip;
    if (payrollId) {
      const result = await window.apiRequest('GET', `/admin/payroll/${payrollId}/payslip`);
      payslip = result.payslip;
    } else if (year && month) {
      const result = await window.apiRequest('GET', `/payroll/me/payslip?year=${year}&month=${month}`);
      payslip = result.payslip;
    } else {
      sheet.innerHTML = '<p class="empty-state">No payroll period specified.</p>';
      return;
    }
    renderPayslip(payslip);
  } catch (err) {
    sheet.innerHTML = `<p class="empty-state">Couldn't load payslip: ${escapeHtml(err.message)}</p>`;
  }
});
