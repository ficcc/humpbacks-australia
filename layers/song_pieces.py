"""Cuts the 22 pieces of the travelling song from four recordings. Run by hand, never by the daily job:

    python -I layers/song_pieces.py FOLDER

FOLDER holds the recordings from Wikimedia Commons (see content/sources.json), named s001.oga, s002.oga, s003.oga and
s005.oga. Needs numpy, scipy, Pillow and ffmpeg. Writes site/src/song/pieces/*.mp3 and *.png, and site/src/song/pieces.json.
"""
import hashlib, json, site, subprocess, sys, tempfile
from pathlib import Path

sys.path.append(site.getusersitepackages())
import numpy as np
import scipy.io.wavfile as wavfile
import scipy.signal as signal
from PIL import Image

RATE = 22050
OUT = Path(__file__).resolve().parent.parent / 'site' / 'src' / 'song'
SHA1 = {
    's001': 'fbc31edac93365df0863342e583c3f4b03b41916', 's002': '9c64ef179c064ac617de648439ef1924f88e209c',
    's003': '5cf15cf7bc703d6e66ee5b3f35d6d9fbe9e2caba', 's005': '3dc0e5dce95564327987878130f7a29096ec7687',
}
# Where each piece starts and ends, in seconds. Letters are the study's themes; M is its M1.
PLACES = {
    'q': ('s002', dict(H=(4, 12.7), I=(21.6, 29.7), J=(39.7, 48.8), K=(56.7, 66.3), L=(68.7, 75.7), M=(78.9, 85.9))),
    'a': ('s001', dict(H=(2.4, 8.6), I=(19.5, 27.5), K=(62.2, 69.9), M=(73.2, 77.6))),
    'n': ('s003', dict(H=(3.7, 11.5), I=(21.1, 29.1), J=(41.6, 50.9), K=(62.7, 71.9), L=(75, 81.7), M=(85.5, 92.1))),
    'o': ('s005', dict(A=(.9, 9.8), B=(54.3, 61), C=(69.2, 74.2), D=(76.7, 82), E=(87.6, 96), F=(149, 157.2))),
}


def read(recording: Path, work: Path) -> np.ndarray:
    found = hashlib.sha1(recording.read_bytes()).hexdigest()
    if found != SHA1[recording.stem]:
        raise SystemExit(f'{recording.name} is not the recording we chose')
    wav = work / f'{recording.stem}.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', recording, '-ac', '1', '-ar', str(RATE), wav], check=True)
    return wavfile.read(wav)[1] / 32768


def without_background(sound: np.ndarray, faint: bool) -> np.ndarray:
    """Takes away steady noise: gently for clean recordings, harder for the faint one from Antarctica."""
    top, strength, least = (3400, 2.2, .12) if faint else (7000, 1.2, .25)
    sound = signal.sosfiltfilt(signal.butter(4, [90, top], 'band', fs=RATE, output='sos'), sound)
    _, _, parts = signal.stft(sound, RATE, nperseg=1024, noverlap=768)
    size = np.abs(parts)
    keep = np.clip((size - strength * np.median(size, axis=1, keepdims=True)) / (size + 1e-9), least, 1)
    return signal.istft(parts * signal.medfilt2d(keep, (3, 5)), RATE, nperseg=1024, noverlap=768)[1]


def evened(piece: np.ndarray) -> np.ndarray:
    """The same loudness for every piece, with no click at either end."""
    level = np.sqrt(np.convolve(piece ** 2, np.ones(1103) / 1103, 'same'))
    piece = np.tanh(piece * 10 ** (-10 / 20) / np.percentile(level, 96) * 1.15) * .8
    fade = int(.12 * RATE)
    piece[:fade] *= np.linspace(0, 1, fade)
    piece[-fade:] *= np.linspace(1, 0, fade)
    return piece


def picture(piece: np.ndarray, faint: bool) -> Image.Image:
    """The sound drawn from left to right, 120 to 3000 Hz, higher sounds higher up."""
    freq, _, power = signal.spectrogram(piece, RATE, nperseg=1024, noverlap=1024 - 221)
    power = 10 * np.log10(power + 1e-12)
    rows = np.geomspace(120, 3000, 72)
    power = np.array([np.interp(rows, freq, column) for column in power.T]).T
    power -= np.percentile(power, 45, axis=1, keepdims=True)
    top = np.percentile(power, 99.6)
    ink = np.clip((power - top * (.24 if faint else .32)) / (top * .55), 0, 1) ** .75
    ink = Image.fromarray((ink[::-1] * 255).astype('uint8')).resize((round(len(piece) / RATE * 52), 144), Image.BICUBIC)
    return Image.merge('LA', (Image.new('L', ink.size, 255), ink))


def main(folder: Path) -> None:
    (OUT / 'pieces').mkdir(parents=True, exist_ok=True)
    pieces = {}
    with tempfile.TemporaryDirectory() as made:
        work = Path(made)
        for place, (recording, cuts) in PLACES.items():
            sound = without_background(read(folder / f'{recording}.oga', work), faint=place == 'a')
            for letter, (start, end) in cuts.items():
                name = place + letter
                piece = evened(sound[int(start * RATE):int(end * RATE)].copy())
                wavfile.write(work / 'piece.wav', RATE, (piece * 32767).astype('int16'))
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', work / 'piece.wav', '-b:a', '56k', '-map_metadata', '-1',
                                '-id3v2_version', '0', '-fflags', '+bitexact', OUT / 'pieces' / f'{name}.mp3'], check=True)
                # The first two recordings are quieter behind the song, so more of their detail can be drawn.
                picture(piece, faint=place in 'qa').save(OUT / 'pieces' / f'{name}.png', optimize=True)
                blocks = piece[:len(piece) // 1102 * 1102].reshape(-1, 1102)
                loud = [round(float(min(1, x)), 2) for x in np.sqrt((blocks ** 2).mean(1)) / .2]
                pieces[name] = dict(seconds=round(end - start, 2), loud=loud)
    (OUT / 'pieces.json').write_text(json.dumps(pieces, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
