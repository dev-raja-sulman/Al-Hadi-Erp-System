import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import prisma from '$lib/server/db';
import { startOfDay, endOfDay, startOfWeek, endOfWeek } from 'date-fns';

/**
 * GET /api/admin/dashboard/stats
 * 
 * Returns high-level dashboard statistics using efficient aggregate queries.
 * Bypasses N+1 problems by using Prisma's count and groupBy aggregations
 * running in parallel via Promise.all.
 */
export const GET: RequestHandler = async ({ locals }) => {
	// Auth guard (JWT decoded in hooks.server.ts)
	if (!locals.user || locals.user.role !== 'ADMIN') {
		return json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
	}

	const now = new Date();
	const todayStart = startOfDay(now);
	const todayEnd = endOfDay(now);
	// Using weekStartsOn: 1 (Monday) as standard for work/school weeks
	const weekStart = startOfWeek(now, { weekStartsOn: 1 }); 
	const weekEnd = endOfWeek(now, { weekStartsOn: 1 });

	try {
		// Execute all aggregate queries concurrently
		const [
			totalTeachers,
			totalStudents,
			classesScheduledToday,
			classesCompletedThisWeek,
			classesMissedThisWeek,
			attendanceGroupings
		] = await Promise.all([
			// 1. Total teachers
			prisma.teacherProfile.count(),
			
			// 2. Total students
			prisma.studentProfile.count(),
			
			// 3. Classes scheduled today
			prisma.classSession.count({
				where: {
					status: 'SCHEDULED',
					scheduledStartTime: { gte: todayStart, lte: todayEnd }
				}
			}),
			
			// 4. Classes completed this week
			prisma.classSession.count({
				where: {
					status: 'COMPLETED',
					scheduledStartTime: { gte: weekStart, lte: weekEnd }
				}
			}),
			
			// 5. Classes missed this week
			prisma.classSession.count({
				where: {
					status: 'MISSED',
					scheduledStartTime: { gte: weekStart, lte: weekEnd }
				}
			}),

			// 6. Overall attendance grouping
			prisma.classStudent.groupBy({
				by: ['attendance'],
				_count: {
					attendance: true
				}
			})
		]);

		// Calculate overall attendance rate
		let totalPresentOrPartial = 0;
		let totalRecords = 0;

		for (const group of attendanceGroupings) {
			totalRecords += group._count.attendance;
			if (group.attendance === 'PRESENT' || group.attendance === 'PARTIAL') {
				totalPresentOrPartial += group._count.attendance;
			}
		}

		const overallAttendanceRate = totalRecords > 0 
			? Math.round((totalPresentOrPartial / totalRecords) * 100) 
			: 0;

		return json({
			totalTeachers,
			totalStudents,
			classesScheduledToday,
			classesCompletedThisWeek,
			classesMissedThisWeek,
			overallAttendanceRate
		});
	} catch (err) {
		console.error('[GET /api/admin/dashboard/stats]', err);
		return json({ error: 'Failed to fetch dashboard stats' }, { status: 500 });
	}
};
