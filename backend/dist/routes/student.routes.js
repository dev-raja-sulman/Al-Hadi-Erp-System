"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const student_classes_controller_1 = require("../controllers/student.classes.controller");
const attendance_controller_1 = require("../controllers/attendance.controller");
const attendance_summary_controller_1 = require("../controllers/attendance.summary.controller");
const router = (0, express_1.Router)();
// Protect all /api/student routes with JWT and restrict to STUDENT role
router.use(auth_middleware_1.authenticateJWT);
router.use((0, auth_middleware_1.authorizeRole)(['STUDENT']));
router.get('/classes/today', student_classes_controller_1.getStudentTodayClasses);
router.post('/classes/:id/join', student_classes_controller_1.joinClass);
router.get('/attendance-history', attendance_controller_1.getStudentAttendanceHistory);
router.get('/attendance-summary', attendance_summary_controller_1.getOwnAttendanceSummary);
exports.default = router;
