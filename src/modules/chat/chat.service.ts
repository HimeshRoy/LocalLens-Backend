import { Types } from "mongoose";
import { isChatDbReady } from "../../config/chat-db.js";
import { prisma } from "../../config/prisma.js";
import { emitToUser } from "../../config/socket.js";
import { getRelationshipBetween } from "../follow/follow.service.js";
import { isBlockedBetween } from "../safety/safety.service.js";

import {
     ChatConversation,
     ChatMessage,
     type ChatMessageType,
     type ISharedPlaceSnapshot,
} from "./chat.models.js";
import { getOnlineStatusMap } from "./chat.presence.js";
import { sendPushToUser } from "../../services/push.service.js";


export interface ChatServiceResult<T = unknown> {
     statusCode: number;
     success: boolean;
     message: string;
     data?: T;
}

const makePairKey = (userA: string, userB: string) =>
     userA < userB ? `${userA}_${userB}` : `${userB}_${userA}`;

// Handles both Mongoose Map and plain object returned from .lean()
const readUnreadCount = (
     unreadCounts: unknown,
     userId: string,
): number => {
     if (!unreadCounts) return 0;
     if (unreadCounts instanceof Map) {
          return Number(unreadCounts.get(userId) ?? 0);
     }
     if (typeof unreadCounts === "object") {
          return Number((unreadCounts as Record<string, unknown>)[userId] ?? 0);
     }
     return 0;
};

const formatMessage = (msg: any) => ({
     id: String(msg._id),
     conversationId: String(msg.conversationId),
     senderId: msg.senderId,
     type: msg.type,
     text: msg.isDeletedForEveryone ? "" : msg.text,
     sharedPlace: msg.isDeletedForEveryone ? null : msg.sharedPlace ?? null,
     readAt: msg.readAt ?? null,
     isDeletedForEveryone: Boolean(msg.isDeletedForEveryone),
     createdAt: msg.createdAt,
});

const ensureDbReady = (): ChatServiceResult | null => {
     if (!isChatDbReady()) {
          return {
               statusCode: 503,
               success: false,
               message: "Messaging service is temporarily unavailable.",
          };
     }
     return null;
};

const fetchPeerProfilesMap = async (userIds: string[]) => {
     const uniqueIds = Array.from(new Set(userIds));
     if (uniqueIds.length === 0) return new Map<string, any>();

     const users = await prisma.user.findMany({
          where: { id: { in: uniqueIds }, isActive: true },
          select: {
               id: true,
               fullName: true,
               username: true,
               avatar: true,
               isVerified: true,
          },
     });

     return new Map(users.map((u) => [u.id, u]));
};

export const getOrCreateConversation = async (
     currentUserId: string,
     targetUserId: string,
): Promise<ChatServiceResult> => {
     const dbError = ensureDbReady();
     if (dbError) return dbError;

     if (currentUserId === targetUserId) {
          return {
               statusCode: 400,
               success: false,
               message: "You cannot start a conversation with yourself.",
          };
     }

     if (await isBlockedBetween(currentUserId, targetUserId)) {
          return {
               statusCode: 403,
               success: false,
               message: "Messaging is unavailable with this user.",
          };
     }

     const [targetUser, relationship] = await Promise.all([
          prisma.user.findUnique({
               where: { id: targetUserId },
               select: {
                    id: true,
                    fullName: true,
                    username: true,
                    avatar: true,
                    isVerified: true,
                    isActive: true,
               },
          }),
          getRelationshipBetween(currentUserId, targetUserId),
     ]);

     if (!targetUser || !targetUser.isActive) {
          return { statusCode: 404, success: false, message: "User not found." };
     }

     const pairKey = makePairKey(currentUserId, targetUserId);
     let conversation = await ChatConversation.findOne({ pairKey }).lean();

     // Only mutual Friends can open a brand-new DM thread
     if (!conversation && !relationship.canMessage) {
          return {
               statusCode: 403,
               success: false,
               message:
                    "You must be Friends (follow each other) to start messaging.",
          };
     }

     if (!conversation) {
          try {
               const created = await ChatConversation.create({
                    pairKey,
                    participants: [currentUserId, targetUserId],
                    lastMessage: null,
                    lastMessageAt: new Date(),
                    unreadCounts: { [currentUserId]: 0, [targetUserId]: 0 },
               });
               conversation = created.toObject();
          } catch (error: any) {
               // Handle simultaneous creation race cleanly
               if (error?.code === 11000) {
                    conversation = await ChatConversation.findOne({ pairKey }).lean();
               } else {
                    throw error;
               }
          }
     }

     if (!conversation) {
          return {
               statusCode: 500,
               success: false,
               message: "Unable to create conversation.",
          };
     }

     const onlineMap = await getOnlineStatusMap([targetUserId]);

     return {
          statusCode: 200,
          success: true,
          message: "Conversation ready.",
          data: {
               id: String(conversation._id),
               peer: {
                    id: targetUser.id,
                    fullName: targetUser.fullName,
                    username: targetUser.username,
                    avatar: targetUser.avatar,
                    isVerified: targetUser.isVerified,
                    isOnline: onlineMap.get(targetUserId) ?? false,
               },
               canMessage: relationship.canMessage,
               lastMessage: conversation.lastMessage ?? null,
               lastMessageAt: conversation.lastMessageAt,
               unreadCount: readUnreadCount(conversation.unreadCounts, currentUserId),
          },
     };
};

export const listUserConversations = async (
     currentUserId: string,
     before?: string,
     limit = 20,
): Promise<ChatServiceResult> => {
     const dbError = ensureDbReady();
     if (dbError) return dbError;

     const query: Record<string, any> = {
          participants: currentUserId,
          // Hide completely empty threads that have no messages yet
          lastMessage: { $ne: null },
     };

     if (before) {
          const parsedDate = new Date(before);
          if (!Number.isNaN(parsedDate.getTime())) {
               query.lastMessageAt = { $lt: parsedDate };
          }
     }

     const rows = await ChatConversation.find(query)
          .sort({ lastMessageAt: -1 })
          .limit(limit + 1)
          .lean();

     const hasMore = rows.length > limit;
     const pageRows = hasMore ? rows.slice(0, limit) : rows;

     const peerIds = pageRows
          .map((c) => c.participants.find((id) => id !== currentUserId))
          .filter((id): id is string => Boolean(id));

     const [peerMap, onlineMap] = await Promise.all([
          fetchPeerProfilesMap(peerIds),
          getOnlineStatusMap(peerIds),
     ]);

     const items = pageRows
          .map((conv) => {
               const peerId = conv.participants.find((id) => id !== currentUserId);
               if (!peerId) return null;
               const peer = peerMap.get(peerId);
               if (!peer) return null;

               return {
                    id: String(conv._id),
                    peer: {
                         ...peer,
                         isOnline: onlineMap.get(peerId) ?? false,
                    },
                    lastMessage: conv.lastMessage ?? null,
                    lastMessageAt: conv.lastMessageAt,
                    unreadCount: readUnreadCount(conv.unreadCounts, currentUserId),
               };
          })
          .filter(Boolean);

     const nextBefore =
          hasMore && pageRows.length > 0
               ? pageRows[pageRows.length - 1].lastMessageAt.toISOString()
               : null;

     return {
          statusCode: 200,
          success: true,
          message: "Conversations fetched.",
          data: { items, nextBefore, hasMore },
     };
};

export const getConversationMessages = async (
     currentUserId: string,
     conversationId: string,
     cursor?: string,
     limit = 30,
): Promise<ChatServiceResult> => {
     const dbError = ensureDbReady();
     if (dbError) return dbError;

     const conversation = await ChatConversation.findOne({
          _id: new Types.ObjectId(conversationId),
          participants: currentUserId,
     }).lean();

     if (!conversation) {
          return {
               statusCode: 404,
               success: false,
               message: "Conversation not found.",
          };
     }

     const peerId = conversation.participants.find((id) => id !== currentUserId);
     const query: Record<string, any> = {
          conversationId: conversation._id,
          deletedFor: { $ne: currentUserId },
     };

     if (cursor) {
          query._id = { $lt: new Types.ObjectId(cursor) };
     }

     const [rows, peerMap, onlineMap, relationship] = await Promise.all([
          ChatMessage.find(query)
               .sort({ _id: -1 })
               .limit(limit + 1)
               .lean(),
          peerId ? fetchPeerProfilesMap([peerId]) : Promise.resolve(new Map()),
          peerId ? getOnlineStatusMap([peerId]) : Promise.resolve(new Map()),
          peerId
               ? getRelationshipBetween(currentUserId, peerId)
               : Promise.resolve(null),
     ]);

     const hasMore = rows.length > limit;
     const pageRows = hasMore ? rows.slice(0, limit) : rows;
     const nextCursor =
          hasMore && pageRows.length > 0
               ? String(pageRows[pageRows.length - 1]._id)
               : null;

     const peer = peerId ? peerMap.get(peerId) ?? null : null;

     return {
          statusCode: 200,
          success: true,
          message: "Messages fetched.",
          data: {
               conversation: {
                    id: String(conversation._id),
                    canMessage: Boolean(relationship?.canMessage),
                    peer: peer
                         ? { ...peer, isOnline: onlineMap.get(peer.id) ?? false }
                         : null,
               },
               items: pageRows.map(formatMessage),
               nextCursor,
               hasMore,
          },
     };
};

export const sendChatMessage = async (
     currentUserId: string,
     conversationId: string,
     payload: {
          type: ChatMessageType;
          text?: string;
          placeId?: string;
     },
): Promise<ChatServiceResult> => {
     const dbError = ensureDbReady();
     if (dbError) return dbError;

     const conversation = await ChatConversation.findOne({
          _id: new Types.ObjectId(conversationId),
          participants: currentUserId,
     });

     if (!conversation) {
          return {
               statusCode: 404,
               success: false,
               message: "Conversation not found.",
          };
     }

     const recipientId = conversation.participants.find(
          (id) => id !== currentUserId,
     );
     if (!recipientId) {
          return {
               statusCode: 400,
               success: false,
               message: "Invalid conversation recipient.",
          };
     }

     if (await isBlockedBetween(currentUserId, recipientId)) {
          return {
               statusCode: 403,
               success: false,
               message: "Messaging is unavailable with this user.",
          };
     }

     // Enforce mutual Friends status on send
     const relationship = await getRelationshipBetween(currentUserId, recipientId);
     if (!relationship.canMessage) {
          return {
               statusCode: 403,
               success: false,
               message:
                    "You can only message Friends. Follow each other back to continue chatting.",
          };
     }

     let sharedPlace: ISharedPlaceSnapshot | null = null;
     let cleanText = (payload.text ?? "").trim();

     if (payload.type === "PLACE") {
          if (!payload.placeId) {
               return {
                    statusCode: 400,
                    success: false,
                    message: "Place ID is required.",
               };
          }

          const place = await prisma.place.findFirst({
               where: { id: payload.placeId, isActive: true },
               select: {
                    id: true,
                    slug: true,
                    name: true,
                    coverImage: true,
                    city: true,
                    averageRating: true,
                    category: { select: { name: true } },
               },
          });

          if (!place) {
               return { statusCode: 404, success: false, message: "Place not found." };
          }

          sharedPlace = {
               placeId: place.id,
               slug: place.slug,
               name: place.name,
               coverImage: place.coverImage ?? null,
               city: place.city ?? "",
               categoryName: place.category?.name ?? null,
               averageRating: Number(place.averageRating ?? 0),
          };
     }

     const createdMessage = await ChatMessage.create({
          conversationId: conversation._id,
          senderId: currentUserId,
          type: payload.type,
          text: cleanText,
          sharedPlace,
          readAt: null,
     });

     const previewText =
          payload.type === "PLACE"
               ? cleanText || `Shared a place: ${sharedPlace?.name ?? ""}`
               : cleanText.slice(0, 120);

     const lastMessageSnapshot = {
          messageId: String(createdMessage._id),
          senderId: currentUserId,
          type: payload.type,
          text: previewText,
          placeName: sharedPlace?.name ?? null,
          createdAt: createdMessage.createdAt,
     };

     await ChatConversation.updateOne(
          { _id: conversation._id },
          {
               $set: {
                    lastMessage: lastMessageSnapshot,
                    lastMessageAt: createdMessage.createdAt,
               },
               $inc: {
                    [`unreadCounts.${recipientId}`]: 1,
               },
          },
     );

     const formatted = formatMessage(createdMessage.toObject());

     // Real-time push to recipient and sender's other connected devices
     const eventPayload = {
          conversationId: String(conversation._id),
          message: formatted,
          lastMessage: lastMessageSnapshot,
     };
     emitToUser(recipientId, "chat:new_message", eventPayload);
     emitToUser(currentUserId, "chat:new_message", eventPayload);

     // Fire-and-forget push only when the recipient is offline in Redis
     void (async () => {
          const onlineMap = await getOnlineStatusMap([recipientId]);
          if (onlineMap.get(recipientId)) return;

          const sender = await prisma.user.findUnique({
               where: { id: currentUserId },
               select: { fullName: true, username: true, avatar: true },
          });

          const senderName = sender?.fullName || `@${sender?.username ?? "Someone"}`;
          const body =
               payload.type === "PLACE"
                    ? cleanText || `Shared a place: ${sharedPlace?.name ?? "LocalLens Spot"}`
                    : cleanText.slice(0, 140);

          await sendPushToUser(recipientId, {
               title: senderName,
               body,
               channelId: "messages",
               data: {
                    type: "CHAT_MESSAGE",
                    conversationId: String(conversation._id),
                    peerName: sender?.fullName ?? "",
                    peerUsername: sender?.username ?? "",
                    peerAvatar: sender?.avatar ?? "",
               },
          });
     })();

     return {
          statusCode: 201,
          success: true,
          message: "Message sent.",
          data: { message: formatted },
     };
};

export const markConversationAsRead = async (
     currentUserId: string,
     conversationId: string,
): Promise<ChatServiceResult> => {
     const dbError = ensureDbReady();
     if (dbError) return dbError;

     const conversation = await ChatConversation.findOne({
          _id: new Types.ObjectId(conversationId),
          participants: currentUserId,
     }).lean();

     if (!conversation) {
          return {
               statusCode: 404,
               success: false,
               message: "Conversation not found.",
          };
     }

     const readAt = new Date();
     const peerId = conversation.participants.find((id) => id !== currentUserId);

     const [msgUpdate] = await Promise.all([
          ChatMessage.updateMany(
               {
                    conversationId: conversation._id,
                    senderId: { $ne: currentUserId },
                    readAt: null,
               },
               { $set: { readAt } },
          ),
          ChatConversation.updateOne(
               { _id: conversation._id },
               { $set: { [`unreadCounts.${currentUserId}`]: 0 } },
          ),
     ]);

     if (peerId && msgUpdate.modifiedCount > 0) {
          emitToUser(peerId, "chat:read", {
               conversationId: String(conversation._id),
               readBy: currentUserId,
               readAt: readAt.toISOString(),
          });
     }

     return {
          statusCode: 200,
          success: true,
          message: "Conversation marked as read.",
          data: { modifiedCount: msgUpdate.modifiedCount, readAt },
     };
};

export const deleteChatMessage = async (
     currentUserId: string,
     conversationId: string,
     messageId: string,
     scope: "me" | "everyone",
): Promise<ChatServiceResult> => {
     const dbError = ensureDbReady();
     if (dbError) return dbError;

     const conversation = await ChatConversation.findOne({
          _id: new Types.ObjectId(conversationId),
          participants: currentUserId,
     }).lean();

     if (!conversation) {
          return {
               statusCode: 404,
               success: false,
               message: "Conversation not found.",
          };
     }

     const message = await ChatMessage.findOne({
          _id: new Types.ObjectId(messageId),
          conversationId: conversation._id,
     });

     if (!message) {
          return { statusCode: 404, success: false, message: "Message not found." };
     }

     if (scope === "everyone") {
          if (message.senderId !== currentUserId) {
               return {
                    statusCode: 403,
                    success: false,
                    message: "You can only unsend your own messages.",
               };
          }

          message.isDeletedForEveryone = true;
          message.text = "";
          message.sharedPlace = null;
          await message.save();

          if (conversation.lastMessage?.messageId === String(message._id)) {
               await ChatConversation.updateOne(
                    { _id: conversation._id },
                    { $set: { "lastMessage.text": "Message unsent" } },
               );
          }

          const peerId = conversation.participants.find((id) => id !== currentUserId);
          const payload = {
               conversationId: String(conversation._id),
               messageId: String(message._id),
          };
          if (peerId) emitToUser(peerId, "chat:message_deleted", payload);
          emitToUser(currentUserId, "chat:message_deleted", payload);
     } else {
          await ChatMessage.updateOne(
               { _id: message._id },
               { $addToSet: { deletedFor: currentUserId } },
          );
     }

     return {
          statusCode: 200,
          success: true,
          message: scope === "everyone" ? "Message unsent." : "Message deleted.",
     };
};

export const getTotalUnreadCount = async (
     currentUserId: string,
): Promise<ChatServiceResult> => {
     if (!isChatDbReady()) {
          return {
               statusCode: 200,
               success: true,
               message: "Unread count fetched.",
               data: { totalUnread: 0 },
          };
     }

     const unreadField = `unreadCounts.${currentUserId}`;
     const conversations = await ChatConversation.find(
          {
               participants: currentUserId,
               [unreadField]: { $gt: 0 },
          },
          { unreadCounts: 1 },
     ).lean();

     let totalUnread = 0;
     for (const conv of conversations) {
          totalUnread += readUnreadCount(conv.unreadCounts, currentUserId);
     }

     return {
          statusCode: 200,
          success: true,
          message: "Unread count fetched.",
          data: { totalUnread },
     };
};
