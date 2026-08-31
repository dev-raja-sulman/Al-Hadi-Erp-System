"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const admin_routes_1 = __importDefault(require("./routes/admin.routes"));
const teacher_routes_1 = __importDefault(require("./routes/teacher.routes"));
const student_routes_1 = __importDefault(require("./routes/student.routes"));
const recordings_routes_1 = __importDefault(require("./routes/recordings.routes"));
const notifications_routes_1 = __importDefault(require("./routes/notifications.routes"));
const attendanceSync_job_1 = require("./jobs/attendanceSync.job");
const recordingSync_job_1 = require("./jobs/recordingSync.job");
const classReminder_job_1 = require("./jobs/classReminder.job");
const http_1 = require("http");
const socket_1 = require("./socket");
const helmet_1 = __importDefault(require("helmet"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
dotenv_1.default.config();
const app = (0, express_1.default)();
// 1. Security Headers (helmet)
app.use((0, helmet_1.default)());
// 2. Strict CORS Configuration
// In production, restrict to the exact frontend domain (e.g. 'https://my-institute.com')
// Fallback to localhost during development.
const allowedOrigins = process.env.FRONTEND_URL
    ? [process.env.FRONTEND_URL]
    : ['http://localhost:5173'];
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps or curl requests) if desired,
        // or strictly enforce origin matching. We'll enforce strictly here, but allow !origin in dev.
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        }
        else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true,
}));
// 3. Body parser size limits to prevent payload attacks
app.use(express_1.default.json({ limit: '10kb' }));
// 4. Rate Limiting for all public endpoints
const globalLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per `window` (here, per 15 minutes)
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many requests from this IP, please try again after 15 minutes' }
});
// Apply rate limiting globally
app.use('/api', globalLimiter);
const error_middleware_1 = require("./middleware/error.middleware");
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const swagger_json_1 = __importDefault(require("./swagger.json"));
// Swagger API Documentation
app.use('/api/docs', swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(swagger_json_1.default));
// Routes
app.use('/api/auth', auth_routes_1.default);
app.use('/api/admin', admin_routes_1.default);
app.use('/api/teacher', teacher_routes_1.default);
app.use('/api/student', student_routes_1.default);
app.use('/api/recordings', recordings_routes_1.default);
app.use('/api/notifications', notifications_routes_1.default);
// Global Error Handler MUST be the last middleware
app.use(error_middleware_1.errorHandler);
const PORT = process.env.PORT || 3001;
// Create HTTP server and initialize Socket.io
const httpServer = (0, http_1.createServer)(app);
(0, socket_1.initSocket)(httpServer);
// Start background jobs
(0, attendanceSync_job_1.startAttendanceSyncJob)();
(0, recordingSync_job_1.startRecordingSyncJob)();
(0, classReminder_job_1.startClassReminderJob)();
httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
