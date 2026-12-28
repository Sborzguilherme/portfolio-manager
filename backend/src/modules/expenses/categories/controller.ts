import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import * as CategoriesModel from './model';
import { CategoryBodyDto } from './schemas';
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
    const name = (req.body as CategoryBodyDto).name.trim();
    return res.status(StatusCodes.CREATED).send(await CategoriesModel.create(name));
  } catch (error) {
    next(toAPIError(error, createCategory.name));
    return true;
  }
}

/** Rename a category; every expense using it is renamed too. */
export async function renameCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const name = (req.body as CategoryBodyDto).name.trim();
    const category = await CategoriesModel.rename(req.params._id, name);
    if (!category) {
      throw new APIError({ method: renameCategory.name, ...HTTP_ERRORS.NOT_FOUND });
    }
    return res.status(StatusCodes.OK).send(category);
  } catch (error) {
    next(toAPIError(error, renameCategory.name));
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
