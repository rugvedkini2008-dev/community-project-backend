import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-errors.js";
import { ApiResponse } from "../utils/api-response.js";
import {
  validateObjectId,
  requireString,
  optionalString,
  buildSearchFilter,
  getPagination,
  buildPagination,
  handleWriteError,
} from "../utils/controller-helpers.js";
import Department from "../models/Department.js";
import Semester from "../models/Semester.js";
import Subject from "../models/Subject.js";

const DUPLICATE_CODE_MESSAGE = "A department with this code already exists";

const createDepartment = asyncHandler(async (req, res) => {
  const { departmentName, departmentCode, description } = req.body ?? {};

  const name = requireString(departmentName, "Department name");
  const code = requireString(departmentCode, "Department code").toUpperCase();
  const desc = optionalString(description, "Description");

  if (await Department.exists({ departmentCode: code })) {
    throw new ApiError(409, DUPLICATE_CODE_MESSAGE);
  }

  let department;
  try {
    department = await Department.create({
      departmentName: name,
      departmentCode: code,
      description: desc,
    });
  } catch (error) {
    handleWriteError(error, DUPLICATE_CODE_MESSAGE);
  }

  return res
    .status(201)
    .json(new ApiResponse(201, department, "Department created successfully"));
});

const getAllDepartments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = buildSearchFilter(req.query.search, [
    "departmentName",
    "departmentCode",
  ]);

  const [departments, total] = await Promise.all([
    Department.find(filter).sort({ departmentName: 1 }).skip(skip).limit(limit),
    Department.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { departments, pagination: buildPagination(total, page, limit) },
      "Departments fetched successfully"
    )
  );
});

const getDepartmentById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "department ID");

  const department = await Department.findById(id);
  if (!department) {
    throw new ApiError(404, "Department not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, department, "Department fetched successfully"));
});

const updateDepartment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "department ID");

  const { departmentName, departmentCode, description } = req.body ?? {};
  const updates = {};

  if (departmentName !== undefined) {
    updates.departmentName = requireString(departmentName, "Department name");
  }
  if (departmentCode !== undefined) {
    updates.departmentCode = requireString(
      departmentCode,
      "Department code"
    ).toUpperCase();
  }
  const desc = optionalString(description, "Description");
  if (desc !== undefined) {
    updates.description = desc;
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one field to update");
  }

  if (updates.departmentCode) {
    const duplicate = await Department.exists({
      departmentCode: updates.departmentCode,
      _id: { $ne: id },
    });
    if (duplicate) {
      throw new ApiError(409, DUPLICATE_CODE_MESSAGE);
    }
  }

  let department;
  try {
    department = await Department.findByIdAndUpdate(
      id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );
  } catch (error) {
    handleWriteError(error, DUPLICATE_CODE_MESSAGE);
  }

  if (!department) {
    throw new ApiError(404, "Department not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, department, "Department updated successfully"));
});

const deleteDepartment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "department ID");

  const [department, semesterCount, subjectCount] = await Promise.all([
    Department.exists({ _id: id }),
    Semester.countDocuments({ departmentId: id }),
    Subject.countDocuments({ departmentId: id }),
  ]);

  if (!department) {
    throw new ApiError(404, "Department not found");
  }

  if (semesterCount > 0 || subjectCount > 0) {
    throw new ApiError(
      409,
      `Cannot delete department: it still has ${semesterCount} semester(s) and ${subjectCount} subject(s). Remove them first.`
    );
  }

  await Department.deleteOne({ _id: id });

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Department deleted successfully"));
});

export {
  createDepartment,
  getAllDepartments,
  getDepartmentById,
  updateDepartment,
  deleteDepartment,
};
