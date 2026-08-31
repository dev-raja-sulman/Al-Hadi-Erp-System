import { json } from '@sveltejs/kit';
import prisma from '$lib/server/db';
import bcrypt from 'bcryptjs';

export async function POST({ request }) {
	try {
		const { userId, newPassword } = await request.json();

		if (!userId || !newPassword) {
			return json({ message: 'Missing required fields' }, { status: 400 });
		}

		if (newPassword.length < 8) {
			return json({ message: 'Password must be at least 8 characters long' }, { status: 400 });
		}

		const hashedPassword = await bcrypt.hash(newPassword, 10);

		await prisma.user.update({
			where: { id: userId },
			data: {
				passwordHash: hashedPassword,
				isFirstLogin: false
			}
		});

		return json({ success: true, message: 'Password updated successfully' });
	} catch (error) {
		console.error('Update password error:', error);
		return json({ message: 'Internal server error' }, { status: 500 });
	}
}
