import { type ClaimAttachment, type VisitIntervention } from '../../types';
import { latestClaimAttachment, requiredDocumentsFor } from './required-documents';

const attachment = (id: string, attachment_type: string, intervention_code = 'SHA-02-037'): ClaimAttachment =>
  ({ id, attachment_type, intervention_code, data: `file-${id}` }) as ClaimAttachment;

describe('latestClaimAttachment', () => {
  it('returns the last copy added when a document was changed', () => {
    const attachments = [
      attachment('1', 'PRESCRIPTION'),
      attachment('2', 'FINAL_BILL'),
      attachment('3', 'PRESCRIPTION'),
    ];
    expect(latestClaimAttachment(attachments, 'SHA-02-037', 'PRESCRIPTION')?.id).toBe('3');
  });

  it('matches the code and type whatever their case or spacing', () => {
    const attachments = [attachment('1', ' prescription ', 'sha-02-037')];
    expect(latestClaimAttachment(attachments, 'SHA-02-037', 'PRESCRIPTION')?.id).toBe('1');
  });

  it('ignores other interventions and missing documents', () => {
    const attachments = [attachment('1', 'PRESCRIPTION', 'SHA-01-001')];
    expect(latestClaimAttachment(attachments, 'SHA-02-037', 'PRESCRIPTION')).toBeUndefined();
    expect(latestClaimAttachment(undefined, 'SHA-02-037', 'PRESCRIPTION')).toBeUndefined();
  });
});

describe('requiredDocumentsFor', () => {
  it('links each required document to its newest copy', () => {
    const intervention = {
      intervention_code: 'SHA-02-037',
      applicable_document_types: ['PRESCRIPTION', 'CLAIM_FORM'],
    } as VisitIntervention;
    const docs = requiredDocumentsFor(intervention, [attachment('1', 'PRESCRIPTION'), attachment('2', 'PRESCRIPTION')]);
    expect(docs.map((d) => [d.docType, d.attached, d.attachment?.id])).toEqual([
      ['PRESCRIPTION', true, '2'],
      ['CLAIM_FORM', false, undefined],
    ]);
  });
});
