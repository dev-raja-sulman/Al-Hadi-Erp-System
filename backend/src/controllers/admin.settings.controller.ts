import { Request, Response } from 'express';
import { prisma } from '../prismaClient';

export const getSettings = async (req: Request, res: Response) => {
    try {
        let settings = await prisma.systemSetting.findUnique({ where: { id: 'singleton' } });
        if (!settings) {
            settings = await prisma.systemSetting.create({ data: { id: 'singleton' } });
        }
        res.json(settings);
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error fetching settings' });
    }
};

export const updateSettings = async (req: Request, res: Response) => {
    try {
        const { instituteName, supportEmail, contactNumber, timezone, defaultClassDuration, autoAttendanceThreshold, logoUrl } = req.body;
        const settings = await prisma.systemSetting.upsert({
            where: { id: 'singleton' },
            update: { instituteName, supportEmail, contactNumber, timezone, defaultClassDuration, autoAttendanceThreshold, logoUrl },
            create: { id: 'singleton', instituteName, supportEmail, contactNumber, timezone, defaultClassDuration, autoAttendanceThreshold, logoUrl }
        });
        res.json(settings);
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error updating settings' });
    }
};

export const getCourses = async (req: Request, res: Response) => {
    try {
        const courses = await prisma.course.findMany({ orderBy: { name: 'asc' } });
        res.json(courses);
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error fetching courses' });
    }
};

export const createCourse = async (req: Request, res: Response) => {
    try {
        const course = await prisma.course.create({ data: { name: req.body.name, description: req.body.description } });
        res.json(course);
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error creating course' });
    }
};

export const deleteCourse = async (req: Request, res: Response) => {
    try {
        await prisma.course.delete({ where: { id: req.params.id } });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error deleting course' });
    }
};

export const getPlans = async (req: Request, res: Response) => {
    try {
        let plans = await prisma.subscriptionPlan.findMany({ orderBy: { price: 'asc' } });
        if (plans.length === 0) {
            await prisma.subscriptionPlan.createMany({
                data: [
                    { tier: 'Silver', price: 50, weeklyLimits: 2 },
                    { tier: 'Gold', price: 100, weeklyLimits: 4 },
                    { tier: 'Premium', price: 150, weeklyLimits: 6 }
                ]
            });
            plans = await prisma.subscriptionPlan.findMany({ orderBy: { price: 'asc' } });
        }
        res.json(plans);
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error fetching plans' });
    }
};

export const updatePlan = async (req: Request, res: Response) => {
    try {
        const plan = await prisma.subscriptionPlan.update({
            where: { id: req.params.id },
            data: { price: req.body.price, weeklyLimits: req.body.weeklyLimits }
        });
        res.json(plan);
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error updating plan' });
    }
};
