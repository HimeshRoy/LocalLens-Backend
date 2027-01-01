import { type Request, type Response } from "express";
import ApiResponse from "../../utils/ApiResponse.js";
import {
     type ChatServiceResult,
     deleteChatMessage,
     getConversationMessages,
     getOrCreateConversation,
     getTotalUnreadCount,
     listUserConversations,
     markConversationAsRead,
     sendChatMessage,
} from "./chat.service.js";

const getAuthUserId = (req: Request): string | null => {
     const user = req.user as { userId?: string; id?: string } | undefined;
     return user?.userId ?? user?.id ?? null;
};

const sendResult = (res: Response, result: ChatServiceResult) => {
     res
          .status(result.statusCode)
          .json(new ApiResponse(result.success, result.message, result.data));
};

export const startConversation = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const userId = getAuthUserId(req);
          if (!userId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const result = await getOrCreateConversation(
               userId,
               String(req.body.targetUserId),
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Start Conversation Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const getConversations = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const userId = getAuthUserId(req);
          if (!userId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const before =
               typeof req.query.before === "string" ? req.query.before : undefined;
          const limit = Number(req.query.limit) || 20;

          const result = await listUserConversations(userId, before, limit);
          sendResult(res, result);
     } catch (error) {
          console.error("List Conversations Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const getMessages = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const userId = getAuthUserId(req);
          if (!userId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const cursor =
               typeof req.query.cursor === "string" ? req.query.cursor : undefined;
          const limit = Number(req.query.limit) || 30;

          const result = await getConversationMessages(
               userId,
               String(req.params.conversationId),
               cursor,
               limit,
          );
          sendResult(res, result);
     } catch (error) {
          console.error("List Messages Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const sendMessage = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const userId = getAuthUserId(req);
          if (!userId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const result = await sendChatMessage(
               userId,
               String(req.params.conversationId),
               req.body,
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Send Message Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const markRead = async (req: Request, res: Response): Promise<void> => {
     try {
          const userId = getAuthUserId(req);
          if (!userId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const result = await markConversationAsRead(
               userId,
               String(req.params.conversationId),
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Mark Read Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const removeMessage = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const userId = getAuthUserId(req);
          if (!userId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const scope = req.query.scope === "everyone" ? "everyone" : "me";
          const result = await deleteChatMessage(
               userId,
               String(req.params.conversationId),
               String(req.params.messageId),
               scope,
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Delete Message Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const unreadCount = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const userId = getAuthUserId(req);
          if (!userId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const result = await getTotalUnreadCount(userId);
          sendResult(res, result);
     } catch (error) {
          console.error("Unread Count Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};
