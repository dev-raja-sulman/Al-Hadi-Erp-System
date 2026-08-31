"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActivityFeed = exports.getClassesChartData = exports.getDashboardStats = void 0;
const prismaClient_1 = __importDefault(require("../prismaClient"));
const date_fns_1 = require("date-fns");
const getDashboardStats = async (req, res) => {
    try {
        const [totalTeachers, totalStudents, activeClasses, completedClasses, missedClasses] = await Promise.all([
            prismaClient_1.default.teacherProfile.count(),
            prismaClient_1.default.studentProfile.count(),
            prismaClient_1.default.classSession.count({ where: { status: 'SCHEDULED' } }),
            prismaClient_1.default.classSession.count({ where: { status: 'COMPLETED' } }),
            prismaClient_1.default.classSession.count({ where: { status: 'MISSED' } })
        ]);
        res.json({
            totalTeachers,
            totalStudents,
            activeClasses,
            completedClasses,
            missedClasses
        });
    }
    catch (error) {
        console.error('Error fetching dashboard stats:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getDashboardStats = getDashboardStats;
const getClassesChartData = async (req, res) => {
    try {
        const period = req.query.period || 'weekly';
        const now = new Date();
        let startDate;
        let intervals;
        let formatStr;
        // Determine the date range and intervals based on the requested period
        if (period === 'daily') {
            // Last 7 days, grouped by day
            startDate = (0, date_fns_1.startOfDay)((0, date_fns_1.subDays)(now, 6));
            intervals = (0, date_fns_1.eachDayOfInterval)({ start: startDate, end: now });
            formatStr = 'MMM dd'; // e.g., "Aug 25"
        }
        else if (period === 'weekly') {
            // Last 4 weeks, grouped by week
            startDate = (0, date_fns_1.startOfWeek)((0, date_fns_1.subWeeks)(now, 3), { weekStartsOn: 1 }); // weekStartsOn: 1 (Monday)
            intervals = (0, date_fns_1.eachWeekOfInterval)({ start: startDate, end: now }, { weekStartsOn: 1 });
            formatStr = "MMM dd 'Week'"; // e.g., "Aug 10 Week"
        }
        else if (period === 'monthly') {
            // Last 30 days, grouped by day (often requested as a monthly view)
            startDate = (0, date_fns_1.startOfDay)((0, date_fns_1.subDays)(now, 29));
            intervals = (0, date_fns_1.eachDayOfInterval)({ start: startDate, end: now });
            formatStr = 'MMM dd';
        }
        else {
            return res.status(400).json({ message: 'Invalid period. Use daily, weekly, or monthly.' });
        }
        // Fetch all class sessions within the date range
        const classes = await prismaClient_1.default.classSession.findMany({
            where: {
                scheduledStartTime: {
                    gte: startDate,
                    lte: (0, date_fns_1.endOfDay)(now),
                },
            },
            select: {
                scheduledStartTime: true,
                status: true,
            },
        });
        // Initialize the data array for the chart
        const chartData = intervals.map((date) => ({
            name: (0, date_fns_1.format)(date, formatStr),
            date: date.toISOString(), // useful for sorting or specific UI needs
            scheduled: 0,
            completed: 0,
            missed: 0,
        }));
        // Group the classes into the intervals
        classes.forEach((cls) => {
            const clsDate = cls.scheduledStartTime;
            const intervalIndex = intervals.findIndex((intervalDate) => {
                if (period === 'weekly') {
                    return (0, date_fns_1.isSameWeek)(clsDate, intervalDate, { weekStartsOn: 1 });
                }
                else {
                    return (0, date_fns_1.isSameDay)(clsDate, intervalDate);
                }
            });
            if (intervalIndex !== -1) {
                const dataPoint = chartData[intervalIndex];
                // Every class counts as scheduled
                dataPoint.scheduled += 1;
                if (cls.status === 'COMPLETED') {
                    dataPoint.completed += 1;
                }
                else if (cls.status === 'MISSED') {
                    dataPoint.missed += 1;
                }
            }
        });
        res.json({
            period,
            data: chartData
        });
    }
    catch (error) {
        console.error('Error generating classes chart data:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getClassesChartData = getClassesChartData;
const getActivityFeed = async (req, res) => {
    try {
        // 1. Fetch recent audit logs (new teachers/students)
        // Assuming 'CREATE' on 'TeacherProfile' or 'StudentProfile' (or 'User') indicates a new user
        const auditLogs = await prismaClient_1.default.auditLog.findMany({
            where: {
                targetTable: { in: ['TeacherProfile', 'StudentProfile'] },
                actionType: 'CREATE'
            },
            orderBy: { createdAt: 'desc' },
            take: 20,
            include: {
                actor: { select: { fullName: true, email: true } }
            }
        });
        // 2. Fetch recent completed or missed classes
        const classSessions = await prismaClient_1.default.classSession.findMany({
            where: {
                status: { in: ['COMPLETED', 'MISSED'] }
            },
            orderBy: { updatedAt: 'desc' },
            take: 20,
            include: {
                teacher: {
                    include: {
                        user: { select: { fullName: true } }
                    }
                }
            }
        });
        // 3. Map to a unified event format
        const events = [];
        for (const log of auditLogs) {
            const type = log.targetTable === 'TeacherProfile' ? 'NEW_TEACHER' : 'NEW_STUDENT';
            const actorName = log.actor ? log.actor.fullName : 'System';
            events.push({
                id: `audit-${log.id}`,
                type,
                targetId: log.targetId,
                timestamp: log.createdAt,
                title: type === 'NEW_TEACHER' ? 'New Teacher Added' : 'New Student Added',
                description: `A new ${type === 'NEW_TEACHER' ? 'teacher' : 'student'} was added by ${actorName}.`
            });
        }
        for (const cls of classSessions) {
            const type = cls.status === 'COMPLETED' ? 'CLASS_COMPLETED' : 'CLASS_MISSED';
            events.push({
                id: `class-${cls.id}`,
                type,
                targetId: cls.id,
                timestamp: cls.updatedAt,
                title: cls.status === 'COMPLETED' ? 'Class Completed' : 'Class Missed',
                description: `Class "${cls.title || 'Untitled'}" with ${cls.teacher.user.fullName} was marked as ${cls.status.toLowerCase()}.`
            });
        }
        // 4. Sort combined events by timestamp descending and take top 20
        events.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
        const recentEvents = events.slice(0, 20);
        res.json(recentEvents);
    }
    catch (error) {
        console.error('Error fetching activity feed:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getActivityFeed = getActivityFeed;
