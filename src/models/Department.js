import mongoose from "mongoose";
import { DEPARTMENT_NAMES } from "../constant.js";

const departmentSchema = new mongoose.Schema(
  {
    departmentName: {
      type: String,
      required: [true, "Department name is required"],
      enum: {
        values: DEPARTMENT_NAMES,
        message: "Invalid department name",
      },
      trim: true,
      maxlength: [100, "Department name cannot exceed 100 characters"],
    },
    departmentCode: {
      type: String,
      required: [true, "Department code is required"],
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: [20, "Department code cannot exceed 20 characters"],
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

const Department = mongoose.model("Department", departmentSchema);

export default Department;
