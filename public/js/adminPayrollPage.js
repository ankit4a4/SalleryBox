/**
 * Phase 6 — Admin payroll: summary stats, payroll generation, payroll
 * record listing/review/finalize/mark-paid/adjustments, and salary
 * management (set/revise + history). Loaded lazily the first time the
 * "Payroll" nav section is opened (see adminDashboardPage.js).
 */
document.addEventListener('DOMContentLoaded', () => {
  const payrollTbody = document.getElementById('payroll-tbody');
  if (!payrollTbody) return; // markup not present on this page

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

  function buildQuery(params) {
    const query = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
    return query ? `?${query}` : '';
  }

  function statusPillClass(status) {
    return { generated: 'pending_setup', finalized: 'active', paid: 'active', draft: 'inactive' }[status] || 'pending_setup';
  }

  function populateMonthSelect(select, includeAll) {
    if (includeAll) select.innerHTML = '<option value="">All months</option>';
    MONTH_NAMES.forEach((name, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx + 1);
      opt.textContent = name;
      select.appendChild(opt);
    });
  }

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  // ---------- Elements ----------
  const summaryYear = document.getElementById('payroll-summary-year');
  const summaryMonth = document.getElementById('payroll-summary-month');
  const summaryLoadBtn = document.getElementById('payroll-summary-load');
  const statsGrid = document.getElementById('payroll-stats-grid');

  const generateYear = document.getElementById('generate-year');
  const generateMonth = document.getElementById('generate-month');
  const generateBtn = document.getElementById('generate-payroll-btn');
  const generateResult = document.getElementById('generate-payroll-result');

  const filterYear = document.getElementById('payroll-filter-year');
  const filterMonth = document.getElementById('payroll-filter-month');
  const filterStatus = document.getElementById('payroll-filter-status');
  const filterDepartment = document.getElementById('payroll-filter-department');
  const filterApplyBtn = document.getElementById('payroll-filter-apply');
  const filterClearBtn = document.getElementById('payroll-filter-clear');
  const paginationRow = document.getElementById('payroll-pagination-row');

  populateMonthSelect(summaryMonth, false);
  populateMonthSelect(generateMonth, false);
  populateMonthSelect(filterMonth, true);
  summaryYear.value = currentYear;
  summaryMonth.value = String(currentMonth);
  generateYear.value = currentYear;
  generateMonth.value = String(currentMonth);

  let listState = { page: 1, limit: 20 };
  let loadedOnce = false;

  // ================== Summary ==================

  async function loadSummary() {
    if (!summaryYear.value || !summaryMonth.value) return;
    try {
      const query = buildQuery({ year: summaryYear.value, month: summaryMonth.value });
      const { summary } = await window.apiRequest('GET', `/admin/payroll/summary${query}`);
      const cards = [
        ['Total Employees', summary.totalEmployees],
        ['Total Gross', money(summary.totalGrossPayroll)],
        ['Total Deductions', money(summary.totalDeductions)],
        ['Total Net', money(summary.totalNetPayroll)],
        ['Draft', summary.draftCount],
        ['Generated', summary.generatedCount],
        ['Finalized', summary.finalizedCount],
        ['Paid', summary.paidCount],
      ];
      statsGrid.innerHTML = cards
        .map(([label, value]) => `
          <div class="stat-card">
            <div class="stat-label">${label}</div>
            <div class="stat-value">${value}</div>
          </div>`)
        .join('');
    } catch (err) {
      statsGrid.innerHTML = `<div class="empty-state">Couldn't load summary: ${escapeHtml(err.message)}</div>`;
    }
  }

  summaryLoadBtn.addEventListener('click', loadSummary);

  // ================== Generate ==================

  generateBtn.addEventListener('click', async () => {
    if (!generateYear.value || !generateMonth.value) {
      generateResult.textContent = 'Select a year and month first.';
      return;
    }
    generateResult.textContent = 'Generating...';
    generateBtn.disabled = true;
    try {
      const result = await window.apiRequest('POST', '/admin/payroll/generate', {
        year: Number(generateYear.value),
        month: Number(generateMonth.value),
      });
      generateResult.textContent = `Generated ${result.generatedCount} payroll record(s); skipped ${result.skippedCount}.`;
      listState.page = 1;
      loadPayroll();
      loadSummary();
    } catch (err) {
      generateResult.textContent = `Couldn't generate payroll: ${err.message}`;
    } finally {
      generateBtn.disabled = false;
    }
  });

  // ================== Payroll list ==================

  async function loadPayroll() {
    payrollTbody.innerHTML = '<tr><td colspan="7">Loading...</td></tr>';
    try {
      const query = buildQuery({
        year: filterYear.value,
        month: filterMonth.value,
        status: filterStatus.value,
        department: filterDepartment.value.trim(),
        page: listState.page,
        limit: listState.limit,
      });
      const { payroll, pagination } = await window.apiRequest('GET', `/admin/payroll${query}`);

      if (!payroll.length) {
        payrollTbody.innerHTML = '<tr><td colspan="7" class="empty-state">No payroll records found.</td></tr>';
        paginationRow.innerHTML = '';
        return;
      }

      payrollTbody.innerHTML = payroll
        .map((p) => {
          const emp = p.employee
            ? `${escapeHtml(p.employee.fullName)}${p.employee.employeeCode ? ` (${escapeHtml(p.employee.employeeCode)})` : ''}${
                p.employee.id
                  ? ` <span class="mongo-id" title="Click to copy" data-copy-id="${escapeHtml(p.employee.id)}">${escapeHtml(p.employee.id)}</span>`
                  : ''
              }`
            : '-';
          return `
            <tr>
              <td>${emp}</td>
              <td>${MONTH_NAMES[p.month - 1]} ${p.year}</td>
              <td>${money(p.grossSalary)}</td>
              <td>${money(p.totalDeductions)}</td>
              <td>${money(p.netSalary)}</td>
              <td><span class="status-pill ${statusPillClass(p.status)}">${escapeHtml(p.status)}</span></td>
              <td><button type="button" class="btn-secondary view-payroll-btn" data-id="${p.id}" style="padding:4px 10px; font-size:12px;">View</button></td>
            </tr>`;
        })
        .join('');

      payrollTbody.querySelectorAll('.view-payroll-btn').forEach((btn) => {
        btn.addEventListener('click', () => openPayrollDetail(btn.dataset.id));
      });

      renderPagination(pagination);
    } catch (err) {
      payrollTbody.innerHTML = `<tr><td colspan="7" class="empty-state">Couldn't load payroll: ${escapeHtml(err.message)}</td></tr>`;
      paginationRow.innerHTML = '';
    }
  }

  function renderPagination(pagination) {
    if (!pagination || pagination.pages <= 1) {
      paginationRow.innerHTML = '';
      return;
    }
    paginationRow.innerHTML = `
      <button type="button" id="payroll-prev-page-btn" ${pagination.page <= 1 ? 'disabled' : ''}>Prev</button>
      <span>Page ${pagination.page} of ${pagination.pages}</span>
      <button type="button" id="payroll-next-page-btn" ${pagination.page >= pagination.pages ? 'disabled' : ''}>Next</button>
    `;
    const prevBtn = document.getElementById('payroll-prev-page-btn');
    const nextBtn = document.getElementById('payroll-next-page-btn');
    if (prevBtn) prevBtn.addEventListener('click', () => { listState.page -= 1; loadPayroll(); });
    if (nextBtn) nextBtn.addEventListener('click', () => { listState.page += 1; loadPayroll(); });
  }

  filterApplyBtn.addEventListener('click', () => { listState.page = 1; loadPayroll(); });
  filterClearBtn.addEventListener('click', () => {
    filterYear.value = '';
    filterMonth.value = '';
    filterStatus.value = '';
    filterDepartment.value = '';
    listState.page = 1;
    loadPayroll();
  });

  // ================== Payroll detail modal ==================

  const detailOverlay = document.getElementById('payroll-detail-modal-overlay');
  const detailBody = document.getElementById('payroll-detail-body');
  const detailClose = document.getElementById('payroll-detail-close');
  const detailFinalizeBtn = document.getElementById('payroll-detail-finalize');
  const detailMarkPaidBtn = document.getElementById('payroll-detail-mark-paid');
  const detailAddAdjustmentBtn = document.getElementById('payroll-detail-add-adjustment');
  const detailPayslipLink = document.getElementById('payroll-detail-payslip-link');

  let currentPayrollId = null;

  function renderPayrollDetail(payroll, adjustments) {
    const allowancesRows = (payroll.allowances || [])
      .map((a) => `<div class="card-row"><span class="label">${escapeHtml(a.name)}</span><span>${money(a.amount)}</span></div>`)
      .join('') || '<div class="card-row"><span class="label">None</span><span>-</span></div>';
    const deductionRows = (payroll.recurringDeductions || [])
      .map((d) => `<div class="card-row"><span class="label">${escapeHtml(d.name)}</span><span>${money(d.amount)}</span></div>`)
      .join('') || '<div class="card-row"><span class="label">None</span><span>-</span></div>';
    const adjRows = (adjustments || [])
      .map((a) => `
        <tr>
          <td>${escapeHtml(a.category)}</td>
          <td>${escapeHtml(a.type)}</td>
          <td>${money(a.amount)}</td>
          <td>${escapeHtml(a.reason)}</td>
        </tr>`)
      .join('') || '<tr><td colspan="4" class="empty-state">No adjustments.</td></tr>';

    const emp = payroll.employee
      ? `${escapeHtml(payroll.employee.fullName)}${payroll.employee.employeeCode ? ` (${escapeHtml(payroll.employee.employeeCode)})` : ''}${
          payroll.employee.id
            ? ` <span class="mongo-id" title="Click to copy" data-copy-id="${escapeHtml(payroll.employee.id)}">${escapeHtml(payroll.employee.id)}</span>`
            : ''
        }`
      : '-';

    detailBody.innerHTML = `
      <div class="card-row"><span class="label">Employee</span><span>${emp}</span></div>
      <div class="card-row"><span class="label">Period</span><span>${MONTH_NAMES[payroll.month - 1]} ${payroll.year}</span></div>
      <div class="card-row"><span class="label">Status</span><span class="status-pill ${statusPillClass(payroll.status)}">${escapeHtml(payroll.status)}</span></div>
      <div class="card-row"><span class="label">Basic Salary</span><span>${money(payroll.basicSalary)}</span></div>
      <h3 style="font-size:13px; margin:10px 0 4px;">Allowances</h3>
      ${allowancesRows}
      <h3 style="font-size:13px; margin:10px 0 4px;">Recurring Deductions</h3>
      ${deductionRows}
      <div class="card-row"><span class="label">Working / Present Days</span><span>${payroll.attendance.workingDays} / ${payroll.attendance.presentDays}</span></div>
      <div class="card-row"><span class="label">Paid / Unpaid Leave</span><span>${payroll.attendance.paidLeaveDays} / ${payroll.attendance.unpaidLeaveDays}</span></div>
      <div class="card-row"><span class="label">Absent Days</span><span>${payroll.attendance.absentDays}</span></div>
      <div class="card-row"><span class="label">Unpaid Leave/Absence Deduction</span><span>${money(payroll.unpaidLeaveDeduction)}</span></div>
      <div class="card-row"><span class="label">Adjustment Earnings</span><span>${money(payroll.adjustmentEarnings)}</span></div>
      <div class="card-row"><span class="label">Adjustment Deductions</span><span>${money(payroll.adjustmentDeductions)}</span></div>
      <div class="card-row"><span class="label"><strong>Gross Salary</strong></span><span><strong>${money(payroll.grossSalary)}</strong></span></div>
      <div class="card-row"><span class="label"><strong>Total Deductions</strong></span><span><strong>${money(payroll.totalDeductions)}</strong></span></div>
      <div class="card-row"><span class="label"><strong>Net Salary</strong></span><span><strong>${money(payroll.netSalary)}</strong></span></div>
      <p style="font-size:11px; color:#8a94a1; margin-top:8px;">${escapeHtml(payroll.assumptions || '')}</p>
      <h3 style="font-size:13px; margin:14px 0 4px;">Adjustments</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Category</th><th>Type</th><th>Amount</th><th>Reason</th></tr></thead>
          <tbody>${adjRows}</tbody>
        </table>
      </div>
    `;

    const editable = payroll.status === 'draft' || payroll.status === 'generated';
    detailAddAdjustmentBtn.style.display = editable ? '' : 'none';
    detailFinalizeBtn.style.display = editable ? '' : 'none';
    detailMarkPaidBtn.style.display = payroll.status === 'finalized' ? '' : 'none';
    detailPayslipLink.href = `/payslip?payrollId=${payroll.id}`;
  }

  async function openPayrollDetail(id) {
    currentPayrollId = id;
    detailBody.innerHTML = 'Loading...';
    detailOverlay.classList.add('visible');
    try {
      const { payroll, adjustments } = await window.apiRequest('GET', `/admin/payroll/${id}`);
      renderPayrollDetail(payroll, adjustments);
    } catch (err) {
      detailBody.innerHTML = `<p class="empty-state">Couldn't load payroll: ${escapeHtml(err.message)}</p>`;
    }
  }

  function closeDetail() {
    detailOverlay.classList.remove('visible');
    currentPayrollId = null;
  }
  detailClose.addEventListener('click', closeDetail);

  detailFinalizeBtn.addEventListener('click', async () => {
    if (!currentPayrollId) return;
    if (!window.confirm('Finalize this payroll? It will be locked from normal editing.')) return;
    try {
      await window.apiRequest('PATCH', `/admin/payroll/${currentPayrollId}/finalize`);
      openPayrollDetail(currentPayrollId);
      loadPayroll();
    } catch (err) {
      window.alert(`Couldn't finalize: ${err.message}`);
    }
  });

  detailMarkPaidBtn.addEventListener('click', async () => {
    if (!currentPayrollId) return;
    if (!window.confirm('Mark this payroll as paid? This is permanent.')) return;
    try {
      await window.apiRequest('PATCH', `/admin/payroll/${currentPayrollId}/mark-paid`);
      openPayrollDetail(currentPayrollId);
      loadPayroll();
    } catch (err) {
      window.alert(`Couldn't mark as paid: ${err.message}`);
    }
  });

  // ================== Adjustment modal ==================

  const adjustmentOverlay = document.getElementById('adjustment-modal-overlay');
  const adjustmentForm = document.getElementById('adjustment-form');
  const adjustmentError = document.getElementById('adjustment-form-error');
  const adjustmentCategory = document.getElementById('adjustment-category');
  const adjustmentType = document.getElementById('adjustment-type');
  const adjustmentAmount = document.getElementById('adjustment-amount');
  const adjustmentReason = document.getElementById('adjustment-reason');
  const adjustmentCancel = document.getElementById('adjustment-modal-cancel');

  const ADJUSTMENT_TYPES = {
    earning: ['bonus', 'incentive', 'overtime', 'other_earning'],
    deduction: ['advance', 'loan', 'penalty', 'other_deduction'],
  };

  function populateAdjustmentTypes() {
    const types = ADJUSTMENT_TYPES[adjustmentCategory.value] || [];
    adjustmentType.innerHTML = types.map((t) => `<option value="${t}">${t.replace('_', ' ')}</option>`).join('');
  }
  adjustmentCategory.addEventListener('change', populateAdjustmentTypes);

  detailAddAdjustmentBtn.addEventListener('click', () => {
    adjustmentError.style.display = 'none';
    adjustmentForm.reset();
    populateAdjustmentTypes();
    adjustmentOverlay.classList.add('visible');
  });
  adjustmentCancel.addEventListener('click', () => adjustmentOverlay.classList.remove('visible'));

  adjustmentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentPayrollId) return;
    adjustmentError.style.display = 'none';
    try {
      await window.apiRequest('POST', `/admin/payroll/${currentPayrollId}/adjustments`, {
        category: adjustmentCategory.value,
        type: adjustmentType.value,
        amount: Number(adjustmentAmount.value),
        reason: adjustmentReason.value,
      });
      adjustmentOverlay.classList.remove('visible');
      openPayrollDetail(currentPayrollId);
      loadPayroll();
    } catch (err) {
      adjustmentError.textContent = err.message;
      adjustmentError.style.display = 'block';
    }
  });

  // ================== Salary management ==================

  const salaryEmployeeIdInput = document.getElementById('salary-employee-id');
  const salaryLoadBtn = document.getElementById('salary-load-btn');
  const salaryCurrentBox = document.getElementById('salary-current-box');
  const salaryHistoryTbody = document.getElementById('salary-history-tbody');
  const salaryForm = document.getElementById('salary-form');
  const salaryFormError = document.getElementById('salary-form-error');
  const salaryFormSuccess = document.getElementById('salary-form-success');

  function parseLineItems(text) {
    if (!text || !text.trim()) return [];
    return text
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, amountStr] = part.split(':').map((s) => (s || '').trim());
        return { name, amount: Number(amountStr) };
      });
  }

  async function loadSalaryFor(employeeId) {
    salaryCurrentBox.innerHTML = 'Loading...';
    salaryHistoryTbody.innerHTML = '<tr><td colspan="5">Loading...</td></tr>';
    try {
      const [{ structure }, { history }] = await Promise.all([
        window.apiRequest('GET', `/admin/salary/${employeeId}`),
        window.apiRequest('GET', `/admin/salary/${employeeId}/history`),
      ]);

      salaryCurrentBox.innerHTML = structure
        ? `
          <div class="card-row"><span class="label">Basic Salary</span><span>${money(structure.basicSalary)}</span></div>
          <div class="card-row"><span class="label">Allowances Total</span><span>${money(structure.allowancesTotal)}</span></div>
          <div class="card-row"><span class="label">Recurring Deductions Total</span><span>${money(structure.recurringDeductionsTotal)}</span></div>
          <div class="card-row"><span class="label"><strong>Gross Fixed</strong></span><span><strong>${money(structure.grossFixed)}</strong></span></div>
        `
        : '<p class="empty-state">No salary structure set for this employee yet.</p>';

      salaryHistoryTbody.innerHTML = history.length
        ? history
            .map((h) => `
              <tr>
                <td>${new Date(h.effectiveFrom).toLocaleDateString()}</td>
                <td>${money(h.basicSalary)}</td>
                <td>${(h.allowances || []).map((a) => `${escapeHtml(a.name)}: ${money(a.amount)}`).join(', ') || '-'}</td>
                <td>${(h.recurringDeductions || []).map((d) => `${escapeHtml(d.name)}: ${money(d.amount)}`).join(', ') || '-'}</td>
                <td>${escapeHtml(h.reason || '-')}</td>
              </tr>`)
            .join('')
        : '<tr><td colspan="5" class="empty-state">No salary history yet.</td></tr>';
    } catch (err) {
      salaryCurrentBox.innerHTML = `<p class="empty-state">Couldn't load salary: ${escapeHtml(err.message)}</p>`;
      salaryHistoryTbody.innerHTML = '';
    }
  }

  salaryLoadBtn.addEventListener('click', () => {
    const id = salaryEmployeeIdInput.value.trim();
    if (id) loadSalaryFor(id);
  });

  salaryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    salaryFormError.style.display = 'none';
    salaryFormSuccess.style.display = 'none';
    const employeeId = salaryEmployeeIdInput.value.trim();
    if (!employeeId) {
      salaryFormError.textContent = 'Enter an employee ID above first.';
      salaryFormError.style.display = 'block';
      return;
    }
    try {
      const body = {
        basicSalary: Number(document.getElementById('salary-basic').value),
        allowances: parseLineItems(document.getElementById('salary-allowances').value),
        recurringDeductions: parseLineItems(document.getElementById('salary-deductions').value),
        reason: document.getElementById('salary-reason').value.trim() || undefined,
      };
      const effectiveFrom = document.getElementById('salary-effective-from').value;
      if (effectiveFrom) body.effectiveFrom = effectiveFrom;

      await window.apiRequest('POST', `/admin/salary/${employeeId}`, body);
      salaryFormSuccess.textContent = 'Salary saved.';
      salaryFormSuccess.style.display = 'block';
      salaryForm.reset();
      loadSalaryFor(employeeId);
    } catch (err) {
      salaryFormError.textContent = err.message;
      salaryFormError.style.display = 'block';
    }
  });

  // ================== Entry point ==================

  window.loadAdminPayrollSection = function loadAdminPayrollSection() {
    loadSummary();
    if (!loadedOnce) {
      loadedOnce = true;
      filterYear.value = currentYear;
      loadPayroll();
    } else {
      loadPayroll();
    }
  };
});
