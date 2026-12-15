import mongoose from "mongoose";
import { SUBJECT_NAMES } from "../constant.js";

const subjectSchema = new mongoose.Schema(
  {
    subjectName: {
      type: String,
      required: [true, "Subject name is required"],
      enum: {
        values: SUBJECT_NAMES,
        message: "Invalid subject name",
      },
      trim: true,
      maxlength: [150, "Subject name cannot exceed 150 characters"],
    },
    subjectCode: {
      type: String,
      required: [true, "Subject code is required"],
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: [30, "Subject code cannot exceed 30 characters"],
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: [true, "Department is required"],
      index: true,
    },
    semesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Semester",
      required: [true, "Semester is required"],
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, "Description cannot exceed 500 characters"],
      default: "",
    },
  },
  { timestamps: true }
);

subjectSchema.index({ departmentId: 1, semesterId: 1 });

const Subject = mongoose.model("Subject", subjectSchema);

export default Subject;
