/** @type {import('ts-jest').JestConfigWithTsJest} */
export default {
	preset: 'ts-jest/presets/default-esm',
	testEnvironment: 'node',
	// Map SvelteKit $lib alias → actual path
	moduleNameMapper: {
		'^\\$lib/server/db$': '<rootDir>/src/lib/server/__mocks__/db.ts',
		'^\\$lib(.*)$': '<rootDir>/src/lib$1',
	},
	transform: {
		'^.+\\.tsx?$': [
			'ts-jest',
			{
				useESM: true,
				tsconfig: {
					rootDir: '.',
					allowJs: true,
					// Disable path aliasing inside ts-jest so moduleNameMapper takes over
					paths: {},
				},
			},
		],
	},
	extensionsToTreatAsEsm: ['.ts'],
	// Only run files under src/tests/ to avoid picking up vitest tests
	testMatch: ['<rootDir>/src/tests/**/*.test.ts'],
};
