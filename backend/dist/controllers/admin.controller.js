"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCalendarClasses = exports.resetPassword = void 0;
const bcrypt_1 = __importDefault(require("bcrypt"));
const crypto_1 = __importDefault(require("crypto"));
const prismaClient_1 = __importDefault(require("../prismaClient"));
const resetPassword = async (req, res) => {
    const id = req.params.id;
    try {
        const user = await prismaClient_1.default.user.findUnique({ where: { id } });
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        // Generate a new temporary password
        const temporaryPassword = crypto_1.default.randomBytes(4).toString('hex'); // 8 character random string
        const hashedPassword = await bcrypt_1.default.hash(temporaryPassword, 10);
        // Update the user
        await prismaClient_1.default.user.update({
            where: { id },
            data: {
                passwordHash: hashedPassword,
                isFirstLogin: true
            }
        });
        res.json({
            message: 'Password reset successfully',
            temporaryPassword // Send this back so the admin can copy and share it with the user securely
        });
    }
    catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.resetPassword = resetPassword;
const getCalendarClasses = async (req, res) => {
    const { month } = req.query; // expected format 'YYYY-MM'
    if (!month || typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month)) {
        return res
            .status(400)
            .json({
            message: 'Valid month query parameter is required in YYYY-MM format (e.g. 2026-09)'
        });
    }
    const [yearStr, monthStr] = month.split('-');
    const year = parseInt(yearStr, 10);
    const monthIdx = parseInt(monthStr, 10) - 1;
    // Calculate start and end of the month in UTC
    const startDate = new Date(Date.UTC(year, monthIdx, 1));
    const endDate = new Date(Date.UTC(year, monthIdx + 1, 1));
    try {
        const classes = await prismaClient_1.default.classSession.findMany({
            where: {
                scheduledStartTime: {
                    gte: startDate,
                    lt: endDate
                }
            },
            include: {
                teacher: {
                    include: {
                        user: {
                            select: { fullName: true, email: true }
                        }
                    }
                },
                students: {
                    include: {
                        student: {
                            include: {
                                user: { select: { fullName: true } }
                            }
                        }
                    }
                }
            },
            orderBy: {
                scheduledStartTime: 'asc'
            }
        });
        // Group by date (YYYY-MM-DD)
        const grouped = {};
        classes.forEach((cls) => {
            // Get date in YYYY-MM-DD
            const dateStr = cls.scheduledStartTime.toISOString().split('T')[0];
            if (!grouped[dateStr]) {
                grouped[dateStr] = [];
            }
            grouped[dateStr].push(cls);
        });
        res.json(grouped);
    }
    catch (error) {
        console.error('Error fetching calendar classes:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.getCalendarClasses = getCalendarClasses;
