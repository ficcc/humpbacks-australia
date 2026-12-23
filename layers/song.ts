/** Measures how loud the whale song is, ten times a second, so the page can show it. Needs ffmpeg. Run by hand: npx tsx layers/song.ts */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const RATE = 8000;
const STEP = 0.1;
const pcm = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', 'site/src/dive/song.mp3', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], { maxBuffer: 1 << 26 });
const samples = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 2);
const size = RATE * STEP;
const level = Array.from({ length: Math.ceil(samples.length / size) }, (_, i) => {
  const part = samples.subarray(i * size, (i + 1) * size);
  return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length);
});
const most = Math.max(...level);
// The square root keeps quiet notes visible beside loud ones.
const loud = level.map((v) => Number(Math.sqrt(v / most).toFixed(2)));
writeFileSync('site/src/dive/song.json', `${JSON.stringify({ seconds: Number((samples.length / RATE).toFixed(2)), step: STEP, loud })}\n`);
console.log(`${loud.length} steps`);
