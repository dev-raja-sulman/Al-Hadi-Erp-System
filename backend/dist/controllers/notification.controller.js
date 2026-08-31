"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.markAllAsRead = exports.markAsRead = exports.getNotifications = void 0;
const prismaClient_1 = __importDefault(require("../prismaClient"));
/**
 * GET /api/notifications
 * Retrieves a paginated list of notifications for the logged-in user.
 * Ordered primarily by unread status (unread first), then by creation date (newest first).
 */
const getNotifications = async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId)
            return res.status(401).json({ message: 'Unauthorized' });
        // Pagination defaults
        const page = Math.max(1, parseInt(req.query.page || '1', 10));
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || '20', 10)));
        const skip = (page - 1) * limit;
        const [total, unreadCount, notifications] = await Promise.all([
            // Total notifications
            prismaClient_1.default.notification.count({ where: { userId } }),
            // Total unread notifications (useful for a notification badge)
            prismaClient_1.default.notification.count({ where: { userId, isRead: false } }),
            // Fetch paginated notifications
            prismaClient_1.default.notification.findMany({
                where: { userId },
                orderBy: [
                    { isRead: 'asc' }, // false (unread) comes before true (read)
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
    }
    catch (error) {
        console.error('Error fetching notifications:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getNotifications = getNotifications;
/**
 * PATCH /api/notifications/:id/read
 * Marks a specific notification as read.
 */
const markAsRead = async (req, res) => {
    try {
        const userId = req.user?.userId;
        const { id } = req.params;
        if (!userId)
            return res.status(401).json({ message: 'Unauthorized' });
        // Ensure the notification exists and belongs to the user
        const notification = await prismaClient_1.default.notification.findUnique({
            where: { id: id },
        });
        if (!notification) {
            return res.status(404).json({ message: 'Notification not found' });
        }
        if (notification.userId !== userId) {
            return res.status(403).json({ message: 'Forbidden' });
        }
        const updated = await prismaClient_1.default.notification.update({
            where: { id: id },
            data: { isRead: true },
        });
        res.json({ message: 'Notification marked as read', data: updated });
    }
    catch (error) {
        console.error('Error marking notification as read:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.markAsRead = markAsRead;
/**
 * PATCH /api/notifications/read-all
 * Marks all unread notifications for the logged-in user as read.
 */
const markAllAsRead = async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId)
            return res.status(401).json({ message: 'Unauthorized' });
        const result = await prismaClient_1.default.notification.updateMany({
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
    }
    catch (error) {
        console.error('Error marking all notifications as read:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.markAllAsRead = markAllAsRead;
