import { json } from '@sveltejs/kit';
import prisma from '$lib/server/db';
import { addDays, addMinutes } from 'date-fns';
import { fromZonedTime } from 'date-fns-tz';

export async function POST({ request }) {
    try {
        const body = await request.json();
        const {
            teacherId,
            studentIds, // Array of studentProfile IDs
            title,
            startDate, // 'YYYY-MM-DD'
            weeks,
            daysOfWeek, // [1, 3, 5] for Mon, Wed, Fri
            startTime, // 'HH:mm'
            durationMinutes
        } = body;

        // Validation
        if (!teacherId || !startDate || weeks == null || !daysOfWeek || !startTime || !durationMinutes) {
            return json({ error: 'Missing required fields' }, { status: 400 });
        }

        const teacherProfile = await prisma.teacherProfile.findUnique({
            where: { id: teacherId }
        });

        if (!teacherProfile) {
            return json({ error: 'Teacher not found' }, { status: 404 });
        }

        const timezone = teacherProfile.timezone;
        
        const proposedClasses: Array<{
            scheduledStartTime: Date;
            scheduledEndTime: Date;
        }> = [];

        // Parse startDate string into local year, month, day
        const [year, month, day] = startDate.split('-').map(Number);
        
        // We need a base date. Using standard Date to increment days works fine 
        // as long as we only use it for calculating offsets.
        const currentLocal = new Date(year, month - 1, day);

        const totalDays = weeks * 7;
        
        for (let i = 0; i < totalDays; i++) {
            const currentDate = addDays(currentLocal, i);
            const currentDayOfWeek = currentDate.getDay(); // 0 = Sunday, 1 = Monday
            
            if (daysOfWeek.includes(currentDayOfWeek)) {
                // Construct ISO local string like '2026-09-01T17:00:00'
                const yyyy = currentDate.getFullYear();
                const mm = String(currentDate.getMonth() + 1).padStart(2, '0');
                const dd = String(currentDate.getDate()).padStart(2, '0');
                
                const localTimeString = `${yyyy}-${mm}-${dd}T${startTime}:00`;
                const scheduledStartTime = fromZonedTime(localTimeString, timezone);
                const scheduledEndTime = addMinutes(scheduledStartTime, durationMinutes);
                
                proposedClasses.push({
                    scheduledStartTime,
                    scheduledEndTime
                });
            }
        }

        if (proposedClasses.length === 0) {
            return json({ error: 'No classes generated for the given pattern' }, { status: 400 });
        }

        const firstStart = proposedClasses[0].scheduledStartTime;
        const lastEnd = proposedClasses[proposedClasses.length - 1].scheduledEndTime;

        // Fetch existing classes for conflict checking
        const existingClasses = await prisma.classSession.findMany({
            where: {
                teacherId,
                scheduledEndTime: { gt: firstStart },
                scheduledStartTime: { lt: lastEnd },
                status: { not: 'CANCELLED' }
            },
            select: {
                scheduledStartTime: true,
                scheduledEndTime: true
            }
        });

        // Filter out conflicting classes
        const classesToCreate = [];
        const skippedClasses = [];

        for (const proposed of proposedClasses) {
            let conflict = false;
            for (const existing of existingClasses) {
                // Conflict if existing overlaps with proposed
                if (proposed.scheduledStartTime < existing.scheduledEndTime && 
                    proposed.scheduledEndTime > existing.scheduledStartTime) {
                    conflict = true;
                    break;
                }
            }
            if (conflict) {
                skippedClasses.push(proposed);
            } else {
                classesToCreate.push(proposed);
            }
        }
        
        // Find createdById
        let createdById = body.createdById;
        if (!createdById) {
            const admin = await prisma.user.findFirst({
                where: { role: 'ADMIN' }
            });
            createdById = admin?.id;
        }

        if (!createdById) {
             return json({ error: 'Missing createdById and no admin found in DB' }, { status: 400 });
        }

        // Create the classes in a transaction
        const createdRecords = await prisma.$transaction(
            classesToCreate.map(cls => prisma.classSession.create({
                data: {
                    title: title || 'Recurring Class',
                    teacherId,
                    scheduledStartTime: cls.scheduledStartTime,
                    scheduledEndTime: cls.scheduledEndTime,
                    status: 'SCHEDULED',
                    createdById,
                    students: studentIds && studentIds.length > 0 ? {
                        create: studentIds.map((id: string) => ({
                            studentId: id
                        }))
                    } : undefined
                }
            }))
        );

        return json({
            success: true,
            createdCount: createdRecords.length,
            skippedCount: skippedClasses.length,
            classes: createdRecords,
            skipped: skippedClasses
        });

    } catch (e: any) {
        console.error('Error creating recurring classes:', e);
        return json({ error: e.message || 'Internal Server Error' }, { status: 500 });
    }
}
