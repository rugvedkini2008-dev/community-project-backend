import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";

import {
  createSubject,
  getAllSubjects,
  getSubjectById,
  getSubjectsByDepartment,
  getSubjectsBySemester,
  updateSubject,
  deleteSubject,
} from "../controllers/subjectController.js";

const router = Router();

router.use(verifyJwt);

router.get("/", getAllSubjects);
// These two must stay above "/:id"
router.get("/department/:departmentId", getSubjectsByDepartment);
router.get("/semester/:semesterId", getSubjectsBySemester);
router.get("/:id", getSubjectById);

// Admin only
router.post("/", verifyAdmin, createSubject);
router.patch("/:id", verifyAdmin, updateSubject);
router.delete("/:id", verifyAdmin, deleteSubject);

export default router;
