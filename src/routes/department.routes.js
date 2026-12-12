import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";

import {
  createDepartment,
  getAllDepartments,
  getDepartmentById,
  updateDepartment,
  deleteDepartment,
} from "../controllers/departmentController.js";

const router = Router();

router.use(verifyJwt);

router.get("/", getAllDepartments);
router.get("/:id", getDepartmentById);

// Admin only
router.post("/", verifyAdmin, createDepartment);
router.patch("/:id", verifyAdmin, updateDepartment);
router.delete("/:id", verifyAdmin, deleteDepartment);

export default router;
