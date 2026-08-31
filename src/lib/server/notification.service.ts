/**
 * @file src/lib/server/notification.service.ts
 *
 * Notification trigger for auto-missed classes.
 *
 * ── What it does ──────────────────────────────────────────────────────────────
 * Scans every enrolled student whose class has ended and who has no qualifying
 * join recorded. For each such (student, class) pair it creates TWO notifications:
 *
 *   1. ATTENDANCE_ALERT  → sent to the student ("You missed your class on …")
 *   2. MISSED_CLASS_ADMIN → sent to every ADMIN user (dashboard feed entry)
 *
 * ── Idempotency ───────────────────────────────────────────────────────────────
 * The Notification table carries a composite UNIQUE constraint on
 *   (userId, type, relatedClassId)
 * which means inserting the same notification twice is a no-op.
 * We use Prisma's `createMany({ skipDuplicates: true })` to take advantage of
 * this — running the job 100 times produces the same result as running it once.
 *
 * ── Entry points ──────────────────────────────────────────────────────────────
 *  • `triggerMissedClassNotifications(now?)` — full scan + insert pipeline
 *  • `buildStudentNotification(...)` / `buildAdminNotification(...)` — pure
 *    builder functions that can be tested without a DB
 */

import prisma from '$lib/server/db';
import { computeStudentClassStatus } from '$lib/server/attendance.service';
import { formatToLocalTime } from '$lib/utils/timezone';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Shape of a row ready to be inserted into the Notification table. */
export interface NotificationCreateInput {
	userId: string;
	type: 'ATTENDANCE_ALERT' | 'MISSED_CLASS_ADMIN';
	title: string;
	message: string;
	relatedClassId: string;
	isRead: boolean;
}

/** What the job returns so callers / tests can inspect the outcome. */
export interface MissedClassNotificationResult {
	/** Total (student + admin) notification rows attempted */
	attempted: number;
	/** Rows actually inserted (0 if all were duplicates — idempotent re-run) */
	created: number;
	/** List of classSessionId + studentId pairs that were detected as missed */
	missedPairs: Array<{ classSessionId: string; studentProfileId: string }>;
}

// ─── Pure builders (no I/O — fully testable) ─────────────────────────────────

/**
 * Builds the notification row for the student.
 *
 * @param studentUserId  - The User.id of the student (NOT StudentProfile.id)
 * @param classSessionId - The class that was missed
 * @param scheduledStart - UTC start time of the class
 * @param studentTimezone - IANA tz string for formatting the date for the student
 * @param classTitle     - Optional human-readable class title
 */
export function buildStudentNotification(
	studentUserId: string,
	classSessionId: string,
	scheduledStart: Date,
	studentTimezone: string,
	classTitle: string | null | undefined,
): NotificationCreateInput {
	const displayDate = formatToLocalTime(scheduledStart, studentTimezone);
	const label = classTitle ? `"${classTitle}"` : 'your class';

	return {
		userId: studentUserId,
		type: 'ATTENDANCE_ALERT',
		title: 'Missed Class',
		message: `You missed ${label} scheduled for ${displayDate}. Please contact your teacher if you need to reschedule.`,
		relatedClassId: classSessionId,
		isRead: false,
	};
}

/**
 * Builds the admin-dashboard feed notification row for one admin.
 *
 * @param adminUserId    - The User.id of an admin
 * @param studentName    - Full name of the student who missed
 * @param classSessionId - The class that was missed
 * @param scheduledStart - UTC start time (formatted in UTC for the admin)
 * @param classTitle     - Optional human-readable class title
 */
export function buildAdminNotification(
	adminUserId: string,
	studentName: string,
	classSessionId: string,
	scheduledStart: Date,
	classTitle: string | null | undefined,
): NotificationCreateInput {
	const displayDate = formatToLocalTime(scheduledStart, 'UTC');
	const label = classTitle ? `"${classTitle}"` : 'a class';

	return {
		userId: adminUserId,
		type: 'MISSED_CLASS_ADMIN',
		title: 'Student Missed Class',
		message: `${studentName} missed ${label} scheduled for ${displayDate} (UTC).`,
		relatedClassId: classSessionId,
		isRead: false,
	};
}

// ─── Main trigger (DB I/O) ────────────────────────────────────────────────────

/**
 * Scans all SCHEDULED/COMPLETED class enrollments whose end-time has passed
 * and fires missed-class notifications for every student who has no valid join.
 *
 * Safe to call repeatedly — duplicate inserts are silently skipped via the DB
 * unique constraint + `skipDuplicates: true`.
 *
 * @param now - Injectable current time; defaults to `new Date()`.
 *              Pass a fixed date in tests to get deterministic results.
 */
export async function triggerMissedClassNotifications(
	now: Date = new Date(),
): Promise<MissedClassNotificationResult> {
	// ── 1. Fetch all past enrollments (class has ended) ───────────────────────
	const pastEnrollments = await prisma.classStudent.findMany({
		where: {
			classSession: {
				scheduledEndTime: { lt: now },
				// Only classes that haven't been cancelled
				status: { in: ['SCHEDULED', 'COMPLETED', 'MISSED'] },
			},
		},
		include: {
			classSession: {
				select: {
					id: true,
					title: true,
					scheduledStartTime: true,
					scheduledEndTime: true,
					status: true,
				},
			},
			student: {
				select: {
					id: true,       // StudentProfile.id
					timezone: true,
					user: {
						select: {
							id: true,       // User.id — needed for Notification.userId
							fullName: true,
						},
					},
				},
			},
		},
	});

	// ── 2. Fetch all admin User IDs (once, shared across all misses) ──────────
	const adminUsers = await prisma.user.findMany({
		where: { role: 'ADMIN' },
		select: { id: true },
	});
	const adminIds = adminUsers.map((a) => a.id);

	// ── 3. Determine which enrollments are MISSED ─────────────────────────────
	const missedPairs: MissedClassNotificationResult['missedPairs'] = [];
	const notificationsToInsert: NotificationCreateInput[] = [];

	for (const enrollment of pastEnrollments) {
		const { classSession, student, joinedAt, leftAt, durationMinutes } = enrollment;

		const status = computeStudentClassStatus(
			classSession,
			{ joinedAt, leftAt, durationMinutes },
			now,
		);

		if (status !== 'MISSED') continue;

		const { id: classSessionId, scheduledStartTime, title: classTitle } = classSession;
		const studentUserId = student.user.id;
		const studentName = student.user.fullName;
		const studentTimezone = student.timezone;

		missedPairs.push({ classSessionId, studentProfileId: student.id });

		// ── Student notification ──────────────────────────────────────────────
		notificationsToInsert.push(
			buildStudentNotification(
				studentUserId,
				classSessionId,
				new Date(scheduledStartTime),
				studentTimezone,
				classTitle,
			),
		);

		// ── Admin notifications (one per admin) ───────────────────────────────
		for (const adminId of adminIds) {
			notificationsToInsert.push(
				buildAdminNotification(
					adminId,
					studentName,
					classSessionId,
					new Date(scheduledStartTime),
					classTitle,
				),
			);
		}
	}

	// ── 4. Bulk-insert with duplicate skipping (idempotency) ─────────────────
	if (notificationsToInsert.length === 0) {
		return { attempted: 0, created: 0, missedPairs };
	}

	const insertResult = await prisma.notification.createMany({
		data: notificationsToInsert,
		skipDuplicates: true, // relies on @@unique([userId, type, relatedClassId])
	});

	return {
		attempted: notificationsToInsert.length,
		created: insertResult.count,
		missedPairs,
	};
}
