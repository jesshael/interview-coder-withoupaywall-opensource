import { useState, useEffect, useCallback, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { useToast } from "../../contexts/toast";

type APIProvider = "openai" | "gemini" | "anthropic" | "ollama";

type AIModel = {
  id: string;
  name: string;
  description: string;
  supportsVision?: boolean;
};

type ModelCategory = {
  key: "extractionModel" | "solutionModel" | "debuggingModel";
  title: string;
  description: string;
  openaiModels: AIModel[];
  geminiModels: AIModel[];
  anthropicModels: AIModel[];
};

// Define available models for each category
const modelCategories: ModelCategory[] = [
  {
    key: "extractionModel",
    title: "Problem Extraction",
    description: "Model used to analyze screenshots and extract problem details",
    openaiModels: [
      {
        id: "gpt-4o",
        name: "gpt-4o",
        description: "Best overall performance for problem extraction",
      },
      {
        id: "gpt-4o-mini",
        name: "gpt-4o-mini",
        description: "Faster, more cost-effective option",
      },
    ],
    geminiModels: [
      {
        id: "gemini-2.5-pro",
        name: "Gemini 2.5 Pro",
        description: "Best overall performance for problem extraction",
      },
      {
        id: "gemini-3.6-flash",
        name: "Gemini 3.6 Flash",
        description: "Faster, more cost-effective option",
      },
    ],
    anthropicModels: [
      {
        id: "claude-fable-5-1",
        name: "Claude Fable 5.1",
        description: "Default model for problem extraction",
      },
      {
        id: "claude-3-7-sonnet-20250219",
        name: "Claude 3.7 Sonnet",
        description: "Best overall performance for problem extraction",
      },
      {
        id: "claude-3-5-sonnet-20241022",
        name: "Claude 3.5 Sonnet",
        description: "Balanced performance and speed",
      },
      {
        id: "claude-3-opus-20240229",
        name: "Claude 3 Opus",
        description: "Top-level intelligence, fluency, and understanding",
      },
    ],
  },
  {
    key: "solutionModel",
    title: "Solution Generation",
    description: "Model used to generate coding solutions",
    openaiModels: [
      {
        id: "gpt-4o",
        name: "gpt-4o",
        description: "Strong overall performance for coding tasks",
      },
      {
        id: "gpt-4o-mini",
        name: "gpt-4o-mini",
        description: "Faster, more cost-effective option",
      },
    ],
    geminiModels: [
      {
        id: "gemini-2.5-pro",
        name: "Gemini 2.5 Pro",
        description: "Strong overall performance for coding tasks",
      },
      {
        id: "gemini-3.6-flash",
        name: "Gemini 3.6 Flash",
        description: "Faster, more cost-effective option",
      },
    ],
    anthropicModels: [
      {
        id: "claude-fable-5-1",
        name: "Claude Fable 5.1",
        description: "Default model for solution generation",
      },
      {
        id: "claude-3-7-sonnet-20250219",
        name: "Claude 3.7 Sonnet",
        description: "Strong overall performance for coding tasks",
      },
      {
        id: "claude-3-5-sonnet-20241022",
        name: "Claude 3.5 Sonnet",
        description: "Balanced performance and speed",
      },
      {
        id: "claude-3-opus-20240229",
        name: "Claude 3 Opus",
        description: "Top-level intelligence, fluency, and understanding",
      },
    ],
  },
  {
    key: "debuggingModel",
    title: "Debugging",
    description: "Model used to debug and improve solutions",
    openaiModels: [
      {
        id: "gpt-4o",
        name: "gpt-4o",
        description: "Best for analyzing code and error messages",
      },
      {
        id: "gpt-4o-mini",
        name: "gpt-4o-mini",
        description: "Faster, more cost-effective option",
      },
    ],
    geminiModels: [
      {
        id: "gemini-2.5-pro",
        name: "Gemini 2.5 Pro",
        description: "Best for analyzing code and error messages",
      },
      {
        id: "gemini-3.6-flash",
        name: "Gemini 3.6 Flash",
        description: "Faster, more cost-effective option",
      },
    ],
    anthropicModels: [
      {
        id: "claude-fable-5-1",
        name: "Claude Fable 5.1",
        description: "Default model for debugging",
      },
      {
        id: "claude-3-7-sonnet-20250219",
        name: "Claude 3.7 Sonnet",
        description: "Best for analyzing code and error messages",
      },
      {
        id: "claude-3-5-sonnet-20241022",
        name: "Claude 3.5 Sonnet",
        description: "Balanced performance and speed",
      },
      {
        id: "claude-3-opus-20240229",
        name: "Claude 3 Opus",
        description: "Top-level intelligence, fluency, and understanding",
      },
    ],
  },
];

interface SettingsDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function SettingsDialog({ open: externalOpen, onOpenChange }: SettingsDialogProps) {
  const [open, setOpen] = useState(externalOpen || false);
  const [apiKey, setApiKey] = useState("");
  const [apiProvider, setApiProvider] = useState<APIProvider>("openai");
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState("http://192.168.8.183:8080/v1");
  const ollamaBaseUrlRef = useRef(ollamaBaseUrl);
  ollamaBaseUrlRef.current = ollamaBaseUrl;
  const apiKeyRef = useRef(apiKey);
  apiKeyRef.current = apiKey;
  const [extractionModel, setExtractionModel] = useState("gpt-4o");
  const [solutionModel, setSolutionModel] = useState("gpt-4o");
  const [debuggingModel, setDebuggingModel] = useState("gpt-4o");
  const [ollamaModels, setOllamaModels] = useState<AIModel[]>([]);
  const [isOllamaLoading, setIsOllamaLoading] = useState(false);
  const [ollamaError, setOllamaError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { showToast } = useToast();
  const selectedModelsRef = useRef({ extractionModel, solutionModel, debuggingModel });
  selectedModelsRef.current = { extractionModel, solutionModel, debuggingModel };

  const refreshOllamaModels = useCallback(async () => {
    setIsOllamaLoading(true);
    setOllamaError("");
    try {
      const availableModels = await window.electronAPI.getOllamaModels(
        ollamaBaseUrlRef.current,
        apiKeyRef.current,
      );
      const models = availableModels.map((model) => ({
        ...model,
        description: model.supportsVision
          ? "Vision-capable local model"
          : "Available on local server",
      }));
      setOllamaModels(models);

      const selected = selectedModelsRef.current;
      const visionDefault = models.find((model) => model.supportsVision);
      const textDefault =
        models.find((model) => model.id === "qwen2.5-coder-14b") ||
        models.find((model) => model.id === "qwen3.8-27b-iq4") ||
        models[0];
      if (!models.some((model) => model.id === selected.extractionModel && model.supportsVision)) {
        setExtractionModel(visionDefault?.id || textDefault.id);
      }
      if (!models.some((model) => model.id === selected.solutionModel)) {
        setSolutionModel(textDefault.id);
      }
      if (!models.some((model) => model.id === selected.debuggingModel)) {
        setDebuggingModel(textDefault.id);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      setOllamaModels([]);
      setOllamaError(message);
      console.error("Failed to load Ollama models:", error);
    } finally {
      setIsOllamaLoading(false);
    }
  }, []);

  // Sync with external open state
  useEffect(() => {
    if (externalOpen !== undefined) {
      setOpen(externalOpen);
    }
  }, [externalOpen]);

  // Handle open state changes
  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    // Only call onOpenChange when there's actually a change
    if (onOpenChange && newOpen !== externalOpen) {
      onOpenChange(newOpen);
    }
  };

  // Load current config on dialog open
  useEffect(() => {
    if (open) {
      setIsLoading(true);
      interface Config {
        apiKey?: string;
        apiProvider?: APIProvider;
        ollamaBaseUrl?: string;
        extractionModel?: string;
        solutionModel?: string;
        debuggingModel?: string;
      }

      window.electronAPI
        .getConfig()
        .then((config: Config) => {
          setApiKey(config.apiKey || "");
          setApiProvider(config.apiProvider || "openai");
          setOllamaBaseUrl(config.ollamaBaseUrl || "http://192.168.8.183:8080/v1");
          setExtractionModel(config.extractionModel || "gpt-4o");
          setSolutionModel(config.solutionModel || "gpt-4o");
          setDebuggingModel(config.debuggingModel || "gpt-4o");
        })
        .catch((error: unknown) => {
          console.error("Failed to load config:", error);
          showToast("Error", "Failed to load settings", "error");
        })
        .finally(() => {
          setIsLoading(false);
        });
    }
  }, [open, showToast]);

  useEffect(() => {
    if (open && !isLoading && apiProvider === "ollama") {
      const timeout = window.setTimeout(() => {
        void refreshOllamaModels();
      }, 400);
      return () => window.clearTimeout(timeout);
    }
    return undefined;
  }, [open, isLoading, apiProvider, ollamaBaseUrl, refreshOllamaModels]);

  // Handle API provider change
  const handleProviderChange = (provider: APIProvider) => {
    if (provider !== apiProvider) {
      setApiKey("");
    }
    setApiProvider(provider);

    // Reset models to defaults when changing provider
    if (provider === "openai") {
      setExtractionModel("gpt-4o");
      setSolutionModel("gpt-4o");
      setDebuggingModel("gpt-4o");
    } else if (provider === "gemini") {
      setExtractionModel("gemini-3.6-flash");
      setSolutionModel("gemini-3.6-flash");
      setDebuggingModel("gemini-3.6-flash");
    } else if (provider === "anthropic") {
      setExtractionModel("claude-fable-5-1");
      setSolutionModel("claude-fable-5-1");
      setDebuggingModel("claude-fable-5-1");
    } else {
      setExtractionModel("qwen2.5vl-vision");
      setSolutionModel("qwen2.5-coder-14b");
      setDebuggingModel("qwen2.5-coder-14b");
    }
  };

  const handleSave = async () => {
    if (apiProvider !== "ollama" && !apiKey.trim()) {
      showToast(
        "API key required",
        `Enter your ${apiProvider === "anthropic" ? "Anthropic" : apiProvider === "gemini" ? "Gemini" : "OpenAI"} API key before saving.`,
        "error",
      );
      return;
    }
    if (apiProvider === "ollama" && !apiKey.trim()) {
      showToast(
        "Bearer token required",
        "Enter the local server API token before saving.",
        "error",
      );
      return;
    }
    if (
      apiProvider === "ollama" &&
      [extractionModel, solutionModel, debuggingModel].some((model) => !model.trim())
    ) {
      showToast("Model ID required", "Enter a model ID for each processing stage.", "error");
      return;
    }
    setIsLoading(true);
    try {
      const result = await window.electronAPI.updateConfig({
        apiProvider,
        ollamaBaseUrl,
        apiKey,
        extractionModel,
        solutionModel,
        debuggingModel,
      });

      if (result) {
        showToast("Success", "Settings saved successfully", "success");
        handleOpenChange(false);

        // Force reload the app to apply the API key
        setTimeout(() => {
          window.location.reload();
        }, 1500);
      }
    } catch (error) {
      console.error("Failed to save settings:", error);
      showToast(
        "Error",
        error instanceof Error ? error.message : "Failed to save settings",
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Mask API key for display
  const maskApiKey = (key: string) => {
    if (!key || key.length < 10) return "";
    return `${key.substring(0, 4)}...${key.substring(key.length - 4)}`;
  };

  // Open external link handler
  const openExternalLink = (url: string) => {
    window.electronAPI.openLink(url);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-md bg-black border border-white/10 text-white settings-dialog"
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(450px, 90vw)",
          height: "auto",
          minHeight: "400px",
          maxHeight: "90vh",
          overflowY: "auto",
          zIndex: 9999,
          margin: 0,
          padding: "20px",
          transition: "opacity 0.25s ease, transform 0.25s ease",
          animation: "fadeIn 0.25s ease forwards",
          opacity: 0.98,
        }}
      >
        <DialogHeader>
          <DialogTitle>API Settings</DialogTitle>
          <DialogDescription className="text-white/70">
            Configure your AI provider and choose models for each processing stage.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          {/* API Provider Selection */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-white">API Provider</label>
            <div className="grid grid-cols-2 gap-2">
              <div
                className={`flex-1 p-2 rounded-lg cursor-pointer transition-colors ${
                  apiProvider === "openai"
                    ? "bg-white/10 border border-white/20"
                    : "bg-black/30 border border-white/5 hover:bg-white/5"
                }`}
                onClick={() => handleProviderChange("openai")}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={`w-3 h-3 rounded-full ${
                      apiProvider === "openai" ? "bg-white" : "bg-white/20"
                    }`}
                  />
                  <div className="flex flex-col">
                    <p className="font-medium text-white text-sm">OpenAI</p>
                    <p className="text-xs text-white/60">GPT-4o models</p>
                  </div>
                </div>
              </div>
              <div
                className={`flex-1 p-2 rounded-lg cursor-pointer transition-colors ${
                  apiProvider === "gemini"
                    ? "bg-white/10 border border-white/20"
                    : "bg-black/30 border border-white/5 hover:bg-white/5"
                }`}
                onClick={() => handleProviderChange("gemini")}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={`w-3 h-3 rounded-full ${
                      apiProvider === "gemini" ? "bg-white" : "bg-white/20"
                    }`}
                  />
                  <div className="flex flex-col">
                    <p className="font-medium text-white text-sm">Gemini</p>
                    <p className="text-xs text-white/60">Gemini 3.6 models</p>
                  </div>
                </div>
              </div>
              <div
                className={`flex-1 p-2 rounded-lg cursor-pointer transition-colors ${
                  apiProvider === "anthropic"
                    ? "bg-white/10 border border-white/20"
                    : "bg-black/30 border border-white/5 hover:bg-white/5"
                }`}
                onClick={() => handleProviderChange("anthropic")}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={`w-3 h-3 rounded-full ${
                      apiProvider === "anthropic" ? "bg-white" : "bg-white/20"
                    }`}
                  />
                  <div className="flex flex-col">
                    <p className="font-medium text-white text-sm">Claude</p>
                    <p className="text-xs text-white/60">Claude 3 models</p>
                  </div>
                </div>
              </div>
              <div
                className={`flex-1 p-2 rounded-lg cursor-pointer transition-colors ${
                  apiProvider === "ollama"
                    ? "bg-white/10 border border-white/20"
                    : "bg-black/30 border border-white/5 hover:bg-white/5"
                }`}
                onClick={() => handleProviderChange("ollama")}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={`w-3 h-3 rounded-full ${
                      apiProvider === "ollama" ? "bg-white" : "bg-white/20"
                    }`}
                  />
                  <div className="flex flex-col">
                    <p className="font-medium text-white text-sm">llama.cpp</p>
                    <p className="text-xs text-white/60">OpenAI-compatible local server</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {apiProvider === "ollama" ? (
            <div className="space-y-2 rounded-lg border border-white/10 bg-white/5 p-3">
              <label className="text-sm font-medium text-white" htmlFor="ollamaBaseUrl">
                OpenAI-compatible server URL
              </label>
              <Input
                id="ollamaBaseUrl"
                type="url"
                value={ollamaBaseUrl}
                onChange={(event) => {
                  setOllamaBaseUrl(event.target.value);
                  setOllamaModels([]);
                  setOllamaError("");
                }}
                placeholder="http://192.168.8.183:8080/v1"
                className="bg-black/30 border-white/10 text-white"
              />
              <p className="text-xs text-white/60">
                Use the llama-server endpoint, for example http://192.168.8.183:8080/v1. Models load
                from /v1/models.
              </p>
              <label className="text-sm font-medium text-white" htmlFor="apiKey">
                Bearer API token
              </label>
              <Input
                id="apiKey"
                type="password"
                value={apiKey}
                onChange={(event) => {
                  setApiKey(event.target.value);
                  setOllamaModels([]);
                  setOllamaError("");
                }}
                placeholder="Enter the llama-server API token"
                className="bg-black/30 border-white/10 text-white"
              />
              <p className="text-xs text-white/50">
                Stored locally and sent to this server as an Authorization: Bearer token.
              </p>
              {ollamaError && (
                <p className="text-xs text-red-300" role="alert">
                  {ollamaError}
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => void refreshOllamaModels()}
                disabled={isOllamaLoading}
                className="border-white/10 text-white hover:bg-white/5"
              >
                {isOllamaLoading ? "Loading models..." : "Refresh model list"}
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="text-sm font-medium text-white" htmlFor="apiKey">
                {apiProvider === "openai"
                  ? "OpenAI API Key"
                  : apiProvider === "gemini"
                    ? "Gemini API Key"
                    : "Anthropic API Key"}
              </label>
              <Input
                id="apiKey"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  apiProvider === "openai"
                    ? "sk-..."
                    : apiProvider === "gemini"
                      ? "Enter your Gemini API key"
                      : "sk-ant-..."
                }
                className="bg-black/50 border-white/10 text-white"
              />
              {apiKey && <p className="text-xs text-white/50">Current: {maskApiKey(apiKey)}</p>}
              <p className="text-xs text-white/50">
                Your API key is stored locally and only sent to{" "}
                {apiProvider === "openai"
                  ? "OpenAI"
                  : apiProvider === "gemini"
                    ? "Google"
                    : "Anthropic"}
                .
              </p>
              <div className="mt-2 p-2 rounded-md bg-white/5 border border-white/10">
                <p className="text-xs text-white/80 mb-1">Don't have an API key?</p>
                {apiProvider === "openai" ? (
                  <>
                    <p className="text-xs text-white/60 mb-1">
                      1. Create an account at{" "}
                      <button
                        onClick={() => openExternalLink("https://platform.openai.com/signup")}
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        OpenAI
                      </button>
                    </p>
                    <p className="text-xs text-white/60 mb-1">
                      2. Go to{" "}
                      <button
                        onClick={() => openExternalLink("https://platform.openai.com/api-keys")}
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        API Keys
                      </button>{" "}
                      section
                    </p>
                    <p className="text-xs text-white/60">
                      3. Create a new secret key and paste it here
                    </p>
                  </>
                ) : apiProvider === "gemini" ? (
                  <>
                    <p className="text-xs text-white/60 mb-1">
                      1. Create an account at{" "}
                      <button
                        onClick={() => openExternalLink("https://aistudio.google.com/")}
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        Google AI Studio
                      </button>
                    </p>
                    <p className="text-xs text-white/60 mb-1">
                      2. Go to the{" "}
                      <button
                        onClick={() => openExternalLink("https://aistudio.google.com/app/apikey")}
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        API Keys
                      </button>{" "}
                      section
                    </p>
                    <p className="text-xs text-white/60">
                      3. Create a new API key and paste it here
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-white/60 mb-1">
                      1. Create an account at{" "}
                      <button
                        onClick={() => openExternalLink("https://console.anthropic.com/signup")}
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        Anthropic
                      </button>
                    </p>
                    <p className="text-xs text-white/60 mb-1">
                      2. Go to the{" "}
                      <button
                        onClick={() =>
                          openExternalLink("https://console.anthropic.com/settings/keys")
                        }
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        API Keys
                      </button>{" "}
                      section
                    </p>
                    <p className="text-xs text-white/60">
                      3. Create a new API key and paste it here
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2 mt-4">
            <label className="text-sm font-medium text-white mb-2 block">Keyboard Shortcuts</label>
            <div className="bg-black/30 border border-white/10 rounded-lg p-3">
              <div className="grid grid-cols-2 gap-y-2 text-xs">
                <div className="text-white/70">Toggle Visibility</div>
                <div className="text-white/90 font-mono">Ctrl+B / Cmd+B</div>

                <div className="text-white/70">Take Screenshot</div>
                <div className="text-white/90 font-mono">Ctrl+H / Cmd+H</div>

                <div className="text-white/70">Read Image</div>
                <div className="text-white/90 font-mono">Ctrl+T / Cmd+T</div>

                <div className="text-white/70">Solve extracted question</div>
                <div className="text-white/90 font-mono">Ctrl+Enter / Cmd+Enter</div>

                <div className="text-white/70">Add copied text to question</div>
                <div className="text-white/90 font-mono">Ctrl+W / Cmd+W</div>

                <div className="text-white/70">Dictate with microphone</div>
                <div className="text-white/90 font-mono">Ctrl+I / Cmd+I</div>

                <div className="text-white/70">Listen to headphone audio</div>
                <div className="text-white/90 font-mono">Ctrl+O / Cmd+O</div>

                <div className="text-white/70">Delete Last Screenshot</div>
                <div className="text-white/90 font-mono">Ctrl+L / Cmd+L</div>

                <div className="text-white/70">Reset View</div>
                <div className="text-white/90 font-mono">Ctrl+R / Cmd+R</div>

                <div className="text-white/70">Quit Application</div>
                <div className="text-white/90 font-mono">Ctrl+Q / Cmd+Q</div>

                <div className="text-white/70">Move Window</div>
                <div className="text-white/90 font-mono">Ctrl+Arrow Keys</div>

                <div className="text-white/70">Decrease Opacity</div>
                <div className="text-white/90 font-mono">Ctrl+[ / Cmd+[</div>

                <div className="text-white/70">Increase Opacity</div>
                <div className="text-white/90 font-mono">Ctrl+] / Cmd+]</div>

                <div className="text-white/70">Zoom Out</div>
                <div className="text-white/90 font-mono">Ctrl+- / Cmd+-</div>

                <div className="text-white/70">Reset Zoom</div>
                <div className="text-white/90 font-mono">Ctrl+0 / Cmd+0</div>

                <div className="text-white/70">Zoom In</div>
                <div className="text-white/90 font-mono">Ctrl+= / Cmd+=</div>
              </div>
            </div>
          </div>

          <div className="space-y-4 mt-4">
            <label className="text-sm font-medium text-white">AI Model Selection</label>
            <p className="text-xs text-white/60 -mt-3 mb-2">
              Select which models to use for each stage of the process
            </p>

            {modelCategories.map((category) => {
              // Get the appropriate model list based on selected provider
              const providerModels =
                apiProvider === "openai"
                  ? category.openaiModels
                  : apiProvider === "gemini"
                    ? category.geminiModels
                    : apiProvider === "anthropic"
                      ? category.anthropicModels
                      : ollamaModels;
              const models =
                apiProvider === "ollama" && category.key === "extractionModel"
                  ? providerModels.filter((model) => model.supportsVision)
                  : providerModels;

              return (
                <div key={category.key} className="mb-4">
                  <label className="text-sm font-medium text-white mb-1 block">
                    {category.title}
                  </label>
                  <p className="text-xs text-white/60 mb-2">
                    {apiProvider === "ollama"
                      ? category.key === "extractionModel"
                        ? "Use a vision model to read screenshots. The extracted problem text is then sent to the solution model."
                        : "This model receives the extracted problem text and generates the response."
                      : category.description}
                  </p>

                  <div className="space-y-2">
                    {models.map((m) => {
                      // Determine which state to use based on category key
                      const currentValue =
                        category.key === "extractionModel"
                          ? extractionModel
                          : category.key === "solutionModel"
                            ? solutionModel
                            : debuggingModel;

                      // Determine which setter function to use
                      const setValue =
                        category.key === "extractionModel"
                          ? setExtractionModel
                          : category.key === "solutionModel"
                            ? setSolutionModel
                            : setDebuggingModel;

                      return (
                        <div
                          key={m.id}
                          className={`p-2 rounded-lg cursor-pointer transition-colors ${
                            currentValue === m.id
                              ? "bg-white/10 border border-white/20"
                              : "bg-black/30 border border-white/5 hover:bg-white/5"
                          }`}
                          onClick={() => setValue(m.id)}
                        >
                          <div className="flex items-center gap-2">
                            <div
                              className={`w-3 h-3 rounded-full ${
                                currentValue === m.id ? "bg-white" : "bg-white/20"
                              }`}
                            />
                            <div>
                              <p className="font-medium text-white text-xs">{m.name}</p>
                              <p className="text-xs text-white/60">{m.description}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <DialogFooter className="flex justify-between sm:justify-between">
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            className="border-white/10 hover:bg-white/5 text-white"
          >
            Cancel
          </Button>
          <Button
            className="px-4 py-3 bg-white text-black rounded-xl font-medium hover:bg-white/90 transition-colors"
            onClick={handleSave}
            disabled={isLoading || !apiKey.trim()}
          >
            {isLoading ? "Saving..." : "Save Settings"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
