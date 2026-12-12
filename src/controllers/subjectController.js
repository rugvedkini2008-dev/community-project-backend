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
const SEMESTER_FIELDS = "semesterNumber semesterName academicYear";
const DUPLICATE_CODE_MESSAGE = "A subject with this code already exists";

// Checks that both IDs are valid, both records exist,
// and the semester really belongs to the given department.
const assertValidDepartmentAndSemester = async (departmentId, semesterId) => {
  validateObjectId(departmentId, "department ID");
  validateObjectId(semesterId, "semester ID");

  const [department, semester] = await Promise.all([
    Department.exists({ _id: departmentId }),
    Semester.findById(semesterId).select("departmentId"),
  ]);

  if (!department) {
    throw new ApiError(404, "Department not found");
  }
  if (!semester) {
    throw new ApiError(404, "Semester not found");
  }
  if (String(semester.departmentId) !== departmentId.toLowerCase()) {
    throw new ApiError(
      400,
      "The selected semester does not belong to the selected department"
    );
  }
};

// Shared by getAllSubjects, getSubjectsByDepartment and getSubjectsBySemester.
const fetchSubjects = async (baseFilter, query) => {
  const { page, limit, skip } = getPagination(query);
  const filter = {
    ...buildSearchFilter(query.search, ["subjectName", "subjectCode"]),
    ...baseFilter,
  };

  const [subjects, total] = await Promise.all([
    Subject.find(filter)
      .populate("departmentId", DEPARTMENT_FIELDS)
      .populate("semesterId", SEMESTER_FIELDS)
      .sort({ subjectName: 1 })
      .skip(skip)
      .limit(limit),
    Subject.countDocuments(filter),
  ]);

  return { subjects, pagination: buildPagination(total, page, limit) };
};

const createSubject = asyncHandler(async (req, res) => {
  const { subjectName, subjectCode, departmentId, semesterId, description } =
    req.body ?? {};

  const name = requireString(subjectName, "Subject name");
  const code = requireString(subjectCode, "Subject code").toUpperCase();
  const desc = optionalString(description, "Description");

  await assertValidDepartmentAndSemester(departmentId, semesterId);

  if (await Subject.exists({ subjectCode: code })) {
    throw new ApiError(409, DUPLICATE_CODE_MESSAGE);
  }

  let subject;
  try {
    subject = await Subject.create({
      subjectName: name,
      subjectCode: code,
      departmentId,
      semesterId,
      description: desc,
    });
  } catch (error) {
    handleWriteError(error, DUPLICATE_CODE_MESSAGE);
  }

  await subject.populate([
    { path: "departmentId", select: DEPARTMENT_FIELDS },
    { path: "semesterId", select: SEMESTER_FIELDS },
  ]);

  return res
    .status(201)
    .json(new ApiResponse(201, subject, "Subject created successfully"));
});

const getAllSubjects = asyncHandler(async (req, res) => {
  const { departmentId, semesterId } = req.query;
  const baseFilter = {};

  if (departmentId) {
    validateObjectId(departmentId, "department ID");
    baseFilter.departmentId = departmentId;
  }
  if (semesterId) {
    validateObjectId(semesterId, "semester ID");
    baseFilter.semesterId = semesterId;
  }

  const data = await fetchSubjects(baseFilter, req.query);

  return res
    .status(200)
    .json(new ApiResponse(200, data, "Subjects fetched successfully"));
});

const getSubjectById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "subject ID");

  const subject = await Subject.findById(id)
    .populate("departmentId", DEPARTMENT_FIELDS)
    .populate("semesterId", SEMESTER_FIELDS);

  if (!subject) {
    throw new ApiError(404, "Subject not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, subject, "Subject fetched successfully"));
});

const getSubjectsByDepartment = asyncHandler(async (req, res) => {
  const { departmentId } = req.params;
  validateObjectId(departmentId, "department ID");

  if (!(await Department.exists({ _id: departmentId }))) {
    throw new ApiError(404, "Department not found");
  }

  const baseFilter = { departmentId };
  if (req.query.semesterId) {
    validateObjectId(req.query.semesterId, "semester ID");
    baseFilter.semesterId = req.query.semesterId;
  }

  const data = await fetchSubjects(baseFilter, req.query);

  return res
    .status(200)
    .json(new ApiResponse(200, data, "Subjects fetched successfully"));
});

const getSubjectsBySemester = asyncHandler(async (req, res) => {
  const { semesterId } = req.params;
  validateObjectId(semesterId, "semester ID");

  if (!(await Semester.exists({ _id: semesterId }))) {
    throw new ApiError(404, "Semester not found");
  }

  const data = await fetchSubjects({ semesterId }, req.query);

  return res
    .status(200)
    .json(new ApiResponse(200, data, "Subjects fetched successfully"));
});

const updateSubject = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "subject ID");

  const { subjectName, subjectCode, departmentId, semesterId, description } =
    req.body ?? {};

  if (
    [subjectName, subjectCode, departmentId, semesterId, description].every(
      (value) => value === undefined
    )
  ) {
    throw new ApiError(400, "Provide at least one field to update");
  }

  const subject = await Subject.findById(id);
  if (!subject) {
    throw new ApiError(404, "Subject not found");
  }

  if (subjectName !== undefined) {
    subject.subjectName = requireString(subjectName, "Subject name");
  }

  if (subjectCode !== undefined) {
    const code = requireString(subjectCode, "Subject code").toUpperCase();
    if (code !== subject.subjectCode) {
      if (await Subject.exists({ subjectCode: code, _id: { $ne: id } })) {
        throw new ApiError(409, DUPLICATE_CODE_MESSAGE);
      }
      subject.subjectCode = code;
    }
  }

  if (description !== undefined) {
    subject.description = optionalString(description, "Description") ?? "";
  }

  if (departmentId !== undefined || semesterId !== undefined) {
    const newDepartmentId = departmentId ?? String(subject.departmentId);
    const newSemesterId = semesterId ?? String(subject.semesterId);
    await assertValidDepartmentAndSemester(newDepartmentId, newSemesterId);
    subject.departmentId = newDepartmentId;
    subject.semesterId = newSemesterId;
  }

  try {
    await subject.save();
  } catch (error) {
    handleWriteError(error, DUPLICATE_CODE_MESSAGE);
  }

  await subject.populate([
    { path: "departmentId", select: DEPARTMENT_FIELDS },
    { path: "semesterId", select: SEMESTER_FIELDS },
  ]);

  return res
    .status(200)
    .json(new ApiResponse(200, subject, "Subject updated successfully"));
});

const deleteSubject = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "subject ID");

  const [subject, noteCount] = await Promise.all([
    Subject.exists({ _id: id }),
    Note.countDocuments({ subjectId: id }),
  ]);
  if (!subject) {
    throw new ApiError(404, "Subject not found");
  }
  if (noteCount > 0) {
    throw new ApiError(
      409,
      `Cannot delete subject: it still has ${noteCount} note(s). Remove them first.`
    );
  }

  await Subject.deleteOne({ _id: id });

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Subject deleted successfully"));
});

export {
  createSubject,
  getAllSubjects,
  getSubjectById,
  getSubjectsByDepartment,
  getSubjectsBySemester,
  updateSubject,
  deleteSubject,
};
