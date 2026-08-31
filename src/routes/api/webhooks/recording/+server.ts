import type { RequestHandler } from './$types';
// import prisma from '$lib/server/db';
import { json } from '@sveltejs/kit';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const payload = await request.json();

		// Expected payload from LiveKit / Webhook provider
		const { classSessionId, recordingUrl, durationMinutes } = payload;

		if (!classSessionId || !recordingUrl) {
			return json({ error: 'Missing required fields' }, { status: 400 });
		}

		// await prisma.classSession.update({
		// 	where: { id: classSessionId },
		// 	data: {
		// 		recordingUrl,
		// 		recordingDuration: durationMinutes,
		// 		status: 'COMPLETED'
		// 	}
		// });
		return new Response(JSON.stringify({ success: true }), { status: 200 });
	} catch (e) {
		console.error(e);
		return new Response(JSON.stringify({ error: 'Failed to process webhook' }), { status: 500 });
	}
};
