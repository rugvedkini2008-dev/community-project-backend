import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";

import {
  createNotification,
  getMyNotifications,
  getNotificationById,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  deleteAllNotifications,
} from "../controllers/notificationController.js";

const router = Router();

router.use(verifyJwt);

router.get("/", getMyNotifications);
router.delete("/", deleteAllNotifications);
// "/read-all" must stay above "/:id" routes
router.patch("/read-all", markAllNotificationsAsRead);
router.get("/:id", getNotificationById);
router.patch("/:id/read", markNotificationAsRead);
router.delete("/:id", deleteNotification);

// Admin only
router.post("/", verifyAdmin, createNotification);

export default router;
