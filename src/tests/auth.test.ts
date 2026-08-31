/**
 * Integration tests for the authentication flow.
 *
 * Strategy:
 *  - We import the SvelteKit route handlers and hooks directly as Node modules.
 *  - We wrap them in a thin Express adapter so Supertest can drive HTTP requests.
 *  - The Prisma client is replaced with a manual Jest mock (src/lib/server/__mocks__/db.ts).
 *  - JWT signing/verification uses the same fallback secret as the production code.
 *
 * Test coverage:
 *  1. Successful login for each role (ADMIN, TEACHER)
 *  2. Failed login – wrong password
 *  3. Role-restricted route access denial
 *  4. Token expiry handling
 */

import { jest } from '@jest/globals';

// ─── Prisma mock MUST be declared before any imports that pull in prisma ─────
jest.mock('$lib/server/db');

import request from 'supertest';
import express, { type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

// Import handlers
import { POST as loginPOST } from '../routes/api/login/+server';
import { POST as teachersPOST } from '../routes/api/admin/teachers/+server';
import { handle } from '../hooks.server';

// Import the mock so we can configure return values per-test
import prismaMock from '$lib/server/db';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_for_tests';

// ─── Express adapter ──────────────────────────────────────────────────────────
// Bridges Express ↔ SvelteKit RequestEvent so Supertest can drive our handlers.

async function svelteKitHandler(
	req: Request,
	res: Response,
	routeHandler: (event: any) => Promise<globalThis.Response>,
) {
	const base = `http://${req.headers.host || 'localhost'}`;
	const url = new URL(req.originalUrl, base);

	const webRequest = new globalThis.Request(url.href, {
		method: req.method,
		headers: req.headers as Record<string, string>,
		body: ['GET', 'HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body),
	});

	const locals: Record<string, unknown> = {};

	const event = {
		request: webRequest,
		url,
		locals,
		params: {},
		platform: undefined,
		route: { id: '' },
		isDataRequest: false,
		isSubRequest: false,
	};

	try {
		// Run through hooks.server.ts first (JWT decode + route guard)
		const response = await handle({
			event: event as any,
			resolve: (evt: any) => routeHandler(evt),
		});

		const body = await response.text();
		res.status(response.status);
		response.headers.forEach((v, k) => res.setHeader(k, v));
		// Send parsed JSON so Supertest's `res.body` is populated
		res.setHeader('Content-Type', 'application/json');
		res.send(body);
	} catch (err: any) {
		console.error('[adapter error]', err);
		res.status(500).json({ error: err.message });
	}
}

const app = express();
app.use(express.json());
app.post('/api/login', (req, res) => svelteKitHandler(req, res, loginPOST as any));
app.post('/api/admin/teachers', (req, res) => svelteKitHandler(req, res, teachersPOST as any));

// ─── Test data ────────────────────────────────────────────────────────────────

const PASSWORD = 'password123';
const HASHED_PASSWORD = bcrypt.hashSync(PASSWORD, 10);

const mockAdmin = {
	id: 'admin-id-001',
	username: 'admin_user',
	email: 'admin@test.com',
	passwordHash: HASHED_PASSWORD,
	role: 'ADMIN',
	isFirstLogin: false,
};

const mockTeacher = {
	id: 'teacher-id-002',
	username: 'teacher_user',
	email: 'teacher@test.com',
	passwordHash: HASHED_PASSWORD,
	role: 'TEACHER',
	isFirstLogin: false,
};

const newTeacherPayload = {
	name: 'Jane Smith',
	subject: 'Physics',
	contact: '+1-555-0100',
	timezone: 'America/New_York',
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Authentication Flow — Integration Tests', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	// ── 1. Successful login ──────────────────────────────────────────────────

	describe('1. Successful login for each role', () => {
		it('ADMIN: returns 200 with a signed JWT containing role=ADMIN', async () => {
			(prismaMock.user.findFirst as jest.Mock).mockResolvedValue(mockAdmin);

			const res = await request(app)
				.post('/api/login')
				.send({ admin: 'admin_user', password: PASSWORD });

			expect(res.status).toBe(200);
			expect(res.body.success).toBe(true);
			expect(res.body.access_token).toBeDefined();

			const decoded = jwt.verify(res.body.access_token, JWT_SECRET) as any;
			expect(decoded.id).toBe(mockAdmin.id);
			expect(decoded.role).toBe('ADMIN');
		});

		it('TEACHER: returns 200 with a signed JWT containing role=TEACHER', async () => {
			(prismaMock.user.findFirst as jest.Mock).mockResolvedValue(mockTeacher);

			const res = await request(app)
				.post('/api/login')
				.send({ admin: 'teacher_user', password: PASSWORD });

			expect(res.status).toBe(200);
			expect(res.body.success).toBe(true);
			expect(res.body.access_token).toBeDefined();

			const decoded = jwt.verify(res.body.access_token, JWT_SECRET) as any;
			expect(decoded.id).toBe(mockTeacher.id);
			expect(decoded.role).toBe('TEACHER');
		});
	});

	// ── 2. Failed login ──────────────────────────────────────────────────────

	describe('2. Failed login', () => {
		it('returns 401 when password is wrong', async () => {
			(prismaMock.user.findFirst as jest.Mock).mockResolvedValue(mockAdmin);

			const res = await request(app)
				.post('/api/login')
				.send({ admin: 'admin_user', password: 'totally-wrong' });

			expect(res.status).toBe(401);
			expect(res.body.message).toBe('Invalid credentials');
		});

		it('returns 401 when username does not exist', async () => {
			(prismaMock.user.findFirst as jest.Mock).mockResolvedValue(null);

			const res = await request(app)
				.post('/api/login')
				.send({ admin: 'ghost_user', password: PASSWORD });

			expect(res.status).toBe(401);
			expect(res.body.message).toBe('Invalid credentials');
		});
	});

	// ── 3. Role-restricted route access ──────────────────────────────────────

	describe('3. Role-restricted route access — POST /api/admin/teachers', () => {
		it('allows ADMIN (returns 201)', async () => {
			const adminToken = jwt.sign(
				{ id: mockAdmin.id, role: 'ADMIN', username: mockAdmin.username },
				JWT_SECRET,
				{ expiresIn: '1h' },
			);
			(prismaMock.user.create as jest.Mock).mockResolvedValue({
				id: 'new-teacher-id',
				fullName: newTeacherPayload.name,
				username: 'janesmith_x1y2',
			});

			const res = await request(app)
				.post('/api/admin/teachers')
				.set('Authorization', `Bearer ${adminToken}`)
				.send(newTeacherPayload);

			expect(res.status).toBe(201);
			expect(res.body.message).toBe('Teacher created successfully');
			expect(res.body.teacher.username).toBeDefined();
			expect(res.body.teacher.temporaryPassword).toBeDefined();
		});

		it('denies TEACHER with 403 Forbidden', async () => {
			const teacherToken = jwt.sign(
				{ id: mockTeacher.id, role: 'TEACHER', username: mockTeacher.username },
				JWT_SECRET,
				{ expiresIn: '1h' },
			);

			const res = await request(app)
				.post('/api/admin/teachers')
				.set('Authorization', `Bearer ${teacherToken}`)
				.send(newTeacherPayload);

			expect(res.status).toBe(403);
			expect(res.body.error).toMatch(/Forbidden/i);
		});

		it('denies unauthenticated request with 401', async () => {
			const res = await request(app)
				.post('/api/admin/teachers')
				.send(newTeacherPayload); // no Authorization header

			expect(res.status).toBe(401);
			expect(res.body.error).toMatch(/Unauthorized/i);
		});
	});

	// ── 4. Token expiry ───────────────────────────────────────────────────────

	describe('4. Token expiry handling', () => {
		it('denies an expired token with 401', async () => {
			const expiredToken = jwt.sign(
				{ id: mockAdmin.id, role: 'ADMIN', username: mockAdmin.username },
				JWT_SECRET,
				{ expiresIn: '-1s' }, // already expired
			);

			const res = await request(app)
				.post('/api/admin/teachers')
				.set('Authorization', `Bearer ${expiredToken}`)
				.send(newTeacherPayload);

			expect(res.status).toBe(401);
			expect(res.body.error).toMatch(/Unauthorized/i);
		});

		it('denies a tampered/invalid token with 401', async () => {
			const res = await request(app)
				.post('/api/admin/teachers')
				.set('Authorization', 'Bearer this.is.not.a.real.jwt')
				.send(newTeacherPayload);

			expect(res.status).toBe(401);
		});
	});
});
