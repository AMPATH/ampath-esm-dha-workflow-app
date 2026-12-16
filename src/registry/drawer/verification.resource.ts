/**
 * Verification integrations for the registration workflow.
 *
 * NOTE: These are DEMO STUBS so the drawer flow can be clicked end-to-end.
 * Replace each with the real biometric SDK / SHA endpoints when available.
 */

export type WhitelistStatus = 'none' | 'pending' | 'approved';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Current OTP whitelist status for a client (from the SHA team's approval queue). */
export async function getOtpWhitelistStatus(crId: string): Promise<WhitelistStatus> {
  // DEMO: default to already whitelisted so biometric failure goes straight to OTP.
  await wait(400);
  return 'approved';
}

export interface WhitelistRequestPayload {
  crId: string;
  reason: string;
  failureCount: number;
  failedBiometricImage?: File | null;
}

/** Submit an OTP-whitelist request to the SHA team for approval. */
export async function requestOtpWhitelist(payload: WhitelistRequestPayload): Promise<void> {
  await wait(400);
}
