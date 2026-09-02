/**
 * Employee Attendance tab — GPS + selfie attendance.
 * The camera lives inline on the tab (no bottom-sheet modal): it starts
 * automatically whenever an action (check-in or check-out) is pending,
 * with the relevant action button visible immediately alongside it.
 * Requires an authenticated session (no daily re-login).
 */
document.addEventListener('DOMContentLoaded', () => {
  const els = {
    statusSummary: document.getElementById('attendance-status-summary'),
    checkInBtn: document.getElementById('check-in-btn'),
    checkOutBtn: document.getElementById('check-out-btn'),
    breakStartBtn: document.getElementById('break-start-btn'),
    breakEndBtn: document.getElementById('break-end-btn'),
    errorBox: document.getElementById('attendance-error'),
    history: document.getElementById('attendance-history'),

    cameraCard: document.getElementById('attendance-camera-card'),
    cameraTitle: document.getElementById('attendance-camera-title'),
    cameraStatus: document.getElementById('attendance-modal-status'),
    video: document.getElementById('attendance-camera-video'),
    canvas: document.getElementById('attendance-camera-canvas'),
    preview: document.getElementById('attendance-selfie-preview'),
    retakeBtn: document.getElementById('attendance-retake-btn'),

    calTitle: document.getElementById('att-cal-title'),
    calGrid: document.getElementById('att-cal-grid'),
    calPrev: document.getElementById('att-cal-prev'),
    calNext: document.getElementById('att-cal-next'),

    confirmOverlay: document.getElementById('attendance-confirm-modal-overlay'),
    confirmBox: document.getElementById('attendance-confirm-box'),
    confirmIcon: document.getElementById('attendance-confirm-icon'),
    confirmTitle: document.getElementById('attendance-confirm-title'),
    confirmPhoto: document.getElementById('attendance-confirm-photo'),
    confirmMessage: document.getElementById('attendance-confirm-message'),
    confirmOk: document.getElementById('attendance-confirm-ok'),
  };

  // If the attendance markup isn't on this page (defensive), bail out.
  if (!els.cameraCard || !els.checkInBtn) return;

  let stream = null;
  let selfieBlob = null;
  let cameraStarted = false;
  let capturedForMode = null; // 'check-in' | 'check-out' | null — which action the current capture is for
  let pendingMode = null; // 'check-in' | 'check-out' | null — which action is currently actionable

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

  // Renders small clickable thumbnails for a history row's selfies (own
  // records only — served via /api/attendance/selfie/:id/:kind, which
  // enforces the viewer owns the record).
  function selfieThumbs(record) {
    const thumbs = [
      record.hasCheckInSelfie
        ? `<a class="selfie-thumb-link" href="/api/attendance/selfie/${record.id}/checkin" target="_blank" rel="noopener"><img class="selfie-thumb" src="/api/attendance/selfie/${record.id}/checkin" alt="Check-in selfie" loading="lazy" /></a>`
        : '',
      record.hasCheckOutSelfie
        ? `<a class="selfie-thumb-link" href="/api/attendance/selfie/${record.id}/checkout" target="_blank" rel="noopener"><img class="selfie-thumb" src="/api/attendance/selfie/${record.id}/checkout" alt="Check-out selfie" loading="lazy" /></a>`
        : '',
    ].join('');
    return thumbs || '--';
  }

  function showError(message) {
    els.errorBox.textContent = message;
    els.errorBox.style.display = 'block';
  }

  function clearError() {
    els.errorBox.style.display = 'none';
    els.errorBox.textContent = '';
  }

  // ---------- Check-in / check-out confirmation popup ----------

  function showConfirmModal({ success, title, message, photoBlob }) {
    els.confirmBox.classList.toggle('is-error', !success);
    els.confirmIcon.textContent = success ? '✓' : '✕';
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;

    if (photoBlob) {
      els.confirmPhoto.src = URL.createObjectURL(photoBlob);
      els.confirmPhoto.style.display = 'block';
    } else {
      els.confirmPhoto.style.display = 'none';
    }

    els.confirmOverlay.classList.add('visible');
  }

  function closeConfirmModal() {
    els.confirmOverlay.classList.remove('visible');
  }

  els.confirmOk.addEventListener('click', closeConfirmModal);
  els.confirmOverlay.addEventListener('click', (e) => {
    if (e.target === els.confirmOverlay) closeConfirmModal();
  });

  // ---------- API helpers (multipart, so window.apiRequest's JSON-only
  // wrapper from authClient.js isn't reused here) ----------

  async function apiJson(method, path) {
    const res = await fetch(`/api${path}`, { method, credentials: 'same-origin' });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.message) || `Request failed (${res.status})`);
    return data;
  }

  async function apiMultipart(path, formData) {
    const res = await fetch(`/api${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      body: formData,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.message) || `Request failed (${res.status})`);
    return data;
  }

  // ---------- Rendering ----------

  function renderStatus(attendance) {
    let html;
    let showCheckIn = true;
    let showCheckOut = false;
    let showBreakStart = false;
    let showBreakEnd = false;

    if (!attendance || !attendance.checkInTime) {
      html = `<p>You haven't checked in today.</p>`;
      pendingMode = 'check-in';
    } else if (!attendance.checkOutTime) {
      const activeBreak = (attendance.breaks || []).find((b) => !b.endedAt);
      showCheckIn = false;
      showCheckOut = true;
      showBreakStart = !activeBreak;
      showBreakEnd = !!activeBreak;
      pendingMode = activeBreak ? null : 'check-out';

      html = `
        <p><strong>Checked in:</strong> ${formatTime(attendance.checkInTime)}</p>
        <p><strong>Status:</strong> ${escapeHtml(activeBreak ? 'On break' : attendance.status)}</p>
      `;
    } else {
      showCheckIn = false;
      showCheckOut = false;
      pendingMode = null;
      html = `
        <p><strong>Checked in:</strong> ${formatTime(attendance.checkInTime)}</p>
        <p><strong>Checked out:</strong> ${formatTime(attendance.checkOutTime)}</p>
        <p><strong>Working time:</strong> ${formatMinutes(attendance.totalWorkingMinutes)}</p>
        <p><strong>Break time:</strong> ${formatMinutes(attendance.breakMinutes)}</p>
      `;
    }

    els.statusSummary.innerHTML = html;

    els.checkInBtn.style.display = showCheckIn ? 'inline-block' : 'none';
    els.checkOutBtn.style.display = showCheckOut ? 'inline-block' : 'none';
    els.breakStartBtn.style.display = showBreakStart ? 'inline-block' : 'none';
    els.breakEndBtn.style.display = showBreakEnd ? 'inline-block' : 'none';

    // Disable checkout while a break is active — must end the break first.
    els.checkOutBtn.disabled = showBreakEnd;
    els.checkOutBtn.title = showBreakEnd ? 'End your active break before checking out.' : '';

    syncCamera();
  }

  async function loadToday() {
    try {
      const { attendance } = await apiJson('GET', '/attendance/today');
      renderStatus(attendance);
    } catch (err) {
      els.statusSummary.textContent = 'Could not load attendance status.';
    }
  }

  async function loadHistory() {
    try {
      const { records } = await apiJson('GET', '/attendance/history?limit=15');
      if (!records || !records.length) {
        els.history.innerHTML = `<p class="coming-soon">No attendance history yet.</p>`;
        return;
      }
      els.history.innerHTML = `
        <table class="attendance-history-table">
          <thead>
            <tr><th>Date</th><th>In</th><th>Out</th><th>Hours</th><th>Break</th><th>Status</th><th>Selfie</th></tr>
          </thead>
          <tbody>
            ${records.map((r) => `
              <tr>
                <td>${escapeHtml(r.date)}</td>
                <td>${formatTime(r.checkInTime)}</td>
                <td>${formatTime(r.checkOutTime)}</td>
                <td>${formatMinutes(r.totalWorkingMinutes)}</td>
                <td>${formatMinutes(r.breakMinutes)}</td>
                <td>${escapeHtml(r.status)}</td>
                <td>${selfieThumbs(r)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } catch (err) {
      els.history.innerHTML = `<p class="coming-soon">Could not load history.</p>`;
    }
  }

  // ---------- Monthly attendance calendar ----------

  let calendarViewDate = new Date(); // any date within the currently viewed month
  const HALF_DAY_MINUTES_THRESHOLD = 240; // < 4h worked counts as a half day

  function pad2(n) { return String(n).padStart(2, '0'); }

  function monthKeyBounds(viewDate) {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth(); // 0-based
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstWeekday = new Date(year, month, 1).getDay(); // 0=Sun
    const from = `${year}-${pad2(month + 1)}-01`;
    const to = `${year}-${pad2(month + 1)}-${pad2(daysInMonth)}`;
    return { year, month, daysInMonth, firstWeekday, from, to };
  }

  function classifyRecord(record) {
    if (!record) return null;
    if (record.status === 'on_leave') return 'leave';
    if (record.status === 'absent') return 'absent';
    // present / working / checked_out / late — check for a half day
    if (record.totalWorkingMinutes !== null && record.totalWorkingMinutes !== undefined
      && record.totalWorkingMinutes < HALF_DAY_MINUTES_THRESHOLD) {
      return 'halfday';
    }
    return 'present';
  }

  async function loadCalendar() {
    if (!els.calGrid) return;
    const { year, month, daysInMonth, firstWeekday, from, to } = monthKeyBounds(calendarViewDate);

    const monthLabel = calendarViewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    els.calTitle.textContent = monthLabel;

    const today = new Date();
    const todayKey = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;
    const isCurrentOrFutureMonth = year > today.getFullYear()
      || (year === today.getFullYear() && month >= today.getMonth());
    els.calNext.disabled = isCurrentOrFutureMonth;

    let recordsByDate = {};
    try {
      const { records } = await apiJson('GET', `/attendance/history?from=${from}&to=${to}&limit=100`);
      (records || []).forEach((r) => { recordsByDate[r.date] = r; });
    } catch (err) {
      els.calGrid.innerHTML = '';
      const msg = document.createElement('p');
      msg.className = 'att-cal-empty';
      msg.textContent = 'Could not load calendar.';
      els.calGrid.replaceWith(msg);
      return;
    }

    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push('<div class="att-cal-cell is-empty"><span class="att-cal-day"></span></div>');
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = `${year}-${pad2(month + 1)}-${pad2(day)}`;
      const record = recordsByDate[dateKey];
      const kind = classifyRecord(record);
      let statusClass = '';
      if (kind) {
        statusClass = `status-${kind} has-status`;
      } else if (dateKey > todayKey) {
        statusClass = 'status-future';
      } else {
        statusClass = 'status-absent has-status';
      }
      const todayClass = dateKey === todayKey ? ' is-today' : '';
      cells.push(`<div class="att-cal-cell ${statusClass}${todayClass}"><span class="att-cal-day">${day}</span></div>`);
    }

    els.calGrid.innerHTML = cells.join('');
  }

  if (els.calPrev) {
    els.calPrev.addEventListener('click', () => {
      calendarViewDate = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() - 1, 1);
      loadCalendar();
    });
  }

  if (els.calNext) {
    els.calNext.addEventListener('click', () => {
      if (els.calNext.disabled) return;
      calendarViewDate = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + 1, 1);
      loadCalendar();
    });
  }

  function refreshAll() {
    loadToday();
    loadHistory();
    loadCalendar();
  }

  // ---------- Inline camera (auto-starts whenever an action is pending) ----------

  function resetCaptureUI() {
    els.video.style.display = 'block';
    els.preview.style.display = 'none';
    els.retakeBtn.style.display = 'none';
    selfieBlob = null;
    capturedForMode = null;
  }

  async function startCamera() {
    if (cameraStarted) return;
    resetCaptureUI();
    els.cameraStatus.textContent = 'Requesting camera access...';
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      els.video.srcObject = stream;
      cameraStarted = true;
      els.cameraStatus.textContent = 'Center your face and tap the button to continue.';
    } catch (err) {
      els.cameraStatus.textContent = 'Camera permission denied or unavailable. Please allow camera access and try again.';
    }
  }

  function stopCamera() {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    cameraStarted = false;
  }

  // The camera card is only relevant while a check-in/check-out selfie is
  // actually needed. Otherwise (on break, or already checked out for the
  // day) it stays hidden so the status card is what's visible.
  function syncCamera() {
    if (pendingMode === 'check-in' || pendingMode === 'check-out') {
      els.cameraCard.style.display = 'block';
      els.cameraTitle.textContent = pendingMode === 'check-in' ? 'Mark Attendance — Check In' : 'Mark Attendance — Check Out';
      if (capturedForMode !== pendingMode) {
        // Fresh action (or the mode changed) — make sure we're showing a
        // live camera, not a stale captured frame from a previous action.
        resetCaptureUI();
        startCamera();
      }
    } else {
      els.cameraCard.style.display = 'none';
      stopCamera();
      resetCaptureUI();
    }
  }

  function capturePhoto() {
    return new Promise((resolve) => {
      const video = els.video;
      const canvas = els.canvas;
      canvas.width = video.videoWidth || 480;
      canvas.height = video.videoHeight || 640;
      const ctx = canvas.getContext('2d');
      // Draws the raw (unmirrored) camera frame — the CSS mirror is a
      // display-only flip for a natural selfie preview; the stored photo
      // itself stays true to what the camera actually saw.
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      canvas.toBlob((blob) => {
        selfieBlob = blob;
        capturedForMode = pendingMode;
        els.preview.src = URL.createObjectURL(blob);
        els.preview.style.display = 'block';
        els.video.style.display = 'none';
        stopCamera();

        els.retakeBtn.style.display = 'inline-block';
        els.cameraStatus.textContent = 'Selfie captured. Retake if needed, or continue.';
        resolve(blob);
      }, 'image/jpeg', 0.85);
    });
  }

  function getLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported on this device.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve(pos.coords),
        (err) => reject(err),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
  }

  async function submitAttendance(mode) {
    clearError();
    els.cameraStatus.textContent = 'Requesting location...';

    let coords;
    try {
      coords = await getLocation();
    } catch (err) {
      els.cameraStatus.textContent =
        'Location permission denied or unavailable. Please allow location access and try again.';
      return;
    }

    els.cameraStatus.textContent = 'Checking attendance...';

    const formData = new FormData();
    formData.append('selfie', selfieBlob, 'selfie.jpg');
    formData.append('latitude', String(coords.latitude));
    formData.append('longitude', String(coords.longitude));
    if (coords.accuracy !== undefined && coords.accuracy !== null) {
      formData.append('accuracy', String(coords.accuracy));
    }

    try {
      const path = mode === 'check-in' ? '/attendance/check-in' : '/attendance/check-out';
      await apiMultipart(path, formData);
      const now = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
      els.cameraStatus.textContent = 'Attendance recorded successfully.';
      showConfirmModal({
        success: true,
        title: mode === 'check-in' ? 'Checked In!' : 'Checked Out!',
        message: `Recorded at ${now}. Your selfie and location were saved.`,
        photoBlob: selfieBlob,
      });
      setTimeout(refreshAll, 500);
    } catch (err) {
      showError(`Attendance failed: ${err.message}`);
      els.cameraStatus.textContent = 'Tap the button again to retry.';
      showConfirmModal({
        success: false,
        title: mode === 'check-in' ? 'Check-In Failed' : 'Check-Out Failed',
        message: err.message,
        photoBlob: null,
      });
    }
  }

  // A single tap: if the camera is live, this both captures the selfie
  // AND (once a selfie exists) confirms + submits — no separate modal or
  // multi-step dialog to get through first.
  async function handleActionTap(mode) {
    clearError();
    if (!selfieBlob || capturedForMode !== mode) {
      await capturePhoto();
      // Auto-continue straight to submit once the frame is captured.
      await submitAttendance(mode);
      return;
    }
    await submitAttendance(mode);
  }

  els.checkInBtn.addEventListener('click', () => handleActionTap('check-in'));
  els.checkOutBtn.addEventListener('click', () => handleActionTap('check-out'));
  els.retakeBtn.addEventListener('click', () => {
    resetCaptureUI();
    startCamera();
  });

  els.breakStartBtn.addEventListener('click', async () => {
    clearError();
    try {
      await apiJson('POST', '/attendance/break-start');
      refreshAll();
    } catch (err) {
      showError(err.message);
    }
  });

  els.breakEndBtn.addEventListener('click', async () => {
    clearError();
    try {
      await apiJson('POST', '/attendance/break-end');
      refreshAll();
    } catch (err) {
      showError(err.message);
    }
  });

  // Re-sync the camera whenever the employee navigates back to the
  // Attendance tab (it's stopped while another tab is active to avoid
  // holding the camera open in the background).
  window.addEventListener('employee-tab-changed', (e) => {
    if (e.detail && e.detail.tab === 'attendance') {
      syncCamera();
    } else {
      stopCamera();
    }
  });

  refreshAll();
});
