import { Router } from 'express';
import { authenticateJWT, authorizeRole } from '../middleware/auth.middleware';
import { generateAccessLink, viewRecording } from '../controllers/recording.access.controller';

const router = Router();

// Both endpoints require a valid JWT — all three roles are permitted.
// Fine-grained role enforcement (is this your class?) happens inside the controllers.
router.use(authenticateJWT);
router.use(authorizeRole(['ADMIN', 'TEACHER', 'STUDENT']));

// Step 1: Validate access rights → return signed URL
router.get('/:id/access', generateAccessLink);

// Step 2: Validate signed token → 302 redirect to Google Drive
router.get('/:id/view', viewRecording);

export default router;
