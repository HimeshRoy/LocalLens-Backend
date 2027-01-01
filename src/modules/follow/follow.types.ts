export type RelationshipLabel =
     | "SELF"
     | "NONE"
     | "REQUESTED"
     | "FOLLOWING"
     | "FOLLOWS_YOU"
     | "FRIENDS";

export interface RelationshipSummary {
     status: RelationshipLabel;
     isFollowing: boolean;
     isRequested: boolean;
     followsYou: boolean;
     hasIncomingRequest: boolean;
     isFriend: boolean;
     canMessage: boolean;
}

export interface FollowUserCard {
     id: string;
     fullName: string;
     username: string;
     avatar: string | null;
     bio: string | null;
     isVerified: boolean;
     isPrivate: boolean;
     followersCount: number;
     followingCount: number;
     followedAt: Date;
     relationship: RelationshipSummary;
}

export interface FollowServiceResult<T = unknown> {
     statusCode: number;
     success: boolean;
     message: string;
     data?: T;
}
