import { Request, Response } from 'express';
import prisma from '../prismaClient';
import {
  subDays,
  subWeeks,
  subMonths,
  format,
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  eachWeekOfInterval,
  isSameDay,
  isSameWeek,
} from 'date-fns';

type Period = 'daily' | 'weekly' | 'monthly';

export const getDashboardStats = async (req: Request, res: Response) => {
	try {
		const [totalTeachers, totalStudents, activeClasses, completedClasses, missedClasses] = await Promise.all([
			prisma.teacherProfile.count(),
			prisma.studentProfile.count(),
			prisma.classSession.count({ where: { status: 'SCHEDULED' } }),
			prisma.classSession.count({ where: { status: 'COMPLETED' } }),
			prisma.classSession.count({ where: { status: 'MISSED' } })
		]);

		res.json({
			totalTeachers,
			totalStudents,
			activeClasses,
			completedClasses,
			missedClasses
		});
	} catch (error) {
		console.error('Error fetching dashboard stats:', error);
		res.status(500).json({ success: false, message: 'Internal server error' });
	}
};

export const getClassesChartData = async (req: Request, res: Response): Promise<any> => {
  try {
    const period = (req.query.period as Period) || 'weekly';

    const now = new Date();
    let startDate: Date;
    let intervals: Date[];
    let formatStr: string;

    // Determine the date range and intervals based on the requested period
    if (period === 'daily') {
      // Last 7 days, grouped by day
      startDate = startOfDay(subDays(now, 6));
      intervals = eachDayOfInterval({ start: startDate, end: now });
      formatStr = 'MMM dd'; // e.g., "Aug 25"
    } else if (period === 'weekly') {
      // Last 4 weeks, grouped by week
      startDate = startOfWeek(subWeeks(now, 3), { weekStartsOn: 1 }); // weekStartsOn: 1 (Monday)
      intervals = eachWeekOfInterval({ start: startDate, end: now }, { weekStartsOn: 1 });
      formatStr = "MMM dd 'Week'"; // e.g., "Aug 10 Week"
    } else if (period === 'monthly') {
      // Last 30 days, grouped by day (often requested as a monthly view)
      startDate = startOfDay(subDays(now, 29));
      intervals = eachDayOfInterval({ start: startDate, end: now });
      formatStr = 'MMM dd';
    } else {
      return res.status(400).json({ success: false, message: 'Invalid period. Use daily, weekly, or monthly.' });
    }

    // Fetch all class sessions within the date range
    const classes = await prisma.classSession.findMany({
      where: {
        scheduledStartTime: {
          gte: startDate,
          lte: endOfDay(now),
        },
      },
      select: {
        scheduledStartTime: true,
        status: true,
      },
    });

    // Initialize the data array for the chart
    const chartData = intervals.map((date) => ({
      name: format(date, formatStr),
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
          return isSameWeek(clsDate, intervalDate, { weekStartsOn: 1 });
        } else {
          return isSameDay(clsDate, intervalDate);
        }
      });

      if (intervalIndex !== -1) {
        const dataPoint = chartData[intervalIndex];
        
        // Every class counts as scheduled
        dataPoint.scheduled += 1;
        
        if (cls.status === 'COMPLETED') {
          dataPoint.completed += 1;
        } else if (cls.status === 'MISSED') {
          dataPoint.missed += 1;
        }
      }
    });

		res.json({
			period,
			data: chartData
		});
	} catch (error) {
		console.error('Error generating classes chart data:', error);
		res.status(500).json({ success: false, message: 'Internal server error' });
	}
};

export const getActivityFeed = async (req: Request, res: Response): Promise<any> => {
	try {
		// 1. Fetch recent audit logs (new teachers/students)
		// Assuming 'CREATE' on 'TeacherProfile' or 'StudentProfile' (or 'User') indicates a new user
		const auditLogs = await prisma.auditLog.findMany({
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
		const classSessions = await prisma.classSession.findMany({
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
		const events: any[] = [];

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
	} catch (error) {
		console.error('Error fetching activity feed:', error);
		res.status(500).json({ success: false, message: 'Internal server error' });
	}
};
