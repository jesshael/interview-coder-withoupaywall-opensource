import type { AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

const MODEL_ID = "onnx-community/whisper-large-v3-turbo";

let transcriberPromise: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

async function createTranscriber(): Promise<AutomaticSpeechRecognitionPipeline> {
  const { env, pipeline } = await import("@huggingface/transformers");
  env.allowRemoteModels = true;
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  env.backends.onnx.wasm.proxy = true;

  return pipeline("automatic-speech-recognition", MODEL_ID, {
    dtype: "q8",
  });
}

export function loadLocalWhisper(): Promise<AutomaticSpeechRecognitionPipeline> {
  if (!transcriberPromise) {
    transcriberPromise = createTranscriber().catch((error: unknown) => {
      transcriberPromise = null;
      throw error;
    });
  }

  return transcriberPromise;
}

export async function transcribeAudioChunk(
  audio: Float32Array,
  sampleRate: number,
): Promise<string> {
  const transcriber = await loadLocalWhisper();
  const targetRate = 16_000;
  let samples = audio;
  if (sampleRate !== targetRate) {
    const outputLength = Math.floor((audio.length * targetRate) / sampleRate);
    samples = new Float32Array(outputLength);
    const ratio = sampleRate / targetRate;
    for (let index = 0; index < outputLength; index++) {
      const sourceIndex = index * ratio;
      const left = Math.floor(sourceIndex);
      const right = Math.min(left + 1, audio.length - 1);
      const fraction = sourceIndex - left;
      samples[index] = audio[left] * (1 - fraction) + audio[right] * fraction;
    }
  }

  const result = await transcriber(samples, { task: "transcribe" });

  if (result.text.trim()) {
    return result.text.trim();
  }
  return "";
}
