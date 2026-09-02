const express = require('express');
const notificationController = require('../controllers/notificationController');
const { requireAuth } = require('../middleware/authMiddleware');
const validate = require('../validators/validate');
const {
  subscribeValidators,
  unsubscribeValidators,
  listNotificationsValidators,
  notificationIdParamValidators,
} = require('../validators/notificationValidators');

const router = express.Router();

// All routes here are the authenticated user's own data — identity
// comes from the session (req.user), never a client-supplied userId.
router.use(requireAuth);

router.get('/vapid-public-key', notificationController.getVapidPublicKey);
router.post('/subscribe', subscribeValidators, validate, notificationController.subscribe);
router.post('/unsubscribe', unsubscribeValidators, validate, notificationController.unsubscribe);

router.get('/', listNotificationsValidators, validate, notificationController.list);
router.get('/unread-count', notificationController.unreadCount);
router.patch('/read-all', notificationController.markAllRead);
router.patch('/:id/read', notificationIdParamValidators, validate, notificationController.markRead);

module.exports = router;
