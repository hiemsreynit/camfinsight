/** The audio types the AI service reads, by file extension */
const READABLE = /\.(wav|mp3|m4a|ogg)$/i;
const SAMPLE_RATE = 16_000;

/**
 * The voice note as a file the AI service reads: an uploaded WAV, MP3, M4A or OGG as it is; a browser recording
 * (WebM/Opus in Chrome) or another type decoded and written as 16 kHz mono WAV (a minute is about 2 MB).
 */
export async function voiceFile(blob: Blob, name: string): Promise<File> {
  if (READABLE.test(name)) return blob instanceof File ? blob : new File([blob], name, { type: blob.type });
  const decoded = await new AudioContext().decodeAudioData(await blob.arrayBuffer());
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * SAMPLE_RATE), SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const mono = (await offline.startRendering()).getChannelData(0);
  return new File([wav(mono)], `${name.replace(/\.[^.]+$/, "") || "recording"}.wav`, { type: "audio/wav" });
}

/** 16-bit PCM WAV of mono samples in [-1, 1] */
function wav(samples: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (at: number, value: string) => [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 0x7fff, true));
  return buffer;
}
