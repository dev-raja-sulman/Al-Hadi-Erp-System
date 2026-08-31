"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const teacher_classes_controller_1 = require("../controllers/teacher.classes.controller");
const teacher_controller_1 = require("../controllers/teacher.controller");
const attendance_controller_1 = require("../controllers/attendance.controller");
const attendance_summary_controller_1 = require("../controllers/attendance.summary.controller");
const router = (0, express_1.Router)();
// Protect all /api/teacher routes with JWT and restrict to TEACHER role
router.use(auth_middleware_1.authenticateJWT);
router.use((0, auth_middleware_1.authorizeRole)(['TEACHER']));
router.get('/classes/today', teacher_classes_controller_1.getTeacherTodayClasses);
router.post('/classes/:id/start', teacher_controller_1.startClass);
router.patch('/classes/:id/complete', teacher_controller_1.completeClass);
router.get('/students/:id/attendance-history', attendance_controller_1.getStudentAttendanceHistoryForTeacher);
router.get('/students/:id/attendance-summary', attendance_summary_controller_1.getStudentAttendanceSummaryTeacher);
exports.default = router;
