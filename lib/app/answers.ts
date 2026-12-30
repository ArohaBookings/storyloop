import { getPlanByKey, requiredPlanForFeature, type FeatureKey } from "@/lib/plans";

/**
 * One shape of answer for every /api/app route, so the iPhone app never has to
 * guess: a sentence a person can read, a short word for the code to act on, and
 * nothing kept by anything in between (29 Dec 2026).
 */
const HEADERS = { "Cache-Control": "private, no-store" };

export function answer(body: unknown, status = 200) {
  return Response.json(body, { status, headers: HEADERS });
}

export function refuse(status: number, code: string, error: string, extra: Record<string, unknown> = {}) {
  return answer({ error, code, ...extra }, status);
}

export const signedOut = () => refuse(401, "signed_out", "Please sign in again.");
export const accountOff = () => refuse(403, "account_off", "Your account has been disabled. Contact support.");
export const notFound = (what: string) => refuse(404, "not_found", `We could not find that ${what}.`);
/** For anything unexpected. The real reason goes to our own log, never to the person. */
export const failed = () => refuse(500, "failed", "Something went wrong. Try again in a minute.");

/**
 * A tool the person's plan does not include. `inApp`: the plan that opens it
 * can be bought in the app. Every plan can, since 29 December 2026.
 */
export function locked(feature: FeatureKey, error: string, words: { title: string; body: string }) {
  const requiredPlan = requiredPlanForFeature(feature);
  return refuse(403, "plan_required", error, {
    upgradeRequired: true,
    feature,
    requiredPlan,
    planName: getPlanByKey(requiredPlan).name,
    inApp: requiredPlan !== "free",
    locked: words,
  });
}
