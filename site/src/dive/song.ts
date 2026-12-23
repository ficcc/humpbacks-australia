import { byId, say } from '../dom.ts';
import { clamp, fitCanvas } from './canvas.ts';
import type { Activity } from './dive.ts';
import track from './song.json' with { type: 'json' };

export interface Loudness { seconds: number; step: number; loud: number[] }
export const loudAt = (seconds: number, { step, loud }: Loudness): number => (seconds < 0 ? 0 : loud[Math.floor(seconds / step + 1e-6)] ?? 0);

const VOLUME = 0.7;

export function mountSong(): Activity & { loud(): number } {
  const button = byId('sing');
  const problem = byId('song-problem');
  const trace = byId<HTMLCanvasElement>('trace');
  let audio: HTMLAudioElement | null = null;
  let playing = false;

  /** The whole recording as a shape, filled in as far as it has played. */
  function draw(): void {
    const { ctx, w, h } = fitCanvas(trace);
    ctx.clearRect(0, 0, w, h);
    const bars = Math.max(1, Math.floor(w / 5));
    const played = playing && audio ? audio.currentTime / track.seconds : 0;
    for (let i = 0; i < bars; i++) {
      const tall = Math.max(2, clamp(loudAt((i / bars) * track.seconds, track)) * h * 0.95);
      ctx.fillStyle = i / bars < played ? '#ffb087' : '#6f9c9b';
      ctx.fillRect(i * 5, (h - tall) / 2, 3, tall);
    }
  }
  function stop(): void {
    playing = false;
    audio?.pause();
    button.textContent = 'Play the song';
    draw();
  }
  function fail(): void {
    if (!playing) return;
    stop();
    say(problem, 'The song could not be played. Check your connection, then try again.');
  }
  function play(): void {
    if (!audio) {
      audio = new Audio();
      audio.volume = VOLUME;
      audio.addEventListener('timeupdate', () => { if (playing) draw(); });
      audio.addEventListener('ended', stop);
      audio.addEventListener('error', fail);
      // A phone call or a media key can pause it too.
      audio.addEventListener('pause', () => { if (playing && audio!.paused) stop(); });
    }
    // Set again each time, so a failed download can be retried.
    if (audio.error || !audio.src) audio.src = new URL('./song.mp3', import.meta.url).href;
    audio.currentTime = 0;
    playing = true;
    button.textContent = 'Stop';
    say(problem, '');
    // Stopping before it has loaded is not a problem.
    audio.play().catch((error: Error) => { if (error.name !== 'AbortError') fail(); });
  }
  button.addEventListener('click', () => { if (playing) stop(); else play(); });
  new ResizeObserver(draw).observe(trace);
  return {
    active(on) { if (!on && playing) stop(); },
    loud: () => (playing && audio ? loudAt(audio.currentTime, track) : 0),
  };
}
