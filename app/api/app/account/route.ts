import { getAccount, patchAccount } from "@/lib/app/account";
import { deleteAccount } from "@/lib/app/delete-account";

/** The account in the iPhone app: lib/app/account.ts, and lib/app/delete-account.ts. */
export const GET = () => getAccount();
export const PATCH = (request: Request) => patchAccount(request);
export const DELETE = (request: Request) => deleteAccount(request);

/** Deleting is about a dozen calls, one after another. */
export const maxDuration = 60;
