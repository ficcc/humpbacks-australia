export type Source = 'inat' | 'happywhale';
export type Licence = 'cc0' | 'cc-by' | 'cc-by-sa' | 'cc-by-nc' | 'cc-by-nc-sa';

/** The only sighting fields this project stores. Adding one is a privacy decision: see the design, section 4.3. */
export interface Sighting {
  source: Source;
  id: string;
  /** YYYY-MM-DD */
  date: string;
  lat: number;
  lon: number;
  accuracyM: number | null;
  /** The source hid the exact position on purpose. */
  blurred: boolean;
  licence: Licence;
  /** Happywhale's ID for a recognised whale. */
  whale?: string;
}

export type Encounter = Omit<Sighting, 'source' | 'whale'>;
export type Position = Pick<Sighting, 'lat' | 'lon' | 'accuracyM' | 'blurred'>;

export interface SourceStatus {
  lastChecked: string;
  lastSuccess: string;
  newestRecord: string;
  count: number;
  whales?: number;
  /** The source's own published date, when it has one. */
  published?: string;
  fetchedAt: string;
}

export interface Status {
  sources: Partial<Record<Source, SourceStatus>>;
}

export interface DataIndex {
  years: Record<string, number>;
  status: Status;
}

export type Ring = [lon: number, lat: number][];

export interface Track {
  tag: string;
  start: string;
  end: string;
  days: [date: string, lon: number, lat: number][];
}

export interface Area {
  behaviour: string;
  mapped: string;
  rings: Ring[];
}
