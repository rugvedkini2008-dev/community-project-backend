import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";

import {
  addComment,
  getNoteComments,
  updateComment,
  deleteComment,
  adminDeleteComment,
} from "../controllers/commentController.js";

const router = Router();

router.use(verifyJwt);

router.get("/note/:noteId", getNoteComments);
router.post("/note/:noteId", addComment);
router.patch("/:commentId", updateComment);
router.delete("/:commentId", deleteComment);

// Admin moderation
router.delete("/admin/:commentId", verifyAdmin, adminDeleteComment);

export default router;
