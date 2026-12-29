import { Router } from 'express';
import * as settingsController from './controller';
import { validate } from '../../../middlewares';
import { updateSettingsSchema } from './schemas';

// Expense settings, managed from the Admin page
const router = Router();

router.get('/admin/expense-settings', settingsController.getSettings);
router.patch(
  '/admin/expense-settings',
  validate(updateSettingsSchema),
  settingsController.updateSettings,
);

export default router;
