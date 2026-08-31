import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { z } from 'zod';
import prisma from '$lib/server/db';

const groupClassSchema = z.object({
	title: z.string().optional(),
	teacherId: z.string().uuid('Invalid teacher ID'),
	studentIds: z.array(z.string().uuid('Invalid student ID')).min(1, 'At least one student is required'),
	subject: z.string().min(1, 'Subject is required'),
	scheduledStartTime: z.string().datetime({ message: 'Must be a valid ISO DateTime string' }),
	scheduledEndTime: z.string().datetime({ message: 'Must be a valid ISO DateTime string' }),
	adminId: z.string().uuid('Invalid admin ID').optional()
});

export const POST: RequestHandler = async ({ request }) => {
	try {
		// 1. Authenticate / Check Admin Role (Simplified for this scope)
		const authHeader = request.headers.get('authorization');
		if (!authHeader) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const body = await request.json();

		// 2. Validate input
		const result = groupClassSchema.safeParse(body);
		if (!result.success) {
			return json(
				{ error: 'Invalid input', details: result.error.format() },
				{ status: 400 }
			);
		}

		const {
			title,
			teacherId,
			studentIds,
			subject,
			scheduledStartTime,
			scheduledEndTime,
			adminId
		} = result.data;

		// Time validation
		if (new Date(scheduledStartTime) >= new Date(scheduledEndTime)) {
			return json(
				{ error: 'Invalid input', details: 'End time must be after start time' },
				{ status: 400 }
			);
		}

		// 3. Resolve Admin ID for auditing/creation
		let resolvedAdminId = adminId;
		if (!resolvedAdminId) {
			const fallbackAdmin = await prisma.user.findFirst({
				where: { role: 'ADMIN' },
				select: { id: true }
			});
			if (!fallbackAdmin) {
				return json({ error: 'No admin user found to assign as creator' }, { status: 500 });
			}
			resolvedAdminId = fallbackAdmin.id;
		}

		// 4. Ensure Teacher exists
		const teacherExists = await prisma.teacherProfile.findUnique({
			where: { id: teacherId }
		});
		if (!teacherExists) {
			return json({ error: 'Teacher not found' }, { status: 404 });
		}

		// 5. Ensure all Students exist
		const existingStudents = await prisma.studentProfile.findMany({
			where: { id: { in: studentIds } },
			select: { id: true }
		});
		if (existingStudents.length !== studentIds.length) {
			return json({ error: 'One or more students not found' }, { status: 404 });
		}

		// 6. Execute Transaction to atomically create the session and relationships
		const newClassSession = await prisma.$transaction(async (tx) => {
			// Step A: Junction Table Logic (StudentTeacher)
			// Ensures ONE student can have MULTIPLE different teachers for different subjects.
			// Creates the many-to-many relationship tracking between the specific students, teacher, and subject.
			// Utilizing createMany with skipDuplicates handles the @@unique([studentId, teacherId, subject]) constraint elegantly.
			await tx.studentTeacher.createMany({
				data: studentIds.map((studentId) => ({
					studentId,
					teacherId,
					subject
				})),
				skipDuplicates: true // Will ignore if the student is already assigned to this teacher for this subject
			});

			// Step B: Create Group Class Session and ClassStudent mappings
			const session = await tx.classSession.create({
				data: {
					title: title || `${subject} Group Class`,
					teacherId,
					scheduledStartTime: new Date(scheduledStartTime),
					scheduledEndTime: new Date(scheduledEndTime),
					createdById: resolvedAdminId,
					status: 'SCHEDULED',
					// Nested write to populate the class_students junction table
					students: {
						create: studentIds.map((studentId) => ({
							studentId,
							attendance: 'ABSENT' // Default
						}))
					}
				},
				include: {
					students: true,
					teacher: true
				}
			});

			return session;
		});

		return json(
			{
				message: 'Group class session created successfully',
				data: newClassSession
			},
			{ status: 201 }
		);
	} catch (error) {
		console.error('Error creating group class session:', error);
		return json({ error: 'Internal server error' }, { status: 500 });
	}
};
