import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";

import {
  createSemester,
  getAllSemesters,
  getSemestersByDepartment,
  getSemesterById,
  updateSemester,
  deleteSemester,
} from "../controllers/semesterController.js";

const router = Router();

router.use(verifyJwt);

router.get("/", getAllSemesters);
// Must stay above "/:id" so "department" is not treated as an id
router.get("/department/:departmentId", getSemestersByDepartment);
router.get("/:id", getSemesterById);

// Admin only
router.post("/", verifyAdmin, createSemester);
router.patch("/:id", verifyAdmin, updateSemester);
router.delete("/:id", verifyAdmin, deleteSemester);

export default router;
