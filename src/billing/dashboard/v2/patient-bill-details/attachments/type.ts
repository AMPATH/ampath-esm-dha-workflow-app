

export interface GeneratedDocument {
  id: string;
  name: string;
  generated: boolean;
  uploaded?: boolean;
  file?: File;
  url?: string;
}
