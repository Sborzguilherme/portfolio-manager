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
    // Only what was sent changes; the rest keeps its saved value
    const changes = req.body as UpdateSettingsDto;
    return res.status(StatusCodes.OK).send(await SettingsModel.update(changes));
  } catch (error) {
    next(toAPIError(error, updateSettings.name));
    return true;
  }
}
