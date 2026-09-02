/**
 * Phase 7: notification center for the employee dashboard's Home tab.
 * Renders the list, unread badge, and the "Enable Notifications" flow.
 * Does not auto-request notification permission — only in response to
 * an explicit tap on the "Enable Notifications" button.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const listEl = document.getElementById('notifications-list');
  const enableRow = document.getElementById('enable-notifications-row');
  const enableBtn = document.getElementById('enable-notifications-btn');
  const markAllBtn = document.getElementById('mark-all-read-btn');
  const navBadge = document.getElementById('nav-unread-badge');

  if (!listEl || typeof PwaClient === 'undefined') return;

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTime(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString();
  }

  function updateBadge(count) {
    if (!navBadge) return;
    if (count > 0) {
      navBadge.textContent = count > 99 ? '99+' : String(count);
      navBadge.style.display = 'inline-block';
    } else {
      navBadge.style.display = 'none';
    }
    if (markAllBtn) markAllBtn.style.display = count > 0 ? 'inline-block' : 'none';
  }

  async function refreshEnableRow() {
    if (!enableRow) return;
    try {
      const state = await PwaClient.getPushSubscriptionState();
      if (!state.supported || state.subscribed || state.permission === 'denied') {
        enableRow.style.display = 'none';
      } else {
        enableRow.style.display = 'flex';
      }
    } catch (err) {
      enableRow.style.display = 'none';
    }
  }

  async function loadNotifications() {
    try {
      const { notifications, unreadCount } = await PwaClient.Notifications.list(1, 20);
      updateBadge(unreadCount);

      if (!notifications.length) {
        listEl.innerHTML = '<p class="coming-soon">No notifications yet.</p>';
        return;
      }

      listEl.innerHTML = notifications
        .map(
          (n) => `
        <div class="notification-item ${n.read ? '' : 'unread'}" data-id="${n.id}">
          <div class="notification-title">${escapeHtml(n.title)}</div>
          <div class="notification-message">${escapeHtml(n.message)}</div>
          <div class="notification-time">${formatTime(n.createdAt)}</div>
        </div>
      `
        )
        .join('');

      listEl.querySelectorAll('.notification-item.unread').forEach((el) => {
        el.addEventListener('click', async () => {
          const id = el.dataset.id;
          try {
            await PwaClient.Notifications.markRead(id);
            el.classList.remove('unread');
            const { unreadCount } = await PwaClient.Notifications.unreadCount();
            updateBadge(unreadCount);
          } catch (err) {
            /* ignore */
          }
        });
      });
    } catch (err) {
      listEl.textContent = "Couldn't load notifications.";
    }
  }

  if (enableBtn) {
    enableBtn.addEventListener('click', async () => {
      enableBtn.disabled = true;
      try {
        const result = await PwaClient.enableNotifications();
        if (result.subscribed) {
          enableRow.style.display = 'none';
        } else if (result.permission === 'denied') {
          enableRow.style.display = 'none';
        }
      } catch (err) {
        alert(err.message || 'Could not enable notifications.');
      } finally {
        enableBtn.disabled = false;
      }
    });
  }

  if (markAllBtn) {
    markAllBtn.addEventListener('click', async () => {
      try {
        await PwaClient.Notifications.markAllRead();
        updateBadge(0);
        listEl.querySelectorAll('.notification-item.unread').forEach((el) => el.classList.remove('unread'));
      } catch (err) {
        /* ignore */
      }
    });
  }

  refreshEnableRow();
  loadNotifications();
});
