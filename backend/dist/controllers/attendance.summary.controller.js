"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOwnAttendanceSummary = exports.getStudentAttendanceSummaryTeacher = exports.getStudentAttendanceSummaryAdmin = void 0;
const date_fns_1 = require("date-fns");
const prismaClient_1 = __importDefault(require("../prismaClient"));
/**
 * Returns UTC Date bounds for a named period.
 * "lastMonth" = the full calendar month prior to the current one.
 * "last30days" = rolling 30-day window ending now.
 * "allTime" = no bounds.
 */
const getPeriodBounds = (period) => {
    const now = new Date();
    if (period === 'last30days') {
        return { gte: (0, date_fns_1.startOfDay)((0, date_fns_1.subDays)(now, 30)), lte: now };
    }
    if (period === 'lastMonth') {
        const firstOfLastMonth = (0, date_fns_1.startOfMonth)((0, date_fns_1.subMonths)(now, 1));
        const lastOfLastMonth = (0, date_fns_1.endOfMonth)((0, date_fns_1.subMonths)(now, 1));
        return { gte: firstOfLastMonth, lte: lastOfLastMonth };
    }
    // allTime — no date constraints
    return {};
};
// ─── Core calculator ───────────────────────────────────────────────────────────
/**
 * For a given StudentProfile.id and period, queries the DB and returns:
 *   total, attended, missed, cancelled, attendancePercentage
 *
 * "attended"  = COMPLETED class where attendance = 'PRESENT'
 * "missed"    = COMPLETED class where attendance ≠ 'PRESENT'
 * "cancelled" = CANCELLED class (excluded from percentage denominator)
 */
const calculateSummary = async (studentProfileId, period) => {
    const dateBounds = getPeriodBounds(period);
    const classSessionFilter = Object.keys(dateBounds).length > 0
        ? { scheduledStartTime: dateBounds }
        : undefined;
    // Fetch all past + completed + cancelled class records for this student in period
    const records = await prismaClient_1.default.classStudent.findMany({
        where: {
            studentId: studentProfileId,
            classSession: {
                // Only include classes that have ended (COMPLETED or CANCELLED)
                status: { in: ['COMPLETED', 'CANCELLED'] },
                ...(classSessionFilter ?? {}),
            },
        },
        select: {
            attendance: true,
            durationMinutes: true,
            classSession: {
                select: {
                    status: true,
                    scheduledStartTime: true,
                },
            },
        },
    });
    // Separate counts
    const cancelled = records.filter((r) => r.classSession.status === 'CANCELLED').length;
    const completed = records.filter((r) => r.classSession.status === 'COMPLETED');
    const attended = completed.filter((r) => r.attendance === 'PRESENT').length;
    const missed = completed.length - attended;
    // Denominator = only COMPLETED classes (cancelled ones don't count for or against you)
    const total = completed.length;
    const attendancePercentage = total === 0 ? null : parseFloat(((attended / total) * 100).toFixed(2));
    // Total duration actually attended (minutes)
    const totalAttendedMinutes = completed
        .filter((r) => r.attendance === 'PRESENT')
        .reduce((sum, r) => sum + r.durationMinutes, 0);
    return {
        period,
        periodLabel: {
            last30days: 'Last 30 Days',
            lastMonth: 'Last Calendar Month',
            allTime: 'All Time',
        }[period],
        total,
        attended,
        missed,
        cancelled,
        attendancePercentage,
        totalAttendedMinutes,
    };
};
// ─── Admin endpoint: GET /api/admin/students/:id/attendance-summary ────────────
//
// :id = StudentProfile.id
// Query param: ?period=last30days|lastMonth|allTime  (omit for all three)
const getStudentAttendanceSummaryAdmin = async (req, res) => {
    try {
        const studentProfileId = req.params.id;
        const studentProfile = await prismaClient_1.default.studentProfile.findUnique({
            where: { id: studentProfileId },
            include: { user: { select: { fullName: true, email: true } } },
        });
        if (!studentProfile) {
            return res.status(404).json({ message: 'Student profile not found' });
        }
        const rawPeriod = req.query.period;
        const periods = rawPeriod
            ? [rawPeriod]
            : ['last30days', 'lastMonth', 'allTime'];
        const summaries = await Promise.all(periods.map((p) => calculateSummary(studentProfileId, p)));
        res.json({
            student: {
                id: studentProfile.id,
                userId: studentProfile.userId,
                fullName: studentProfile.user.fullName,
                email: studentProfile.user.email,
            },
            summaries: rawPeriod ? summaries[0] : summaries,
        });
    }
    catch (error) {
        console.error('Error calculating admin attendance summary:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getStudentAttendanceSummaryAdmin = getStudentAttendanceSummaryAdmin;
// ─── Teacher endpoint: GET /api/teacher/students/:id/attendance-summary ────────
//
// Same as admin but verifies the student is assigned to the requesting teacher.
const getStudentAttendanceSummaryTeacher = async (req, res) => {
    try {
        const userId = req.user?.userId;
        const studentProfileId = req.params.id;
        const teacherProfile = await prismaClient_1.default.teacherProfile.findUnique({ where: { userId } });
        if (!teacherProfile) {
            return res.status(403).json({ message: 'Teacher profile not found' });
        }
        // Ownership guard
        const assignment = await prismaClient_1.default.studentTeacher.findFirst({
            where: { teacherId: teacherProfile.id, studentId: studentProfileId },
        });
        if (!assignment) {
            return res.status(403).json({ message: 'Forbidden: This student is not assigned to you' });
        }
        const studentProfile = await prismaClient_1.default.studentProfile.findUnique({
            where: { id: studentProfileId },
            include: { user: { select: { fullName: true, email: true } } },
        });
        if (!studentProfile) {
            return res.status(404).json({ message: 'Student profile not found' });
        }
        const rawPeriod = req.query.period;
        const periods = rawPeriod
            ? [rawPeriod]
            : ['last30days', 'lastMonth', 'allTime'];
        const summaries = await Promise.all(periods.map((p) => calculateSummary(studentProfileId, p)));
        res.json({
            student: {
                id: studentProfile.id,
                userId: studentProfile.userId,
                fullName: studentProfile.user.fullName,
                email: studentProfile.user.email,
            },
            summaries: rawPeriod ? summaries[0] : summaries,
        });
    }
    catch (error) {
        console.error('Error calculating teacher attendance summary:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getStudentAttendanceSummaryTeacher = getStudentAttendanceSummaryTeacher;
// ─── Student self-service: GET /api/student/attendance-summary ─────────────────
//
// Student reads their own summary from the JWT — no :id needed.
const getOwnAttendanceSummary = async (req, res) => {
    try {
        const userId = req.user?.userId;
        const studentProfile = await prismaClient_1.default.studentProfile.findUnique({
            where: { userId },
            include: { user: { select: { fullName: true, email: true } } },
        });
        if (!studentProfile) {
            return res.status(404).json({ message: 'Student profile not found' });
        }
        const rawPeriod = req.query.period;
        const periods = rawPeriod
            ? [rawPeriod]
            : ['last30days', 'lastMonth', 'allTime'];
        const summaries = await Promise.all(periods.map((p) => calculateSummary(studentProfile.id, p)));
        res.json({
            student: {
                id: studentProfile.id,
                userId: studentProfile.userId,
                fullName: studentProfile.user.fullName,
                email: studentProfile.user.email,
            },
            summaries: rawPeriod ? summaries[0] : summaries,
        });
    }
    catch (error) {
        console.error('Error calculating own attendance summary:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getOwnAttendanceSummary = getOwnAttendanceSummary;
