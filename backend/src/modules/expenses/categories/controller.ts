import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import * as CategoriesModel from './model';
import { CreateCategoryDto, UpdateCategoryDto } from './schemas';
import { APIError, toAPIError } from '../../../APIError';
import { HTTP_ERRORS } from '../../../constants';

export async function listCategories(_req: Request, res: Response, next: NextFunction) {
  try {
    return res.status(StatusCodes.OK).send({ categories: await CategoriesModel.list() });
  } catch (error) {
    next(toAPIError(error, listCategories.name));
    return true;
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    // validate() checks the body but keeps it as sent, so trim here
    const { name, type, color } = req.body as CreateCategoryDto;
    return res
      .status(StatusCodes.CREATED)
      .send(await CategoriesModel.create(name.trim(), type ?? 'expense', color?.toLowerCase()));
  } catch (error) {
    next(toAPIError(error, createCategory.name));
    return true;
  }
}

/**
 * Rename, recolor and/or mark a category as an investment; a new name is applied to every
 * expense using it.
 */
export async function updateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, color, investment, type } = req.body as UpdateCategoryDto;
    const category = await CategoriesModel.update(req.params._id, {
      name: name?.trim(),
      color: color?.toLowerCase(),
      investment,
      type,
    });
    if (!category) {
      throw new APIError({ method: updateCategory.name, ...HTTP_ERRORS.NOT_FOUND });
    }
    return res.status(StatusCodes.OK).send(category);
  } catch (error) {
    next(toAPIError(error, updateCategory.name));
    return true;
  }
}

/** Delete a category; refused with 409 while any expense uses it. */
export async function deleteCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const deleted = await CategoriesModel.remove(req.params._id);
    if (!deleted) {
      throw new APIError({ method: deleteCategory.name, ...HTTP_ERRORS.NOT_FOUND });
    }
    return res.status(StatusCodes.NO_CONTENT).send();
  } catch (error) {
    next(toAPIError(error, deleteCategory.name));
    return true;
  }
}
