/**
 * Unit tests for computeStudentClassStatus() and enrichWithComputedStatus()
 *
 * These tests exercise the PURE functions only — no database, no mocking needed.
 * `now` is injected as a parameter so every scenario is fully deterministic.
 */

import {
	computeStudentClassStatus,
	enrichWithComputedStatus,
	type ClassSessionInput,
	type ClassStudentInput,
} from '../lib/server/attendance.service';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Build a ClassSession-like object at a fixed point in time. */
function makeSession(
	offsetFromNowMinutes: { start: number; end: number },
	status: ClassSessionInput['status'] = 'SCHEDULED',
	now = new Date('2024-06-15T10:00:00Z'),
): ClassSessionInput {
	return {
		id: 'session-1',
		scheduledStartTime: new Date(now.getTime() + offsetFromNowMinutes.start * 60_000),
		scheduledEndTime: new Date(now.getTime() + offsetFromNowMinutes.end * 60_000),
		status,
	};
}

/** Build enrollment with a joinedAt relative to NOW. */
function enrolled(joinedOffsetMinutes: number | null, now = new Date('2024-06-15T10:00:00Z')): ClassStudentInput {
	return {
		joinedAt: joinedOffsetMinutes !== null
			? new Date(now.getTime() + joinedOffsetMinutes * 60_000)
			: null,
		leftAt: null,
		durationMinutes: 0,
	};
}

const NOW = new Date('2024-06-15T10:00:00Z');

// ─── computeStudentClassStatus ────────────────────────────────────────────────

describe('computeStudentClassStatus()', () => {

	// ── CANCELLED ─────────────────────────────────────────────────────────────

	describe('CANCELLED', () => {
		it('returns CANCELLED when the session was cancelled, regardless of join data', () => {
			const session = makeSession({ start: -120, end: -60 }, 'CANCELLED', NOW);
			expect(computeStudentClassStatus(session, enrolled(-90), NOW)).toBe('CANCELLED');
		});

		it('returns CANCELLED even for a future session that was cancelled early', () => {
			const session = makeSession({ start: 60, end: 120 }, 'CANCELLED', NOW);
			expect(computeStudentClassStatus(session, null, NOW)).toBe('CANCELLED');
		});
	});

	// ── ATTENDED ──────────────────────────────────────────────────────────────

	describe('ATTENDED', () => {
		it('returns ATTENDED when student joined exactly at start time', () => {
			// class: -60 → 0 (ended exactly now), joined at -60 (start)
			const session = makeSession({ start: -60, end: 0 }, 'COMPLETED', NOW);
			expect(computeStudentClassStatus(session, enrolled(-60), NOW)).toBe('ATTENDED');
		});

		it('returns ATTENDED when student joined 10 min before start (within grace window)', () => {
			const session = makeSession({ start: -60, end: 0 }, 'COMPLETED', NOW);
			// Grace allows joining up to 15 min before start → -60 - 10 = -70 min from now
			expect(computeStudentClassStatus(session, enrolled(-70), NOW)).toBe('ATTENDED');
		});

		it('returns ATTENDED when student joined 5 min after end (within grace window)', () => {
			// Grace allows joining up to 10 min after end
			const session = makeSession({ start: -90, end: -10 }, 'COMPLETED', NOW);
			// End is 10 min ago; grace extends 10 min further → joined 5 min ago = just within window
			expect(computeStudentClassStatus(session, enrolled(-5), NOW)).toBe('ATTENDED');
		});

		it('returns ATTENDED during a live class if student joined', () => {
			const session = makeSession({ start: -30, end: 30 }, 'SCHEDULED', NOW);
			expect(computeStudentClassStatus(session, enrolled(-20), NOW)).toBe('ATTENDED');
		});
	});

	// ── MISSED ────────────────────────────────────────────────────────────────

	describe('MISSED', () => {
		it('returns MISSED when class has ended and no join was recorded', () => {
			const session = makeSession({ start: -120, end: -60 }, 'COMPLETED', NOW);
			expect(computeStudentClassStatus(session, null, NOW)).toBe('MISSED');
		});

		it('returns MISSED when class ended and enrollment has no joinedAt', () => {
			const session = makeSession({ start: -120, end: -60 }, 'COMPLETED', NOW);
			expect(computeStudentClassStatus(session, enrolled(null), NOW)).toBe('MISSED');
		});

		it('returns MISSED when student joined far outside any grace window', () => {
			// Class was yesterday; student somehow has a joinedAt from 3 hours before start
			const session = makeSession({ start: -180, end: -120 }, 'COMPLETED', NOW);
			// Joined 240 min before now = 60 min before grace window start (which is -180 - 15 = -195)
			expect(computeStudentClassStatus(session, enrolled(-240), NOW)).toBe('MISSED');
		});
	});

	// ── IN_PROGRESS ───────────────────────────────────────────────────────────

	describe('IN_PROGRESS', () => {
		it('returns IN_PROGRESS when class is live and student has NOT joined yet', () => {
			const session = makeSession({ start: -30, end: 30 }, 'SCHEDULED', NOW);
			expect(computeStudentClassStatus(session, null, NOW)).toBe('IN_PROGRESS');
		});

		it('returns IN_PROGRESS when class started exactly now', () => {
			const session = makeSession({ start: 0, end: 60 }, 'SCHEDULED', NOW);
			expect(computeStudentClassStatus(session, null, NOW)).toBe('IN_PROGRESS');
		});
	});

	// ── UPCOMING ──────────────────────────────────────────────────────────────

	describe('UPCOMING', () => {
		it('returns UPCOMING when class has not started', () => {
			const session = makeSession({ start: 30, end: 90 }, 'SCHEDULED', NOW);
			expect(computeStudentClassStatus(session, null, NOW)).toBe('UPCOMING');
		});

		it('returns UPCOMING for a class far in the future', () => {
			const session = makeSession({ start: 1440, end: 1500 }, 'SCHEDULED', NOW); // tomorrow
			expect(computeStudentClassStatus(session, null, NOW)).toBe('UPCOMING');
		});
	});
});

// ─── enrichWithComputedStatus ─────────────────────────────────────────────────

describe('enrichWithComputedStatus()', () => {
	it('maps an array of sessions to ComputedStudentClass objects with correct statuses', () => {
		const rows = [
			{
				// Future → UPCOMING
				classSession: makeSession({ start: 60, end: 120 }, 'SCHEDULED', NOW),
				enrollment: null,
			},
			{
				// Past, joined → ATTENDED
				classSession: { ...makeSession({ start: -120, end: -60 }, 'COMPLETED', NOW), id: 'session-2' },
				enrollment: enrolled(-90), // joined 90 min ago, class ran from -120 to -60 → within window
			},
			{
				// Past, no join → MISSED
				classSession: { ...makeSession({ start: -120, end: -60 }, 'COMPLETED', NOW), id: 'session-3' },
				enrollment: null,
			},
			{
				// Cancelled
				classSession: { ...makeSession({ start: -120, end: -60 }, 'CANCELLED', NOW), id: 'session-4' },
				enrollment: null,
			},
		];

		const result = enrichWithComputedStatus(rows, NOW);

		expect(result).toHaveLength(4);
		expect(result[0].computedStatus).toBe('UPCOMING');
		expect(result[1].computedStatus).toBe('ATTENDED');
		expect(result[2].computedStatus).toBe('MISSED');
		expect(result[3].computedStatus).toBe('CANCELLED');
	});

	it('carries joinedAt and durationMinutes through to the output', () => {
		const joinTime = new Date(NOW.getTime() - 90 * 60_000);
		const session = makeSession({ start: -120, end: -60 }, 'COMPLETED', NOW);
		const enrollment: ClassStudentInput = {
			joinedAt: joinTime,
			leftAt: null,
			durationMinutes: 45,
		};

		const [result] = enrichWithComputedStatus([{ classSession: session, enrollment }], NOW);

		expect(result.joinedAt).toEqual(joinTime);
		expect(result.durationMinutes).toBe(45);
	});

	it('sets joinedAt to null and durationMinutes to 0 when enrollment is null', () => {
		const session = makeSession({ start: 30, end: 90 }, 'SCHEDULED', NOW);

		const [result] = enrichWithComputedStatus([{ classSession: session, enrollment: null }], NOW);

		expect(result.joinedAt).toBeNull();
		expect(result.durationMinutes).toBe(0);
	});
});
