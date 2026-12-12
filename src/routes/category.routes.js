import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";

import {
  createCategory,
  getAllCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
} from "../controllers/categoryController.js";

const router = Router();

router.use(verifyJwt);

router.get("/", getAllCategories);
router.get("/:id", getCategoryById);

// Admin only
router.post("/", verifyAdmin, createCategory);
router.patch("/:id", verifyAdmin, updateCategory);
router.delete("/:id", verifyAdmin, deleteCategory); // optional ?reassignTo=<categoryId>

export default router;
