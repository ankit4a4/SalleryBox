const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const Employee = require('../models/Employee');
const AppError = require('../utils/AppError');
const pushService = require('./pushService');

function toPublicNotification(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: obj._id,
    title: obj.title,
    message: obj.message,
    type: obj.type,
    data: obj.data || null,
    read: obj.read,
    createdAt: obj.createdAt,
  };
}

/**
 * Creates a notification record for one user and (best-effort) sends a
 * Web Push message. Never throws on push failure — the calling business
 * event (check-in, leave approval, ...) must still succeed even if
 * push delivery fails or push isn't configured.
 */
async function notifyUser(userId, { title, message, type, data = null }) {
  if (!userId || !title || !message || !type) return null;

  const notification = await Notification.create({ user: userId, title, message, type, data });

  pushService
    .sendToUser(userId, { title, body: message, type, data })
    .catch((err) => console.error('[notificationService] push send failed:', err && err.message));

  return toPublicNotification(notification);
}

async function listMyNotifications(userId, { page = 1, limit = 20 } = {}) {
  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

  const query = { user: userId };
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Notification.countDocuments(query),
    Notification.countDocuments({ user: userId, read: false }),
  ]);

  return {
    notifications: items.map(toPublicNotification),
    unreadCount,
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.max(Math.ceil(total / limitNum), 1) },
  };
}

async function getUnreadCount(userId) {
  const unreadCount = await Notification.countDocuments({ user: userId, read: false });
  return { unreadCount };
}

async function markRead(userId, notificationId) {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new AppError('Invalid notification id.', 400);
  }
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, user: userId },
    { read: true },
    { new: true }
  );
  if (!notification) {
    throw new AppError('Notification not found.', 404);
  }
  return toPublicNotification(notification);
}

async function markAllRead(userId) {
  await Notification.updateMany({ user: userId, read: false }, { read: true });
  return { unreadCount: 0 };
}

/**
 * Admin: broadcasts a notification to every active employee's User
 * account. Never sends to inactive employees, and never exposes
 * per-user push subscription info back to the caller.
 */
async function broadcastToActiveEmployees({ title, message }, adminUserId) {
  const employees = await Employee.find({ status: 'active' }).select('user');
  const userIds = employees.map((e) => e.user).filter(Boolean);

  if (!userIds.length) {
    return { sentTo: 0 };
  }

  const docs = userIds.map((userId) => ({
    user: userId,
    title,
    message,
    type: 'admin_broadcast',
    data: null,
  }));
  await Notification.insertMany(docs);

  await Promise.all(
    userIds.map((userId) =>
      pushService
        .sendToUser(userId, { title, body: message, type: 'admin_broadcast' })
        .catch((err) => console.error('[notificationService] broadcast push failed:', err && err.message))
    )
  );

  return { sentTo: userIds.length };
}

module.exports = {
  notifyUser,
  listMyNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  broadcastToActiveEmployees,
};
