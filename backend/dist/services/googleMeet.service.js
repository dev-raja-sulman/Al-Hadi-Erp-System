"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncAttendanceToDb = exports.fetchMeetAttendance = void 0;
const googleapis_1 = require("googleapis");
const prismaClient_1 = __importDefault(require("../prismaClient"));
// Required OAuth Scopes for Google Workspace Admin Reports API
// 'https://www.googleapis.com/auth/admin.reports.audit.readonly'
/**
 * Initializes the Google API client using a Service Account
 * Note: The Service Account needs Domain-Wide Delegation enabled in Google Workspace
 * to read reports for all users in the organization.
 */
const getAuthClient = () => {
    return new googleapis_1.google.auth.GoogleAuth({
        // Path to the downloaded service account JSON key file
        keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
        scopes: ['https://www.googleapis.com/auth/admin.reports.audit.readonly'],
        // subject: 'admin@yourdomain.com' // Required for Domain-Wide Delegation
    });
};
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const useMock = () => {
    const credsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (!credsPath)
        return true;
    try {
        return !fs_1.default.existsSync(path_1.default.resolve(credsPath));
    }
    catch (e) {
        return true;
    }
};
/**
 * Fetches participant join/leave events for a specific meeting code
 * @param meetingCode The Google Meet code (e.g., 'abc-defg-hij')
 */
const fetchMeetAttendance = async (meetingCode) => {
    if (useMock()) {
        console.log('[Mock Google Meet] Credentials not found. Returning mock attendance.');
        return [];
    }
    const auth = getAuthClient();
    const admin = googleapis_1.google.admin({ version: 'reports_v1', auth });
    try {
        // 1. Fetch Google Meet audit logs
        // We use the applicationName 'meet' and can optionally filter by eventName
        const response = await admin.activities.list({
            userKey: 'all',
            applicationName: 'meet',
            eventName: 'call_ended', // 'call_ended' aggregates the participant data, but we can also look for 'participant_joined'
            filters: `meeting_code==${meetingCode}`,
        });
        const activities = response.data.items || [];
        const participantLogs = [];
        // 2. Parse the activities to extract join/leave data
        for (const activity of activities) {
            if (!activity.events)
                continue;
            for (const event of activity.events) {
                // Extract parameters specific to the Google Meet event
                const getParam = (name) => event.parameters?.find((p) => p.name === name)?.value;
                const email = getParam('identifier');
                const durationSeconds = parseInt(getParam('duration_seconds') || '0', 10);
                const joinTime = getParam('endpoint_join_timestamp_usec'); // in microseconds
                if (email && durationSeconds > 0) {
                    participantLogs.push({
                        email,
                        durationSeconds,
                        joinTime: joinTime ? new Date(parseInt(joinTime) / 1000) : null,
                    });
                }
            }
        }
        return participantLogs;
    }
    catch (error) {
        console.error(`Error fetching meet attendance for ${meetingCode}:`, error);
        throw error;
    }
};
exports.fetchMeetAttendance = fetchMeetAttendance;
/**
 * Syncs the fetched attendance data into our database
 */
const syncAttendanceToDb = async (classSessionId, meetingCode) => {
    const participantLogs = await (0, exports.fetchMeetAttendance)(meetingCode);
    for (const log of participantLogs) {
        const durationMinutes = Math.floor(log.durationSeconds / 60);
        // Find the user by email
        const user = await prismaClient_1.default.user.findUnique({
            where: { email: log.email },
            include: { studentProfile: true, teacherProfile: true },
        });
        if (!user)
            continue;
        // Determine if user is a student or teacher in this class
        if (user.role === 'STUDENT' && user.studentProfile) {
            // Mark student attendance
            await prismaClient_1.default.classStudent.updateMany({
                where: {
                    classSessionId,
                    studentId: user.studentProfile.id,
                },
                data: {
                    attendance: 'PRESENT',
                    durationMinutes,
                    joinedAt: log.joinTime,
                },
            });
        }
        else if (user.role === 'TEACHER' && user.teacherProfile) {
            // Log teacher session
            await prismaClient_1.default.teacherSessionLog.upsert({
                where: { classSessionId },
                create: {
                    classSessionId,
                    teacherId: user.teacherProfile.id,
                    durationMinutes,
                    startedAt: log.joinTime,
                    status: 'CONDUCTED',
                },
                update: {
                    durationMinutes,
                    startedAt: log.joinTime,
                    status: 'CONDUCTED',
                },
            });
        }
    }
};
exports.syncAttendanceToDb = syncAttendanceToDb;
