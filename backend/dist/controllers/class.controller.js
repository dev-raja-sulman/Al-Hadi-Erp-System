"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelClass = exports.rescheduleClass = void 0;
const prismaClient_1 = __importDefault(require("../prismaClient"));
const rescheduleClass = async (req, res) => {
    const id = req.params.id;
    const { scheduledStartTime, scheduledEndTime } = req.body;
    if (!scheduledStartTime || !scheduledEndTime) {
        return res
            .status(400)
            .json({ message: 'Both scheduledStartTime and scheduledEndTime are required' });
    }
    try {
        const classSession = await prismaClient_1.default.classSession.findUnique({
            where: { id },
            include: {
                teacher: true,
                students: {
                    include: {
                        student: true
                    }
                }
            }
        });
        if (!classSession) {
            return res.status(404).json({ message: 'Class session not found' });
        }
        // Update the class session
        const updatedClass = await prismaClient_1.default.classSession.update({
            where: { id },
            data: {
                scheduledStartTime: new Date(scheduledStartTime),
                scheduledEndTime: new Date(scheduledEndTime),
                status: 'SCHEDULED' // Assuming reschedule sets it back to scheduled
            }
        });
        // Create notifications for teacher and students
        const notificationsToCreate = [];
        const notificationMessage = `Your class "${classSession.title || 'Untitled'}" has been rescheduled to ${new Date(scheduledStartTime).toLocaleString()}.`;
        // Teacher notification
        notificationsToCreate.push({
            userId: classSession.teacher.userId,
            type: 'CLASS_UPDATE',
            title: 'Class Rescheduled',
            message: notificationMessage,
            relatedClassId: classSession.id
        });
        // Student notifications
        for (const classStudent of classSession.students) {
            notificationsToCreate.push({
                userId: classStudent.student.userId,
                type: 'CLASS_UPDATE',
                title: 'Class Rescheduled',
                message: notificationMessage,
                relatedClassId: classSession.id
            });
        }
        if (notificationsToCreate.length > 0) {
            await prismaClient_1.default.notification.createMany({
                data: notificationsToCreate
            });
            // Push real-time notifications to connected clients
            Promise.resolve().then(() => __importStar(require('../socket'))).then(({ pushNotificationToUsers }) => {
                const userIds = notificationsToCreate.map((n) => n.userId);
                pushNotificationToUsers(userIds, {
                    type: 'CLASS_UPDATE',
                    title: 'Class Rescheduled',
                    message: notificationMessage,
                    relatedClassId: classSession.id
                });
            });
        }
        res.json({ message: 'Class rescheduled successfully', classSession: updatedClass });
    }
    catch (error) {
        console.error('Error rescheduling class:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.rescheduleClass = rescheduleClass;
const cancelClass = async (req, res) => {
    const id = req.params.id;
    try {
        const classSession = await prismaClient_1.default.classSession.findUnique({
            where: { id },
            include: {
                teacher: true,
                students: {
                    include: {
                        student: true
                    }
                }
            }
        });
        if (!classSession) {
            return res.status(404).json({ message: 'Class session not found' });
        }
        // Update the class session to CANCELLED instead of deleting it,
        // or if the user wants hard delete, we delete. "DELETE /api/admin/classes/:id to cancel one"
        // Usually cancelling means updating status. But if they specifically ask for DELETE, let's delete it or update status.
        // "cancel one" usually implies status update, but with DELETE method. Let's do a hard delete, or status update based on common practices.
        // Actually, setting status to CANCELLED and keeping the record is better for history.
        // Let's delete it if they specifically asked for DELETE, but first notify them. If deleted, relatedClassId becomes null (due to SetNull in Prisma).
        const deletedClass = await prismaClient_1.default.classSession.delete({
            where: { id }
        });
        const notificationsToCreate = [];
        const notificationMessage = `Your class "${classSession.title || 'Untitled'}" has been cancelled.`;
        // Teacher notification
        notificationsToCreate.push({
            userId: classSession.teacher.userId,
            type: 'CLASS_UPDATE',
            title: 'Class Cancelled',
            message: notificationMessage
            // relatedClassId is null because the class is deleted
        });
        // Student notifications
        for (const classStudent of classSession.students) {
            notificationsToCreate.push({
                userId: classStudent.student.userId,
                type: 'CLASS_UPDATE',
                title: 'Class Cancelled',
                message: notificationMessage
            });
        }
        if (notificationsToCreate.length > 0) {
            await prismaClient_1.default.notification.createMany({
                data: notificationsToCreate
            });
        }
        res.json({ message: 'Class cancelled successfully', classSession: deletedClass });
    }
    catch (error) {
        console.error('Error cancelling class:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.cancelClass = cancelClass;
