import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
     acceptRequest,
     follow,
     listFollowers,
     listFollowing,
     listFriends,
     listIncomingRequests,
     rejectRequest,
     removeUserFollower,
     status,
     unfollow,
} from "./follow.controller.js";
import {
     followerParamSchema,
     requestsListSchema,
     targetUserParamSchema,
     userListSchema,
} from "./follow.validation.js";

const router = Router();

router.use(authenticate);

// Incoming follow requests (must be registered before /:userId routes)
router.get("/requests", validate(requestsListSchema), listIncomingRequests);
router.post(
     "/requests/:followerId/accept",
     validate(followerParamSchema),
     acceptRequest,
);
router.post(
     "/requests/:followerId/reject",
     validate(followerParamSchema),
     rejectRequest,
);

// Remove someone from your followers
router.delete(
     "/followers/:followerId",
     validate(followerParamSchema),
     removeUserFollower,
);

// Relationship status check
router.get("/status/:targetUserId", validate(targetUserParamSchema), status);

// Lists (cursor-paginated)
router.get("/:userId/followers", validate(userListSchema), listFollowers);
router.get("/:userId/following", validate(userListSchema), listFollowing);
router.get("/:userId/friends", validate(userListSchema), listFriends);

// Follow / Unfollow / Cancel Request
router.post("/:targetUserId", validate(targetUserParamSchema), follow);
router.delete("/:targetUserId", validate(targetUserParamSchema), unfollow);

export default router;
