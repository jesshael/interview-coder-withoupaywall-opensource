import React, { useState, useEffect, useRef } from "react";

import { useToast } from "../../contexts/toast";
import { LanguageSelector } from "../shared/LanguageSelector";
import { COMMAND_KEY } from "../../utils/platform";
import { Camera, ClipboardPaste, FileSearch, Headphones, Mic, Power, X } from "lucide-react";
import type { InputMode } from "../../types/electron";

interface QueueCommandsProps {
  screenshotCount?: number;
  hasVoiceTranscript?: boolean;
  inputMode: InputMode;
  onInputModeChange: (mode: InputMode) => void;
  isListening: boolean;
  isHeadphonesListening: boolean;
  isModelLoading: boolean;
  isTranscribing: boolean;
  onToggleMicrophone: () => void;
  onToggleHeadphones: () => void;
  onPasteQuestionText: () => void;
  onReadImage: () => void;
  isReadingImage: boolean;
  hasExtractedProblem: boolean;
  onSolve: () => void;
  credits: number;
  currentLanguage: string;
  setLanguage: (language: string) => void;
}

const QueueCommands: React.FC<QueueCommandsProps> = ({
  screenshotCount = 0,
  hasVoiceTranscript = false,
  inputMode,
  onInputModeChange,
  isListening,
  isHeadphonesListening,
  isModelLoading,
  isTranscribing,
  onToggleMicrophone,
  onToggleHeadphones,
  onPasteQuestionText,
  onReadImage,
  isReadingImage,
  hasExtractedProblem,
  onSolve,
  credits,
  currentLanguage,
  setLanguage,
}) => {
  const [isTooltipVisible, setIsTooltipVisible] = useState(false);
  const [areIconsLarge, setAreIconsLarge] = useState(false);
  const [selectedInputMode, setSelectedInputMode] = useState(inputMode);
  const [settingsMenuHeight, setSettingsMenuHeight] = useState(0);
  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const settingsTooltipRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();
  const hasPendingImage = screenshotCount > 0 && !hasExtractedProblem;
  const canReadImage = hasPendingImage && !isReadingImage;
  const canSolve =
    hasExtractedProblem || (hasVoiceTranscript && (!hasPendingImage || inputMode === "text"));
  const renderShortcutKeys = (key: string) => (
    <span className="flex items-center gap-0.5" aria-hidden="true">
      <span className="rounded bg-white/10 px-0.5 py-0.5 text-[8px] leading-none text-white/70">
        {COMMAND_KEY}
      </span>
      <span className="rounded bg-white/10 px-0.5 py-0.5 text-[8px] leading-none text-white/70">
        {key}
      </span>
    </span>
  );

  useEffect(() => {
    setSelectedInputMode(inputMode);
  }, [inputMode]);

  useEffect(() => {
    if (!isTooltipVisible) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !settingsMenuRef.current?.contains(event.target)) {
        setIsTooltipVisible(false);
      }
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [isTooltipVisible]);

  useEffect(() => {
    if (!isTooltipVisible || !settingsTooltipRef.current) {
      setSettingsMenuHeight(0);
      return;
    }

    const tooltip = settingsTooltipRef.current;
    const updateMenuHeight = () => {
      setSettingsMenuHeight(tooltip.offsetHeight);
    };
    const resizeObserver = new ResizeObserver(updateMenuHeight);
    resizeObserver.observe(tooltip);
    updateMenuHeight();

    return () => resizeObserver.disconnect();
  }, [isTooltipVisible]);

  const handleSignOut = async () => {
    try {
      // Clear any local storage or electron-specific data
      localStorage.clear();
      sessionStorage.clear();

      // Clear the API key in the configuration
      await window.electronAPI.updateConfig({
        apiKey: "",
      });

      showToast("Success", "Logged out successfully", "success");

      // Reload the app after a short delay
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (err) {
      console.error("Error logging out:", err);
      showToast("Error", "Failed to log out", "error");
    }
  };

  const handleQuitApp = async () => {
    try {
      const result = await window.electronAPI.quitApp();
      if (!result.success) {
        throw new Error("The application could not be closed.");
      }
    } catch (error) {
      console.error("Error closing application:", error);
      showToast("Error", "Failed to close the application", "error");
    }
  };

  return (
    <div>
      <div className="pt-2 w-fit">
        <div className="text-xs text-white/90 backdrop-blur-md bg-black/60 rounded-lg py-2 px-4 flex items-center justify-center gap-4">
          <div
            className="window-drag-handle flex h-6 w-3 shrink-0 cursor-move items-center justify-center text-white/40"
            title="Drag to move the window"
            aria-hidden="true"
          >
            <svg viewBox="0 0 8 16" className="h-4 w-2" fill="currentColor">
              <circle cx="2" cy="3" r="1" />
              <circle cx="6" cy="3" r="1" />
              <circle cx="2" cy="8" r="1" />
              <circle cx="6" cy="8" r="1" />
              <circle cx="2" cy="13" r="1" />
              <circle cx="6" cy="13" r="1" />
            </svg>
          </div>
          {/* Screenshot */}
          <button
            type="button"
            aria-label="Take screenshot"
            title={`${
              screenshotCount === 0
                ? "Take first screenshot"
                : screenshotCount === 1
                  ? "Take second screenshot"
                  : screenshotCount === 2
                    ? "Take third screenshot"
                    : screenshotCount === 3
                      ? "Take fourth screenshot"
                      : screenshotCount === 4
                        ? "Take fifth screenshot"
                        : "Next screenshot will replace the first"
            } (${COMMAND_KEY}+H)`}
            className={`flex items-center justify-center rounded hover:bg-white/10 transition-colors ${
              areIconsLarge ? "h-12 gap-2 px-2" : "h-10 gap-1.5 px-1.5"
            }`}
            onClick={async () => {
              try {
                const result = await window.electronAPI.triggerScreenshot();
                if (!result.success) {
                  console.error("Failed to take screenshot:", result.error);
                  showToast(
                    "Screenshot failed",
                    result.error || "Failed to take screenshot",
                    "error",
                  );
                }
              } catch (error) {
                console.error("Error taking screenshot:", error);
                showToast(
                  "Screenshot failed",
                  error instanceof Error ? error.message : String(error),
                  "error",
                );
              }
            }}
          >
            <Camera className={areIconsLarge ? "h-6 w-6" : "h-4 w-4"} aria-hidden="true" />
            <span className="flex flex-col items-start gap-1">
              <span className="whitespace-nowrap text-[11px] leading-none">Screenshot</span>
              {renderShortcutKeys("H")}
            </span>
          </button>

          {/* Add text copied to the clipboard to the question */}
          <button
            type="button"
            aria-label="Paste question"
            title={`Paste question (${COMMAND_KEY}+W)`}
            className={`flex items-center justify-center rounded hover:bg-white/10 transition-colors ${
              areIconsLarge ? "h-12 gap-2 px-2" : "h-10 gap-1.5 px-1.5"
            }`}
            onClick={onPasteQuestionText}
          >
            <ClipboardPaste className={areIconsLarge ? "h-6 w-6" : "h-4 w-4"} aria-hidden="true" />
            <span className="flex flex-col items-start gap-1">
              <span className="whitespace-nowrap text-[11px] leading-none">Paste question</span>
              {renderShortcutKeys("W")}
            </span>
          </button>

          {/* Microphone */}
          <button
            type="button"
            aria-label={isListening ? "Stop dictation" : "Dictate problem"}
            title={`${
              isListening
                ? isModelLoading
                  ? "Loading Whisper"
                  : isTranscribing
                    ? "Dictating problem"
                    : "Stop dictation"
                : "Dictate problem"
            } (${COMMAND_KEY}+I)`}
            className={`flex items-center justify-center cursor-pointer rounded transition-colors ${
              areIconsLarge ? "h-12 gap-2 px-2" : "h-10 gap-1.5 px-1.5"
            } ${
              isListening ? "bg-red-500/20 text-red-200 hover:bg-red-500/30" : "hover:bg-white/10"
            }`}
            onClick={onToggleMicrophone}
          >
            <Mic className={areIconsLarge ? "h-6 w-6" : "h-4 w-4"} aria-hidden="true" />
            <span className="flex flex-col items-start gap-1">
              <span className="whitespace-nowrap text-[11px] leading-none">Dictate problem</span>
              {renderShortcutKeys("I")}
            </span>
          </button>

          {/* Headphone audio */}
          <button
            type="button"
            aria-label={
              isHeadphonesListening ? "Stop listening to headphones" : "Listen to headphones"
            }
            title={`${
              isHeadphonesListening
                ? isModelLoading
                  ? "Loading Whisper for headphone audio"
                  : isTranscribing
                    ? "Listening to headphones and transcribing"
                    : "Stop listening to headphones"
                : "Listen to headphones"
            } (${COMMAND_KEY}+O)`}
            className={`flex items-center justify-center cursor-pointer rounded transition-colors ${
              areIconsLarge ? "h-12 gap-2 px-2" : "h-10 gap-1.5 px-1.5"
            } ${
              isHeadphonesListening
                ? "bg-red-500/20 text-red-200 hover:bg-red-500/30"
                : "hover:bg-white/10"
            }`}
            onClick={onToggleHeadphones}
          >
            <Headphones className={areIconsLarge ? "h-6 w-6" : "h-4 w-4"} aria-hidden="true" />
            <span className="flex flex-col items-start gap-1">
              <span className="whitespace-nowrap text-[11px] leading-none">
                Listen to headphones
              </span>
              {renderShortcutKeys("O")}
            </span>
          </button>

          {/* Read image first; solve only after extraction */}
          {hasPendingImage && !canSolve ? (
            <div
              className={`flex flex-col rounded px-2 py-1.5 transition-colors ${
                canReadImage ? "cursor-pointer hover:bg-white/10" : "cursor-wait opacity-60"
              }`}
              onClick={() => {
                if (canReadImage) onReadImage();
              }}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] leading-none">
                  <FileSearch
                    className={`${areIconsLarge ? "h-6 w-6" : "h-4 w-4"} shrink-0 text-white/70`}
                    aria-hidden="true"
                  />
                  {isReadingImage ? "Reading Image..." : "Read Image"}
                </span>
                <div className="flex gap-1 ml-2">
                  <button className="bg-white/10 rounded-md px-1.5 py-1 text-[11px] leading-none text-white/70">
                    {COMMAND_KEY}
                  </button>
                  <button className="bg-white/10 rounded-md px-1.5 py-1 text-[11px] leading-none text-white/70">
                    T
                  </button>
                </div>
              </div>
            </div>
          ) : canSolve ? (
            <div
              className={`flex flex-col cursor-pointer rounded px-2 py-1.5 hover:bg-white/10 transition-colors ${
                credits <= 0 ? "opacity-50 cursor-not-allowed" : ""
              }`}
              onClick={onSolve}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] leading-none">Solve</span>
                <div className="flex gap-1 ml-2">
                  <button className="bg-white/10 rounded-md px-1.5 py-1 text-[11px] leading-none text-white/70">
                    {COMMAND_KEY}
                  </button>
                  <button className="bg-white/10 rounded-md px-1.5 py-1 text-[11px] leading-none text-white/70">
                    ↵
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {/* Separator */}
          <div className="mx-2 h-4 w-px bg-white/20" />

          {/* Settings with Tooltip */}
          <div ref={settingsMenuRef} className="relative inline-block">
            {/* Gear icon */}
            <button
              type="button"
              aria-label="Settings and keyboard shortcuts"
              aria-expanded={isTooltipVisible}
              onClick={() => setIsTooltipVisible((visible) => !visible)}
              className="w-4 h-4 flex items-center justify-center cursor-pointer text-white/70 hover:text-white/90 transition-colors"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-3.5 h-3.5"
              >
                <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l-.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>

            {/* Tooltip Content */}
            {isTooltipVisible && (
              <div
                ref={settingsTooltipRef}
                className="absolute top-full right-0 mt-2 w-80"
                style={{ zIndex: 10000 }}
              >
                <div className="p-3 text-xs bg-black/80 backdrop-blur-md rounded-lg border border-white/10 text-white/90 shadow-lg">
                  <div className="space-y-4">
                    <h3 className="font-medium">Settings and shortcuts</h3>
                    <section className="space-y-2">
                      <h4 className="px-2 text-[11px] font-semibold text-white/70">What to send</h4>
                      {(
                        [
                          ["text", "Text only"],
                          ["text-and-image", "Text and image"],
                          ["image", "Image only"],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={selectedInputMode === mode}
                          onClick={() => {
                            setSelectedInputMode(mode);
                            setAreIconsLarge(true);
                            onInputModeChange(mode);
                          }}
                          className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left transition-colors ${
                            selectedInputMode === mode
                              ? "bg-white/15 text-white"
                              : "text-white/75 hover:bg-white/10"
                          }`}
                        >
                          <span>{label}</span>
                          <span
                            className={`h-3 w-3 rounded-full border ${
                              selectedInputMode === mode
                                ? "border-white bg-white"
                                : "border-white/40"
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </section>
                    <h4 className="font-medium text-white/80">Keyboard Shortcuts</h4>
                    <div className="space-y-3">
                      <div className="rounded px-2 py-1.5">
                        <div className="flex items-center justify-between">
                          <span className="min-w-0 flex-1 whitespace-normal break-words pr-2">
                            Add copied text to question
                          </span>
                          <div className="flex gap-1 flex-shrink-0">
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              {COMMAND_KEY}
                            </span>
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              W
                            </span>
                          </div>
                        </div>
                        <p className="text-[10px] leading-relaxed text-white/70 mt-1">
                          Adds text from the clipboard. Press {COMMAND_KEY}+Enter to send it.
                        </p>
                      </div>
                      {/* Toggle Command */}
                      <div
                        className="cursor-pointer rounded px-2 py-1.5 hover:bg-white/10 transition-colors"
                        onClick={async () => {
                          try {
                            const result = await window.electronAPI.toggleMainWindow();
                            if (!result.success) {
                              console.error("Failed to toggle window:", result.error);
                              showToast("Error", "Failed to toggle window", "error");
                            }
                          } catch (error) {
                            console.error("Error toggling window:", error);
                            showToast("Error", "Failed to toggle window", "error");
                          }
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="min-w-0 flex-1 whitespace-normal break-words pr-2">
                            Toggle Window
                          </span>
                          <div className="flex gap-1 flex-shrink-0">
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              {COMMAND_KEY}
                            </span>
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              B
                            </span>
                          </div>
                        </div>
                        <p className="text-[10px] leading-relaxed text-white/70 mt-1">
                          Show or hide this window.
                        </p>
                      </div>

                      {/* Screenshot Command */}
                      <div
                        className="cursor-pointer rounded px-2 py-1.5 hover:bg-white/10 transition-colors"
                        onClick={async () => {
                          try {
                            const result = await window.electronAPI.triggerScreenshot();
                            if (!result.success) {
                              console.error("Failed to take screenshot:", result.error);
                              showToast(
                                "Screenshot failed",
                                result.error || "Failed to take screenshot",
                                "error",
                              );
                            }
                          } catch (error) {
                            console.error("Error taking screenshot:", error);
                            showToast(
                              "Screenshot failed",
                              error instanceof Error ? error.message : String(error),
                              "error",
                            );
                          }
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="min-w-0 flex-1 whitespace-normal break-words pr-2">
                            Take Screenshot
                          </span>
                          <div className="flex gap-1 flex-shrink-0">
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              {COMMAND_KEY}
                            </span>
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              H
                            </span>
                          </div>
                        </div>
                        <p className="text-[10px] leading-relaxed text-white/70 mt-1">
                          Take a screenshot of the problem description.
                        </p>
                      </div>

                      {/* Read Image Command */}
                      <div
                        className={`cursor-pointer rounded px-2 py-1.5 hover:bg-white/10 transition-colors ${
                          canReadImage ? "" : "opacity-50 cursor-not-allowed"
                        }`}
                        onClick={() => {
                          if (canReadImage) onReadImage();
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex min-w-0 flex-1 items-center gap-1.5 whitespace-normal break-words pr-2">
                            <FileSearch
                              className="h-4 w-4 shrink-0 text-white/70"
                              aria-hidden="true"
                            />
                            <span>{isReadingImage ? "Reading Image..." : "Read Image"}</span>
                          </span>
                          <div className="flex gap-1 flex-shrink-0">
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              {COMMAND_KEY}
                            </span>
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              T
                            </span>
                          </div>
                        </div>
                        <p className="text-[10px] leading-relaxed text-white/70 mt-1">
                          Read the screenshot and show the extracted question before solving.
                        </p>
                      </div>

                      {/* Solve Command */}
                      <div
                        className={`cursor-pointer rounded px-2 py-1.5 hover:bg-white/10 transition-colors ${
                          canSolve ? "" : "opacity-50 cursor-not-allowed"
                        }`}
                        onClick={() => {
                          if (canSolve) onSolve();
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="min-w-0 flex-1 whitespace-normal break-words pr-2">
                            Solve
                          </span>
                          <div className="flex gap-1 flex-shrink-0">
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              {COMMAND_KEY}
                            </span>
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              ↵
                            </span>
                          </div>
                        </div>
                        <p className="text-[10px] leading-relaxed text-white/70 mt-1">
                          {canSolve
                            ? "Generate a solution from the extracted question."
                            : hasPendingImage
                              ? "Read the image first with Ctrl+T."
                              : "Paste or dictate a question first."}
                        </p>
                      </div>

                      {/* Delete Last Screenshot Command */}
                      <div
                        className={`cursor-pointer rounded px-2 py-1.5 hover:bg-white/10 transition-colors ${
                          screenshotCount > 0 ? "" : "opacity-50 cursor-not-allowed"
                        }`}
                        onClick={async () => {
                          if (screenshotCount === 0) return;

                          try {
                            const result = await window.electronAPI.deleteLastScreenshot();
                            if (!result.success) {
                              console.error("Failed to delete last screenshot:", result.error);
                              showToast(
                                "Error",
                                result.error || "Failed to delete screenshot",
                                "error",
                              );
                            }
                          } catch (error) {
                            console.error("Error deleting screenshot:", error);
                            showToast("Error", "Failed to delete screenshot", "error");
                          }
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="min-w-0 flex-1 whitespace-normal break-words pr-2">
                            Delete Last Screenshot
                          </span>
                          <div className="flex gap-1 flex-shrink-0">
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              {COMMAND_KEY}
                            </span>
                            <span className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] leading-none">
                              L
                            </span>
                          </div>
                        </div>
                        <p className="text-[10px] leading-relaxed text-white/70 mt-1">
                          {screenshotCount > 0
                            ? "Remove the most recently taken screenshot."
                            : "No screenshots to delete."}
                        </p>
                      </div>
                    </div>

                    {/* Separator and Log Out */}
                    <div className="pt-3 mt-3 border-t border-white/10">
                      <LanguageSelector
                        currentLanguage={currentLanguage}
                        setLanguage={setLanguage}
                      />

                      {/* Settings */}
                      <div className="mb-3 px-2 space-y-1">
                        <div className="flex items-center justify-between text-[13px] font-medium text-white/90">
                          <span>Settings</span>
                          <button
                            type="button"
                            aria-label="Open Settings"
                            className="bg-white/10 hover:bg-white/20 px-2 py-1 rounded text-[11px]"
                            onClick={() => window.electronAPI.openSettingsPortal()}
                          >
                            Settings
                          </button>
                        </div>
                      </div>

                      <button
                        onClick={handleSignOut}
                        className="flex items-center gap-2 text-[11px] text-red-400 hover:text-red-300 transition-colors w-full"
                      >
                        <X className="h-3.5 w-3.5 text-red-500" aria-hidden="true" />
                        Log Out
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuitApp()}
                        className="flex items-center gap-2 text-[11px] text-white/70 hover:text-white transition-colors w-full mt-2"
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        Cerrar sistema
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        {isTooltipVisible && (
          <div aria-hidden="true" className="w-px" style={{ height: settingsMenuHeight + 8 }} />
        )}
      </div>
    </div>
  );
};

export default QueueCommands;
