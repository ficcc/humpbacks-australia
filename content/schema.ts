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

/** The games of the story, in the order they are met. */
export const DEPTHS = ['size', 'breath', 'lunch', 'song', 'tails'] as const;
export type Depth = (typeof DEPTHS)[number];

export interface DiveFact {
  id: string;
  /** What the source tells us, in words a child can read. */
  text: string;
  authors: string;
  /** Left out for web pages with no date. */
  year?: number;
  title: string;
  url: string;
  where: string;
  label: (typeof LABELS)[number];
  checked: string;
}

/** `ours` owns up to numbers and drawings that are ours, not a scientist's. */
export interface Sourced { facts: DiveFact[]; ours?: string }
export type DiveContent = Record<Depth, Sourced>;

/** The parts of the story told over the map, in order. */
export const STORY_STEPS = ['tag', 'south', 'eden', 'ocean', 'race', 'ice', 'silence', 'back'] as const;
export type StoryStep = (typeof STORY_STEPS)[number];
export type StoryContent = Record<StoryStep, Sourced>;

/** The parts of the 3D whale, in the order they are met. */
export const PARTS = ['blowholes', 'bumps', 'mouth', 'eye', 'throat', 'flippers', 'hump', 'tail'] as const;
export type Part = (typeof PARTS)[number];
export type WhaleContent = Record<Part, Sourced>;

/** The steps of the travelling song, in order. */
export const TRAVEL_STEPS = ['first', 'south', 'back', 'mystery', 'mix'] as const;
export type TravelStep = (typeof TRAVEL_STEPS)[number];
export type TravelContent = Record<TravelStep, Sourced>;

/** Our own sums from one day's reports. Not a study, so kept apart from the facts. */
export interface CalendarFinding {
  whales: number;
  /** Two of one whale's years at a place, with none seen between. */
  pairs: number;
  /** Days between a whale's first days in two of its years, in the middle case. */
  same: number;
  /** The same, for different whales. */
  others: number;
}
export interface TripFinding { trips: number; days: number; /** Half the trips took from this long... */ low: number; /** ...to this long. */ high: number }
export interface Findings {
  /** The day the data was collected. */
  date: string;
  calendar: Record<'hervey-bay' | 'gold-coast', CalendarFinding>;
  trips: Record<'gold-coast' | 'sydney' | 'eden', TripFinding>;
}
export const OUR_OWN = 'Our own sums';
