import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';

let io: Server;

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_for_dev';

export const initSocket = (httpServer: HttpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: '*', // For development. Restrict to frontend URL in production
      methods: ['GET', 'POST'],
    },
  });

  // Socket authentication middleware
  io.use((socket: Socket, next) => {
    const token = socket.handshake.auth.token || socket.handshake.query.token;

    if (!token) {
      return next(new Error('Authentication error: Token missing'));
    }

    try {
      // Assuming AuthPayload includes { userId, role }
      const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; role: string };
      
      // Attach the userId to the socket data for later use
      socket.data.userId = decoded.userId;
      socket.data.role = decoded.role;
      next();
    } catch (err) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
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

/**
 * Pushes a real-time notification to a specific user if they are currently connected.
 */
export const pushNotificationToUser = (userId: string, notification: any) => {
  if (!io) return;
  io.to(`user:${userId}`).emit('new_notification', notification);
};

/**
 * Pushes a real-time notification to multiple users.
 */
export const pushNotificationToUsers = (userIds: string[], notification: any) => {
  if (!io) return;
  userIds.forEach((userId) => {
    io.to(`user:${userId}`).emit('new_notification', notification);
  });
};
