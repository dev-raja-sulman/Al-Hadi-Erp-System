import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { flagOldRecordingsForDeletion } from '$lib/server/recording-retention.service';

/**
 * POST /api/admin/jobs/flag-old-recordings
 * 
 * Scheduled cleanup job endpoint. Finds recordings older than the configurable
 * retention period and flags them for admin review instead of auto-deleting.
 * 
 * Can be triggered by a cron job (e.g., node-cron, Vercel cron, etc.)
 */
export const POST: RequestHandler = async ({ locals }) => {
	// Auth guard (JWT decoded in hooks.server.ts)
    // Note: If calling from an external cron, you might need to support a secret token header instead.
	if (!locals.user || locals.user.role !== 'ADMIN') {
		return json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
	}

	try {
		const result = await flagOldRecordingsForDeletion();

		return json({
			success: true,
			flaggedCount: result.flaggedCount,
			message: `Successfully flagged ${result.flaggedCount} old recordings for admin review.`
		});
	} catch (err) {
		console.error('[POST /api/admin/jobs/flag-old-recordings]', err);
		return json({ error: 'Failed to flag old recordings' }, { status: 500 });
	}
};
