import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.routes';
import adminRoutes from './routes/admin.routes';
import teacherRoutes from './routes/teacher.routes';
import studentRoutes from './routes/student.routes';
import recordingsRoutes from './routes/recordings.routes';
import notificationsRoutes from './routes/notifications.routes';
import { startAttendanceSyncJob } from './jobs/attendanceSync.job';
import { startRecordingSyncJob } from './jobs/recordingSync.job';
import { startClassReminderJob } from './jobs/classReminder.job';
import { createServer } from 'http';
import { initSocket } from './socket';

import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

dotenv.config();

const app = express();

// 1. Security Headers (helmet)
app.use(helmet());

// 2. Strict CORS Configuration
// In production, restrict to the exact frontend domain (e.g. 'https://my-institute.com')
// Fallback to localhost during development.
const allowedOrigins = process.env.FRONTEND_URL 
  ? [process.env.FRONTEND_URL] 
  : ['http://localhost:5173'];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps or curl requests) if desired,
    // or strictly enforce origin matching. We'll enforce strictly here, but allow !origin in dev.
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
}));

// 3. Body parser size limits to prevent payload attacks
app.use(express.json({ limit: '5mb' }));

// 4. Rate Limiting for all public endpoints
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 100 : 10000, // Limit each IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests from this IP, please try again after 15 minutes' }
});

// Apply rate limiting globally
app.use('/api', globalLimiter);

import { errorHandler } from './middleware/error.middleware';
import swaggerUi from 'swagger-ui-express';
import swaggerDocument from './swagger.json';

// Swagger API Documentation
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/recordings', recordingsRoutes);
app.use('/api/notifications', notificationsRoutes);

// Global Error Handler MUST be the last middleware
app.use(errorHandler);

const PORT = process.env.PORT || 3001;

// Create HTTP server and initialize Socket.io
const httpServer = createServer(app);
initSocket(httpServer);

// Start background jobs
startAttendanceSyncJob();
startRecordingSyncJob();
startClassReminderJob();

httpServer.listen(PORT, () => {
	console.log(`Server running on port ${PORT}`);
});
