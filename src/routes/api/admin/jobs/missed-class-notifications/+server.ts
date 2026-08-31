/**
 * POST /api/admin/jobs/missed-class-notifications
 *
 * Triggers the missed-class notification scan.
 * Safe to call multiple times — idempotent.
 *
 * Auth: ADMIN only (enforced by hooks.server.ts).
 *
 * Intended callers:
 *  - A server-side cron job (e.g. node-cron, Vercel Cron, GitHub Actions)
 *  - Manual trigger from the admin dashboard
 *
 * Response:
 *  {
 *    "attempted": 6,
 *    "created": 4,      ← 0 on a re-run = no duplicates were inserted
 *    "missedCount": 2   ← number of distinct (student, class) missed pairs
 *  }
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { triggerMissedClassNotifications } from '$lib/server/notification.service';

export const POST: RequestHandler = async () => {
	try {
		const result = await triggerMissedClassNotifications();

		return json({
			ok: true,
			attempted: result.attempted,
			created: result.created,
			missedCount: result.missedPairs.length,
		});
	} catch (err) {
		console.error('[missed-class-notifications job]', err);
		return json({ ok: false, error: 'Job failed' }, { status: 500 });
	}
};
