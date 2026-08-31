import { json, type Handle } from '@sveltejs/kit';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_for_tests';

export const handle: Handle = async ({ event, resolve }) => {
	const authHeader = event.request.headers.get('authorization');

	if (authHeader && authHeader.startsWith('Bearer ')) {
		const token = authHeader.split(' ')[1];
		try {
			const decoded = jwt.verify(token, JWT_SECRET) as any;
			event.locals.user = {
				id: decoded.id,
				role: decoded.role,
				username: decoded.username
			};
		} catch (err) {
			// Invalid or expired token
			event.locals.user = undefined;
		}
	}

	// Route protection logic
	const path = event.url.pathname;

	if (path.startsWith('/api/admin')) {
		if (!event.locals.user) {
			return json({ error: 'Unauthorized: Invalid or missing token' }, { status: 401 });
		}
		if (event.locals.user.role !== 'ADMIN') {
			return json({ error: 'Forbidden: Admin access required' }, { status: 403 });
		}
	}

	return await resolve(event);
};
