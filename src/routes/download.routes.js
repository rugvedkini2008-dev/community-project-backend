import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";

import {
  downloadNote,
  streamNoteFile,
  getMyDownloads,
  getNoteDownloadHistory,
  getTotalDownloads,
} from "../controllers/downloadController.js";

const router = Router();

router.use(verifyJwt);

router.get("/me", getMyDownloads);
router.post("/note/:noteId", downloadNote);
router.get("/note/:noteId/file", streamNoteFile);

// Admin only
router.get("/stats", verifyAdmin, getTotalDownloads);
router.get("/note/:noteId/history", verifyAdmin, getNoteDownloadHistory);

export default router;
