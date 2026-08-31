"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_middleware_1 = require("../middleware/auth.middleware");
const notification_controller_1 = require("../controllers/notification.controller");
const router = (0, express_1.Router)();
// All notification routes are protected and available to all roles
router.use(auth_middleware_1.authenticateJWT);
router.use((0, auth_middleware_1.authorizeRole)(['ADMIN', 'TEACHER', 'STUDENT']));
router.get('/', notification_controller_1.getNotifications);
router.patch('/read-all', notification_controller_1.markAllAsRead); // Must be before /:id/read to avoid interpreting 'read-all' as an ID
router.patch('/:id/read', notification_controller_1.markAsRead);
exports.default = router;
