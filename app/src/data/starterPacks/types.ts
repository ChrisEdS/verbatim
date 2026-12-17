export type StarterLicense = 'cc0' | 'gpl-3.0';

export interface StarterPrompt {
  id: string;
  title: string;
  content: string;
  license: StarterLicense;
  sourceUrl: string;
  licenseNote: string;
  tags?: string[];
  category?: string;
}
