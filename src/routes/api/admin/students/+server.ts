import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { z } from 'zod';
import prisma from '$lib/server/db';
import bcrypt from 'bcryptjs';

const studentSchema = z.object({
	name: z.string().min(1, 'Name is required'),
	enrolledCourse: z.string().min(1, 'Course is required'),
	contact: z.string().min(1, 'Contact is required'),
	country: z.string().min(1, 'Country is required'),
	timezone: z.string().optional()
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
	// 1. Admin Authorization check
	const authHeader = request.headers.get('authorization');
	if (!authHeader) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}
	// TODO: Add proper token verification to ensure the user is an ADMIN.

	try {
		const body = await request.json();

		// 2. Input Validation
		const result = studentSchema.safeParse(body);
		if (!result.success) {
			return json({ error: 'Invalid input', details: result.error.format() }, { status: 400 });
		}

		let { name, enrolledCourse, contact, country, timezone } = result.data;

		// 3. Timezone auto-suggest fallback
		if (!timezone) {
			const lowerCountry = country.toLowerCase();
			if (lowerCountry.includes('pakistan')) timezone = 'Asia/Karachi';
			else if (lowerCountry.includes('india')) timezone = 'Asia/Kolkata';
			else if (lowerCountry.includes('kingdom') || lowerCountry === 'uk')
				timezone = 'Europe/London';
			else if (lowerCountry.includes('states') || lowerCountry === 'us' || lowerCountry === 'usa')
				timezone = 'America/New_York';
			else if (lowerCountry.includes('australia')) timezone = 'Australia/Sydney';
			else if (lowerCountry.includes('canada')) timezone = 'America/Toronto';
			else timezone = 'UTC'; // Default fallback
		}

		// 4. Duplicate-contact detection before creating
		const existingStudent = await prisma.studentProfile.findFirst({
			where: { phoneNumber: contact }
		});
		if (existingStudent) {
			return json({ error: 'A student with this contact number already exists' }, { status: 409 });
		}

		const existingTeacher = await prisma.teacherProfile.findFirst({
			where: { phoneNumber: contact }
		});
		if (existingTeacher) {
			return json({ error: 'A teacher with this contact number already exists' }, { status: 409 });
		}

		// 5. Auto-generate username and password
		const baseUsername = name.toLowerCase().replace(/[^a-z0-9]/g, '');
		const randomSuffix = generateRandomString(4);
		const username = `${baseUsername}${randomSuffix}`;

		const temporaryPassword = generateRandomString(8);

		// 6. Hash the password before storing
		const salt = await bcrypt.genSalt(10);
		const passwordHash = await bcrypt.hash(temporaryPassword, salt);

		// 7. Save to Database
		const user = await prisma.user.create({
			data: {
				fullName: name,
				username: username,
				passwordHash: passwordHash,
				role: 'STUDENT',
				studentProfile: {
					create: {
						enrolledCourse: enrolledCourse,
						phoneNumber: contact,
						country: country,
						timezone: timezone
					}
				}
			}
		});

		// 8. Return plain-text username/password once
		return json(
			{
				message: 'Student created successfully',
				student: {
					id: user.id,
					name: user.fullName,
					username: username,
					temporaryPassword: temporaryPassword
				}
			},
			{ status: 201 }
		);
	} catch (error) {
		console.error('Error creating student:', error);
		return json({ error: 'Internal server error' }, { status: 500 });
	}
};
