/**
 * @file src/lib/server/attendance.service.ts
 *
 * Computes a student's "final class status" as a **derived/computed value** —
 * it is never persisted directly, but can optionally back-fill the stored
 * `ClassStudent.attendance` field when called from a background job.
 *
 * Decision tree (applied in order):
 *  1. CANCELLED  – `ClassSession.status === 'CANCELLED'` (class was cancelled at the admin level)
 *  2. ATTENDED   – student's `ClassStudent.joinedAt` is set AND falls within
 *                  [scheduledStartTime - JOIN_GRACE_MINUTES, scheduledEndTime + JOIN_GRACE_MINUTES]
 *  3. MISSED     – end-time has passed AND no qualifying join was recorded
 *  4. IN_PROGRESS – now is between start and end time (class is live right now)
 *  5. UPCOMING   – end-time has NOT yet passed
 *
 * The function is pure (no DB calls) — pass it the data you already fetched.
 * A separate helper `getStudentClassesWithStatus` fetches + computes in one shot.
 */

import type { ClassSession, ClassStudent } from '@prisma/client';

// ─── Constants ────────────────────────────────────────────────────────────────

/**
 * How many minutes before the scheduled start time we still count a join as
 * "on time" (allows students who join a little early).
 */
const JOIN_GRACE_BEFORE_MINUTES = 15;

/**
 * How many minutes after the scheduled end time we still count a join as
 * valid (allows for sessions that run a little long).
 */
const JOIN_GRACE_AFTER_MINUTES = 10;

// ─── Types ────────────────────────────────────────────────────────────────────

export type StudentClassStatus =
	| 'UPCOMING'
	| 'IN_PROGRESS'
	| 'ATTENDED'
	| 'MISSED'
	| 'CANCELLED';

/** The subset of ClassSession fields this service needs */
export type ClassSessionInput = Pick<
	ClassSession,
	'id' | 'scheduledStartTime' | 'scheduledEndTime' | 'status'
>;

/** The subset of ClassStudent fields this service needs */
export type ClassStudentInput = Pick<ClassStudent, 'joinedAt' | 'leftAt' | 'durationMinutes'>;

export interface ComputedStudentClass {
	classId: string;
	scheduledStartTime: Date;
	scheduledEndTime: Date;
	/** The derived status — not stored in DB */
	computedStatus: StudentClassStatus;
	/** Raw join time from auto-attendance (null if never joined) */
	joinedAt: Date | null;
	/** How long the student was in the call, in minutes */
	durationMinutes: number;
}

// ─── Core logic (pure function — no I/O) ─────────────────────────────────────

/**
 * Derives a single student's status for one class.
 *
 * @param session  - The ClassSession row (only timing + status fields needed)
 * @param enrollment - The ClassStudent row for this student in this session
 *                     (null means the student was never added to the class)
 * @param now      - Current time (defaults to `new Date()`; injectable for testing)
 */
export function computeStudentClassStatus(
	session: ClassSessionInput,
	enrollment: ClassStudentInput | null,
	now: Date = new Date(),
): StudentClassStatus {
	// 1. Class was cancelled at the admin level — nothing the student could do
	if (session.status === 'CANCELLED') {
		return 'CANCELLED';
	}

	const start = new Date(session.scheduledStartTime);
	const end = new Date(session.scheduledEndTime);

	const graceWindowStart = new Date(start.getTime() - JOIN_GRACE_BEFORE_MINUTES * 60_000);
	const graceWindowEnd = new Date(end.getTime() + JOIN_GRACE_AFTER_MINUTES * 60_000);

	// 2. Check auto-attendance: did the student join within the grace window?
	if (enrollment?.joinedAt) {
		const joinTime = new Date(enrollment.joinedAt);
		if (joinTime >= graceWindowStart && joinTime <= graceWindowEnd) {
			return 'ATTENDED';
		}
		// They have a joinedAt but it's wildly outside the window — treat as missed
	}

	// 3. Has the class already ended?
	if (now > end) {
		return 'MISSED';
	}

	// 4. Is the class live right now?
	if (now >= start && now <= end) {
		return 'IN_PROGRESS';
	}

	// 5. Hasn't started yet
	return 'UPCOMING';
}

/**
 * Enriches an array of (session + enrollment) pairs with computed statuses.
 * Use this when you've already fetched the data from Prisma.
 */
export function enrichWithComputedStatus(
	rows: Array<{
		classSession: ClassSessionInput;
		enrollment: ClassStudentInput | null;
	}>,
	now: Date = new Date(),
): ComputedStudentClass[] {
	return rows.map(({ classSession, enrollment }) => ({
		classId: classSession.id,
		scheduledStartTime: new Date(classSession.scheduledStartTime),
		scheduledEndTime: new Date(classSession.scheduledEndTime),
		computedStatus: computeStudentClassStatus(classSession, enrollment, now),
		joinedAt: enrollment?.joinedAt ? new Date(enrollment.joinedAt) : null,
		durationMinutes: enrollment?.durationMinutes ?? 0,
	}));
}

// ─── Database helper ──────────────────────────────────────────────────────────

import prisma from '$lib/server/db';

/**
 * Fetches all classes for a given student profile ID and returns them
 * enriched with computed status. This is the main entry point for
 * server-side rendering and API handlers.
 *
 * @param studentProfileId - The StudentProfile.id (NOT User.id)
 * @param now              - Overridable current time (useful for tests/previews)
 */
export async function getStudentClassesWithStatus(
	studentProfileId: string,
	now: Date = new Date(),
): Promise<ComputedStudentClass[]> {
	const enrollments = await prisma.classStudent.findMany({
		where: { studentId: studentProfileId },
		include: {
			classSession: {
				select: {
					id: true,
					scheduledStartTime: true,
					scheduledEndTime: true,
					status: true,
				},
			},
		},
		orderBy: { classSession: { scheduledStartTime: 'desc' } },
	});

	return enrollments.map(({ classSession, joinedAt, leftAt, durationMinutes }) =>
		({
			classId: classSession.id,
			scheduledStartTime: new Date(classSession.scheduledStartTime),
			scheduledEndTime: new Date(classSession.scheduledEndTime),
			computedStatus: computeStudentClassStatus(classSession, { joinedAt, leftAt, durationMinutes }, now),
			joinedAt: joinedAt ? new Date(joinedAt) : null,
			durationMinutes,
		} satisfies ComputedStudentClass),
	);
}
