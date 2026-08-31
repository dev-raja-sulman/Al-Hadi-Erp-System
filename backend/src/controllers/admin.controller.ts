import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import prisma from '../prismaClient';

export const resetPassword = async (req: Request, res: Response): Promise<any> => {
	const id = req.params.id as string;

	try {
		const user = await prisma.user.findUnique({ where: { id } });

		if (!user) {
			return res.status(404).json({ success: false, message: 'User not found' });
		}

		// Generate a new temporary password
		const temporaryPassword = crypto.randomBytes(4).toString('hex'); // 8 character random string
		const hashedPassword = await bcrypt.hash(temporaryPassword, 10);

		// Update the user
		await prisma.user.update({
			where: { id },
			data: {
				passwordHash: hashedPassword,
				isFirstLogin: true
			}
		});

		res.json({
			message: 'Password reset successfully',
			temporaryPassword // Send this back so the admin can copy and share it with the user securely
		});
	} catch (error) {
		console.error('Reset password error:', error);
		res.status(500).json({ success: false, message: 'Internal server error' });
	}
};

export const getCalendarClasses = async (req: Request, res: Response) => {
	const { month } = req.query; // expected format 'YYYY-MM'

	if (!month || typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month)) {
		return res
			.status(400)
			.json({
				message: 'Valid month query parameter is required in YYYY-MM format (e.g. 2026-09)'
			});
	}

	const [yearStr, monthStr] = month.split('-');
	const year = parseInt(yearStr, 10);
	const monthIdx = parseInt(monthStr, 10) - 1;

	// Calculate start and end of the month in UTC
	const startDate = new Date(Date.UTC(year, monthIdx, 1));
	const endDate = new Date(Date.UTC(year, monthIdx + 1, 1));

	try {
		const classes = await prisma.classSession.findMany({
			where: {
				scheduledStartTime: {
					gte: startDate,
					lt: endDate
				}
			},
			include: {
				teacher: {
					include: {
						user: {
							select: { fullName: true, email: true }
						}
					}
				},
				students: {
					include: {
						student: {
							include: {
								user: { select: { fullName: true } }
							}
						}
					}
				}
			},
			orderBy: {
				scheduledStartTime: 'asc'
			}
		});

		// Group by date (YYYY-MM-DD)
		const grouped: Record<string, any[]> = {};

		classes.forEach((cls) => {
			// Get date in YYYY-MM-DD
			const dateStr = cls.scheduledStartTime.toISOString().split('T')[0];
			if (!grouped[dateStr]) {
				grouped[dateStr] = [];
			}
			grouped[dateStr].push(cls);
		});

		res.json(grouped);
	} catch (error) {
		console.error('Error fetching calendar classes:', error);
		res.status(500).json({ success: false, message: 'Internal server error' });
	}
};


