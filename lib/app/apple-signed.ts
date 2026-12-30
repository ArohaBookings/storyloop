import { Environment, SignedDataVerifier, VerificationException, VerificationStatus } from "@apple/app-store-server-library";
import { APPLE_ROOT_CA_G3 } from "@/lib/app/apple-root";
import { APPLE_BUNDLE_ID } from "@/lib/auth/apple-token";

/**
 * Is it really Apple? (29 Dec 2026). Apple's own library checks the signature up
 * to Apple's root certificate, that it is for our app, and that it came from the
 * real shop or the sandbox. App Review buys in the sandbox with the shop build, so
 * both are taken; a sandbox purchase is never counted as money.
 *
 * Never give a verifier Environment.XCODE or LOCAL_TESTING: with those the library
 * checks no signature at all, and anybody could write themselves a plan.
 */

/** We could not tell just now. Never say "not real" for this: somebody may have paid. */
export class AppleUnsure extends Error {}

type Settings = {
  /** DER certificates in base64. */
  roots: string[];
  /** The app's number in App Store Connect. The library cannot check the real shop without it. */
  appId: number | null;
  /** Ask Apple whether a certificate has been withdrawn. Off only in tests. */
  online: boolean;
};

export function appleReader({ roots, appId, online }: Settings) {
  const certificates = roots.map((root) => Buffer.from(root, "base64"));
  const shops = [
    ...(appId ? [new SignedDataVerifier(certificates, online, Environment.PRODUCTION, APPLE_BUNDLE_ID, appId)] : []),
    new SignedDataVerifier(certificates, online, Environment.SANDBOX, APPLE_BUNDLE_ID),
  ];

  async function read<T>(ask: (shop: SignedDataVerifier) => Promise<T>): Promise<T> {
    let last: unknown;
    for (const shop of shops) {
      try {
        return await ask(shop);
      } catch (error) {
        last = error;
        if (!isForTheOtherShop(error)) break;
      }
    }
    const status = last instanceof VerificationException ? last.status : null;
    if (status === VerificationStatus.RETRYABLE_VERIFICATION_FAILURE) throw new AppleUnsure("Apple did not say whether its certificate still holds.");
    // Signed by Apple, for the real shop, and we cannot check that shop.
    if (!appId && status === VerificationStatus.INVALID_ENVIRONMENT) throw new AppleUnsure("APPLE_APP_ID is not set, so a real purchase cannot be checked.");
    throw last;
  }

  return {
    online,
    transaction: (signed: string) => read((shop) => shop.verifyAndDecodeTransaction(signed)),
    renewal: (signed: string) => read((shop) => shop.verifyAndDecodeRenewalInfo(signed)),
    notice: (signed: string) => read((shop) => shop.verifyAndDecodeNotification(signed)),
  };
}
export type AppleReader = ReturnType<typeof appleReader>;

/** A sandbox notice carries no app number, so the real shop calls it another app's before it looks at where it is from. */
function isForTheOtherShop(error: unknown): boolean {
  return error instanceof VerificationException && (error.status === VerificationStatus.INVALID_ENVIRONMENT || error.status === VerificationStatus.INVALID_APP_IDENTIFIER);
}

let live: AppleReader | null = null;
/** Made when first needed, and kept: it remembers for a while which certificates Apple has said are good. */
export function liveAppleReader(): AppleReader {
  live ??= appleReader({ roots: [APPLE_ROOT_CA_G3], appId: Number(process.env.APPLE_APP_ID) || null, online: true });
  return live;
}
