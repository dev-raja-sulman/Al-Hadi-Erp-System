import { Request, Response } from 'express';
import prisma from '../prismaClient';

export const completeClass = async (req: Request, res: Response): Promise<any> => {
  const id = req.params.id as string;
  const userId = req.user?.userId as string | undefined;

  try {
    // 1. Get the teacher profile of the currently logged-in user
    const teacherProfile = await prisma.teacherProfile.findUnique({
      where: { userId },
    });

    if (!teacherProfile) {
      return res.status(403).json({ success: false, message: 'Teacher profile not found' });
    }

    // 2. Fetch the class session
    const classSession = await prisma.classSession.findUnique({
      where: { id },
    });

    if (!classSession) {
      return res.status(404).json({ success: false, message: 'Class session not found' });
    }

    // 3. Validation: Ensure ONLY the assigned teacher can complete the class
    if (classSession.teacherId !== teacherProfile.id) {
      return res.status(403).json({ success: false, message: 'Forbidden: You are not assigned to this class' });
    }

    // 4. Check if already completed (optional, but good practice)
    if (classSession.status === 'COMPLETED') {
      return res.status(400).json({ success: false, message: 'Class is already marked as completed' });
    }

    // 5. Update the class status to COMPLETED
    const updatedClass = await prisma.classSession.update({
      where: { id },
      data: {
        status: 'COMPLETED',
      },
    });

    // 6. Optionally, we can also automatically log the teacher's session as conducted
    await prisma.teacherSessionLog.upsert({
      where: { classSessionId: id },
      create: {
        classSessionId: id,
        teacherId: teacherProfile.id,
        status: 'CONDUCTED',
        endedAt: new Date()
      },
      update: {
        status: 'CONDUCTED',
        endedAt: new Date()
      }
    });

    res.json({ message: 'Class marked as completed', classSession: updatedClass });
  } catch (error) {
    console.error('Error completing class:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

export const startClass = async (req: Request, res: Response): Promise<any> => {
  const id = req.params.id as string;
  const userId = req.user?.userId as string | undefined;

  try {
    const teacherProfile = await prisma.teacherProfile.findUnique({
      where: { userId },
    });
    if (!teacherProfile) return res.status(403).json({ success: false, message: 'Teacher profile not found' });

    const classSession = await prisma.classSession.findUnique({ where: { id } });
    if (!classSession) return res.status(404).json({ success: false, message: 'Class session not found' });
    if (classSession.teacherId !== teacherProfile.id) return res.status(403).json({ success: false, message: 'Forbidden' });
    
    // allow transition from SCHEDULED -> LIVE
    const updatedClass = await prisma.classSession.update({
      where: { id },
      data: { status: 'LIVE' },
    });

    await prisma.teacherSessionLog.upsert({
      where: { classSessionId: id },
      create: {
        classSessionId: id,
        teacherId: teacherProfile.id,
        status: 'CONDUCTED',
        joinedAt: new Date()
      },
      update: {
        status: 'CONDUCTED',
        joinedAt: new Date()
      }
    });

    res.json({ message: 'Class started', classSession: updatedClass });
  } catch (error) {
    console.error('Error starting class:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};
