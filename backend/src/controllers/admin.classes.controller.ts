import { Request, Response } from 'express';
import prisma from '../prismaClient';

export const createGroupClass = async (req: Request, res: Response) => {
	try {
		const {
			title,
			teacherId,
			studentIds,
			scheduledStartTime,
			scheduledEndTime,
			googleMeetLink,
			subject
		} = req.body;

		if (!teacherId || !studentIds || !Array.isArray(studentIds) || studentIds.length === 0) {
			return res
				.status(400)
				.json({ message: 'Teacher ID and an array of Student IDs are required.' });
		}

		if (!scheduledStartTime || !scheduledEndTime) {
			return res.status(400).json({ success: false, message: 'Scheduled start and end times are required.' });
		}

		// Ensure the admin user ID is available
		const adminId = req.user?.userId;
		if (!adminId) {
			return res.status(401).json({ success: false, message: 'Unauthorized' });
		}

		// Run within a transaction to ensure all junction records are created together
		const newClassSession = await prisma.$transaction(async (tx) => {
			// 1. Create the ClassSession itself
			const classSession = await tx.classSession.create({
				data: {
					title,
					teacherId,
					scheduledStartTime: new Date(scheduledStartTime),
					scheduledEndTime: new Date(scheduledEndTime),
					googleMeetLink,
					createdById: adminId,
					// 2. Create the junction table records for students (ClassStudent)
					students: {
						create: studentIds.map((studentId: string) => ({
							studentId
						}))
					}
				},
				include: {
					students: true
				}
			});

			// 3. Update the StudentTeacher junction table to reflect the student-teacher-subject relationship
			// This supports one student having multiple different teachers for different subjects.
			if (subject) {
				for (const studentId of studentIds) {
					// Check if the student is already assigned to this teacher for this subject
					const existingAssignment = await tx.studentTeacher.findFirst({
						where: {
							studentId,
							teacherId,
							subject
						}
					});

					// If not assigned, create the assignment
					if (!existingAssignment) {
						await tx.studentTeacher.create({
							data: {
								studentId,
								teacherId,
								subject
							}
						});
					}
				}
			}

			return classSession;
		});

		res.status(201).json({
			message: 'Group class created successfully',
			classSession: newClassSession
		});
	} catch (error) {
		console.error('Error creating group class:', error);
		res.status(500).json({ success: false, message: 'Internal server error' });
	}
};
