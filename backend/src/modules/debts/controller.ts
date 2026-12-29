import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { toAPIError } from '../../APIError';
import { installmentDebts } from './installments';

export async function getInstallmentDebts(_req: Request, res: Response, next: NextFunction) {
  try {
    return res.status(StatusCodes.OK).send(await installmentDebts());
  } catch (error) {
    next(toAPIError(error, getInstallmentDebts.name));
    return true;
  }
}
