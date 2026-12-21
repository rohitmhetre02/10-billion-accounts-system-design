import { getAccountById } from '../services/authentication.service.js';

export function createCurrentAccountHandler({ getAccount = getAccountById } = {}) {
  return async function currentAccountHandler(req, res, next) {
    try {
      const user = await getAccount(req.auth.accountId);
      res.status(200).json({ success: true, user });
    } catch (error) {
      next(error);
    }
  };
}

export const currentAccountHandler = createCurrentAccountHandler();
