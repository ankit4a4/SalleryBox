const catchAsync = require('../utils/catchAsync');
const notificationService = require('../services/notificationService');
const pushService = require('../services/pushService');

// GET /api/notifications/vapid-public-key (employee/admin, authenticated)
const getVapidPublicKey = catchAsync(async (req, res) => {
  res.status(200).json({ success: true, publicKey: pushService.getPublicKey() });
});

// POST /api/notifications/subscribe
const subscribe = catchAsync(async (req, res) => {
  await pushService.saveSubscription(req.user._id, req.body.subscription);
  res.status(200).json({ success: true, message: 'Push subscription saved.' });
});

// POST /api/notifications/unsubscribe
const unsubscribe = catchAsync(async (req, res) => {
  await pushService.removeSubscription(req.user._id, req.body.endpoint);
  res.status(200).json({ success: true, message: 'Push subscription removed.' });
});

// GET /api/notifications
const list = catchAsync(async (req, res) => {
  const { page, limit } = req.query;
  const result = await notificationService.listMyNotifications(req.user._id, { page, limit });
  res.status(200).json({ success: true, ...result });
});

// GET /api/notifications/unread-count
const unreadCount = catchAsync(async (req, res) => {
  const result = await notificationService.getUnreadCount(req.user._id);
  res.status(200).json({ success: true, ...result });
});

// PATCH /api/notifications/:id/read
const markRead = catchAsync(async (req, res) => {
  const notification = await notificationService.markRead(req.user._id, req.params.id);
  res.status(200).json({ success: true, notification });
});

// PATCH /api/notifications/read-all
const markAllRead = catchAsync(async (req, res) => {
  const result = await notificationService.markAllRead(req.user._id);
  res.status(200).json({ success: true, ...result });
});

// POST /api/admin/notifications/broadcast (admin roles only)
const adminBroadcast = catchAsync(async (req, res) => {
  const { title, message } = req.body;
  const result = await notificationService.broadcastToActiveEmployees({ title, message }, req.user._id);
  res.status(200).json({ success: true, message: 'Notification sent.', ...result });
});

module.exports = {
  getVapidPublicKey,
  subscribe,
  unsubscribe,
  list,
  unreadCount,
  markRead,
  markAllRead,
  adminBroadcast,
};
