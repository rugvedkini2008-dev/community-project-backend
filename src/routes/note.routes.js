import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";
import { uploadNoteFile } from "../middlewares/multer.middleware.js";
import {
  uploadNote,
  getAllNotes,
  getMyNotes,
  getNoteById,
  updateNote,
  deleteNote,
  updateNoteStatus,
} from "../controllers/noteController.js";

const router = Router();

router.use(verifyJwt);

router.get("/", getAllNotes);
// Must stay above "/:id"
router.get("/my", getMyNotes);
router.post("/", uploadNoteFile, uploadNote);
router.get("/:id", getNoteById);
router.patch("/:id", uploadNoteFile, updateNote);
router.delete("/:id", deleteNote);

// Admin only
router.patch("/:id/status", verifyAdmin, updateNoteStatus);

export default router;
