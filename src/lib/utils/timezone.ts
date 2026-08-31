/**
 * Formats a UTC date string into the user's local timezone
 */
export function formatToLocalTime(utcDateString: string | Date, userTimezone: string): string {
  const date = new Date(utcDateString);
  
  return new Intl.DateTimeFormat('en-US', {
    timeZone: userTimezone,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  }).format(date);
}

/**
 * Returns the current local timezone of the browser
 */
export function getLocalTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * Generates an iCalendar (.ics) string for a class session
 */
export function generateICalendarEvent(sessionDetails: {
  title: string;
  description: string;
  startTimeUtc: Date;
  endTimeUtc: Date;
}) {
  const formatIcsDate = (date: Date) => {
    return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  return `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Global Educational ERP//EN
BEGIN:VEVENT
UID:${crypto.randomUUID()}
DTSTAMP:${formatIcsDate(new Date())}
DTSTART:${formatIcsDate(sessionDetails.startTimeUtc)}
DTEND:${formatIcsDate(sessionDetails.endTimeUtc)}
SUMMARY:${sessionDetails.title}
DESCRIPTION:${sessionDetails.description}
END:VEVENT
END:VCALENDAR`;
}
