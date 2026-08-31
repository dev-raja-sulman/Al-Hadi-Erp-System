import { Request, Response } from 'express';
import prisma from '../prismaClient';

export const rescheduleClass = async (req: Request, res: Response): Promise<any> => {
	const id = req.params.id as string;
	const { scheduledStartTime, scheduledEndTime } = req.body;

	if (!scheduledStartTime || !scheduledEndTime) {
		return res
			.status(400)
			.json({ message: 'Both scheduledStartTime and scheduledEndTime are required' });
	}

	try {
		const classSession = await prisma.classSession.findUnique({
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
			return res.status(404).json({ success: false, message: 'Class session not found' });
		}

		// Update the class session
		const updatedClass = await prisma.classSession.update({
			where: { id },
			data: {
				scheduledStartTime: new Date(scheduledStartTime),
				scheduledEndTime: new Date(scheduledEndTime),
				status: 'SCHEDULED' // Assuming reschedule sets it back to scheduled
			}
		});

		// Create notifications for teacher and students
		const notificationsToCreate: any[] = [];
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
			await prisma.notification.createMany({
				data: notificationsToCreate
			});

			// Push real-time notifications to connected clients
			import('../socket').then(({ pushNotificationToUsers }) => {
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
	} catch (error) {
		console.error('Error rescheduling class:', error);
		res.status(500).json({ success: false, message: 'Internal server error' });
	}
};

export const cancelClass = async (req: Request, res: Response): Promise<any> => {
	const id = req.params.id as string;

	try {
		const classSession = await prisma.classSession.findUnique({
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
			return res.status(404).json({ success: false, message: 'Class session not found' });
		}

		// Update the class session to CANCELLED instead of deleting it,
		// or if the user wants hard delete, we delete. "DELETE /api/admin/classes/:id to cancel one"
		// Usually cancelling means updating status. But if they specifically ask for DELETE, let's delete it or update status.
		// "cancel one" usually implies status update, but with DELETE method. Let's do a hard delete, or status update based on common practices.
		// Actually, setting status to CANCELLED and keeping the record is better for history.
		// Let's delete it if they specifically asked for DELETE, but first notify them. If deleted, relatedClassId becomes null (due to SetNull in Prisma).
		const deletedClass = await prisma.classSession.delete({
			where: { id }
		});

		const notificationsToCreate: any[] = [];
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
			await prisma.notification.createMany({
				data: notificationsToCreate
			});
		}

		res.json({ message: 'Class cancelled successfully', classSession: deletedClass });
	} catch (error) {
		console.error('Error cancelling class:', error);
		res.status(500).json({ success: false, message: 'Internal server error' });
	}
};
