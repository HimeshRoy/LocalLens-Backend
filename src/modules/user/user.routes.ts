import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { upload } from "../../middlewares/upload.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
  getCollections,
  getFavorites,
  getMe,
  getPlaces,
  getProfile,
  getReviews,
  search,
  updateMe,
  uploadMyAvatar,
} from "./user.controller.js";
import { searchUsersSchema, updateProfileSchema } from "./user.validation.js";

const router = Router();

router.get("/me", authenticate, getMe);
router.patch("/me", authenticate, validate(updateProfileSchema), updateMe);
router.post(
  "/me/avatar",
  authenticate,
  upload.single("avatar"),
  uploadMyAvatar,
);

router.get("/me/places", authenticate, getPlaces);
router.get("/me/reviews", authenticate, getReviews);
router.get("/me/collections", authenticate, getCollections);
router.get("/me/favorites", authenticate, getFavorites);

router.get("/search", authenticate, validate(searchUsersSchema), search);
router.get("/:username", getProfile);

export default router;
