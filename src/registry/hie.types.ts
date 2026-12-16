

export type PatientContactResult = {
  id: number;
  contactValue: string;
  contactType: string;
  isConfirmed: boolean;
  active: boolean;
};

export type PatientContactResponse = {
  count: number;
  results: PatientContactResult[];
};

export interface OTPWhitelistRequest {
  reasonType: string;
  reason: string;
  crId: string;
  attachments_file_blob: File;
  locationUuid: string;
}

export interface BiometricsStatus {
  devices: Array<{
    id: string;
    name: string;
    displayName: string;
    type: string;
  }>;
  workstationID: string;
  version: string;
  isAuthed: boolean;
}

export interface Authorization {
  token: string;
  status: string;
  authorizationType?: ('OTP' | 'SHA')[] | string[];
  guid?: string;
  authCode?: string;
  isOpen?: boolean;
  overallPreauthFinalised?: boolean;
  beneficiaryCode?: string;
  label?: string;
}
