"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listRecordings = void 0;
const prismaClient_1 = __importDefault(require("../prismaClient"));
// ─── GET /api/admin/recordings ─────────────────────────────────────────────────
//
// Query params:
//   teacher_id   TeacherProfile.id  (optional)
//   student_id   StudentProfile.id  (optional)
//   date_from    ISO string — lower bound on classSession.scheduledStartTime
//   date_to      ISO string — upper bound on classSession.scheduledStartTime
//   status       ClassStatus: SCHEDULED | COMPLETED | CANCELLED | MISSED (optional)
//   page         default 1
//   limit        default 20, max 100
const listRecordings = async (req, res) => {
    try {
        const { teacher_id, student_id, date_from, date_to, status, page: rawPage, limit: rawLimit, } = req.query;
        // ── Pagination ─────────────────────────────────────────────────────────────
        const page = Math.max(1, parseInt(rawPage ?? '1', 10));
        const limit = Math.min(100, Math.max(1, parseInt(rawLimit ?? '20', 10)));
        const skip = (page - 1) * limit;
        // ── Build classSession filter ──────────────────────────────────────────────
        const classSessionWhere = {};
        if (teacher_id) {
            classSessionWhere.teacherId = teacher_id;
        }
        if (student_id) {
            // Filter to class sessions that include this student
            classSessionWhere.students = {
                some: { studentId: student_id },
            };
        }
        if (date_from || date_to) {
            classSessionWhere.scheduledStartTime = {
                ...(date_from ? { gte: new Date(date_from) } : {}),
                ...(date_to ? { lte: new Date(date_to) } : {}),
            };
        }
        if (status) {
            classSessionWhere.status = status;
        }
        // ── Query recordings ───────────────────────────────────────────────────────
        // We query the Recording model directly and filter through classSession relation
        const [total, recordings] = await Promise.all([
            prismaClient_1.default.recording.count({
                where: { classSession: classSessionWhere },
            }),
            prismaClient_1.default.recording.findMany({
                where: { classSession: classSessionWhere },
                orderBy: { recordedAt: 'desc' },
                skip,
                take: limit,
                include: {
                    classSession: {
                        include: {
                            teacher: {
                                include: {
                                    user: { select: { id: true, fullName: true, email: true } },
                                },
                            },
                            teacherLog: {
                                select: {
                                    status: true,
                                    durationMinutes: true,
                                    startedAt: true,
                                    endedAt: true,
                                },
                            },
                            students: {
                                include: {
                                    student: {
                                        include: {
                                            user: { select: { id: true, fullName: true, email: true } },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            }),
        ]);
        // ── Shape response ─────────────────────────────────────────────────────────
        const data = recordings.map((rec) => {
            const cls = rec.classSession;
            // Derive per-class attendance summary
            const totalStudents = cls.students.length;
            const presentCount = cls.students.filter((s) => s.attendance === 'PRESENT').length;
            const attendanceRate = totalStudents === 0
                ? null
                : parseFloat(((presentCount / totalStudents) * 100).toFixed(1));
            return {
                // ── Recording metadata ──────────────────────────────────────────────
                recordingId: rec.id,
                driveFileId: rec.driveFileId,
                fileName: rec.fileName,
                mimeType: rec.mimeType,
                shareableLink: rec.shareableLink,
                fileSizeBytes: rec.fileSizeBytes?.toString() ?? null, // BigInt → string for JSON safety
                durationMs: rec.durationMs?.toString() ?? null,
                recordedAt: rec.recordedAt,
                // ── Class session ──────────────────────────────────────────────────
                classSession: {
                    id: cls.id,
                    title: cls.title,
                    status: cls.status,
                    scheduledStartTime: cls.scheduledStartTime,
                    scheduledEndTime: cls.scheduledEndTime,
                    googleMeetLink: cls.googleMeetLink,
                },
                // ── Teacher ────────────────────────────────────────────────────────
                teacher: {
                    profileId: cls.teacher.id,
                    userId: cls.teacher.user.id,
                    fullName: cls.teacher.user.fullName,
                    email: cls.teacher.user.email,
                    // Session log (how long teacher was actually in the call)
                    sessionLog: cls.teacherLog ?? null,
                },
                // ── Attendance summary ─────────────────────────────────────────────
                attendance: {
                    totalStudents,
                    presentCount,
                    absentCount: totalStudents - presentCount,
                    attendanceRate,
                    // Per-student breakdown
                    students: cls.students.map((cs) => ({
                        profileId: cs.student.id,
                        userId: cs.student.user.id,
                        fullName: cs.student.user.fullName,
                        email: cs.student.user.email,
                        status: cs.attendance,
                        durationMinutes: cs.durationMinutes,
                        joinedAt: cs.joinedAt,
                        leftAt: cs.leftAt,
                    })),
                },
            };
        });
        res.json({
            data,
            meta: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
                filters: {
                    teacher_id: teacher_id ?? null,
                    student_id: student_id ?? null,
                    date_from: date_from ?? null,
                    date_to: date_to ?? null,
                    status: status ?? null,
                },
            },
        });
    }
    catch (error) {
        console.error('Error listing recordings:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.listRecordings = listRecordings;
