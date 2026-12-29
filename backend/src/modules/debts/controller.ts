import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { APIError, toAPIError } from '../../APIError';
import { HTTP_ERRORS } from '../../constants';
import { installmentDebts } from './installments';
import * as MortgageModel from './mortgage/model';
import { InvalidMortgageStatementError, parseMortgageStatementPdf } from './mortgage/statement';

export async function getInstallmentDebts(_req: Request, res: Response, next: NextFunction) {
  try {
    return res.status(StatusCodes.OK).send(await installmentDebts());
  } catch (error) {
    next(toAPIError(error, getInstallmentDebts.name));
    return true;
  }
}

/** The mortgage from the last statement uploaded; `null` before the first one */
export async function getMortgage(_req: Request, res: Response, next: NextFunction) {
  try {
    return res.status(StatusCodes.OK).json(await MortgageModel.get());
  } catch (error) {
    next(toAPIError(error, getMortgage.name));
    return true;
  }
}

function invalidMortgageStatement(reason: string) {
  return new APIError({
    method: uploadMortgageStatement.name,
    status: HTTP_ERRORS.VALIDATION_ERROR.status,
    message: `Invalid mortgage statement: ${reason}`,
  });
}

/** Replace the mortgage with an uploaded statement PDF. Figures are stored as the bank prints them. */
export async function uploadMortgageStatement(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      throw invalidMortgageStatement('no file uploaded (expected form field "statement")');
    }

    const statement = await parseMortgageStatementPdf(new Uint8Array(req.file.buffer)).catch(
      (error) => {
        if (error instanceof InvalidMortgageStatementError) {
          throw invalidMortgageStatement(error.message);
        }
        console.log(`[${uploadMortgageStatement.name}] could not parse PDF`, error);
        throw invalidMortgageStatement('the PDF could not be read');
      },
    );

    return res.status(StatusCodes.OK).json(await MortgageModel.replace(statement));
  } catch (error) {
    next(toAPIError(error, uploadMortgageStatement.name));
    return true;
  }
}
