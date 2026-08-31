import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getRetentionReport } from '$lib/server/recording-retention.service';

export const GET: RequestHandler = async ({ locals }) => {
	// Auth guard (JWT decoded in hooks.server.ts)
	if (!locals.user || locals.user.role !== 'ADMIN') {
		return json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
	}

	try {
		const report = await getRetentionReport();

		// Helper to serialize BigInt for JSON response
		const serializeRecording = (r: any) => ({
			...r,
			fileSizeBytes: r.fileSizeBytes?.toString() || null,
			durationMs: r.durationMs?.toString() || null,
		});

		return json({
			retentionMonths: report.retentionMonths,
			warningDays: report.warningDays,
			flaggedCount: report.flagged.length,
			approachingCount: report.approaching.length,
			flagged: report.flagged.map(serializeRecording),
			approaching: report.approaching.map(serializeRecording),
		});
	} catch (err) {
		console.error('[GET /api/admin/recordings/cleanup-report]', err);
		return json({ error: 'Failed to generate retention report' }, { status: 500 });
	}
};
