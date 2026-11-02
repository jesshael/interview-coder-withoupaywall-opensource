import React, { useState, useEffect, useRef } from "react"
import { useQuery } from "@tanstack/react-query"
import ScreenshotQueue from "../components/Queue/ScreenshotQueue"
import QueueCommands from "../components/Queue/QueueCommands"
import { LanguageSelector } from "../components/shared/LanguageSelector"

import { useToast } from "../contexts/toast"
import { Screenshot } from "../types/screenshots"
import type { InputMode } from "../types/electron"
import type { ExtractedProblem } from "../types/solutions"

async function fetchScreenshots(): Promise<Screenshot[]> {
  try {
    const existing = await window.electronAPI.getScreenshots()
    return existing
  } catch (error) {
    console.error("Error loading screenshots:", error)
    throw error
  }
}

interface QueueProps {
  setView: (view: "queue" | "solutions" | "debug") => void
  credits: number
  currentLanguage: string
  setLanguage: (language: string) => void
  voiceTranscript: string
  inputMode: InputMode
  onInputModeChange: (mode: InputMode) => void
  isListening: boolean
  isHeadphonesListening: boolean
  isModelLoading: boolean
  isTranscribing: boolean
  audioLevel: number
  onToggleMicrophone: () => void
  onToggleHeadphones: () => void
  onPasteQuestionText: () => void
  onReadImage: () => void
  isReadingImage: boolean
  extractedProblem: ExtractedProblem | null
  onExtractedProblemChange: (updates: Partial<ExtractedProblem>) => void
  onSolve: () => void
  onVoiceTranscriptChange: (transcript: string) => void
}

const Queue: React.FC<QueueProps> = ({
  setView,
  credits,
  currentLanguage,
  setLanguage,
  voiceTranscript,
  inputMode,
  onInputModeChange,
  isListening,
  isHeadphonesListening,
  isModelLoading,
  isTranscribing,
  audioLevel,
  onToggleMicrophone,
  onToggleHeadphones,
  onPasteQuestionText,
  onReadImage,
  isReadingImage,
  extractedProblem,
  onExtractedProblemChange,
  onSolve,
  onVoiceTranscriptChange
}) => {
  const { showToast } = useToast()

  const contentRef = useRef<HTMLDivElement>(null)

  const {
    data: screenshots = [],
    isLoading,
    refetch
  } = useQuery<Screenshot[]>({
    queryKey: ["screenshots"],
    queryFn: fetchScreenshots,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false
  })

  const handleDeleteScreenshot = async (index: number) => {
    const screenshotToDelete = screenshots[index]

    try {
      const response = await window.electronAPI.deleteScreenshot(
        screenshotToDelete.path
      )

      if (response.success) {
        refetch() // Refetch screenshots instead of managing state directly
      } else {
        console.error("Failed to delete screenshot:", response.error)
        showToast("Error", "Failed to delete the screenshot file", "error")
      }
    } catch (error) {
      console.error("Error deleting screenshot:", error)
    }
  }

  useEffect(() => {
    // Set up event listeners
    const cleanupFunctions = [
      window.electronAPI.onScreenshotTaken(() => refetch()),
      window.electronAPI.onResetView(() => refetch()),
      window.electronAPI.onDeleteLastScreenshot(async () => {
        if (screenshots.length > 0) {
          const lastScreenshot = screenshots[screenshots.length - 1];
          await handleDeleteScreenshot(screenshots.length - 1);
          // Toast removed as requested
        } else {
          showToast("No Screenshots", "There are no screenshots to delete", "neutral");
        }
      }),
      window.electronAPI.onSolutionError((error: string) => {
        showToast(
          "Processing Failed",
          error || "There was an error processing your screenshots.",
          "error"
        )
        setView("queue") // Revert to queue if processing fails
        console.error("Processing error:", error)
      }),
      window.electronAPI.onProcessingNoScreenshots(() => {
        showToast(
          "No input",
          inputMode === "text"
            ? "There is no text to process. Dictate or paste a question first."
            : inputMode === "image"
              ? "There are no screenshots to process."
              : "Add a question or take a screenshot first.",
          "neutral"
        )
      }),
      // Removed out of credits handler - unlimited credits in this version
    ]

    return () => {
      cleanupFunctions.forEach((cleanup) => cleanup())
    }
  }, [screenshots, inputMode])

  const handleOpenSettings = () => {
    window.electronAPI.openSettingsPortal();
  };

  const showTranscriptPanel = Boolean(
    voiceTranscript ||
      isListening ||
      isHeadphonesListening ||
      isModelLoading ||
      isTranscribing
  )
  const transcriptionStatus = isModelLoading
    ? "Loading Whisper model..."
    : isTranscribing
      ? "Transcribing audio locally..."
      : isListening
        ? audioLevel > 0.002
          ? "Microphone audio detected; waiting for transcript..."
          : "Listening; no microphone audio detected yet..."
        : isHeadphonesListening
          ? audioLevel > 0.002
            ? "Headphone audio detected; waiting for transcript..."
            : "Listening; no headphone audio detected yet..."
          : null
  
  return (
    <div ref={contentRef} className={`bg-transparent w-1/2`}>
      <div className="px-4 py-3">
        <div className="space-y-3 w-fit">
          <ScreenshotQueue
            isLoading={false}
            screenshots={screenshots}
            onDeleteScreenshot={handleDeleteScreenshot}
          />

          <QueueCommands
            screenshotCount={screenshots.length}
            hasVoiceTranscript={voiceTranscript.trim().length > 0}
            inputMode={inputMode}
            onInputModeChange={onInputModeChange}
            isListening={isListening}
            isHeadphonesListening={isHeadphonesListening}
            isModelLoading={isModelLoading}
            isTranscribing={isTranscribing}
            onToggleMicrophone={onToggleMicrophone}
            onToggleHeadphones={onToggleHeadphones}
            onPasteQuestionText={onPasteQuestionText}
            onReadImage={onReadImage}
            isReadingImage={isReadingImage}
            hasExtractedProblem={Boolean(extractedProblem)}
            onSolve={onSolve}
            credits={credits}
            currentLanguage={currentLanguage}
            setLanguage={setLanguage}
          />

          {extractedProblem && (
            <section
              aria-label="Extracted question"
              className="w-full max-w-[600px] space-y-3 rounded-lg border border-white/10 bg-black/60 p-3 text-white/90 backdrop-blur-md"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <label className="flex items-start gap-2 text-xs text-white/80">
                  <input
                    type="checkbox"
                    checked={extractedProblem.isMultipleChoiceQuestion === true}
                    onChange={(event) =>
                      onExtractedProblemChange({
                        isMultipleChoiceQuestion: event.target.checked
                      })
                    }
                    className="mt-0.5 accent-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                  />
                  <span>
                    This is a multiple-choice question. Leave unchecked to generate code.
                    <span className="mt-1 block text-[10px] text-white/50">
                      Press Tab to focus this option, then Space to toggle it.
                    </span>
                  </span>
                </label>
                <LanguageSelector
                  compact
                  currentLanguage={currentLanguage}
                  setLanguage={setLanguage}
                />
              </div>
              <div>
                <h2 className="text-xs font-semibold text-white">
                  Image read — review before solving
                </h2>
                <textarea
                  aria-label="Edit extracted question"
                  value={extractedProblem.problem_statement}
                  onChange={(event) =>
                    onExtractedProblemChange({
                      problem_statement: event.target.value
                    })
                  }
                  rows={5}
                  className="mt-1 w-full resize-y rounded border border-white/10 bg-black/30 px-2 py-1.5 text-xs leading-relaxed text-white/80 focus:border-white/30 focus:outline-none"
                />
              </div>
              <div>
                <h3 className="mb-1 text-[11px] font-medium text-white/70">
                  Requirements and instructions
                </h3>
                <textarea
                  aria-label="Edit extracted requirements and instructions"
                  value={extractedProblem.requirements || ""}
                  onChange={(event) =>
                    onExtractedProblemChange({
                      requirements: event.target.value
                    })
                  }
                  rows={8}
                  className="w-full resize-y rounded border border-white/10 bg-black/30 px-2 py-1.5 text-xs leading-relaxed text-white/80 focus:border-white/30 focus:outline-none"
                  placeholder="No detailed requirements detected. Add or edit the instructions here."
                />
              </div>
              <div>
                <h3 className="mb-1 text-[11px] font-medium text-white/70">
                  Answer choices
                </h3>
                <textarea
                  aria-label="Edit answer choices"
                  value={extractedProblem.answer_choices || ""}
                  onChange={(event) =>
                    onExtractedProblemChange({
                      answer_choices: event.target.value
                    })
                  }
                  rows={3}
                  className="w-full resize-y rounded border border-white/10 bg-black/30 px-2 py-1.5 text-xs leading-relaxed text-white/80 focus:border-white/30 focus:outline-none"
                  placeholder="No choices detected. Add one choice per line."
                />
              </div>
              <div>
                <h3 className="mb-1 text-[11px] font-medium text-white/70">
                  Starter or source code
                </h3>
                <textarea
                  aria-label="Edit extracted starter code"
                  value={extractedProblem.starter_code || ""}
                  onChange={(event) =>
                    onExtractedProblemChange({
                      starter_code: event.target.value
                    })
                  }
                  rows={6}
                  className="w-full resize-y rounded border border-white/10 bg-black/30 px-2 py-1.5 font-mono text-[10px] leading-relaxed text-white/80 focus:border-white/30 focus:outline-none"
                  placeholder="No code detected. Add or edit it here if needed."
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-[11px] text-white/70">
                  Constraints
                  <textarea
                    aria-label="Edit extracted constraints"
                    value={extractedProblem.constraints || ""}
                    onChange={(event) =>
                      onExtractedProblemChange({
                        constraints: event.target.value
                      })
                    }
                    rows={3}
                    className="mt-1 w-full resize-y rounded border border-white/10 bg-black/30 px-2 py-1.5 text-[10px] leading-relaxed text-white/80 focus:border-white/30 focus:outline-none"
                  />
                </label>
                <label className="text-[11px] text-white/70">
                  Example input
                  <textarea
                    aria-label="Edit example input"
                    value={extractedProblem.example_input || ""}
                    onChange={(event) =>
                      onExtractedProblemChange({
                        example_input: event.target.value
                      })
                    }
                    rows={3}
                    className="mt-1 w-full resize-y rounded border border-white/10 bg-black/30 px-2 py-1.5 font-mono text-[10px] leading-relaxed text-white/80 focus:border-white/30 focus:outline-none"
                  />
                </label>
                <label className="text-[11px] text-white/70 sm:col-span-2">
                  Example output
                  <textarea
                    aria-label="Edit example output"
                    value={extractedProblem.example_output || ""}
                    onChange={(event) =>
                      onExtractedProblemChange({
                        example_output: event.target.value
                      })
                    }
                    rows={2}
                    className="mt-1 w-full resize-y rounded border border-white/10 bg-black/30 px-2 py-1.5 font-mono text-[10px] leading-relaxed text-white/80 focus:border-white/30 focus:outline-none"
                  />
                </label>
              </div>
              <p className="text-[10px] text-white/50">
                Edit the extracted content, then press Ctrl+Enter or Solve.
              </p>
            </section>
          )}

          {showTranscriptPanel && (
            <div className="w-full rounded-lg border border-white/10 bg-black/60 p-3 text-white/90 backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span>Spoken problem transcript</span>
                {transcriptionStatus && (
                  <span className="ml-3 text-[10px] text-white/50" aria-live="polite">
                    {transcriptionStatus}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onVoiceTranscriptChange("")}
                  className="text-[11px] text-white/60 hover:text-white"
                >
                  Clear transcript
                </button>
              </div>
              {(isListening || isHeadphonesListening) && (
                <div
                  className="mb-2 h-1 overflow-hidden rounded bg-white/10"
                  role="progressbar"
                  aria-label="Captured audio level"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.min(100, Math.round(audioLevel * 1000))}
                >
                  <div
                    className="h-full bg-green-400 transition-[width] duration-100"
                    style={{
                      width: `${Math.min(100, Math.round(audioLevel * 1000))}%`
                    }}
                  />
                </div>
              )}
              <textarea
                value={voiceTranscript}
                onChange={(event) => onVoiceTranscriptChange(event.target.value)}
                placeholder={
                  transcriptionStatus
                    ? `${transcriptionStatus} Dictated text will appear here.`
                    : "Dictated problem details will appear here. You can edit the transcript."
                }
                rows={3}
                className="w-full resize-y rounded border border-white/10 bg-black/30 px-2 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-white/30 focus:outline-none"
              />
              <p className="mt-1 text-[10px] leading-relaxed text-white/50">
                Microphone audio (Ctrl+I) or computer audio playing through
                your headphones (Ctrl+O) is transcribed locally with Whisper.
                Only the transcript is sent to your selected AI provider when
                you solve.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default Queue
