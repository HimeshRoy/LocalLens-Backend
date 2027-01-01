import { type Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import {
     markSocketOffline,
     markSocketOnline,
     refreshSocketPresence,
} from "../modules/chat/chat.presence.js";
import { verifyToken } from "../utils/jwt.js";

let ioInstance: SocketIOServer | null = null;

const ALLOWED_ORIGINS = [
     "https://locallensai.in",
     "https://web.locallensai.in",
     "http://localhost:3000",
     "http://localhost:5173",
];

const extractToken = (socket: Socket): string | null => {
     const authToken = socket.handshake.auth?.token;
     if (typeof authToken === "string" && authToken.trim()) {
          return authToken.replace(/^Bearer\s+/i, "").trim();
     }

     const header = socket.handshake.headers.authorization;
     if (typeof header === "string" && header.startsWith("Bearer ")) {
          return header.slice(7).trim();
     }

     return null;
};

export const initSocket = (httpServer: HttpServer): SocketIOServer => {
     const io = new SocketIOServer(httpServer, {
          cors: {
               origin: (origin, callback) => {
                    // Native React Native clients send no Origin header
                    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
                         callback(null, true);
                    } else {
                         callback(new Error("CORS origin not allowed"));
                    }
               },
               credentials: true,
          },
          pingInterval: 25000,
          pingTimeout: 20000,
          transports: ["websocket", "polling"],
     });

     io.use((socket, next) => {
          const token = extractToken(socket);
          if (!token) {
               return next(new Error("Authentication token required"));
          }

          try {
               const decoded = verifyToken(token);
               if (!decoded?.userId) {
                    return next(new Error("Invalid token payload"));
               }
               socket.data.userId = decoded.userId;
               socket.data.username = decoded.username;
               next();
          } catch {
               next(new Error("Invalid or expired token"));
          }
     });

     io.on("connection", async (socket) => {
          const userId = String(socket.data.userId);
          const personalRoom = `user:${userId}`;
          await socket.join(personalRoom);

          try {
               await markSocketOnline(userId, socket.id);
          } catch (err: any) {
               console.error("Socket online mark error:", err?.message ?? err);
          }

          socket.on("chat:heartbeat", () => {
               refreshSocketPresence(userId, socket.id).catch(() => { });
          });

          socket.on(
               "chat:typing",
               (payload: {
                    conversationId?: string;
                    recipientId?: string;
                    isTyping?: boolean;
               }) => {
                    if (!payload?.conversationId || !payload?.recipientId) return;
                    io.to(`user:${payload.recipientId}`).emit("chat:typing", {
                         conversationId: payload.conversationId,
                         userId,
                         isTyping: Boolean(payload.isTyping),
                    });
               },
          );

          socket.on("disconnect", () => {
               markSocketOffline(userId, socket.id).catch(() => { });
          });
     });

     ioInstance = io;
     return io;
};

export const getIO = (): SocketIOServer | null => ioInstance;

export const emitToUser = (userId: string, event: string, payload: unknown) => {
     ioInstance?.to(`user:${userId}`).emit(event, payload);
};
