/** Prints what the forecast's sums give on real data, to compare with the design. Run by hand: npx tsx scripts/forecast-parity.ts <data folder> */
import { readStored } from '../collector/store.ts';
import { countWeeks, forecast, PLACE_IDS, PLACES, says, score, WEEKS } from '../shared/forecast.ts';

const stored = readStored(process.argv[2]!);
if (!stored) throw new Error('no data in that folder');
const today = stored.sightings.reduce((max, s) => (s.date > max ? s.date : max), '');
const weeks = countWeeks(stored.sightings, today);
const next = forecast(weeks, 2027);
console.log('2027 chances', next.chances.map((c) => c.toFixed(2)).join(', '));
for (const p of PLACE_IDS) console.log(says(next, p).map((yes) => (yes ? '#' : '.')).join(''), PLACES[p].name);

const all = Array<boolean>(WEEKS).fill(true);
const rounds = PLACE_IDS.flatMap((p) => [2021, 2022, 2023, 2024, 2025, 2026].map((y) => {
  const reports = weeks[p][y]!;
  return { ours: score(says(forecast(weeks, y), p), reports, all), copy: score(weeks[p][y - 1]!.map((n) => n > 0), reports, all) };
}));
const mean = (of: (r: (typeof rounds)[number]) => number) => (rounds.reduce((sum, r) => sum + of(r), 0) / rounds.length).toFixed(1);
console.log(`ours ${mean((r) => r.ours)}, copying ${mean((r) => r.copy)}, better ${rounds.filter((r) => r.ours > r.copy).length}, same ${rounds.filter((r) => r.ours === r.copy).length}, worse ${rounds.filter((r) => r.ours < r.copy).length}`);
