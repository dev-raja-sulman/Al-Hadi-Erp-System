import { Router } from 'express';
import { authenticateJWT, authorizeRole } from '../middleware/auth.middleware';
import {
  getNotifications,
  markAsRead,
  markAllAsRead,
} from '../controllers/notification.controller';

const router = Router();

// All notification routes are protected and available to all roles
router.use(authenticateJWT);
router.use(authorizeRole(['ADMIN', 'TEACHER', 'STUDENT']));

router.get('/', getNotifications);
router.patch('/read-all', markAllAsRead); // Must be before /:id/read to avoid interpreting 'read-all' as an ID
router.patch('/:id/read', markAsRead);

export default router;
