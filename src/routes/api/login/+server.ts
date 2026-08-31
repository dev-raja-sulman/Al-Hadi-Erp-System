import { json } from '@sveltejs/kit';
import prisma from '$lib/server/db';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_for_tests';

export async function POST({ request }) {
	try {
		const { admin, password } = await request.json();

		const user = await prisma.user.findFirst({
			where: {
				OR: [
					{ username: admin },
					{ email: admin }
				]
			}
		});

		if (!user || !user.passwordHash) {
			return json({ message: 'Invalid credentials' }, { status: 401 });
		}

		const isValid = await bcrypt.compare(password, user.passwordHash);

		if (!isValid) {
			return json({ message: 'Invalid credentials' }, { status: 401 });
		}

		// Typescript might complain if isFirstLogin doesn't exist, we'll cast to any for safety or ignore it
		if ((user as any).isFirstLogin) {
			return json({ 
				success: true, 
				requirePasswordChange: true,
				userId: user.id 
			});
		}

		const token = jwt.sign(
			{ id: user.id, role: user.role, username: user.username || user.email },
			JWT_SECRET,
			{ expiresIn: '1h' }
		);

		return json({ 
			success: true, 
			access_token: token 
		});
	} catch (error) {
		console.error('Login error:', error);
		return json({ message: 'Internal server error' }, { status: 500 });
	}
}
