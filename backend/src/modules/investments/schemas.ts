import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);
const idParams = z.object({ id: objectIdSchema });
const dateSchema = z.string().date();
const positive = z.number().positive();
// B3 tickers: 4 letters and a number ('PETR4', 'HGLG11'), sometimes 'F' for the fractional market
const tickerSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,6}[0-9]{1,2}$/);

const assetBody = z
  .object({
    ticker: tickerSchema,
    name: z.string().trim(),
    kind: z.enum(['stock', 'fii', 'etf']),
  })
  .strict();

const tradeFields = {
  date: dateSchema,
  side: z.enum(['buy', 'sell', 'bonus']),
  quantity: positive,
  price: z.number().nonnegative(),
  fees: z.number().nonnegative(),
};
const tradeBody = z.object({ assetId: objectIdSchema, ...tradeFields }).strict();

const incomeFields = {
  date: dateSchema,
  kind: z.enum(['dividend', 'jcp', 'fii-income', 'other']),
  amount: positive,
};
const incomeBody = z.object({ assetId: objectIdSchema, ...incomeFields }).strict();

const fixedIncomeBody = z
  .object({
    name: z.string().trim().min(1),
    kind: z.enum(['cdb', 'lci', 'lca', 'tesouro', 'debenture', 'fund', 'other']),
    index: z.enum(['cdi', 'selic', 'ipca', 'pre']),
    rate: z.number().nonnegative(),
    investedAt: dateSchema,
    amount: positive,
    maturity: dateSchema.nullable(),
    taxFree: z.boolean(),
    // Tesouro at market price: the Treasury's name for the bond and how many were bought
    treasuryBond: z.string().trim().min(1).nullable().optional(),
    // A fund at its quota: its CNPJ (14 digits) and how many quotas were bought
    fundCnpj: z
      .string()
      .regex(/^\d{14}$/, 'A CNPJ has 14 digits')
      .nullable()
      .optional(),
    bonds: positive.nullable().optional(),
    purpose: z.enum(['portfolio', 'emergency']).optional(),
  })
  .strict();

const redemptionBody = z.object({ date: dateSchema, amount: positive }).strict();

export const createAssetSchema = z.object({ body: assetBody });
export const updateAssetSchema = z.object({ params: idParams, body: assetBody.partial() });
export const createTradeSchema = z.object({ body: tradeBody });
export const updateTradeSchema = z.object({ params: idParams, body: tradeBody.partial() });
export const createIncomeSchema = z.object({ body: incomeBody });
export const updateIncomeSchema = z.object({ params: idParams, body: incomeBody.partial() });
export const createFixedIncomeSchema = z.object({ body: fixedIncomeBody });
export const updateFixedIncomeSchema = z.object({
  params: idParams,
  body: fixedIncomeBody.partial(),
});
export const idSchema = z.object({ params: idParams });

export const createRedemptionSchema = z.object({
  params: idParams,
  // `final`: this redemption takes out everything left, closing the application
  body: redemptionBody.extend({ final: z.boolean().optional() }).strict(),
});
export const deleteRedemptionSchema = z.object({
  params: z.object({ id: objectIdSchema, redemptionId: objectIdSchema }),
});

export const importSchema = z.object({
  body: z
    .object({
      assets: z.array(assetBody).default([]),
      trades: z.array(z.object({ ticker: tickerSchema, ...tradeFields }).strict()).default([]),
      income: z.array(z.object({ ticker: tickerSchema, ...incomeFields }).strict()).default([]),
      fixedIncome: z
        .array(
          fixedIncomeBody.extend({
            redemptions: z.array(redemptionBody).optional(),
            closedAt: dateSchema.nullable().optional(),
          }),
        )
        .default([]),
    })
    .strict(),
});
