import { Router } from 'express';
import { authenticateJWT, authorizeRole } from '../middleware/auth.middleware';
import { getStudentTodayClasses, joinClass } from '../controllers/student.classes.controller';
import { getStudentAttendanceHistory } from '../controllers/attendance.controller';
import { getOwnAttendanceSummary } from '../controllers/attendance.summary.controller';

const router = Router();

// Protect all /api/student routes with JWT and restrict to STUDENT role
router.use(authenticateJWT);
router.use(authorizeRole(['STUDENT']));

router.get('/classes/today', getStudentTodayClasses);
router.post('/classes/:id/join', joinClass);
router.get('/attendance-history', getStudentAttendanceHistory);
router.get('/attendance-summary', getOwnAttendanceSummary);

export default router;
