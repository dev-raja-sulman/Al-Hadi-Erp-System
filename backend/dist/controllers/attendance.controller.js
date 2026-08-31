"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getStudentAttendanceHistoryForTeacher = exports.getStudentAttendanceHistory = void 0;
const prismaClient_1 = __importDefault(require("../prismaClient"));
const date_fns_tz_1 = require("date-fns-tz");
// ─── Shared helpers ────────────────────────────────────────────────────────────
/**
 * Resolves pagination params from query string with safe defaults.
 */
const getPagination = (query) => {
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '20', 10)));
    const skip = (page - 1) * limit;
    return { page, limit, skip };
};
/**
 * Builds a Prisma date range filter from optional `from` and `to` query params (ISO strings).
 */
const getDateRangeFilter = (query) => {
    const filter = {};
    if (query.from)
        filter.gte = new Date(query.from);
    if (query.to)
        filter.lte = new Date(query.to);
    return Object.keys(filter).length ? filter : undefined;
};
/**
 * Maps a raw ClassStudent record into a clean attendance history item.
 * Adds a derived `statusBadge` field (attended / missed / scheduled / cancelled).
 */
const formatRecord = (record, userTimezone) => {
    const cls = record.classSession;
    // Derive a human-readable status badge
    let statusBadge;
    if (cls.status === 'CANCELLED') {
        statusBadge = 'cancelled';
    }
    else if (cls.status === 'COMPLETED') {
        statusBadge = record.attendance === 'PRESENT' ? 'attended' : 'missed';
    }
    else {
        statusBadge = 'scheduled';
    }
    return {
        classSessionId: cls.id,
        title: cls.title,
        status: cls.status,
        statusBadge,
        attendance: record.attendance,
        durationMinutes: record.durationMinutes,
        joinedAt: record.joinedAt,
        leftAt: record.leftAt,
        scheduledStartTime: cls.scheduledStartTime,
        scheduledEndTime: cls.scheduledEndTime,
        // Localised times for display
        scheduledStartTimeLocal: (0, date_fns_tz_1.formatInTimeZone)(cls.scheduledStartTime, userTimezone, "yyyy-MM-dd'T'HH:mm:ssXXX"),
        scheduledEndTimeLocal: (0, date_fns_tz_1.formatInTimeZone)(cls.scheduledEndTime, userTimezone, "yyyy-MM-dd'T'HH:mm:ssXXX"),
        teacher: cls.teacher
            ? {
                fullName: cls.teacher.user?.fullName,
                email: cls.teacher.user?.email,
            }
            : undefined,
    };
};
// ─── GET /api/student/attendance-history ───────────────────────────────────────
//
// Query params:
//   page      (default 1)
//   limit     (default 20, max 100)
//   from      ISO date string — lower bound on scheduledStartTime
//   to        ISO date string — upper bound on scheduledStartTime
//   status    ClassStatus enum: SCHEDULED | COMPLETED | MISSED | CANCELLED
//   badge     statusBadge:    attended | missed | scheduled | cancelled
//             (badge filters on both class status & attendance together)
const getStudentAttendanceHistory = async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId)
            return res.status(401).json({ message: 'Unauthorized' });
        const studentProfile = await prismaClient_1.default.studentProfile.findUnique({ where: { userId } });
        if (!studentProfile)
            return res.status(404).json({ message: 'Student profile not found' });
        const { page, limit, skip } = getPagination(req.query);
        const dateRange = getDateRangeFilter(req.query);
        // Build Prisma where clause
        const classSessionFilter = {};
        if (dateRange)
            classSessionFilter.scheduledStartTime = dateRange;
        // Filter by raw ClassStatus if provided
        if (req.query.status)
            classSessionFilter.status = req.query.status;
        // Filter by statusBadge (translate to DB predicates)
        if (req.query.badge) {
            const badge = req.query.badge;
            if (badge === 'attended') {
                classSessionFilter.status = 'COMPLETED';
                // attendance filter handled below at classStudent level
            }
            else if (badge === 'missed') {
                classSessionFilter.status = 'COMPLETED';
            }
            else if (badge === 'scheduled') {
                classSessionFilter.status = 'SCHEDULED';
            }
            else if (badge === 'cancelled') {
                classSessionFilter.status = 'CANCELLED';
            }
        }
        const attendanceFilter = {};
        if (req.query.badge === 'attended')
            attendanceFilter.attendance = 'PRESENT';
        if (req.query.badge === 'missed')
            attendanceFilter.attendance = { not: 'PRESENT' };
        const where = {
            studentId: studentProfile.id,
            classSession: classSessionFilter,
            ...attendanceFilter,
        };
        const [total, records] = await Promise.all([
            prismaClient_1.default.classStudent.count({ where }),
            prismaClient_1.default.classStudent.findMany({
                where,
                orderBy: { classSession: { scheduledStartTime: 'desc' } },
                skip,
                take: limit,
                include: {
                    classSession: {
                        include: {
                            teacher: {
                                include: {
                                    user: { select: { fullName: true, email: true } },
                                },
                            },
                        },
                    },
                },
            }),
        ]);
        const userTimezone = studentProfile.timezone || 'UTC';
        const data = records.map((r) => formatRecord(r, userTimezone));
        res.json({
            data,
            meta: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        });
    }
    catch (error) {
        console.error('Error fetching student attendance history:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getStudentAttendanceHistory = getStudentAttendanceHistory;
// ─── GET /api/teacher/students/:id/attendance-history ─────────────────────────
//
// :id  — the StudentProfile.id (not the User.id)
//
// Same query params as above, plus the teacher-ownership check:
// the requesting teacher must have the student assigned to them.
const getStudentAttendanceHistoryForTeacher = async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId)
            return res.status(401).json({ message: 'Unauthorized' });
        const teacherProfile = await prismaClient_1.default.teacherProfile.findUnique({ where: { userId } });
        if (!teacherProfile)
            return res.status(403).json({ message: 'Teacher profile not found' });
        const studentProfileId = req.params.id;
        // Verify this student is actually assigned to this teacher
        const assignment = await prismaClient_1.default.studentTeacher.findFirst({
            where: {
                teacherId: teacherProfile.id,
                studentId: studentProfileId,
            },
        });
        if (!assignment) {
            return res.status(403).json({
                message: 'Forbidden: This student is not assigned to you',
            });
        }
        const studentProfile = await prismaClient_1.default.studentProfile.findUnique({
            where: { id: studentProfileId },
        });
        if (!studentProfile)
            return res.status(404).json({ message: 'Student profile not found' });
        const { page, limit, skip } = getPagination(req.query);
        const dateRange = getDateRangeFilter(req.query);
        const classSessionFilter = {
            // Scope to classes taught by THIS teacher so history is teacher-scoped
            teacherId: teacherProfile.id,
        };
        if (dateRange)
            classSessionFilter.scheduledStartTime = dateRange;
        if (req.query.status)
            classSessionFilter.status = req.query.status;
        if (req.query.badge) {
            const badge = req.query.badge;
            if (badge === 'attended' || badge === 'missed')
                classSessionFilter.status = 'COMPLETED';
            if (badge === 'scheduled')
                classSessionFilter.status = 'SCHEDULED';
            if (badge === 'cancelled')
                classSessionFilter.status = 'CANCELLED';
        }
        const attendanceFilter = {};
        if (req.query.badge === 'attended')
            attendanceFilter.attendance = 'PRESENT';
        if (req.query.badge === 'missed')
            attendanceFilter.attendance = { not: 'PRESENT' };
        const where = {
            studentId: studentProfileId,
            classSession: classSessionFilter,
            ...attendanceFilter,
        };
        const [total, records] = await Promise.all([
            prismaClient_1.default.classStudent.count({ where }),
            prismaClient_1.default.classStudent.findMany({
                where,
                orderBy: { classSession: { scheduledStartTime: 'desc' } },
                skip,
                take: limit,
                include: {
                    classSession: {
                        include: {
                            teacher: {
                                include: {
                                    user: { select: { fullName: true, email: true } },
                                },
                            },
                        },
                    },
                },
            }),
        ]);
        // Use teacher's timezone for localised timestamps
        const userTimezone = teacherProfile.timezone || 'UTC';
        const data = records.map((r) => formatRecord(r, userTimezone));
        res.json({
            data,
            meta: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        });
    }
    catch (error) {
        console.error('Error fetching student attendance history for teacher:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getStudentAttendanceHistoryForTeacher = getStudentAttendanceHistoryForTeacher;
