import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
     registerPushToken,
     unregisterPushToken,
} from "./notification.controller.js";
import {
     registerPushTokenSchema,
     unregisterPushTokenSchema,
} from "./notification.validation.js";

const router = Router();

router.use(authenticate);

router.post(
     "/push-token",
     validate(registerPushTokenSchema),
     registerPushToken,
);
router.delete(
     "/push-token",
     validate(unregisterPushTokenSchema),
     unregisterPushToken,
);

export default router;
