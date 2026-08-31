"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const auth_controller_1 = require("../controllers/auth.controller");
const router = (0, express_1.Router)();
const loginLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20, // Limit each IP to 20 login requests per `window` (here, per 15 minutes)
    message: { message: 'Too many login attempts from this IP, please try again after 15 minutes' },
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false // Disable the `X-RateLimit-*` headers
});
router.post('/login', loginLimiter, auth_controller_1.login);
router.post('/refresh', auth_controller_1.refreshToken);
router.post('/register', auth_controller_1.register); // Optional for testing/seeding
const auth_controller_2 = require("../controllers/auth.controller");
router.post('/change-password', auth_controller_2.changePassword);
exports.default = router;
