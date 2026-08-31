"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startClass = exports.completeClass = void 0;
const prismaClient_1 = __importDefault(require("../prismaClient"));
const completeClass = async (req, res) => {
    const id = req.params.id;
    const userId = req.user?.userId;
    try {
        // 1. Get the teacher profile of the currently logged-in user
        const teacherProfile = await prismaClient_1.default.teacherProfile.findUnique({
            where: { userId },
        });
        if (!teacherProfile) {
            return res.status(403).json({ message: 'Teacher profile not found' });
        }
        // 2. Fetch the class session
        const classSession = await prismaClient_1.default.classSession.findUnique({
            where: { id },
        });
        if (!classSession) {
            return res.status(404).json({ message: 'Class session not found' });
        }
        // 3. Validation: Ensure ONLY the assigned teacher can complete the class
        if (classSession.teacherId !== teacherProfile.id) {
            return res.status(403).json({ message: 'Forbidden: You are not assigned to this class' });
        }
        // 4. Check if already completed (optional, but good practice)
        if (classSession.status === 'COMPLETED') {
            return res.status(400).json({ message: 'Class is already marked as completed' });
        }
        // 5. Update the class status to COMPLETED
        const updatedClass = await prismaClient_1.default.classSession.update({
            where: { id },
            data: {
                status: 'COMPLETED',
            },
        });
        // 6. Optionally, we can also automatically log the teacher's session as conducted
        await prismaClient_1.default.teacherSessionLog.upsert({
            where: { classSessionId: id },
            create: {
                classSessionId: id,
                teacherId: teacherProfile.id,
                status: 'CONDUCTED',
                endedAt: new Date()
            },
            update: {
                status: 'CONDUCTED',
                endedAt: new Date()
            }
        });
        res.json({ message: 'Class marked as completed', classSession: updatedClass });
    }
    catch (error) {
        console.error('Error completing class:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.completeClass = completeClass;
const startClass = async (req, res) => {
    const id = req.params.id;
    const userId = req.user?.userId;
    try {
        const teacherProfile = await prismaClient_1.default.teacherProfile.findUnique({
            where: { userId },
        });
        if (!teacherProfile)
            return res.status(403).json({ message: 'Teacher profile not found' });
        const classSession = await prismaClient_1.default.classSession.findUnique({ where: { id } });
        if (!classSession)
            return res.status(404).json({ message: 'Class session not found' });
        if (classSession.teacherId !== teacherProfile.id)
            return res.status(403).json({ message: 'Forbidden' });
        // allow transition from SCHEDULED -> LIVE
        const updatedClass = await prismaClient_1.default.classSession.update({
            where: { id },
            data: { status: 'LIVE' },
        });
        await prismaClient_1.default.teacherSessionLog.upsert({
            where: { classSessionId: id },
            create: {
                classSessionId: id,
                teacherId: teacherProfile.id,
                status: 'CONDUCTED',
                joinedAt: new Date()
            },
            update: {
                status: 'CONDUCTED',
                joinedAt: new Date()
            }
        });
        res.json({ message: 'Class started', classSession: updatedClass });
    }
    catch (error) {
        console.error('Error starting class:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.startClass = startClass;
