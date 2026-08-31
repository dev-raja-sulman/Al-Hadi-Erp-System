"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const recording_access_controller_1 = require("../controllers/recording.access.controller");
const router = (0, express_1.Router)();
// Both endpoints require a valid JWT — all three roles are permitted.
// Fine-grained role enforcement (is this your class?) happens inside the controllers.
router.use(auth_middleware_1.authenticateJWT);
router.use((0, auth_middleware_1.authorizeRole)(['ADMIN', 'TEACHER', 'STUDENT']));
// Step 1: Validate access rights → return signed URL
router.get('/:id/access', recording_access_controller_1.generateAccessLink);
// Step 2: Validate signed token → 302 redirect to Google Drive
router.get('/:id/view', recording_access_controller_1.viewRecording);
exports.default = router;
