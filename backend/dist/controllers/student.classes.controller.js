"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.joinClass = exports.getStudentTodayClasses = void 0;
const prismaClient_1 = __importDefault(require("../prismaClient"));
const date_fns_tz_1 = require("date-fns-tz");
const getStudentTodayClasses = async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        // 1. Fetch the student's profile to get their timezone
        const studentProfile = await prismaClient_1.default.studentProfile.findUnique({
            where: { userId }
        });
        if (!studentProfile || !studentProfile.timezone) {
            return res.status(404).json({ message: 'Student profile or timezone not found.' });
        }
        const userTimezone = studentProfile.timezone;
        // --- UTC-to-Local Conversion Logic Explanation ---
        // The database stores all class times in UTC. To get "today's" classes for this specific user,
        // we must first determine what day it is currently in their timezone.
        //
        // Example: If it's 1 AM on August 31st in Asia/Karachi (UTC+5), the UTC time is 8 PM on August 30th.
        // "Today" for this user is August 31st. We need to query for classes that occur between
        // August 31st 00:00:00 (Karachi time) and August 31st 23:59:59 (Karachi time).
        // We convert these two bounds back into UTC to query the database accurately.
        const now = new Date();
        // Format the current date in the user's timezone to 'yyyy-MM-dd'
        const todayStr = (0, date_fns_tz_1.formatInTimeZone)(now, userTimezone, 'yyyy-MM-dd');
        // Get the current offset for the timezone (e.g., '+05:00').
        // This correctly handles Daylight Saving Time (DST) automatically for the given `now` timestamp.
        const offsetStr = (0, date_fns_tz_1.formatInTimeZone)(now, userTimezone, 'xxx');
        // Construct the start and end of "today" in the user's timezone, and let JS parse them into UTC Date objects.
        const startOfTodayUTC = new Date(`${todayStr}T00:00:00.000${offsetStr}`);
        const endOfTodayUTC = new Date(`${todayStr}T23:59:59.999${offsetStr}`);
        // Query classes falling within these UTC bounds. We query through the junction table ClassStudent.
        const classes = await prismaClient_1.default.classStudent.findMany({
            where: {
                studentId: studentProfile.id,
                classSession: {
                    scheduledStartTime: {
                        gte: startOfTodayUTC,
                        lte: endOfTodayUTC
                    }
                }
            },
            include: {
                classSession: {
                    include: {
                        teacher: {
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
            },
            orderBy: {
                classSession: {
                    scheduledStartTime: 'asc'
                }
            }
        });
        // 2. Convert scheduledStartTime to THAT USER'S timezone before sending the response.
        // We format the UTC Date objects into strings that explicitly include the user's local offset.
        // This allows the frontend to easily display the correct local time without doing complex timezone math,
        // and guarantees the response reflects the user's profile timezone.
        const responseClasses = classes.map((record) => {
            const cls = record.classSession;
            return {
                ...record,
                classSession: {
                    ...cls,
                    // Convert the UTC Date object to a formatted string in the user's timezone
                    scheduledStartTimeLocal: (0, date_fns_tz_1.formatInTimeZone)(cls.scheduledStartTime, userTimezone, "yyyy-MM-dd'T'HH:mm:ssXXX"),
                    scheduledEndTimeLocal: (0, date_fns_tz_1.formatInTimeZone)(cls.scheduledEndTime, userTimezone, "yyyy-MM-dd'T'HH:mm:ssXXX")
                }
            };
        });
        res.json(responseClasses);
    }
    catch (error) {
        console.error("Error fetching today's classes for student:", error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getStudentTodayClasses = getStudentTodayClasses;
const joinClass = async (req, res) => {
    const id = req.params.id;
    const userId = req.user?.userId;
    try {
        const studentProfile = await prismaClient_1.default.studentProfile.findUnique({
            where: { userId },
        });
        if (!studentProfile)
            return res.status(403).json({ message: 'Student profile not found' });
        const classSession = await prismaClient_1.default.classSession.findUnique({ where: { id } });
        if (!classSession)
            return res.status(404).json({ message: 'Class session not found' });
        const classStudent = await prismaClient_1.default.classStudent.findUnique({
            where: {
                classSessionId_studentId: {
                    classSessionId: id,
                    studentId: studentProfile.id
                }
            }
        });
        if (!classStudent)
            return res.status(403).json({ message: 'Forbidden: You are not assigned to this class' });
        // Mark as joined
        const updatedClassStudent = await prismaClient_1.default.classStudent.update({
            where: {
                classSessionId_studentId: {
                    classSessionId: id,
                    studentId: studentProfile.id
                }
            },
            data: {
                attendance: 'PRESENT',
                joinedAt: new Date()
            }
        });
        res.json({ message: 'Joined class', attendance: updatedClassStudent });
    }
    catch (error) {
        console.error('Error joining class:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.joinClass = joinClass;
