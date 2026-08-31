/**
 * GET /api/students/[studentId]/classes
 *
 * Returns all classes for a student with their computed attendance status.
 * Status is derived at query time — never a stale stored value.
 *
 * Auth: Requires a valid JWT. Students can only access their own data;
 *       Admins can access any student.
 *
 * Query params:
 *   ?filter=upcoming|attended|missed|cancelled|in_progress
 *   ?tz=America/New_York   (IANA timezone for display; does not affect logic)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getStudentClassesWithStatus } from '$lib/server/attendance.service';
import { formatToLocalTime } from '$lib/utils/timezone';

export const GET: RequestHandler = async ({ params, locals, url }) => {
	// Auth guard (JWT decoded in hooks.server.ts → locals.user)
	if (!locals.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const { studentId } = params;

	// Students can only fetch their own records; admins can fetch any
	if (locals.user.role === 'STUDENT' && locals.user.id !== studentId) {
		return json({ error: 'Forbidden' }, { status: 403 });
	}

	// Optional filter and display timezone from query params
	const filter = url.searchParams.get('filter')?.toUpperCase() ?? null;
	const displayTz = url.searchParams.get('tz') ?? 'UTC';

	try {
		const classes = await getStudentClassesWithStatus(studentId);

		// Apply optional status filter
		const filtered = filter
			? classes.filter((c) => c.computedStatus === filter)
			: classes;

		// Shape the response — include formatted times for the client
		const payload = filtered.map((c) => ({
			classId: c.classId,
			status: c.computedStatus,
			scheduledStartTime: c.scheduledStartTime.toISOString(),
			scheduledEndTime: c.scheduledEndTime.toISOString(),
			// Localised strings for display only
			displayStart: formatToLocalTime(c.scheduledStartTime, displayTz),
			displayEnd: formatToLocalTime(c.scheduledEndTime, displayTz),
			// Auto-attendance metadata
			attendance: {
				joinedAt: c.joinedAt?.toISOString() ?? null,
				durationMinutes: c.durationMinutes,
			},
		}));

		return json({ classes: payload, total: payload.length });
	} catch (err) {
		console.error('[GET /api/students/[studentId]/classes]', err);
		return json({ error: 'Failed to fetch classes' }, { status: 500 });
	}
};
