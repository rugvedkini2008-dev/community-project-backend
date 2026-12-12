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
import Category from "../models/Category.js";
import Note from "../models/Note.js";

const DUPLICATE_MESSAGE = "A category with this name already exists";

// Case-insensitive uniqueness check ("Notes" and "notes" count as the same name).
const categoryNameExists = async (categoryName, excludeId) => {
  const filter = { categoryName };
  if (excludeId) filter._id = { $ne: excludeId };

  const found = await Category.findOne(filter)
    .collation({ locale: "en", strength: 2 })
    .select("_id")
    .lean();
  return Boolean(found);
};

const createCategory = asyncHandler(async (req, res) => {
  const { categoryName, description } = req.body ?? {};

  const name = requireString(categoryName, "Category name");
  const desc = optionalString(description, "Description");

  if (await categoryNameExists(name)) {
    throw new ApiError(409, DUPLICATE_MESSAGE);
  }

  let category;
  try {
    category = await Category.create({ categoryName: name, description: desc });
  } catch (error) {
    handleWriteError(error, DUPLICATE_MESSAGE);
  }

  return res
    .status(201)
    .json(new ApiResponse(201, category, "Category created successfully"));
});

const getAllCategories = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = buildSearchFilter(req.query.search, ["categoryName"]);

  const [categories, total] = await Promise.all([
    Category.find(filter).sort({ categoryName: 1 }).skip(skip).limit(limit),
    Category.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { categories, pagination: buildPagination(total, page, limit) },
      "Categories fetched successfully"
    )
  );
});

const getCategoryById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "category ID");

  const category = await Category.findById(id);
  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, category, "Category fetched successfully"));
});

const updateCategory = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "category ID");

  const { categoryName, description } = req.body ?? {};
  const updates = {};

  if (categoryName !== undefined) {
    updates.categoryName = requireString(categoryName, "Category name");
  }
  const desc = optionalString(description, "Description");
  if (desc !== undefined) {
    updates.description = desc;
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one field to update");
  }

  if (updates.categoryName && (await categoryNameExists(updates.categoryName, id))) {
    throw new ApiError(409, DUPLICATE_MESSAGE);
  }

  let category;
  try {
    category = await Category.findByIdAndUpdate(
      id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );
  } catch (error) {
    handleWriteError(error, DUPLICATE_MESSAGE);
  }

  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, category, "Category updated successfully"));
});

// DELETE /:id            -> blocked (409) if notes still use the category
// DELETE /:id?reassignTo=<categoryId> -> moves those notes to another category, then deletes
const deleteCategory = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "category ID");

  const [category, noteCount] = await Promise.all([
    Category.exists({ _id: id }),
    Note.countDocuments({ categoryId: id }),
  ]);

  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  if (noteCount > 0) {
    const { reassignTo } = req.query;

    if (!reassignTo) {
      throw new ApiError(
        409,
        `Cannot delete category: ${noteCount} note(s) still use it. Pass the reassignTo query parameter to move them to another category.`
      );
    }

    validateObjectId(reassignTo, "reassignTo category ID");
    if (reassignTo.toLowerCase() === id.toLowerCase()) {
      throw new ApiError(400, "Cannot reassign notes to the category being deleted");
    }
    if (!(await Category.exists({ _id: reassignTo }))) {
      throw new ApiError(404, "Target category for reassignment not found");
    }

    await Note.updateMany(
      { categoryId: id },
      { $set: { categoryId: reassignTo } }
    );
  }

  await Category.deleteOne({ _id: id });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { reassignedNotes: noteCount },
        "Category deleted successfully"
      )
    );
});

export {
  createCategory,
  getAllCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
};
