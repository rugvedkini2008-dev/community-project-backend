import { ApiError } from "./api-errors.js";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

// Throws 400 if the value is missing or is not a 24-character hex ObjectId string.
// The typeof check also blocks object payloads such as { "$ne": null }.
const validateObjectId = (id, label = "ID") => {
  if (id === undefined || id === null || id === "") {
    throw new ApiError(400, `${label} is required`);
  }
  if (typeof id !== "string" || !OBJECT_ID_REGEX.test(id)) {
    throw new ApiError(400, `Invalid ${label}`);
  }
};

// Required, non-empty string. Returns the trimmed value.
const requireString = (value, label) => {
  if (typeof value !== "string" || value.trim() === "") {
    throw new ApiError(400, `${label} is required`);
  }
  return value.trim();
};

// Optional string. Returns undefined when not provided, otherwise the trimmed value.
const optionalString = (value, label) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    throw new ApiError(400, `${label} must be a string`);
  }
  return value.trim();
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Case-insensitive "contains" search across the given fields.
const buildSearchFilter = (search, fields) => {
  if (typeof search !== "string" || search.trim() === "") return {};
  const regex = new RegExp(escapeRegex(search.trim()), "i");
  return { $or: fields.map((field) => ({ [field]: regex })) };
};

const getPagination = (query, { defaultLimit = 10, maxLimit = 100 } = {}) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(
    Math.max(parseInt(query.limit, 10) || defaultLimit, 1),
    maxLimit
  );
  return { page, limit, skip: (page - 1) * limit };
};

const buildPagination = (total, page, limit) => {
  const totalPages = Math.ceil(total / limit);
  return {
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
};

// Use inside a catch block around create/save/update calls.
// Converts duplicate-key and validation errors into proper ApiErrors.
const handleWriteError = (error, duplicateMessage = "Duplicate record") => {
  if (error?.code === 11000) {
    throw new ApiError(409, duplicateMessage);
  }
  if (error?.name === "ValidationError") {
    const errors = Object.values(error.errors).map((e) => e.message);
    throw new ApiError(400, errors.join(", ") || "Validation failed", errors);
  }
  throw error;
};

export {
  validateObjectId,
  requireString,
  optionalString,
  buildSearchFilter,
  getPagination,
  buildPagination,
  handleWriteError,
};
