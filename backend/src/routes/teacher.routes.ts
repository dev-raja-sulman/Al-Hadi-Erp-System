import { Router } from 'express';
import { authenticateJWT, authorizeRole } from '../middleware/auth.middleware';
import { getTeacherTodayClasses } from '../controllers/teacher.classes.controller';
import { completeClass, startClass } from '../controllers/teacher.controller';
import { getStudentAttendanceHistoryForTeacher } from '../controllers/attendance.controller';
import { getStudentAttendanceSummaryTeacher } from '../controllers/attendance.summary.controller';

const router = Router();

// Protect all /api/teacher routes with JWT and restrict to TEACHER role
router.use(authenticateJWT);
router.use(authorizeRole(['TEACHER']));

router.get('/classes/today', getTeacherTodayClasses);
router.post('/classes/:id/start', startClass);
router.patch('/classes/:id/complete', completeClass);
router.get('/students/:id/attendance-history', getStudentAttendanceHistoryForTeacher);
router.get('/students/:id/attendance-summary', getStudentAttendanceSummaryTeacher);

export default router;
