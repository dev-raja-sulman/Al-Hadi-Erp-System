"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const prismaClient_1 = __importDefault(require("../prismaClient"));
const admin_controller_1 = require("../controllers/admin.controller");
const admin_classes_controller_1 = require("../controllers/admin.classes.controller");
const router = (0, express_1.Router)();
// Protect all /api/admin routes with JWT and restrict to ADMIN role
router.use(auth_middleware_1.authenticateJWT);
router.use((0, auth_middleware_1.authorizeRole)(['ADMIN']));
router.post('/classes/group', admin_classes_controller_1.createGroupClass);
router.get('/classes', async (req, res) => {
    try {
        const classes = await prismaClient_1.default.classSession.findMany({
            orderBy: { scheduledStartTime: 'desc' },
            include: {
                teacher: { include: { user: true } },
                students: { include: { student: { include: { user: true } } } }
            },
            take: 50 // Limit to 50 recent/upcoming for roster
        });
        res.json(classes);
    }
    catch (error) {
        res.status(500).json({ message: 'Error fetching classes' });
    }
});
const admin_dashboard_controller_1 = require("../controllers/admin.dashboard.controller");
router.get('/dashboard', (req, res) => {
    res.json({ message: 'Welcome to the Admin Dashboard', user: req.user });
});
router.get('/dashboard/stats', admin_dashboard_controller_1.getDashboardStats);
router.get('/dashboard/classes-chart', admin_dashboard_controller_1.getClassesChartData);
router.get('/dashboard/activity-feed', admin_dashboard_controller_1.getActivityFeed);
router.get('/teachers', async (req, res) => {
    try {
        const teachers = await prismaClient_1.default.user.findMany({
            where: { role: 'TEACHER' },
            include: { teacherProfile: true },
            orderBy: { fullName: 'asc' }
        });
        res.json(teachers);
    }
    catch (error) {
        res.status(500).json({ message: 'Error fetching teachers' });
    }
});
router.get('/students', async (req, res) => {
    try {
        const students = await prismaClient_1.default.user.findMany({
            where: { role: 'STUDENT' },
            include: { studentProfile: true },
            orderBy: { fullName: 'asc' }
        });
        res.json(students);
    }
    catch (error) {
        res.status(500).json({ message: 'Error fetching students' });
    }
});
const bcryptjs_1 = __importDefault(require("bcryptjs"));
router.post('/teachers', async (req, res) => {
    // Basic implementation for adding a teacher
    const { email, fullName, specialization, timezone } = req.body;
    try {
        const hashedPassword = await bcryptjs_1.default.hash('password123', 10);
        const user = await prismaClient_1.default.user.create({
            data: {
                email,
                fullName,
                passwordHash: hashedPassword,
                role: 'TEACHER',
                isFirstLogin: true,
                teacherProfile: {
                    create: { specialization, timezone }
                }
            }
        });
        res.json(user);
    }
    catch (err) {
        res.status(500).json({ message: 'Error creating teacher' });
    }
});
router.post('/students', async (req, res) => {
    // Basic implementation for adding a student
    const { email, fullName, phoneNumber, country, timezone } = req.body;
    try {
        const hashedPassword = await bcryptjs_1.default.hash('password123', 10);
        const user = await prismaClient_1.default.user.create({
            data: {
                email,
                fullName,
                passwordHash: hashedPassword,
                role: 'STUDENT',
                isFirstLogin: true,
                studentProfile: {
                    create: { phoneNumber, country, timezone }
                }
            }
        });
        res.json(user);
    }
    catch (err) {
        res.status(500).json({ message: 'Error creating student' });
    }
});
router.post('/users/:id/reset-password', admin_controller_1.resetPassword);
const class_controller_1 = require("../controllers/class.controller");
const admin_controller_2 = require("../controllers/admin.controller");
const attendance_summary_controller_1 = require("../controllers/attendance.summary.controller");
const recordings_controller_1 = require("../controllers/recordings.controller");
// Class Management Routes
router.get('/classes/calendar', admin_controller_2.getCalendarClasses);
router.put('/classes/:id/reschedule', class_controller_1.rescheduleClass);
router.delete('/classes/:id', class_controller_1.cancelClass);
// Attendance Summary
router.get('/students/:id/attendance-summary', attendance_summary_controller_1.getStudentAttendanceSummaryAdmin);
// Recordings & Attendance Log
router.get('/recordings', recordings_controller_1.listRecordings);
exports.default = router;
