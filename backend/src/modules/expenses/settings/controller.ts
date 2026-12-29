import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import * as SettingsModel from './model';
import { UpdateSettingsDto } from './schemas';
import { toAPIError } from '../../../APIError';

export async function getSettings(_req: Request, res: Response, next: NextFunction) {
  try {
    return res.status(StatusCodes.OK).send(await SettingsModel.get());
  } catch (error) {
    next(toAPIError(error, getSettings.name));
    return true;
  }
}

export async function updateSettings(req: Request, res: Response, next: NextFunction) {
  try {
    const { investmentPercent } = req.body as UpdateSettingsDto;
    return res.status(StatusCodes.OK).send(await SettingsModel.update({ investmentPercent }));
  } catch (error) {
    next(toAPIError(error, updateSettings.name));
    return true;
  }
}
