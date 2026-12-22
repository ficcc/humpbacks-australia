export const LABELS = ['Peer-reviewed study', 'Government or official data', 'Preliminary', 'News report'] as const;
export const TOPICS = {
  population: 'How many', migration: 'Migration', breeding: 'Breeding', feeding: 'Feeding', song: 'Song', threats: 'Threats', whaling: 'Whaling',
} as const;

export interface Fact {
  id: string;
  topic: keyof typeof TOPICS;
  headline: string;
  text: string;
  region: 'east' | 'west' | 'both';
  authors: string;
  year: number;
  title: string;
  url: string;
  /** The page, table or section of the source that supports the claim. */
  where: string;
  label: (typeof LABELS)[number];
  /** The day someone last opened the source and confirmed the claim. */
  checked: string;
}

export interface DataSource {
  id: string;
  name: string;
  use: string;
  credit: string;
  licence: string;
  licenceUrl: string;
  url: string;
}
