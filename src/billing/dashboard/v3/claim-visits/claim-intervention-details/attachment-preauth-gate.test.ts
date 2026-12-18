import { attachmentPreauthGate } from './required-documents';

describe('attachmentPreauthGate', () => {
  it('leaves attaching open when no preauth is needed', () => {
    expect(attachmentPreauthGate(false, '')).toBeNull();
  });

  it('leaves attaching open once the preauth is approved', () => {
    expect(attachmentPreauthGate(true, 'FINALISED')).toBeNull();
    expect(attachmentPreauthGate(true, 'approved')).toBeNull();
  });

  it('locks attaching until a preauth is raised', () => {
    expect(attachmentPreauthGate(true, '')).toEqual({
      locked: true,
      title: 'Preauth needed',
      message: 'Raise the preauth first. Documents can be attached once SHA approves it.',
      hint: 'raise it first',
      tone: 'neutral',
    });
  });

  it('locks attaching while the preauth is with SHA, or after it was turned down', () => {
    expect(attachmentPreauthGate(true, 'SUBMITTED')).toMatchObject({
      title: 'Preauth submitted',
      message: 'Waiting for SHA. Documents can be attached once SHA approves it.',
    });
    expect(attachmentPreauthGate(true, 'ACTIVE')?.title).toBe('Preauth submitted');
    expect(attachmentPreauthGate(true, 'REJECTED')).toMatchObject({
      title: 'Preauth rejected',
      hint: 'resubmit first',
      tone: 'error',
      message: 'Resubmit the preauth. Documents can be attached once SHA approves it.',
    });
  });

  it('waits while the preauth is being checked, and does not block when the check failed', () => {
    expect(attachmentPreauthGate(true, '', { loading: true })?.title).toBe('Checking the preauth…');
    expect(attachmentPreauthGate(true, '', { checkFailed: true })).toBeNull();
  });
});
