import mongoose from "mongoose";
import { SEMESTER_NAMES } from "../constant.js";

const semesterSchema = new mongoose.Schema(
  {
    semesterNumber: {
      type: Number,
      required: [true, "Semester number is required"],
      min: [1, "Semester number must be at least 1"],
      max: [12, "Semester number cannot exceed 12"],
    },
    semesterName: {
      type: String,
      required: [true, "Semester name is required"],
      enum: {
        values: SEMESTER_NAMES,
        message: "Invalid semester name",
      },
      trim: true,
      maxlength: [100, "Semester name cannot exceed 100 characters"],
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: [true, "Department is required"],
      index: true,
    },
    academicYear: {
      type: String,
      trim: true,
      match: [/^\d{4}(-\d{2,4})?$/, "Academic year must look like 2025 or 2025-26"],
    },
  },
  { timestamps: true }
);

semesterSchema.index(
  { departmentId: 1, semesterNumber: 1, academicYear: 1 },
  { unique: true }
);

const Semester = mongoose.model("Semester", semesterSchema);

export default Semester;
