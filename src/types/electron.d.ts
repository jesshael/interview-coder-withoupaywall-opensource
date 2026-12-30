import type { ExtractedProblem } from "./solutions";

export type InputMode = "text" | "text-and-image" | "image";

export interface AppConfig {
  apiKey: string;
  apiProvider: "openai" | "gemini" | "anthropic" | "ollama";
  ollamaBaseUrl: string;
  extractionModel: string;
  solutionModel: string;
  debuggingModel: string;
  language: string;
  opacity: number;
  inputMode: InputMode;
}

export interface ElectronAPI {
  // Original methods
  openSubscriptionPortal: (authData: {
    id: string;
    email: string;
  }) => Promise<{ success: boolean; error?: string }>;
  updateContentDimensions: (dimensions: { width: number; height: number }) => Promise<void>;
  clearStore: () => Promise<{ success: boolean; error?: string }>;
  getScreenshots: () => Promise<Array<{ path: string; preview: string }>>;
  deleteScreenshot: (path: string) => Promise<{ success: boolean; error?: string }>;
  getQuestionClipboardText: () => Promise<string>;
  onScreenshotTaken: (callback: (data: { path: string; preview: string }) => void) => () => void;
  onScreenshotError: (callback: (error: string) => void) => () => void;
  onToggleMicrophone: (callback: () => void) => () => void;
  onToggleHeadphones: (callback: () => void) => () => void;
  onPasteQuestionText: (callback: (text: string) => void) => () => void;
  onSolveWithVoice: (callback: () => void) => () => void;
  onReadImage: (callback: () => void) => () => void;
  getVoiceTranscript: () => Promise<string>;
  setVoiceTranscript: (transcript: string) => Promise<{ success: boolean; error?: string }>;
  onResetView: (callback: () => void) => () => void;
  onSolutionStart: (callback: () => void) => () => void;
  onDebugStart: (callback: () => void) => () => void;
  onDebugSuccess: (callback: (data: unknown) => void) => () => void;
  onSolutionError: (callback: (error: string) => void) => () => void;
  onProcessingNoScreenshots: (callback: () => void) => () => void;
  onProblemExtracted: (callback: (data: unknown) => void) => () => void;
  onSolutionSuccess: (callback: (data: unknown) => void) => () => void;
  onUnauthorized: (callback: () => void) => () => void;
  onDebugError: (callback: (error: string) => void) => () => void;
  openExternal: (url: string) => void;
  onShowSettings: (callback: () => void) => () => void;
  onDeleteLastScreenshot: (callback: () => void) => () => void;
  deleteLastScreenshot: () => Promise<{ success: boolean; error?: string }>;
  toggleMainWindow: () => Promise<{ success: boolean; error?: string }>;
  triggerScreenshot: () => Promise<{ success: boolean; error?: string }>;
  triggerProcessScreenshots: () => Promise<{ success: boolean; error?: string }>;
  triggerReadImage: () => Promise<{ success: boolean; error?: string }>;
  triggerSolveExtracted: (
    problemInfo: ExtractedProblem,
  ) => Promise<{ success: boolean; error?: string }>;
  triggerReset: () => Promise<{ success: boolean; error?: string }>;
  triggerMoveLeft: () => Promise<{ success: boolean; error?: string }>;
  triggerMoveRight: () => Promise<{ success: boolean; error?: string }>;
  triggerMoveUp: () => Promise<{ success: boolean; error?: string }>;
  triggerMoveDown: () => Promise<{ success: boolean; error?: string }>;
  onSubscriptionUpdated: (callback: () => void) => () => void;
  onSubscriptionPortalClosed: (callback: () => void) => () => void;
  startUpdate: () => Promise<{ success: boolean; error?: string }>;
  installUpdate: () => void;
  onUpdateAvailable: (callback: (info: unknown) => void) => () => void;
  onUpdateDownloaded: (callback: (info: unknown) => void) => () => void;

  decrementCredits: () => Promise<void>;
  setInitialCredits: (credits: number) => Promise<void>;
  onCreditsUpdated: (callback: (credits: number) => void) => () => void;
  onOutOfCredits: (callback: () => void) => () => void;
  openSettingsPortal: () => Promise<void>;
  getPlatform: () => string;
  quitApp: () => Promise<{ success: boolean }>;

  // New methods for OpenAI integration
  getConfig: () => Promise<AppConfig>;
  writeClipboardText: (text: string) => Promise<void>;
  authorizeHeadphoneCapture: () => boolean;
  logAudioCaptureError: (details: {
    name: string;
    message: string;
    stack?: string;
    mode: "microphone" | "headphones";
  }) => Promise<void>;
  logWhisperError: (details: {
    name: string;
    message: string;
    stack?: string;
    mode: "microphone" | "headphones";
  }) => Promise<void>;
  updateConfig: (config: Partial<AppConfig> & { model?: string }) => Promise<AppConfig>;
  checkApiKey: () => Promise<boolean>;
  getOllamaModels: (
    baseUrl: string,
    apiKey: string,
  ) => Promise<
    Array<{
      id: string;
      name: string;
      supportsVision: boolean;
    }>
  >;
  validateApiKey: (apiKey: string) => Promise<{ valid: boolean; error?: string }>;
  openLink: (url: string) => void;
  onApiKeyInvalid: (callback: () => void) => () => void;
  removeListener: (eventName: string, callback: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
    electron: {
      ipcRenderer: {
        on: (channel: string, func: (...args: unknown[]) => void) => void;
        removeListener: (channel: string, func: (...args: unknown[]) => void) => void;
      };
    };
    __CREDITS__: number;
    __LANGUAGE__: string;
    __IS_INITIALIZED__: boolean;
    __AUTH_TOKEN__?: string | null;
  }
}
