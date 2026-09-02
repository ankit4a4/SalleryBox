const { body, query, param } = require('express-validator');

const subscribeValidators = [
  body('subscription').isObject().withMessage('subscription is required.'),
  body('subscription.endpoint').isURL({ require_protocol: true }).withMessage('A valid subscription.endpoint is required.'),
  body('subscription.keys').isObject().withMessage('subscription.keys is required.'),
  body('subscription.keys.p256dh').isString().notEmpty().withMessage('subscription.keys.p256dh is required.'),
  body('subscription.keys.auth').isString().notEmpty().withMessage('subscription.keys.auth is required.'),
];

const unsubscribeValidators = [
  body('endpoint').isURL({ require_protocol: true }).withMessage('A valid endpoint is required.'),
];

const listNotificationsValidators = [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
];

const notificationIdParamValidators = [param('id').isMongoId().withMessage('Invalid notification id.')];

const broadcastValidators = [
  body('title').trim().isLength({ min: 2, max: 120 }).withMessage('title must be between 2 and 120 characters.'),
  body('message').trim().isLength({ min: 2, max: 500 }).withMessage('message must be between 2 and 500 characters.'),
];

module.exports = {
  subscribeValidators,
  unsubscribeValidators,
  listNotificationsValidators,
  notificationIdParamValidators,
  broadcastValidators,
};
