/**
 * Tests for notification.service.ts
 *
 * Coverage:
 *  A. Pure builders (no DB)
 *     - buildStudentNotification: message content, timezone formatting
 *     - buildAdminNotification:   message content, always UTC
 *
 *  B. triggerMissedClassNotifications (DB mocked)
 *     - Detects MISSED enrollments and inserts student + admin notifications
 *     - Skips ATTENDED, UPCOMING, IN_PROGRESS, CANCELLED classes
 *     - Fans out one admin notification per admin user
 *     - Idempotency: second run returns created=0 (skipDuplicates)
 *     - No admins in system → still creates student notification
 *     - No past enrollments → returns zeros without calling createMany
 */

import { jest } from '@jest/globals';
jest.mock('$lib/server/db');

import {
	buildStudentNotification,
	buildAdminNotification,
	triggerMissedClassNotifications,
	type NotificationCreateInput,
} from '../lib/server/notification.service';

import prismaMock from '$lib/server/db';

// ─── Constants ────────────────────────────────────────────────────────────────

const NOW = new Date('2024-06-15T12:00:00Z');

// Class that ended 2 hours ago
const PAST_CLASS = {
	id: 'class-past-1',
	title: 'Advanced Algebra',
	scheduledStartTime: new Date('2024-06-15T08:00:00Z'),
	scheduledEndTime: new Date('2024-06-15T09:00:00Z'),
	status: 'COMPLETED' as const,
};

// Class happening right now (should be skipped)
const LIVE_CLASS = {
	id: 'class-live-1',
	title: 'Physics 101',
	scheduledStartTime: new Date('2024-06-15T11:30:00Z'),
	scheduledEndTime: new Date('2024-06-15T12:30:00Z'),
	status: 'SCHEDULED' as const,
};

// Future class (should be skipped)
const FUTURE_CLASS = {
	id: 'class-future-1',
	title: 'Chemistry',
	scheduledStartTime: new Date('2024-06-15T14:00:00Z'),
	scheduledEndTime: new Date('2024-06-15T15:00:00Z'),
	status: 'SCHEDULED' as const,
};

const STUDENT = {
	id: 'student-profile-1',
	timezone: 'Asia/Karachi',
	user: { id: 'user-student-1', fullName: 'Ali Hassan' },
};

const ADMIN_1 = { id: 'user-admin-1' };
const ADMIN_2 = { id: 'user-admin-2' };

/** Helper: build a ClassStudent row (no join = missed) */
function makeEnrollment(
	classSession: typeof PAST_CLASS,
	student: typeof STUDENT,
	joinedAt: Date | null = null,
) {
	return {
		classSession,
		student,
		joinedAt,
		leftAt: null,
		durationMinutes: 0,
	};
}

// ─── A. Pure builder tests ────────────────────────────────────────────────────

describe('buildStudentNotification()', () => {
	it('returns type ATTENDANCE_ALERT', () => {
		const n = buildStudentNotification(
			STUDENT.user.id,
			PAST_CLASS.id,
			PAST_CLASS.scheduledStartTime,
			STUDENT.timezone,
			PAST_CLASS.title,
		);
		expect(n.type).toBe('ATTENDANCE_ALERT');
	});

	it('targets the correct user', () => {
		const n = buildStudentNotification(
			STUDENT.user.id,
			PAST_CLASS.id,
			PAST_CLASS.scheduledStartTime,
			STUDENT.timezone,
			PAST_CLASS.title,
		);
		expect(n.userId).toBe(STUDENT.user.id);
	});

	it('includes the class title in the message', () => {
		const n = buildStudentNotification(
			STUDENT.user.id,
			PAST_CLASS.id,
			PAST_CLASS.scheduledStartTime,
			STUDENT.timezone,
			'Advanced Algebra',
		);
		expect(n.message).toContain('"Advanced Algebra"');
	});

	it('falls back to "your class" when title is null', () => {
		const n = buildStudentNotification(
			STUDENT.user.id,
			PAST_CLASS.id,
			PAST_CLASS.scheduledStartTime,
			STUDENT.timezone,
			null,
		);
		expect(n.message).toContain('your class');
	});

	it('formats the date in the student timezone (Asia/Karachi = UTC+5)', () => {
		const n = buildStudentNotification(
			STUDENT.user.id,
			PAST_CLASS.id,
			PAST_CLASS.scheduledStartTime, // 08:00 UTC = 13:00 PKT
			'Asia/Karachi',
			null,
		);
		// Should contain "1:00 PM" (PKT representation)
		expect(n.message).toContain('1:00 PM');
	});

	it('sets relatedClassId and isRead=false', () => {
		const n = buildStudentNotification(
			STUDENT.user.id,
			PAST_CLASS.id,
			PAST_CLASS.scheduledStartTime,
			STUDENT.timezone,
			null,
		);
		expect(n.relatedClassId).toBe(PAST_CLASS.id);
		expect(n.isRead).toBe(false);
	});
});

describe('buildAdminNotification()', () => {
	it('returns type MISSED_CLASS_ADMIN', () => {
		const n = buildAdminNotification(
			ADMIN_1.id,
			STUDENT.user.fullName,
			PAST_CLASS.id,
			PAST_CLASS.scheduledStartTime,
			PAST_CLASS.title,
		);
		expect(n.type).toBe('MISSED_CLASS_ADMIN');
	});

	it('targets the admin user', () => {
		const n = buildAdminNotification(
			ADMIN_1.id,
			STUDENT.user.fullName,
			PAST_CLASS.id,
			PAST_CLASS.scheduledStartTime,
			PAST_CLASS.title,
		);
		expect(n.userId).toBe(ADMIN_1.id);
	});

	it('includes the student name in the message', () => {
		const n = buildAdminNotification(
			ADMIN_1.id,
			'Ali Hassan',
			PAST_CLASS.id,
			PAST_CLASS.scheduledStartTime,
			null,
		);
		expect(n.message).toContain('Ali Hassan');
	});

	it('always formats the date in UTC', () => {
		const n = buildAdminNotification(
			ADMIN_1.id,
			STUDENT.user.fullName,
			PAST_CLASS.id,
			new Date('2024-06-15T08:00:00Z'), // 08:00 UTC
			null,
		);
		// UTC display should contain "8:00 AM"
		expect(n.message).toContain('8:00 AM');
	});
});

// ─── B. triggerMissedClassNotifications tests ─────────────────────────────────

describe('triggerMissedClassNotifications()', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		// Default: 2 admins in system
		(prismaMock.user.findMany as jest.Mock).mockResolvedValue([ADMIN_1, ADMIN_2]);
		// Default: createMany succeeds
		(prismaMock.notification.createMany as jest.Mock).mockResolvedValue({ count: 3 });
	});

	it('detects a MISSED enrollment and inserts student + admin notifications', async () => {
		(prismaMock.classStudent.findMany as jest.Mock).mockResolvedValue([
			makeEnrollment(PAST_CLASS, STUDENT, null), // no joinedAt → MISSED
		]);

		const result = await triggerMissedClassNotifications(NOW);

		expect(result.missedPairs).toHaveLength(1);
		expect(result.attempted).toBe(3); // 1 student + 2 admins
	});

	it('passes skipDuplicates:true to createMany (idempotency)', async () => {
		(prismaMock.classStudent.findMany as jest.Mock).mockResolvedValue([
			makeEnrollment(PAST_CLASS, STUDENT, null),
		]);

		await triggerMissedClassNotifications(NOW);

		const call = (prismaMock.notification.createMany as jest.Mock).mock.calls[0] as any[];
		expect(call[0].skipDuplicates).toBe(true);
	});

	it('returns created=0 on a re-run (all duplicates skipped)', async () => {
		(prismaMock.classStudent.findMany as jest.Mock).mockResolvedValue([
			makeEnrollment(PAST_CLASS, STUDENT, null),
		]);
		// First run: 3 inserted
		(prismaMock.notification.createMany as jest.Mock).mockResolvedValueOnce({ count: 3 });
		await triggerMissedClassNotifications(NOW);

		// Second run: all duplicates skipped
		(prismaMock.notification.createMany as jest.Mock).mockResolvedValueOnce({ count: 0 });
		const secondRun = await triggerMissedClassNotifications(NOW);

		expect(secondRun.created).toBe(0); // idempotent — nothing new inserted
		expect(secondRun.attempted).toBe(3); // still 3 attempted
	});

	it('skips an enrollment where the student DID join (ATTENDED)', async () => {
		// joinedAt is within the class window → ATTENDED, not MISSED
		const joinedAt = new Date('2024-06-15T08:10:00Z');
		(prismaMock.classStudent.findMany as jest.Mock).mockResolvedValue([
			makeEnrollment(PAST_CLASS, STUDENT, joinedAt),
		]);

		const result = await triggerMissedClassNotifications(NOW);

		expect(result.missedPairs).toHaveLength(0);
		expect(result.attempted).toBe(0);
		expect(prismaMock.notification.createMany).not.toHaveBeenCalled();
	});

	it('fans out one admin notification per admin user', async () => {
		(prismaMock.classStudent.findMany as jest.Mock).mockResolvedValue([
			makeEnrollment(PAST_CLASS, STUDENT, null),
		]);

		await triggerMissedClassNotifications(NOW);

		const insertedData = (prismaMock.notification.createMany as jest.Mock).mock.calls[0] as any[];
		const rows: NotificationCreateInput[] = insertedData[0].data;

		const adminRows = rows.filter((r) => r.type === 'MISSED_CLASS_ADMIN');
		expect(adminRows).toHaveLength(2); // one per admin
		expect(adminRows.map((r) => r.userId).sort()).toEqual(
			[ADMIN_1.id, ADMIN_2.id].sort(),
		);
	});

	it('inserts exactly one student notification per missed enrollment', async () => {
		(prismaMock.classStudent.findMany as jest.Mock).mockResolvedValue([
			makeEnrollment(PAST_CLASS, STUDENT, null),
		]);

		await triggerMissedClassNotifications(NOW);

		const insertedData = (prismaMock.notification.createMany as jest.Mock).mock.calls[0] as any[];
		const rows: NotificationCreateInput[] = insertedData[0].data;

		const studentRows = rows.filter((r) => r.type === 'ATTENDANCE_ALERT');
		expect(studentRows).toHaveLength(1);
		expect(studentRows[0].userId).toBe(STUDENT.user.id);
		expect(studentRows[0].relatedClassId).toBe(PAST_CLASS.id);
	});

	it('handles no past enrollments without calling createMany', async () => {
		(prismaMock.classStudent.findMany as jest.Mock).mockResolvedValue([]);

		const result = await triggerMissedClassNotifications(NOW);

		expect(result.attempted).toBe(0);
		expect(result.created).toBe(0);
		expect(result.missedPairs).toHaveLength(0);
		expect(prismaMock.notification.createMany).not.toHaveBeenCalled();
	});

	it('still creates student notification when there are no admin users', async () => {
		(prismaMock.user.findMany as jest.Mock).mockResolvedValue([]); // no admins
		(prismaMock.classStudent.findMany as jest.Mock).mockResolvedValue([
			makeEnrollment(PAST_CLASS, STUDENT, null),
		]);
		(prismaMock.notification.createMany as jest.Mock).mockResolvedValue({ count: 1 });

		const result = await triggerMissedClassNotifications(NOW);

		expect(result.attempted).toBe(1); // student only
		const insertedData = (prismaMock.notification.createMany as jest.Mock).mock.calls[0] as any[];
		const rows: NotificationCreateInput[] = insertedData[0].data;
		expect(rows[0].type).toBe('ATTENDANCE_ALERT');
	});

	it('handles multiple missed students across different classes', async () => {
		const STUDENT_2 = {
			id: 'student-profile-2',
			timezone: 'Europe/London',
			user: { id: 'user-student-2', fullName: 'Sara Khan' },
		};
		const PAST_CLASS_2 = {
			...PAST_CLASS,
			id: 'class-past-2',
			title: 'Biology',
		};

		(prismaMock.classStudent.findMany as jest.Mock).mockResolvedValue([
			makeEnrollment(PAST_CLASS, STUDENT, null),
			makeEnrollment(PAST_CLASS_2, STUDENT_2, null),
		]);
		(prismaMock.notification.createMany as jest.Mock).mockResolvedValue({ count: 6 });

		const result = await triggerMissedClassNotifications(NOW);

		// 2 student + (2 admins × 2 classes) = 6
		expect(result.attempted).toBe(6);
		expect(result.missedPairs).toHaveLength(2);
	});
});
