import { randomUUID } from "node:crypto";
import { KEYUTIL, KJUR } from "jsrsasign";
import { SignJWT, importPKCS8 } from "jose";
import { appleReader } from "../../lib/app/apple-signed";
import { REWA } from "./app-person";

/**
 * Apple, for tests (29 Dec 2026). A chain of three certificates is made here on the spot, marked as Apple marks its own,
 * and messages are signed with it, so what is tested is the real check of a signature. No key or certificate is kept.
 */
type Pair = { cert: string; pem: string };
type Extension = { extname: string } & Record<string, unknown>;
const MARK = { leaf: "1.2.840.113635.100.6.11.1", intermediate: "1.2.840.113635.100.6.2.1" };
export const APP_ID = 6_740_000_001;

function certificate(name: string, issuer: { name: string; pem: string } | null, ext: Extension[]): Pair {
  const pair = KEYUTIL.generateKeypair("EC", "secp256r1");
  const pem = KEYUTIL.getPEM(pair.prvKeyObj, "PKCS8PRV");
  const made = new KJUR.asn1.x509.Certificate({
    version: 3, serial: { int: Math.floor(Math.random() * 1e9) + 1 }, issuer: { str: `/CN=${issuer?.name ?? name}` }, notbefore: "240101000000Z", notafter: "440101000000Z", subject: { str: `/CN=${name}` },
    sbjpubkey: pair.pubKeyObj, ext: [...ext, { extname: "authorityInfoAccess", array: [{ ocsp: "http://ocsp.apple.test/" }] }], sigalg: "SHA256withECDSA", cakey: issuer?.pem ?? pem,
  } as never);
  return { cert: made.getPEM().replace(/-----[A-Z ]+-----|\s/g, ""), pem };
}

/** A chain and a way to sign with it. `marked: false` is a chain that does not say it is for the App Store. */
export function appleSigner({ marked = true } = {}) {
  const ca = { extname: "basicConstraints", cA: true, critical: true };
  const root = certificate("Test Root", null, [ca]);
  const middle = certificate("Test Intermediate", { name: "Test Root", pem: root.pem }, [ca, { extname: marked ? MARK.intermediate : "1.2.3.4", extn: { null: "" } }]);
  const leaf = certificate("Test Leaf", { name: "Test Intermediate", pem: middle.pem }, [{ extname: marked ? MARK.leaf : "1.2.3.5", extn: { null: "" } }]);
  const sign = async (payload: Record<string, unknown>) => new SignJWT(payload).setProtectedHeader({ alg: "ES256", x5c: [leaf.cert, middle.cert, root.cert] }).sign(await importPKCS8(leaf.pem, "ES256"));
  return { root: root.cert, sign };
}

export const signer = appleSigner();
/** Trusts our own chain and asks nobody whether a certificate was withdrawn. */
export const reader = appleReader({ roots: [signer.root], appId: APP_ID, online: false });

const at = (date: string) => Date.parse(date);
export const EDUCATOR = "space.storyloop.app.educator.monthly";
export const PRO = "space.storyloop.app.pro.monthly";
export const STARTER = "space.storyloop.app.centre.starter.monthly";
export const GROWTH = "space.storyloop.app.centre.growth.monthly";

/** One month of a subscription, as StoreKit and Apple's notices describe it. */
export const purchase = (more: Record<string, unknown> = {}) => ({
  transactionId: "2000000001", originalTransactionId: "2000000001", bundleId: "space.storyloop.app", productId: EDUCATOR, type: "Auto-Renewable Subscription", inAppOwnershipType: "PURCHASED", quantity: 1,
  purchaseDate: at("2026-12-29T00:30:00Z"), originalPurchaseDate: at("2026-12-29T00:30:00Z"), expiresDate: at("2027-01-29T00:30:00Z"), signedDate: at("2026-12-29T00:30:05Z"),
  environment: "Production", storefront: "NZL", currency: "NZD", price: 21_000, transactionReason: "PURCHASE",
  // Swift writes an id in capitals; Supabase does not.
  appAccountToken: REWA.toUpperCase(), ...more,
});
/** The free week that comes before the first month. */
export const freeWeek = (more: Record<string, unknown> = {}) => purchase({ expiresDate: at("2027-01-05T00:30:00Z"), price: 0, offerType: 1, offerDiscountType: "FREE_TRIAL", ...more });
export const renewal = (more: Record<string, unknown> = {}) => ({ originalTransactionId: "2000000001", productId: EDUCATOR, autoRenewProductId: EDUCATOR, autoRenewStatus: 1, renewalPrice: 21_000, currency: "NZD", environment: "Production", signedDate: at("2026-12-29T00:30:05Z"), ...more });

/** A whole notice, with its two signed blocks inside it. */
export async function notice(type: string, status: number | undefined, { subtype, signed = "2026-12-29T00:31:00Z", uuid = randomUUID(), tx = {}, renew = {}, sandbox = false }: { subtype?: string; signed?: string; uuid?: string; tx?: Record<string, unknown>; renew?: Record<string, unknown>; sandbox?: boolean } = {}) {
  const environment = sandbox ? "Sandbox" : "Production";
  return signer.sign({
    notificationType: type, subtype, notificationUUID: uuid, version: "2.0", signedDate: at(signed),
    data: {
      bundleId: "space.storyloop.app", environment, ...(sandbox ? {} : { appAppleId: APP_ID }),
      ...(status === undefined ? {} : { status, signedTransactionInfo: await signer.sign(purchase({ environment, signedDate: at(signed), ...tx })), signedRenewalInfo: await signer.sign(renewal({ environment, signedDate: at(signed), ...renew })) }),
    },
  });
}
