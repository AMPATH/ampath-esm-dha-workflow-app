export interface GeneratedDocument {
  id: string;
  name: string;
  generated: boolean;
  uploaded?: boolean;
  /** That upload changed a copy the claim already had. */
  replaced?: boolean;
  file?: File;
  url?: string;
}
