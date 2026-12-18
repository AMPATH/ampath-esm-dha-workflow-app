// The HIE OTP endpoints (/claims-otp and friends) can answer a failed send with a 2xx status
// and an `error` field, e.g. HTTP 201 with
//   { message: 'could not send the beneficiary OTP',
//     error: '{"error":"The contact record for beneficiary ... doesn\'t exist."}', source: 'sha-edi' }
// so neither the status code nor a message mentioning "OTP" tells success from failure.

const OTP_FAILURE_MESSAGE = /could not|failed|unable|error/i;
const DEFAULT_FAILURE = 'The OTP could not be sent.';

/**
 * Returns why an OTP send failed, or null if the response says the OTP was sent.
 * The reason is the service's own (e.g. SHA's) message where there is one.
 */
export function getOtpSendFailure(response: unknown): string | null {
  if (!response || typeof response !== 'object') {
    return 'No response from the OTP service.';
  }
  const { message, error } = response as { message?: unknown; error?: unknown };
  const text = typeof message === 'string' ? message : '';
  if (!error && text.includes('OTP') && !OTP_FAILURE_MESSAGE.test(text)) {
    return null;
  }
  return readableOtpError(error) || readableOtpError(message) || DEFAULT_FAILURE;
}

/** A thrown OTP request error, as the server's message where there is one. */
export function readableOtpRequestError(err: unknown): string {
  const body = (err as { responseBody?: { error?: unknown; message?: unknown } })?.responseBody;
  const fromBody = body ? readableOtpError(body.error) || readableOtpError(body.message) : '';
  const fromError = err instanceof Error ? err.message.replace(/^Request failed with \d+:\s*/i, '') : '';
  return fromBody || fromError || DEFAULT_FAILURE;
}

// `error` may be a plain string, an array, an object, or a JSON string wrapping { error: '...' }.
function readableOtpError(error: unknown): string {
  if (!error) {
    return '';
  }
  if (typeof error === 'string') {
    try {
      return readableOtpError(JSON.parse(error)) || error;
    } catch {
      return error;
    }
  }
  if (Array.isArray(error)) {
    return error.map(readableOtpError).filter(Boolean).join('; ');
  }
  if (typeof error === 'object') {
    const { error: inner, message } = error as { error?: unknown; message?: unknown };
    return readableOtpError(inner ?? message);
  }
  return String(error);
}
