import cron from 'node-cron';
import prisma from '../prismaClient';
import { addMinutes, startOfMinute, endOfMinute } from 'date-fns';
import { pushNotificationToUsers } from '../socket';

/**
 * MOCK: Send an external email or SMS.
 * In production, you would integrate Twilio (SMS) or SendGrid (Email) here.
 */
const sendExternalReminder = async (user: any, classSession: any) => {
  // console.log(`[Email/SMS Mock] Sending reminder to ${user.email} for class ${classSession.title}`);
};

/**
 * The cron job function that runs every minute to check for upcoming classes.
 */
export const startClassReminderJob = () => {
  // Run every minute: "* * * * *"
  cron.schedule('* * * * *', async () => {
    try {
      const now = new Date();

      // We are looking for classes starting in EXACTLY 15 minutes.
      // Because this job runs every minute, we check a 1-minute window 15 minutes in the future.
      const targetTime = addMinutes(now, 15);
      const windowStart = startOfMinute(targetTime);
      const windowEnd = endOfMinute(targetTime);

      const upcomingClasses = await prisma.classSession.findMany({
        where: {
          status: 'SCHEDULED',
          scheduledStartTime: {
            gte: windowStart,
            lte: windowEnd,
          },
        },
        include: {
          teacher: {
            include: { user: true },
          },
          students: {
            include: {
              student: { include: { user: true } },
            },
          },
        },
      });

      if (upcomingClasses.length === 0) return;

      console.log(`[ClassReminderJob] Found ${upcomingClasses.length} classes starting in 15 minutes.`);

      const notificationsToCreate: any[] = [];
      const userIdsToNotify: string[] = [];

      for (const cls of upcomingClasses) {
        const title = cls.title || 'Untitled Class';
        const message = `Your class "${title}" is starting in 15 minutes! Please get ready.`;

        // 1. Prepare Teacher Notification
        if (cls.teacher?.user) {
          notificationsToCreate.push({
            userId: cls.teacher.user.id,
            type: 'CLASS_REMINDER',
            title: 'Class Starting Soon',
            message,
            relatedClassId: cls.id,
          });
          userIdsToNotify.push(cls.teacher.user.id);
          
          // Send external reminder
          sendExternalReminder(cls.teacher.user, cls);
        }

        // 2. Prepare Student Notifications
        for (const classStudent of cls.students) {
          if (classStudent.student?.user) {
            notificationsToCreate.push({
              userId: classStudent.student.user.id,
              type: 'CLASS_REMINDER',
              title: 'Class Starting Soon',
              message,
              relatedClassId: cls.id,
            });
            userIdsToNotify.push(classStudent.student.user.id);

            // Send external reminder
            sendExternalReminder(classStudent.student.user, cls);
          }
        }
      }

      if (notificationsToCreate.length > 0) {
        // Use skipDuplicates just in case the job somehow overlaps or runs twice for the same minute
        await prisma.notification.createMany({
          data: notificationsToCreate,
          skipDuplicates: true, 
        });

        // Push real-time updates via Socket.io so the web UI bell updates instantly!
        pushNotificationToUsers(userIdsToNotify, {
          type: 'CLASS_REMINDER',
          title: 'Class Starting Soon',
          message: 'One of your classes is starting in 15 minutes!',
        });
      }

    } catch (error) {
      console.error('[ClassReminderJob] Error running reminder job:', error);
    }
  });

  console.log('[ClassReminderJob] Scheduled class reminder job (every minute).');
};
