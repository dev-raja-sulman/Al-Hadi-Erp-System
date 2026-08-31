import prisma from '$lib/server/db';
import { subMonths } from 'date-fns';

// Configurable retention period, defaulting to 6 months
const RETENTION_MONTHS = parseInt(process.env.RECORDING_RETENTION_MONTHS || '6', 10);
// How many days before the retention limit a recording is considered "approaching"
const APPROACHING_LIMIT_DAYS = parseInt(process.env.APPROACHING_RETENTION_WARNING_DAYS || '30', 10);

/**
 * Flags recordings that have passed the retention limit for admin review.
 * Does NOT delete them.
 */
export async function flagOldRecordingsForDeletion() {
	const cutoffDate = subMonths(new Date(), RETENTION_MONTHS);

	// Find recordings that are older than cutoffDate and not yet flagged
	// Fall back to createdAt if recordedAt is null
	const result = await prisma.recording.updateMany({
		where: {
			flaggedForDeletion: false,
			OR: [
				{ recordedAt: { lt: cutoffDate } },
				{ recordedAt: null, createdAt: { lt: cutoffDate } }
			]
		},
		data: {
			flaggedForDeletion: true,
			flaggedAt: new Date()
		}
	});

	return {
		flaggedCount: result.count
	};
}

/**
 * Generates a report of recordings that are flagged for deletion
 * and those that are approaching the retention limit.
 */
export async function getRetentionReport() {
	const cutoffDate = subMonths(new Date(), RETENTION_MONTHS);
	const warningThresholdDate = new Date(cutoffDate.getTime() + APPROACHING_LIMIT_DAYS * 24 * 60 * 60 * 1000);

	// Fetch already flagged recordings requiring admin action
	const flaggedRecordings = await prisma.recording.findMany({
		where: { flaggedForDeletion: true },
		include: { 
			classSession: { 
				select: { title: true, scheduledStartTime: true, teacher: { select: { user: { select: { fullName: true } } } } } 
			} 
		},
		orderBy: { flaggedAt: 'desc' }
	});

	// Fetch recordings approaching the retention limit
	const approachingRecordings = await prisma.recording.findMany({
		where: {
			flaggedForDeletion: false,
			OR: [
				{ recordedAt: { gte: cutoffDate, lt: warningThresholdDate } },
				{ recordedAt: null, createdAt: { gte: cutoffDate, lt: warningThresholdDate } }
			]
		},
		include: { 
			classSession: { 
				select: { title: true, scheduledStartTime: true, teacher: { select: { user: { select: { fullName: true } } } } } 
			} 
		},
		orderBy: { recordedAt: 'asc' } // oldest first (closest to cutoff)
	});

	// We serialize BigInt fields for JSON compatibility if needed by endpoints later, 
	// but prisma returns BigInt objects. We'll handle it in the endpoint.
	
	return {
		flagged: flaggedRecordings,
		approaching: approachingRecordings,
		retentionMonths: RETENTION_MONTHS,
		warningDays: APPROACHING_LIMIT_DAYS
	};
}
