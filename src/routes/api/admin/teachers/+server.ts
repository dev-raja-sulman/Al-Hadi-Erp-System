import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { z } from 'zod';
import prisma from '$lib/server/db';
import bcrypt from 'bcryptjs';

const teacherSchema = z.object({
	name: z.string().min(1, 'Name is required'),
	subject: z.string().min(1, 'Subject is required'),
	contact: z.string().min(1, 'Contact is required'),
	timezone: z.string().min(1, 'Timezone is required')
});

function generateRandomString(length: number) {
	const charset = 'abcdefghijklmnopqrstuvwxyz0123456789';
	let res = '';
	const randomValues = new Uint32Array(length);
	crypto.getRandomValues(randomValues);
	for (let i = 0; i < length; i++) {
		res += charset[randomValues[i] % charset.length];
	}
	return res;
}

export const POST: RequestHandler = async ({ request }) => {
	// Auth handled globally in hooks.server.ts

	try {
		const body = await request.json();

		// 2. Input Validation
		const result = teacherSchema.safeParse(body);
		if (!result.success) {
			return json(
				{ error: 'Invalid input', details: result.error.format() },
				{ status: 400 }
			);
		}

		const { name, subject, contact, timezone } = result.data;

		// 3. Auto-generate username and password
		const baseUsername = name.toLowerCase().replace(/[^a-z0-9]/g, '');
		const randomSuffix = generateRandomString(4); // e.g., 'a1b2'
		const username = `${baseUsername}${randomSuffix}`;

		const temporaryPassword = generateRandomString(8); // e.g., 'x7y9a2b4'

		// 4. Hash the password before storing
		const salt = await bcrypt.genSalt(10);
		const passwordHash = await bcrypt.hash(temporaryPassword, salt);

		// 5. Save to Database
		const user = await prisma.user.create({
			data: {
				fullName: name,
				username: username,
				passwordHash: passwordHash,
				role: 'TEACHER',
				teacherProfile: {
					create: {
						specialization: subject,
						phoneNumber: contact,
						timezone: timezone
					}
				}
			}
		});

		// 6. Return plain-text username/password once
		return json(
			{
				message: 'Teacher created successfully',
				teacher: {
					id: user.id,
					name: user.fullName,
					username: username,
					temporaryPassword: temporaryPassword
				}
			},
			{ status: 201 }
		);
	} catch (error) {
		console.error('Error creating teacher:', error);
		return json({ error: 'Internal server error' }, { status: 500 });
	}
};
