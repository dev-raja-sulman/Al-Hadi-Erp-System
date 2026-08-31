// Manual mock for $lib/server/db
// Covers every Prisma model + method touched by our services.
import { jest } from '@jest/globals';

const prismaMock = {
	user: {
		findFirst: jest.fn(),
		findMany: jest.fn(),
		create: jest.fn(),
	},
	classStudent: {
		findMany: jest.fn(),
	},
	notification: {
		createMany: jest.fn(),
		findMany: jest.fn(),
	},
};

export default prismaMock;
