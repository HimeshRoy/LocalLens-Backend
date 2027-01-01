import mongoose, { type Document, type Model, Schema, Types } from "mongoose";

export type ChatMessageType = "TEXT" | "PLACE";

export interface ISharedPlaceSnapshot {
     placeId: string;
     slug: string;
     name: string;
     coverImage: string | null;
     city: string;
     categoryName: string | null;
     averageRating: number;
}

export interface ILastMessageSnapshot {
     messageId: string;
     senderId: string;
     type: ChatMessageType;
     text: string;
     placeName?: string | null;
     createdAt: Date;
}

export interface IChatConversation extends Document {
     _id: Types.ObjectId;
     pairKey: string;
     participants: string[];
     lastMessage: ILastMessageSnapshot | null;
     lastMessageAt: Date;
     unreadCounts: Map<string, number>;
     createdAt: Date;
     updatedAt: Date;
}

export interface IChatMessage extends Document {
     _id: Types.ObjectId;
     conversationId: Types.ObjectId;
     senderId: string;
     type: ChatMessageType;
     text: string;
     sharedPlace: ISharedPlaceSnapshot | null;
     readAt: Date | null;
     deletedFor: string[];
     isDeletedForEveryone: boolean;
     createdAt: Date;
     updatedAt: Date;
}

const sharedPlaceSchema = new Schema<ISharedPlaceSnapshot>(
     {
          placeId: { type: String, required: true },
          slug: { type: String, required: true },
          name: { type: String, required: true },
          coverImage: { type: String, default: null },
          city: { type: String, default: "" },
          categoryName: { type: String, default: null },
          averageRating: { type: Number, default: 0 },
     },
     { _id: false },
);

const lastMessageSchema = new Schema<ILastMessageSnapshot>(
     {
          messageId: { type: String, required: true },
          senderId: { type: String, required: true },
          type: { type: String, enum: ["TEXT", "PLACE"], default: "TEXT" },
          text: { type: String, default: "" },
          placeName: { type: String, default: null },
          createdAt: { type: Date, required: true },
     },
     { _id: false },
);

const conversationSchema = new Schema<IChatConversation>(
     {
          pairKey: { type: String, required: true, unique: true, index: true },
          participants: {
               type: [String],
               required: true,
               validate: {
                    validator: (val: string[]) => val.length === 2,
                    message: "Direct conversations must have exactly 2 participants",
               },
          },
          lastMessage: { type: lastMessageSchema, default: null },
          lastMessageAt: { type: Date, default: () => new Date() },
          unreadCounts: {
               type: Map,
               of: Number,
               default: {},
          },
     },
     { timestamps: true },
);

// Fast inbox query sorted by latest activity
conversationSchema.index({ participants: 1, lastMessageAt: -1 });

const messageSchema = new Schema<IChatMessage>(
     {
          conversationId: {
               type: Schema.Types.ObjectId,
               ref: "ChatConversation",
               required: true,
          },
          senderId: { type: String, required: true, index: true },
          type: { type: String, enum: ["TEXT", "PLACE"], default: "TEXT" },
          text: { type: String, default: "", maxlength: 2000 },
          sharedPlace: { type: sharedPlaceSchema, default: null },
          readAt: { type: Date, default: null },
          deletedFor: { type: [String], default: [] },
          isDeletedForEveryone: { type: Boolean, default: false },
     },
     { timestamps: true },
);

// Fast cursor-paginated chat history + unread queries
messageSchema.index({ conversationId: 1, _id: -1 });
messageSchema.index({ conversationId: 1, senderId: 1, readAt: 1 });

export const ChatConversation: Model<IChatConversation> =
     (mongoose.models.ChatConversation as Model<IChatConversation>) ||
     mongoose.model<IChatConversation>("ChatConversation", conversationSchema);

export const ChatMessage: Model<IChatMessage> =
     (mongoose.models.ChatMessage as Model<IChatMessage>) ||
     mongoose.model<IChatMessage>("ChatMessage", messageSchema);
