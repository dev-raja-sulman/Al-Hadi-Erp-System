"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startAttendanceSyncJob = void 0;
const node_cron_1 = __importDefault(require("node-cron"));
const prismaClient_1 = __importDefault(require("../prismaClient"));
const googleMeet_service_1 = require("../services/googleMeet.service");
// Run every 10 minutes (*/10 * * * *)
// We only want to run it during active class hours, e.g., 8 AM to 8 PM, Monday to Friday
// But since timezones vary, it's safer to query the DB for classes scheduled around "now"
// and sync them. The cron can run every 10 minutes all day, but do nothing if no classes are active.
const startAttendanceSyncJob = () => {
    node_cron_1.default.schedule('*/10 * * * *', async () => {
        console.log('Running attendance sync job...');
        try {
            const now = new Date();
            // Look for classes that started in the last 2 hours and ended recently,
            // or are currently ongoing. We want to backfill for classes that just finished or are running.
            const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
            const activeClasses = await prismaClient_1.default.classSession.findMany({
                where: {
                    scheduledStartTime: {
                        gte: twoHoursAgo,
                        lte: now,
                    },
                    googleMeetLink: {
                        not: null, // Only check classes with a Google Meet link
                    }
                },
            });
            if (activeClasses.length === 0) {
                console.log('No active classes found for attendance sync.');
                return;
            }
            for (const classSession of activeClasses) {
                if (!classSession.googleMeetLink)
                    continue;
                // Extract meeting code from Google Meet URL (e.g. https://meet.google.com/abc-defg-hij)
                const match = classSession.googleMeetLink.match(/meet\.google\.com\/([^?]+)/);
                if (!match)
                    continue;
                const meetingCode = match[1];
                console.log(`Syncing attendance for class ${classSession.id} (Meet: ${meetingCode})`);
                try {
                    await (0, googleMeet_service_1.syncAttendanceToDb)(classSession.id, meetingCode);
                }
                catch (syncError) {
                    console.error(`Failed to sync attendance for class ${classSession.id}:`, syncError);
                }
            }
            console.log('Attendance sync job completed.');
        }
        catch (error) {
            console.error('Error running attendance sync job:', error);
        }
    });
};
exports.startAttendanceSyncJob = startAttendanceSyncJob;
