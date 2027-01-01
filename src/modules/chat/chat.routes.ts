import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
     getConversations,
     getMessages,
     markRead,
     removeMessage,
     sendMessage,
     startConversation,
     unreadCount,
} from "./chat.controller.js";
import {
     conversationParamSchema,
     deleteMessageSchema,
     listConversationsSchema,
     listMessagesSchema,
     sendMessageSchema,
     startConversationSchema,
} from "./chat.validation.js";

const router = Router();

router.use(authenticate);

router.get("/unread-count", unreadCount);

router.get(
     "/conversations",
     validate(listConversationsSchema),
     getConversations,
);
router.post(
     "/conversations",
     validate(startConversationSchema),
     startConversation,
);

router.get(
     "/conversations/:conversationId/messages",
     validate(listMessagesSchema),
     getMessages,
);
router.post(
     "/conversations/:conversationId/messages",
     validate(sendMessageSchema),
     sendMessage,
);
router.post(
     "/conversations/:conversationId/read",
     validate(conversationParamSchema),
     markRead,
);
router.delete(
     "/conversations/:conversationId/messages/:messageId",
     validate(deleteMessageSchema),
     removeMessage,
);

export default router;
