"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTeacherTodayClasses = void 0;
const prismaClient_1 = __importDefault(require("../prismaClient"));
const date_fns_tz_1 = require("date-fns-tz");
const getTeacherTodayClasses = async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        // 1. Fetch the teacher's profile to get their timezone
        const teacherProfile = await prismaClient_1.default.teacherProfile.findUnique({
            where: { userId }
        });
        if (!teacherProfile || !teacherProfile.timezone) {
            return res.status(404).json({ message: 'Teacher profile or timezone not found.' });
        }
        const userTimezone = teacherProfile.timezone;
        // --- UTC-to-Local Conversion Logic Explanation ---
        // 1. We determine the current moment in time (now).
        // 2. We convert 'now' to the user's timezone to find out what day it currently is for them.
        // 3. We calculate the start and end of that specific day in their timezone.
        // 4. We use these start and end times to query the database, ensuring we fetch
        //    classes that fall exactly on the user's "today".
        // Get the current time
        const now = new Date();
        // Get the current time in the user's timezone
        const nowInUserTz = (0, date_fns_tz_1.toZonedTime)(now, userTimezone);
        // Get the start and end of "today" in the user's timezone
        // Note: Since nowInUserTz is technically a Date object where the local time components
        // match the target timezone, we can use standard startOfDay and endOfDay, but this approach
        // can be tricky. It's safer to use date-fns-tz formatting to construct ISO strings or
        // just directly parse the start and end bounds in UTC.
        // A more robust way to get the exact UTC bounds for the user's "today":
        // E.g., user is in 'Asia/Karachi'. It is '2026-08-31' in Karachi.
        // Start of day: '2026-08-31T00:00:00' (Karachi time) -> convert to UTC for querying.
        // End of day: '2026-08-31T23:59:59.999' (Karachi time) -> convert to UTC for querying.
        // Format the current date in the user's timezone to 'yyyy-MM-dd'
        const todayStr = (0, date_fns_tz_1.formatInTimeZone)(now, userTimezone, 'yyyy-MM-dd');
        // Create UTC Date objects for the start and end of the user's local day.
        // By appending the timezone IANA ID or offset to the string, JS Date can parse it.
        // We'll use the userTimezone in a standard Intl.DateTimeFormat (via date-fns-tz) or
        // create the exact UTC equivalents.
        // Since we only need to pass the UTC bounds to Prisma:
        // We construct the start of the day in the user's timezone:
        // We can do this by treating the local 'yyyy-MM-dd' as the start of day.
        // Let's use standard JS to parse it with the timezone:
        const formatterStart = new Intl.DateTimeFormat('en-US', {
            timeZone: userTimezone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });
        // An easier way with date-fns-tz is to just calculate the offset or parse a string.
        // To get the UTC time of midnight in the user's timezone:
        // We can create a string "yyyy-MM-ddT00:00:00" and parse it in the given timezone.
        // However, JS Date parses "YYYY-MM-DD" as UTC midnight.
        // Let's just do it manually with formatting to offset:
        const offsetStr = (0, date_fns_tz_1.formatInTimeZone)(now, userTimezone, 'xxx'); // e.g., '+05:00'
        const startOfTodayUTC = new Date(`${todayStr}T00:00:00.000${offsetStr}`);
        const endOfTodayUTC = new Date(`${todayStr}T23:59:59.999${offsetStr}`);
        // Query classes falling within these UTC bounds
        const classes = await prismaClient_1.default.classSession.findMany({
            where: {
                teacherId: teacherProfile.id,
                scheduledStartTime: {
                    gte: startOfTodayUTC,
                    lte: endOfTodayUTC
                }
            },
            orderBy: {
                scheduledStartTime: 'asc'
            },
            include: {
                students: {
                    include: {
                        student: {
                            include: {
                                user: {
                                    select: {
                                        fullName: true,
                                        email: true
                                    }
                                }
                            }
                        }
                    }
                }
            }
        });
        // 5. Convert scheduled_start_time to THAT USER'S timezone before sending the response.
        // Prisma returns Date objects which are inherently UTC.
        // We will format them into a string representation that includes the user's local time and offset,
        // so the client sees exactly when the class starts in the user's timezone.
        const responseClasses = classes.map((cls) => {
            return {
                ...cls,
                // Convert the UTC Date object to a formatted string in the user's timezone
                // e.g., "2026-08-31T14:30:00+05:00"
                scheduledStartTimeLocal: (0, date_fns_tz_1.formatInTimeZone)(cls.scheduledStartTime, userTimezone, "yyyy-MM-dd'T'HH:mm:ssXXX"),
                scheduledEndTimeLocal: (0, date_fns_tz_1.formatInTimeZone)(cls.scheduledEndTime, userTimezone, "yyyy-MM-dd'T'HH:mm:ssXXX")
            };
        });
        res.json(responseClasses);
    }
    catch (error) {
        console.error("Error fetching today's classes for teacher:", error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getTeacherTodayClasses = getTeacherTodayClasses;
