"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pushNotificationToUsers = exports.pushNotificationToUser = exports.initSocket = void 0;
const socket_io_1 = require("socket.io");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
let io;
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_for_dev';
const initSocket = (httpServer) => {
    io = new socket_io_1.Server(httpServer, {
        cors: {
            origin: '*', // For development. Restrict to frontend URL in production
            methods: ['GET', 'POST'],
        },
    });
    // Socket authentication middleware
    io.use((socket, next) => {
        const token = socket.handshake.auth.token || socket.handshake.query.token;
        if (!token) {
            return next(new Error('Authentication error: Token missing'));
        }
        try {
            // Assuming AuthPayload includes { userId, role }
            const decoded = jsonwebtoken_1.default.verify(token, JWT_SECRET);
            // Attach the userId to the socket data for later use
            socket.data.userId = decoded.userId;
            socket.data.role = decoded.role;
            next();
        }
        catch (err) {
            next(new Error('Authentication error: Invalid token'));
        }
    });
    io.on('connection', (socket) => {
        const userId = socket.data.userId;
        console.log(`User connected to socket: ${userId}`);
        // Join a room unique to this user so we can emit private notifications
        socket.join(`user:${userId}`);
        socket.on('disconnect', () => {
            console.log(`User disconnected from socket: ${userId}`);
        });
    });
    return io;
};
exports.initSocket = initSocket;
/**
 * Pushes a real-time notification to a specific user if they are currently connected.
 */
const pushNotificationToUser = (userId, notification) => {
    if (!io)
        return;
    io.to(`user:${userId}`).emit('new_notification', notification);
};
exports.pushNotificationToUser = pushNotificationToUser;
/**
 * Pushes a real-time notification to multiple users.
 */
const pushNotificationToUsers = (userIds, notification) => {
    if (!io)
        return;
    userIds.forEach((userId) => {
        io.to(`user:${userId}`).emit('new_notification', notification);
    });
};
exports.pushNotificationToUsers = pushNotificationToUsers;
