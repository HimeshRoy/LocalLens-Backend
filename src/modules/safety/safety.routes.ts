import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
     block,
     deleteMyAccount,
     getBlocked,
     report,
     unblock,
} from "./safety.controller.js";
import {
     createReportSchema,
     deleteAccountSchema,
     targetUserIdParamSchema,
} from "./safety.validation.js";

const router = Router();

router.use(authenticate);

router.get("/blocks", getBlocked);
router.post("/blocks/:targetUserId", validate(targetUserIdParamSchema), block);
router.delete(
     "/blocks/:targetUserId",
     validate(targetUserIdParamSchema),
     unblock,
);

router.post("/reports", validate(createReportSchema), report);
router.delete("/account", validate(deleteAccountSchema), deleteMyAccount);

export default router;
