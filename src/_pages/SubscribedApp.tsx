// file: src/components/SubscribedApp.tsx
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import Queue from "../_pages/Queue";
import Solutions from "../_pages/Solutions";
import { useToast } from "../contexts/toast";
import { loadLocalWhisper, transcribeAudioChunk } from "../utils/localWhisper";
import type { InputMode } from "../types/electron";
import type { ExtractedProblem } from "../types/solutions";

interface SubscribedAppProps {
  credits: number;
  currentLanguage: string;
  setLanguage: (language: string) => void;
}

const SubscribedApp: React.FC<SubscribedAppProps> = ({ credits, currentLanguage, setLanguage }) => {
  const queryClient = useQueryClient();
  const [view, setView] = useState<"queue" | "solutions" | "debug">("queue");
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isHeadphonesListening, setIsHeadphonesListening] = useState(false);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [inputMode, setInputMode] = useState<InputMode>("image");
  const [extractedProblem, setExtractedProblem] = useState<ExtractedProblem | null>(null);
  const [isReadingImage, setIsReadingImage] = useState(false);
  const inputModeRequestRef = useRef(0);
  const voiceTranscriptRef = useRef("");
  const extractedProblemRef = useRef<ExtractedProblem | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sampleRateRef = useRef(16_000);
  const microphoneSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const microphoneStreamRef = useRef<MediaStream | null>(null);
  const systemAudioSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const audioProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const pendingSamplesRef = useRef(new Float32Array(0));
  const transcriptionQueueRef = useRef<Float32Array[]>([]);
  const systemAudioStreamRef = useRef<MediaStream | null>(null);
  const activeAudioModeRef = useRef<"microphone" | "headphones" | null>(null);
  const audioGenerationRef = useRef(0);
  const discardCurrentAudioRef = useRef(false);
  const hasInitialTranscriptionChunkRef = useRef(false);
  const processingQueueRef = useRef(false);
  const transcriptionPromiseRef = useRef<Promise<void> | null>(null);
  const modelFailedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();

  useEffect(() => {
    const requestId = inputModeRequestRef.current;
    window.electronAPI
      .getConfig()
      .then((config) => {
        const mode = config.inputMode || "image";
        if (requestId !== inputModeRequestRef.current) {
          return;
        }
        setInputMode(mode);
      })
      .catch((error: unknown) => {
        console.error("Failed to load input mode:", error);
        showToast(
          "Settings error",
          error instanceof Error ? error.message : "Failed to load input mode",
          "error",
        );
      });
  }, [showToast]);

  const updateInputMode = useCallback(
    async (mode: InputMode) => {
      const requestId = ++inputModeRequestRef.current;
      setInputMode(mode);

      try {
        const updatedConfig = await window.electronAPI.updateConfig({ inputMode: mode });
        if (updatedConfig.inputMode !== mode) {
          throw new Error("The input mode could not be saved.");
        }
      } catch (error) {
        console.error("Failed to save input mode:", error);
        showToast(
          "Settings error",
          error instanceof Error ? error.message : "Failed to save input mode",
          "error",
        );
      }
    },
    [showToast],
  );

  const updateVoiceTranscript = useCallback(
    (transcript: string) => {
      voiceTranscriptRef.current = transcript;
      setVoiceTranscript(transcript);
      void window.electronAPI
        .setVoiceTranscript(transcript)
        .then((result) => {
          if (!result.success) {
            showToast("Microphone error", result.error || "Failed to save transcript", "error");
          }
        })
        .catch((error: unknown) => {
          console.error("Failed to update voice transcript:", error);
          showToast(
            "Microphone error",
            error instanceof Error ? error.message : String(error),
            "error",
          );
        });
    },
    [showToast],
  );

  const mergeTranscript = (existingText: string, newText: string): string => {
    const existingWords = existingText.trim().split(/\s+/).filter(Boolean);
    const newWords = newText.trim().split(/\s+/).filter(Boolean);
    const normalize = (word: string) => word.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    const maxOverlap = Math.min(12, existingWords.length, newWords.length);

    for (let overlap = maxOverlap; overlap > 0; overlap--) {
      const existingTail = existingWords.slice(-overlap).map(normalize);
      const newHead = newWords.slice(0, overlap).map(normalize);
      if (existingTail.every((word, index) => word === newHead[index])) {
        return [...existingWords, ...newWords.slice(overlap)].join(" ");
      }
    }

    return [...existingWords, ...newWords].join(" ");
  };

  const drainTranscriptionQueue = (): Promise<void> => {
    if (processingQueueRef.current) {
      return transcriptionPromiseRef.current || Promise.resolve();
    }
    if (modelFailedRef.current) return Promise.resolve();

    processingQueueRef.current = true;
    const transcriptionPromise = (async () => {
      try {
        while (transcriptionQueueRef.current.length > 0) {
          const samples = transcriptionQueueRef.current.shift();
          if (!samples) continue;

          const generation = audioGenerationRef.current;
          setIsTranscribing(true);
          const text = await transcribeAudioChunk(samples, sampleRateRef.current);
          if (
            text &&
            !discardCurrentAudioRef.current &&
            generation === audioGenerationRef.current
          ) {
            updateVoiceTranscript(mergeTranscript(voiceTranscriptRef.current, text));
          }
        }
      } catch (error: unknown) {
        modelFailedRef.current = true;
        transcriptionQueueRef.current = [];
        pendingSamplesRef.current = new Float32Array(0);
        const message = error instanceof Error ? error.message : String(error);
        console.error("Local Whisper transcription failed:", error);
        const errorDetails = {
          mode: activeAudioModeRef.current || "microphone",
          name: error instanceof Error ? error.name : "UnknownError",
          message,
          stack: error instanceof Error ? error.stack : undefined,
        };
        void window.electronAPI.logWhisperError(errorDetails).catch((logError: unknown) => {
          console.error("Failed to write Whisper error log:", logError);
        });
        showToast(
          "Local transcription failed",
          `Could not transcribe audio locally: ${message}`,
          "error",
        );
        void stopAudioCapture(true);
      } finally {
        setIsTranscribing(false);
        processingQueueRef.current = false;
        transcriptionPromiseRef.current = null;
        if (transcriptionQueueRef.current.length > 0 && !modelFailedRef.current) {
          void drainTranscriptionQueue();
        }
      }
    })();
    transcriptionPromiseRef.current = transcriptionPromise;
    return transcriptionPromise;
  };

  const waitForTranscriptionQueue = async () => {
    while (
      !modelFailedRef.current &&
      (processingQueueRef.current || transcriptionQueueRef.current.length > 0)
    ) {
      if (!processingQueueRef.current) {
        void drainTranscriptionQueue();
      }
      await transcriptionPromiseRef.current;
    }
  };

  const enqueueAudioSamples = (newSamples: Float32Array) => {
    const pending = pendingSamplesRef.current;
    const combined = new Float32Array(pending.length + newSamples.length);
    combined.set(pending);
    combined.set(newSamples, pending.length);

    const sampleRate = sampleRateRef.current;
    const initialSegmentLength = sampleRate * 4;
    const segmentLength = sampleRate * 6;
    const overlapLength = sampleRate;
    let offset = 0;

    if (!hasInitialTranscriptionChunkRef.current) {
      if (combined.length < initialSegmentLength) {
        pendingSamplesRef.current = combined;
        return;
      }

      transcriptionQueueRef.current.push(combined.slice(0, initialSegmentLength));
      hasInitialTranscriptionChunkRef.current = true;
      offset = initialSegmentLength - overlapLength;
    }

    while (combined.length - offset >= segmentLength) {
      transcriptionQueueRef.current.push(combined.slice(offset, offset + segmentLength));
      offset += segmentLength - overlapLength;
    }

    pendingSamplesRef.current = combined.slice(offset);
    void drainTranscriptionQueue();
  };

  const stopAudioCapture = async (discardPending = false) => {
    activeAudioModeRef.current = null;
    if (discardPending) {
      audioGenerationRef.current++;
      discardCurrentAudioRef.current = true;
    }
    const processor = audioProcessorRef.current;
    const context = audioContextRef.current;
    if (!discardPending && pendingSamplesRef.current.length > 0) {
      transcriptionQueueRef.current.push(pendingSamplesRef.current);
    }
    pendingSamplesRef.current = new Float32Array(0);

    if (processor) {
      processor.onaudioprocess = null;
      processor.disconnect();
      audioProcessorRef.current = null;
    }
    microphoneSourceRef.current?.disconnect();
    microphoneSourceRef.current = null;
    systemAudioSourceRef.current?.disconnect();
    systemAudioSourceRef.current = null;
    microphoneStreamRef.current?.getTracks().forEach((track) => track.stop());
    microphoneStreamRef.current = null;
    systemAudioStreamRef.current?.getTracks().forEach((track) => track.stop());
    systemAudioStreamRef.current = null;
    audioContextRef.current = null;
    if (context && context.state !== "closed") {
      await context.close();
    }

    setIsListening(false);
    setIsHeadphonesListening(false);
    if (discardPending) {
      transcriptionQueueRef.current = [];
    } else {
      discardCurrentAudioRef.current = false;
      void drainTranscriptionQueue();
    }
  };

  const startAudioCapture = async (mode: "microphone" | "headphones") => {
    try {
      modelFailedRef.current = false;
      audioGenerationRef.current++;
      discardCurrentAudioRef.current = false;
      pendingSamplesRef.current = new Float32Array(0);
      transcriptionQueueRef.current = [];
      hasInitialTranscriptionChunkRef.current = false;
      setIsModelLoading(true);

      let captureStream: MediaStream;
      if (mode === "microphone") {
        captureStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        microphoneStreamRef.current = captureStream;
      } else {
        if (!window.electronAPI.authorizeHeadphoneCapture()) {
          throw new Error("Could not authorize headphone audio capture.");
        }
        captureStream = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: true,
        });
        captureStream.getVideoTracks().forEach((track) => track.stop());
        if (captureStream.getAudioTracks().length === 0) {
          captureStream.getTracks().forEach((track) => track.stop());
          throw new Error(
            "System audio capture is unavailable. Use a supported Windows version with audio loopback enabled.",
          );
        }
        systemAudioStreamRef.current = captureStream;
      }

      const context = new AudioContext({ sampleRate: 16_000 });
      audioContextRef.current = context;
      sampleRateRef.current = context.sampleRate;
      await context.resume();
      const source = context.createMediaStreamSource(captureStream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      if (mode === "microphone") {
        microphoneSourceRef.current = source;
      } else {
        systemAudioSourceRef.current = source;
      }
      audioProcessorRef.current = processor;
      processor.onaudioprocess = (event) => {
        const output = event.outputBuffer.getChannelData(0);
        output.fill(0);
        if (activeAudioModeRef.current === mode) {
          const input = event.inputBuffer.getChannelData(0);
          let sumSquares = 0;
          for (let index = 0; index < input.length; index++) {
            sumSquares += input[index] * input[index];
          }
          setAudioLevel(Math.sqrt(sumSquares / input.length));
          enqueueAudioSamples(new Float32Array(input));
        }
      };
      source.connect(processor);
      processor.connect(context.destination);

      activeAudioModeRef.current = mode;
      setAudioLevel(0);
      setIsListening(mode === "microphone");
      setIsHeadphonesListening(mode === "headphones");
      void loadLocalWhisper()
        .catch((error: unknown) => {
          if (modelFailedRef.current) return;
          modelFailedRef.current = true;
          console.error("Failed to load local Whisper model:", error);
          const message = error instanceof Error ? error.message : String(error);
          const errorDetails = {
            mode,
            name: error instanceof Error ? error.name : "UnknownError",
            message,
            stack: error instanceof Error ? error.stack : undefined,
          };
          void window.electronAPI.logWhisperError(errorDetails).catch((logError: unknown) => {
            console.error("Failed to write Whisper error log:", logError);
          });
          void stopAudioCapture(true);
          showToast(
            "Whisper model unavailable",
            `Could not load the local speech model: ${message}`,
            "error",
          );
        })
        .finally(() => setIsModelLoading(false));
    } catch (error: unknown) {
      await stopAudioCapture(true);
      setIsModelLoading(false);
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Failed to start ${mode} audio capture:`, error);
      const errorName = error instanceof Error ? error.name : "UnknownError";
      const errorStack = error instanceof Error ? error.stack : undefined;
      void window.electronAPI
        .logAudioCaptureError({
          mode,
          name: errorName,
          message,
          stack: errorStack,
        })
        .catch((logError: unknown) => {
          console.error("Failed to write audio capture error log:", logError);
        });
      showToast(
        mode === "microphone" ? "Microphone error" : "Headphone audio error",
        `${errorName}: ${message}`,
        "error",
      );
    }
  };

  const toggleAudioCapture = useCallback(
    (mode: "microphone" | "headphones") => {
      if (activeAudioModeRef.current === mode) {
        void stopAudioCapture();
        return;
      }
      if (activeAudioModeRef.current) {
        void stopAudioCapture().then(async () => {
          await waitForTranscriptionQueue();
          startAudioCapture(mode);
        });
        return;
      }
      void startAudioCapture(mode);
    },
    [showToast, updateVoiceTranscript],
  );

  const toggleMicrophone = useCallback(
    () => toggleAudioCapture("microphone"),
    [toggleAudioCapture],
  );
  const toggleHeadphones = useCallback(
    () => toggleAudioCapture("headphones"),
    [toggleAudioCapture],
  );

  const handlePasteQuestionText = useCallback(
    async (clipboardText: string) => {
      if (!clipboardText) {
        showToast("Clipboard empty", "Copy the question text first, then press Ctrl+W.", "neutral");
        return;
      }

      setView("queue");
      extractedProblemRef.current = null;
      setExtractedProblem(null);
      await updateInputMode("text");
      const existingTranscript = voiceTranscriptRef.current.trim();
      const updatedTranscript = existingTranscript
        ? `${existingTranscript}\n${clipboardText}`
        : clipboardText;
      updateVoiceTranscript(updatedTranscript);
      showToast("Question text added", "Press Ctrl+Enter to get an answer.", "success");
    },
    [showToast, updateInputMode, updateVoiceTranscript],
  );

  const pasteQuestionFromClipboard = useCallback(async () => {
    try {
      const clipboardText = await window.electronAPI.getQuestionClipboardText();
      await handlePasteQuestionText(clipboardText);
    } catch (error: unknown) {
      console.error("Failed to read question text from clipboard:", error);
      showToast("Clipboard error", error instanceof Error ? error.message : String(error), "error");
    }
  }, [handlePasteQuestionText, showToast]);

  const solveWithVoice = useCallback(async () => {
    try {
      if (activeAudioModeRef.current) {
        await stopAudioCapture();
      }
      await waitForTranscriptionQueue();
      if (modelFailedRef.current) return;

      const transcriptResult = await window.electronAPI.setVoiceTranscript(
        voiceTranscriptRef.current,
      );
      if (!transcriptResult.success) {
        throw new Error(transcriptResult.error || "Failed to save the voice transcript.");
      }

      if (extractedProblemRef.current) {
        const result = await window.electronAPI.triggerSolveExtracted(extractedProblemRef.current);
        if (!result.success) {
          throw new Error(result.error || "Failed to solve the extracted question.");
        }
        return;
      }

      const screenshots = await window.electronAPI.getScreenshots();
      if (screenshots.length > 0 && inputMode !== "text") {
        showToast(
          "Read image first",
          "Press Ctrl+T to extract the question before generating a solution.",
          "neutral",
        );
        return;
      }

      const result = await window.electronAPI.triggerProcessScreenshots();
      if (!result.success) {
        throw new Error(result.error || "Failed to process the problem.");
      }
    } catch (error: unknown) {
      console.error("Failed to process dictated problem:", error);
      showToast(
        "Processing failed",
        error instanceof Error ? error.message : String(error),
        "error",
      );
    }
  }, [inputMode, showToast]);

  const updateExtractedProblem = useCallback((updates: Partial<ExtractedProblem>) => {
    const current = extractedProblemRef.current;
    if (!current) return;

    const updated = { ...current, ...updates };
    extractedProblemRef.current = updated;
    setExtractedProblem(updated);
  }, []);

  const readImage = useCallback(async () => {
    try {
      if (activeAudioModeRef.current) {
        await stopAudioCapture();
      }
      await waitForTranscriptionQueue();
      if (modelFailedRef.current) return;

      const transcriptResult = await window.electronAPI.setVoiceTranscript(
        voiceTranscriptRef.current,
      );
      if (!transcriptResult.success) {
        throw new Error(transcriptResult.error || "Failed to save the voice transcript.");
      }

      extractedProblemRef.current = null;
      setExtractedProblem(null);
      setIsReadingImage(true);
      const result = await window.electronAPI.triggerReadImage();
      if (!result.success) {
        throw new Error(result.error || "Failed to read the image.");
      }
    } catch (error: unknown) {
      console.error("Failed to read image:", error);
      showToast(
        "Image reading failed",
        error instanceof Error ? error.message : String(error),
        "error",
      );
    } finally {
      setIsReadingImage(false);
    }
  }, [showToast]);

  useEffect(() => {
    const unsubscribeToggle = window.electronAPI.onToggleMicrophone(toggleMicrophone);
    const unsubscribeHeadphones = window.electronAPI.onToggleHeadphones(toggleHeadphones);
    const unsubscribePaste = window.electronAPI.onPasteQuestionText(handlePasteQuestionText);
    const unsubscribeSolve = window.electronAPI.onSolveWithVoice(solveWithVoice);
    const unsubscribeReadImage = window.electronAPI.onReadImage(readImage);
    void window.electronAPI
      .getVoiceTranscript()
      .then((transcript) => {
        voiceTranscriptRef.current = transcript;
        setVoiceTranscript(transcript);
      })
      .catch((error: unknown) => {
        console.error("Failed to load voice transcript:", error);
      });

    return () => {
      unsubscribeToggle();
      unsubscribeHeadphones();
      unsubscribePaste();
      unsubscribeSolve();
      unsubscribeReadImage();
      void stopAudioCapture(true);
    };
  }, [handlePasteQuestionText, readImage, solveWithVoice, toggleHeadphones, toggleMicrophone]);

  // Let's ensure we reset queries etc. if some electron signals happen
  useEffect(() => {
    const cleanup = window.electronAPI.onResetView(() => {
      voiceTranscriptRef.current = "";
      setVoiceTranscript("");
      extractedProblemRef.current = null;
      setExtractedProblem(null);
      setIsModelLoading(false);
      void stopAudioCapture(true);
      queryClient.invalidateQueries({
        queryKey: ["screenshots"],
      });
      queryClient.invalidateQueries({
        queryKey: ["problem_statement"],
      });
      queryClient.invalidateQueries({
        queryKey: ["solution"],
      });
      queryClient.invalidateQueries({
        queryKey: ["new_solution"],
      });
      setView("queue");
    });

    return () => {
      cleanup();
    };
  }, []);

  // Dynamically update the window size
  useEffect(() => {
    if (!containerRef.current) return;

    const updateDimensions = () => {
      if (!containerRef.current) return;
      const height = containerRef.current.scrollHeight || 600;
      const width = containerRef.current.scrollWidth || 800;
      window.electronAPI?.updateContentDimensions({ width, height });
    };

    // Force initial dimension update immediately
    updateDimensions();

    // Set a fallback timer to ensure dimensions are set even if content isn't fully loaded
    const fallbackTimer = setTimeout(() => {
      window.electronAPI?.updateContentDimensions({ width: 800, height: 600 });
    }, 500);

    const resizeObserver = new ResizeObserver(updateDimensions);
    resizeObserver.observe(containerRef.current);

    // Also watch DOM changes
    const mutationObserver = new MutationObserver(updateDimensions);
    mutationObserver.observe(containerRef.current, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });

    // Do another update after a delay to catch any late-loading content
    const delayedUpdate = setTimeout(updateDimensions, 1000);

    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      clearTimeout(fallbackTimer);
      clearTimeout(delayedUpdate);
    };
  }, [view]);

  // Listen for events that might switch views or show errors
  useEffect(() => {
    const cleanupFunctions = [
      window.electronAPI.onSolutionStart(() => {
        setView("solutions");
      }),
      window.electronAPI.onUnauthorized(() => {
        queryClient.removeQueries({
          queryKey: ["screenshots"],
        });
        queryClient.removeQueries({
          queryKey: ["solution"],
        });
        queryClient.removeQueries({
          queryKey: ["problem_statement"],
        });
        setView("queue");
      }),
      window.electronAPI.onResetView(() => {
        queryClient.removeQueries({
          queryKey: ["screenshots"],
        });
        queryClient.removeQueries({
          queryKey: ["solution"],
        });
        queryClient.removeQueries({
          queryKey: ["problem_statement"],
        });
        setView("queue");
      }),
      window.electronAPI.onResetView(() => {
        queryClient.setQueryData(["problem_statement"], null);
      }),
      window.electronAPI.onScreenshotTaken(() => {
        extractedProblemRef.current = null;
        setExtractedProblem(null);
      }),
      window.electronAPI.onProblemExtracted((data: ExtractedProblem) => {
        if (view === "queue") {
          extractedProblemRef.current = data;
          setExtractedProblem(data);
          queryClient.invalidateQueries({
            queryKey: ["problem_statement"],
          });
          queryClient.setQueryData(["problem_statement"], data);
        }
      }),
      window.electronAPI.onSolutionError((error: string) => {
        showToast("Error", error, "error");
      }),
    ];
    return () => cleanupFunctions.forEach((fn) => fn());
  }, [view]);

  return (
    <div ref={containerRef} className="min-h-0">
      {view === "queue" ? (
        <Queue
          setView={setView}
          credits={credits}
          currentLanguage={currentLanguage}
          setLanguage={setLanguage}
          voiceTranscript={voiceTranscript}
          inputMode={inputMode}
          onInputModeChange={(mode) => void updateInputMode(mode)}
          isListening={isListening}
          isHeadphonesListening={isHeadphonesListening}
          isModelLoading={isModelLoading}
          isTranscribing={isTranscribing}
          audioLevel={audioLevel}
          onToggleMicrophone={toggleMicrophone}
          onToggleHeadphones={toggleHeadphones}
          onPasteQuestionText={() => void pasteQuestionFromClipboard()}
          onReadImage={() => void readImage()}
          isReadingImage={isReadingImage}
          extractedProblem={extractedProblem}
          onExtractedProblemChange={updateExtractedProblem}
          onSolve={() => void solveWithVoice()}
          onVoiceTranscriptChange={updateVoiceTranscript}
        />
      ) : view === "solutions" ? (
        <Solutions
          setView={setView}
          credits={credits}
          currentLanguage={currentLanguage}
          setLanguage={setLanguage}
          inputMode={inputMode}
          onInputModeChange={(mode) => void updateInputMode(mode)}
        />
      ) : null}
    </div>
  );
};

export default SubscribedApp;
