import { Request, Response } from 'express';
import prisma from '../prismaClient';

/**
 * GET /api/notifications
 * Retrieves a paginated list of notifications for the logged-in user.
 * Ordered primarily by unread status (unread first), then by creation date (newest first).
 */
export const getNotifications = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    // Pagination defaults
    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));
    const skip = (page - 1) * limit;

    const [total, unreadCount, notifications] = await Promise.all([
      // Total notifications
      prisma.notification.count({ where: { userId } }),
      // Total unread notifications (useful for a notification badge)
      prisma.notification.count({ where: { userId, isRead: false } }),
      // Fetch paginated notifications
      prisma.notification.findMany({
        where: { userId },
        orderBy: [
          { isRead: 'asc' },     // false (unread) comes before true (read)
          { createdAt: 'desc' }, // newest first
        ],
        skip,
        take: limit,
      }),
    ]);

    res.json({
      data: notifications,
      meta: {
        total,
        unreadCount,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

/**
 * PATCH /api/notifications/:id/read
 * Marks a specific notification as read.
 */
export const markAsRead = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { id } = req.params;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    // Ensure the notification exists and belongs to the user
    const notification = await prisma.notification.findUnique({
      where: { id: id as string },
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (notification.userId !== userId) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const updated = await prisma.notification.update({
      where: { id: id as string },
      data: { isRead: true },
    });

    res.json({ message: 'Notification marked as read', data: updated });
  } catch (error) {
    console.error('Error marking notification as read:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

/**
 * PATCH /api/notifications/read-all
 * Marks all unread notifications for the logged-in user as read.
 */
export const markAllAsRead = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const result = await prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
      },
      data: {
        isRead: true,
      },
    });

    res.json({
      message: 'All notifications marked as read',
      count: result.count,
    });
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};
