import { describe, it, expect } from 'vitest';
import { convertToTimeZone, formatInTimeZone } from './timezone';

describe('timezone utilities', () => {
	// A fixed UTC timestamp for testing:
	// 2024-01-01T12:00:00Z (Winter in Northern Hemisphere, Standard Time for many)
	const winterDate = new Date('2024-01-01T12:00:00Z');
	
	// 2024-07-01T12:00:00Z (Summer in Northern Hemisphere, DST for many)
	const summerDate = new Date('2024-07-01T12:00:00Z');

	describe('convertToTimeZone & formatInTimeZone', () => {
		it('should convert UTC to UTC correctly', () => {
			const formatted = formatInTimeZone(winterDate, 'UTC');
			expect(formatted).toBe('2024-01-01 12:00:00Z');
		});

		it('should handle America/New_York with DST changes', () => {
			// Winter (EST): UTC-5 -> 12:00Z is 07:00 EST
			const winterNY = formatInTimeZone(winterDate, 'America/New_York');
			expect(winterNY).toBe('2024-01-01 07:00:00-05:00');

			// Summer (EDT): UTC-4 -> 12:00Z is 08:00 EDT
			const summerNY = formatInTimeZone(summerDate, 'America/New_York');
			expect(summerNY).toBe('2024-07-01 08:00:00-04:00');
		});

		it('should handle Europe/London with DST changes', () => {
			// Winter (GMT): UTC+0 -> 12:00Z is 12:00 GMT
			const winterLon = formatInTimeZone(winterDate, 'Europe/London');
			expect(winterLon).toBe('2024-01-01 12:00:00Z');

			// Summer (BST): UTC+1 -> 12:00Z is 13:00 BST
			const summerLon = formatInTimeZone(summerDate, 'Europe/London');
			expect(summerLon).toBe('2024-07-01 13:00:00+01:00');
		});

		it('should handle Asia/Kolkata (half-hour offset, no DST)', () => {
			// India Standard Time is UTC+5:30 year-round
			// 12:00Z -> 17:30 IST
			const winterKolkata = formatInTimeZone(winterDate, 'Asia/Kolkata');
			expect(winterKolkata).toBe('2024-01-01 17:30:00+05:30');

			const summerKolkata = formatInTimeZone(summerDate, 'Asia/Kolkata');
			expect(summerKolkata).toBe('2024-07-01 17:30:00+05:30');
		});

		it('should handle Asia/Tokyo (no DST, UTC+9)', () => {
			// Japan Standard Time is UTC+9 year-round
			// 12:00Z -> 21:00 JST
			const winterTokyo = formatInTimeZone(winterDate, 'Asia/Tokyo');
			expect(winterTokyo).toBe('2024-01-01 21:00:00+09:00');

			const summerTokyo = formatInTimeZone(summerDate, 'Asia/Tokyo');
			expect(summerTokyo).toBe('2024-07-01 21:00:00+09:00');
		});

		it('should handle Australia/Sydney with DST changes (Southern Hemisphere)', () => {
			// Summer in Australia (January, AEDT): UTC+11 -> 12:00Z is 23:00 AEDT
			const winterSydney = formatInTimeZone(winterDate, 'Australia/Sydney');
			expect(winterSydney).toBe('2024-01-01 23:00:00+11:00');

			// Winter in Australia (July, AEST): UTC+10 -> 12:00Z is 22:00 AEST
			const summerSydney = formatInTimeZone(summerDate, 'Australia/Sydney');
			expect(summerSydney).toBe('2024-07-01 22:00:00+10:00');
		});
	});
});
