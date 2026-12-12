import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import {
  addBookmark,
  removeBookmark,
  getMyBookmarks,
  checkBookmarkStatus,
} from "../controllers/bookmarkController.js";

const router = Router();

router.use(verifyJwt);

router.get("/", getMyBookmarks);
router.get("/status/:noteId", checkBookmarkStatus);
router.post("/note/:noteId", addBookmark);
router.delete("/:bookmarkId", removeBookmark);

export default router;
