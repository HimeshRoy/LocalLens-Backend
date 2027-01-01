import { redis } from "../../config/redis.js";

const PRESENCE_TTL_SECONDS = 180; // 3 minutes, refreshed by heartbeat
const socketsKey = (userId: string) => `chat:sockets:${userId}`;

export const markSocketOnline = async (
     userId: string,
     socketId: string,
): Promise<boolean> => {
     const key = socketsKey(userId);
     const results = await redis
          .multi()
          .scard(key)
          .sadd(key, socketId)
          .expire(key, PRESENCE_TTL_SECONDS)
          .exec();

     const previousCount = Number(results?.[0]?.[1] ?? 0);
     return previousCount === 0; // true if user just transitioned offline -> online
};

export const refreshSocketPresence = async (
     userId: string,
     socketId: string,
): Promise<void> => {
     const key = socketsKey(userId);
     await redis
          .multi()
          .sadd(key, socketId)
          .expire(key, PRESENCE_TTL_SECONDS)
          .exec();
};

export const markSocketOffline = async (
     userId: string,
     socketId: string,
): Promise<boolean> => {
     const key = socketsKey(userId);
     const results = await redis.multi().srem(key, socketId).scard(key).exec();
     const remaining = Number(results?.[1]?.[1] ?? 0);

     if (remaining <= 0) {
          await redis.del(key);
          return true; // true if user is now offline across all devices
     }

     return false;
};

export const getOnlineStatusMap = async (
     userIds: string[],
): Promise<Map<string, boolean>> => {
     const uniqueIds = Array.from(new Set(userIds));
     const map = new Map<string, boolean>();
     if (uniqueIds.length === 0) return map;

     try {
          const pipeline = redis.pipeline();
          for (const id of uniqueIds) {
               pipeline.scard(socketsKey(id));
          }
          const results = await pipeline.exec();

          uniqueIds.forEach((id, idx) => {
               const count = Number(results?.[idx]?.[1] ?? 0);
               map.set(id, count > 0);
          });
     } catch (error: any) {
          console.error("Presence batch lookup error:", error?.message ?? error);
     }

     return map;
};
