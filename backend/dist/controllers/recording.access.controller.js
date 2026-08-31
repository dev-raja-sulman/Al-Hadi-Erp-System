"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.viewRecording = exports.generateAccessLink = void 0;
const prismaClient_1 = __importDefault(require("../prismaClient"));
const recordingToken_1 = require("../utils/recordingToken");
// ─── Shared: resolve access rights ────────────────────────────────────────────
/**
 * Determines whether the requesting user is authorised to access the recording.
 *
 * Rules:
 *   ADMIN   → always allowed
 *   TEACHER → must be the teacher assigned to the class this recording belongs to
 *   STUDENT → must be enrolled in (ClassStudent row) the class this recording belongs to
 *
 * Returns the recording on success, or null if not found / not authorised.
 */
const resolveRecordingAccess = async (recordingId, userId, role) => {
    const recording = await prismaClient_1.default.recording.findUnique({
        where: { id: recordingId },
        include: {
            classSession: {
                include: {
                    teacher: { select: { userId: true } },
                    students: { select: { student: { select: { userId: true } } } },
                },
            },
        },
    });
    if (!recording) {
        return { allowed: false, recording: null, reason: 'Recording not found' };
    }
    const cls = recording.classSession;
    if (role === 'ADMIN') {
        return { allowed: true, recording };
    }
    if (role === 'TEACHER') {
        const isAssignedTeacher = cls.teacher.userId === userId;
        if (!isAssignedTeacher) {
            return {
                allowed: false,
                recording: null,
                reason: 'Forbidden: You are not the teacher for this class',
            };
        }
        return { allowed: true, recording };
    }
    if (role === 'STUDENT') {
        const isEnrolled = cls.students.some((cs) => cs.student.userId === userId);
        if (!isEnrolled) {
            return {
                allowed: false,
                recording: null,
                reason: 'Forbidden: You are not enrolled in this class',
            };
        }
        return { allowed: true, recording };
    }
    return { allowed: false, recording: null, reason: 'Unknown role' };
};
// ─── GET /api/recordings/:id/access ───────────────────────────────────────────
//
// Validates the requester's right to view this recording, then returns a
// time-limited signed URL that they can use to stream/download it.
//
// The signed URL points to:
//   GET /api/recordings/:id/view?token=<signed_token>
//
// The actual Google Drive shareableLink is never sent to the client here —
// it is only revealed after the token is validated in the /view endpoint.
const generateAccessLink = async (req, res) => {
    const recordingId = req.params.id;
    const userId = req.user?.userId;
    const role = req.user?.role;
    const { allowed, recording, reason } = await resolveRecordingAccess(recordingId, userId, role).catch((err) => {
        console.error('Access check error:', err);
        return { allowed: false, recording: null, reason: 'Internal error' };
    });
    if (!allowed || !recording) {
        const status = reason === 'Recording not found' ? 404 : 403;
        return res.status(status).json({ message: reason });
    }
    // Generate HMAC-signed token (embeds userId so it's non-transferable)
    const token = (0, recordingToken_1.signAccessToken)(recordingId, userId);
    // Build the view URL — this is what the frontend navigates to
    const viewUrl = `/api/recordings/${recordingId}/view?token=${token}`;
    res.json({
        viewUrl,
        expiresInSeconds: 15 * 60,
        recording: {
            id: recording.id,
            fileName: recording.fileName,
            mimeType: recording.mimeType,
            durationMs: recording.durationMs?.toString() ?? null,
            recordedAt: recording.recordedAt,
        },
    });
};
exports.generateAccessLink = generateAccessLink;
// ─── GET /api/recordings/:id/view?token=<token> ────────────────────────────────
//
// Validates the signed token then issues a 302 redirect to the actual Drive link.
// This keeps the real Drive URL server-side until the last moment.
const viewRecording = async (req, res) => {
    const recordingId = req.params.id;
    const { token } = req.query;
    if (!token) {
        return res.status(401).json({ message: 'Access token required' });
    }
    // Verify the HMAC token
    const payload = (0, recordingToken_1.verifyAccessToken)(token);
    if (!payload) {
        return res.status(401).json({ message: 'Invalid or expired access token' });
    }
    // Ensure the token was issued for THIS recording, not a different one
    if (payload.recordingId !== recordingId) {
        return res.status(403).json({ message: 'Token does not match requested recording' });
    }
    // Fetch only the shareableLink (no need to join relations here)
    const recording = await prismaClient_1.default.recording.findUnique({
        where: { id: recordingId },
        select: { shareableLink: true },
    });
    if (!recording) {
        return res.status(404).json({ message: 'Recording not found' });
    }
    // 302 redirect to the actual Google Drive link
    res.redirect(302, recording.shareableLink);
};
exports.viewRecording = viewRecording;
