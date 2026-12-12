import { Router } from "express";
import userRouter from "./user.routes.js";
import departmentRouter from "./department.routes.js";
import semesterRouter from "./semester.routes.js";
import subjectRouter from "./subject.routes.js";
import categoryRouter from "./category.routes.js";
import noteRouter from "./note.routes.js";
import downloadRouter from "./download.routes.js";
import bookmarkRouter from "./bookmark.routes.js";
import commentRouter from "./comment.routes.js";
import notificationRouter from "./notification.routes.js";

const router = Router();

router.use("/users", userRouter);
router.use("/departments", departmentRouter);
router.use("/semesters", semesterRouter);
router.use("/subjects", subjectRouter);
router.use("/categories", categoryRouter);
router.use("/notes", noteRouter);
router.use("/downloads", downloadRouter);
router.use("/bookmarks", bookmarkRouter);
router.use("/comments", commentRouter);
router.use("/notifications", notificationRouter);

export default router;
