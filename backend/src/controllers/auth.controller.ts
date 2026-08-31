import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import prisma from '../prismaClient';

const JWT_SECRET = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'fallback_secret_for_dev');
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'fallback_refresh_secret_for_dev');

if (process.env.NODE_ENV === 'production' && (!JWT_SECRET || !JWT_REFRESH_SECRET)) {
  throw new Error('FATAL: JWT secrets are missing in production environment variables.');
}

const generateTokens = (userId: string, role: string) => {
	const accessToken = jwt.sign({ userId, role }, JWT_SECRET, { expiresIn: '15m' });
	const refreshToken = jwt.sign({ userId, role }, JWT_REFRESH_SECRET, { expiresIn: '7d' });
	return { accessToken, refreshToken };
};

export const login = async (req: Request, res: Response) => {
	const { email, password } = req.body;

	try {
		const user = await prisma.user.findUnique({ where: { email } });

		if (!user) {
			return res.status(401).json({ success: false, message: 'Invalid credentials' });
		}

		if (user.lockedUntil && user.lockedUntil > new Date()) {
			return res
				.status(403)
				.json({
					message:
						'Account is locked due to too many failed attempts. Please try again in 15 minutes.'
				});
		}

		const isMatch = await bcrypt.compare(password, user.passwordHash || '');

		if (!isMatch) {
			const attempts = user.failedLoginAttempts + 1;
			let lockedUntil = user.lockedUntil;

			if (attempts >= 5) {
				lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
			}

			await prisma.user.update({
				where: { id: user.id },
				data: { failedLoginAttempts: attempts, lockedUntil }
			});

			await prisma.auditLog.create({
				data: {
					actorId: user.id,
					actionType: 'FAILED_LOGIN',
					targetTable: 'User',
					targetId: user.id,
					changes: { attempts, locked: attempts >= 5 }
				}
			});

			if (attempts >= 5) {
				return res
					.status(403)
					.json({
						message:
							'Account is locked due to too many failed attempts. Please try again in 15 minutes.'
					});
			}

			return res.status(401).json({ success: false, message: 'Invalid credentials' });
		}

		if (user.failedLoginAttempts > 0 || user.lockedUntil) {
			await prisma.user.update({
				where: { id: user.id },
				data: { failedLoginAttempts: 0, lockedUntil: null }
			});
		}

		const { accessToken, refreshToken } = generateTokens(user.id, user.role);

		// Save refresh token to db
		await prisma.user.update({
			where: { id: user.id },
			data: { refreshToken }
		});

		res.json({
			accessToken,
			refreshToken,
			requirePasswordChange: user.isFirstLogin,
			userId: user.id,
			user: {
				id: user.id,
				email: user.email,
				fullName: user.fullName,
				role: user.role
			}
		});
	} catch (error) {
		console.error(error);
		res.status(500).json({ success: false, message: 'Internal server error' });
	}
};

export const refreshToken = async (req: Request, res: Response) => {
	const { token } = req.body;

	if (!token) {
		return res.status(401).json({ success: false, message: 'Refresh token required' });
	}

	try {
		// Verify the refresh token
		const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as { userId: string; role: string };

		// Check if the user exists and the token matches the one in DB
		const user = await prisma.user.findUnique({ where: { id: decoded.userId } });

		if (!user || user.refreshToken !== token) {
			return res.status(403).json({ success: false, message: 'Invalid refresh token' });
		}

		// Issue new tokens
		const { accessToken, refreshToken: newRefreshToken } = generateTokens(user.id, user.role);

		// Update refresh token in DB
		await prisma.user.update({
			where: { id: user.id },
			data: { refreshToken: newRefreshToken }
		});

		res.json({ accessToken, refreshToken: newRefreshToken });
	} catch (error) {
		return res.status(403).json({ success: false, message: 'Invalid or expired refresh token' });
	}
};

export const register = async (req: Request, res: Response) => {
	const { email, password, fullName, role } = req.body;

	try {
		const existingUser = await prisma.user.findUnique({ where: { email } });
		if (existingUser) {
			return res.status(400).json({ success: false, message: 'User already exists' });
		}

		const hashedPassword = await bcrypt.hash(password, 10);

		const user = await prisma.user.create({
			data: {
				email,
				passwordHash: hashedPassword,
				fullName,
				role // expected to be 'ADMIN', 'TEACHER', or 'STUDENT'
			}
		});

		res.status(201).json({ success: false, message: 'User created successfully', userId: user.id });
	} catch (error) {
		console.error(error);
		res.status(500).json({ success: false, message: 'Internal server error' });
	}
};

export const changePassword = async (req: Request, res: Response): Promise<any> => {
	const { userId, newPassword } = req.body;
	if (!userId || !newPassword) return res.status(400).json({ success: false, message: 'Missing fields' });
	try {
		const passwordHash = await bcrypt.hash(newPassword, 10);
		await prisma.user.update({
			where: { id: userId },
			data: { passwordHash, isFirstLogin: false }
		});
		res.json({ success: true });
	} catch (error) {
		res.status(500).json({ success: false, message: 'Error changing password' });
	}
};
