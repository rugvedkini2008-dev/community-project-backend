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
import Note from "../models/Note.js";

const DEPARTMENT_FIELDS = "departmentName departmentCode";
const DUPLICATE_MESSAGE =
  "This semester already exists for the selected department and academic year";

// Accepts 3 or "3". Must be a whole number from 1 to 12 (same range as the model).
const parseSemesterNumber = (value) => {
  if (value === undefined || value === null || value === "") {
    throw new ApiError(400, "Semester number is required");
  }
  const number =
    typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (!Number.isInteger(number) || number < 1 || number > 12) {
    throw new ApiError(
      400,
      "Semester number must be a whole number between 1 and 12"
    );
  }
  return number;
};

const ensureNoDuplicateSemester = async ({
  departmentId,
  semesterNumber,
  academicYear,
  excludeId,
}) => {
  const filter = {
    departmentId,
    semesterNumber,
    academicYear: academicYear || { $exists: false },
  };
  if (excludeId) filter._id = { $ne: excludeId };

  if (await Semester.exists(filter)) {
    throw new ApiError(409, DUPLICATE_MESSAGE);
  }
};

const createSemester = asyncHandler(async (req, res) => {
  const { semesterNumber, semesterName, departmentId, academicYear } =
    req.body ?? {};

  const number = parseSemesterNumber(semesterNumber);
  const name = requireString(semesterName, "Semester name");
  validateObjectId(departmentId, "department ID");
  const year = optionalString(academicYear, "Academic year") || undefined;

  if (!(await Department.exists({ _id: departmentId }))) {
    throw new ApiError(404, "Department not found");
  }

  await ensureNoDuplicateSemester({
    departmentId,
    semesterNumber: number,
    academicYear: year,
  });

  let semester;
  try {
    semester = await Semester.create({
      semesterNumber: number,
      semesterName: name,
      departmentId,
      academicYear: year,
    });
  } catch (error) {
    handleWriteError(error, DUPLICATE_MESSAGE);
  }

  await semester.populate("departmentId", DEPARTMENT_FIELDS);

  return res
    .status(201)
    .json(new ApiResponse(201, semester, "Semester created successfully"));
});

const getAllSemesters = asyncHandler(async (req, res) => {
  const { departmentId, academicYear, semesterNumber } = req.query;
  const { page, limit, skip } = getPagination(req.query);

  const filter = buildSearchFilter(req.query.search, [
    "semesterName",
    "academicYear",
  ]);

  if (departmentId) {
    validateObjectId(departmentId, "department ID");
    filter.departmentId = departmentId;
  }
  const year = optionalString(academicYear, "Academic year");
  if (year) {
    filter.academicYear = year;
  }
  if (semesterNumber) {
    filter.semesterNumber = parseSemesterNumber(semesterNumber);
  }

  const [semesters, total] = await Promise.all([
    Semester.find(filter)
      .populate("departmentId", DEPARTMENT_FIELDS)
      .sort({ semesterNumber: 1 })
      .skip(skip)
      .limit(limit),
    Semester.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { semesters, pagination: buildPagination(total, page, limit) },
      "Semesters fetched successfully"
    )
  );
});

const getSemestersByDepartment = asyncHandler(async (req, res) => {
  const { departmentId } = req.params;
  validateObjectId(departmentId, "department ID");

  const department = await Department.findById(departmentId).select(
    DEPARTMENT_FIELDS
  );
  if (!department) {
    throw new ApiError(404, "Department not found");
  }

  const filter = { departmentId };
  const year = optionalString(req.query.academicYear, "Academic year");
  if (year) {
    filter.academicYear = year;
  }

  const semesters = await Semester.find(filter).sort({ semesterNumber: 1 });

  return res.status(200).json(
    new ApiResponse(
      200,
      { department, semesters, count: semesters.length },
      "Semesters fetched successfully"
    )
  );
});

const getSemesterById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "semester ID");

  const semester = await Semester.findById(id).populate(
    "departmentId",
    DEPARTMENT_FIELDS
  );
  if (!semester) {
    throw new ApiError(404, "Semester not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, semester, "Semester fetched successfully"));
});

const updateSemester = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "semester ID");

  const { semesterNumber, semesterName, departmentId, academicYear } =
    req.body ?? {};

  if (
    [semesterNumber, semesterName, departmentId, academicYear].every(
      (value) => value === undefined
    )
  ) {
    throw new ApiError(400, "Provide at least one field to update");
  }

  const semester = await Semester.findById(id);
  if (!semester) {
    throw new ApiError(404, "Semester not found");
  }

  if (semesterNumber !== undefined) {
    semester.semesterNumber = parseSemesterNumber(semesterNumber);
  }
  if (semesterName !== undefined) {
    semester.semesterName = requireString(semesterName, "Semester name");
  }
  if (academicYear !== undefined) {
    semester.academicYear =
      optionalString(academicYear, "Academic year") || undefined;
  }

  if (departmentId !== undefined) {
    validateObjectId(departmentId, "department ID");

    if (String(semester.departmentId) !== departmentId.toLowerCase()) {
      const [departmentExists, subjectCount] = await Promise.all([
        Department.exists({ _id: departmentId }),
        Subject.countDocuments({ semesterId: semester._id }),
      ]);
      if (!departmentExists) {
        throw new ApiError(404, "Department not found");
      }
      if (subjectCount > 0) {
        throw new ApiError(
          409,
          "Cannot move a semester that still has subjects to another department"
        );
      }
      semester.departmentId = departmentId;
    }
  }

  await ensureNoDuplicateSemester({
    departmentId: semester.departmentId,
    semesterNumber: semester.semesterNumber,
    academicYear: semester.academicYear,
    excludeId: semester._id,
  });

  try {
    await semester.save();
  } catch (error) {
    handleWriteError(error, DUPLICATE_MESSAGE);
  }

  await semester.populate("departmentId", DEPARTMENT_FIELDS);

  return res
    .status(200)
    .json(new ApiResponse(200, semester, "Semester updated successfully"));
});

const deleteSemester = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "semester ID");

  const [semester, subjectCount, noteCount] = await Promise.all([
    Semester.exists({ _id: id }),
    Subject.countDocuments({ semesterId: id }),
    Note.countDocuments({ semesterId: id }),
  ]);

  if (!semester) {
    throw new ApiError(404, "Semester not found");
  }
  if (subjectCount > 0 || noteCount > 0) {
    throw new ApiError(
      409,
      `Cannot delete semester: it still has ${subjectCount} subject(s) and ${noteCount} note(s). Remove them first.`
    );
  }

  await Semester.deleteOne({ _id: id });

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Semester deleted successfully"));
});

export {
  createSemester,
  getAllSemesters,
  getSemestersByDepartment,
  getSemesterById,
  updateSemester,
  deleteSemester,
};
