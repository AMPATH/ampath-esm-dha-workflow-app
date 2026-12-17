import { getOtpSendFailure, readableOtpRequestError } from './otp-response';

describe('getOtpSendFailure', () => {
  it('reads the SHA reason from a 2xx failure response', () => {
    // Real /claims-otp reply (HTTP 201) for a beneficiary with no contact record.
    const response = {
      error:
        '{"error":"The contact record for beneficiary with CR id CR2920882748672-2 and contact id 0 doesn\'t exist."}',
      message: 'could not send the beneficiary OTP',
      details: ['could not send the beneficiary OTP: ...'],
      source: 'sha-edi',
    };
    expect(getOtpSendFailure(response)).toBe(
      "The contact record for beneficiary with CR id CR2920882748672-2 and contact id 0 doesn't exist.",
    );
  });

  it('treats a failure message without an error field as a failure', () => {
    expect(getOtpSendFailure({ message: 'could not send the beneficiary OTP' })).toBe(
      'could not send the beneficiary OTP',
    );
  });

  it('accepts a success message', () => {
    expect(getOtpSendFailure({ message: 'OTP sent successfully' })).toBeNull();
  });

  it('rejects an empty or unexpected response', () => {
    expect(getOtpSendFailure(undefined)).toBe('No response from the OTP service.');
    expect(getOtpSendFailure({})).toBe('The OTP could not be sent.');
  });
});

describe('readableOtpRequestError', () => {
  it('prefers the server message from a thrown fetch error', () => {
    const err = Object.assign(new Error('Server responded with 400'), {
      responseBody: { error: { message: 'Invalid intervention code' } },
    });
    expect(readableOtpRequestError(err)).toBe('Invalid intervention code');
  });

  it('strips the "Request failed with" prefix', () => {
    expect(readableOtpRequestError(new Error('Request failed with 500: SHA is unavailable'))).toBe(
      'SHA is unavailable',
    );
  });
});
