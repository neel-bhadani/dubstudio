import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.js';
import {
  listNotifications,
  getUnreadNotificationsCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from '../controllers/notification.controller.js';

const router = Router();

router.use(requireAuth);
router.get('/unread-count', getUnreadNotificationsCount);
router.get('/', listNotifications);
router.put('/read-all', markAllNotificationsAsRead);
router.put('/:id/read', markNotificationAsRead);

export default router;