import { toZonedTime, format } from 'date-fns-tz';

/**
 * Converts a UTC timestamp or Date object to a specified IANA timezone.
 *
 * @param utcDate - The UTC date as a string, timestamp (number), or Date object.
 * @param timeZone - The IANA timezone string (e.g., 'America/New_York', 'Asia/Kolkata').
 * @returns A Date object representing the local time in the specified timezone.
 */
export function convertToTimeZone(utcDate: string | number | Date, timeZone: string): Date {
	const date = new Date(utcDate);
	// toZonedTime converts the date to the equivalent local time in the given timezone.
	return toZonedTime(date, timeZone);
}

/**
 * Converts a UTC timestamp and formats it as a string in the specified timezone.
 *
 * @param utcDate - The UTC date as a string, timestamp (number), or Date object.
 * @param timeZone - The IANA timezone string.
 * @param formatString - The format string (default is 'yyyy-MM-dd HH:mm:ssXXX').
 * @returns The formatted date string.
 */
export function formatInTimeZone(
	utcDate: string | number | Date,
	timeZone: string,
	formatString: string = 'yyyy-MM-dd HH:mm:ssXXX'
): string {
	const date = new Date(utcDate);
	const zonedDate = toZonedTime(date, timeZone);
	return format(zonedDate, formatString, { timeZone });
}
