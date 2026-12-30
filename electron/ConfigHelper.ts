// ConfigHelper.ts
import fs from "node:fs";
import path from "node:path";
import { app } from "electron";
import { EventEmitter } from "events";
import { OpenAI } from "openai";

interface Config {
  apiKey: string;
  apiProvider: "openai" | "gemini" | "anthropic" | "ollama";
  ollamaBaseUrl: string;
  extractionModel: string;
  solutionModel: string;
  debuggingModel: string;
  language: string;
  opacity: number;
  inputMode: "text" | "text-and-image" | "image";
}

export class ConfigHelper extends EventEmitter {
  private configPath: string;
  private defaultConfig: Config = {
    apiKey: "",
    apiProvider: "gemini", // Default to Gemini
    ollamaBaseUrl: "http://192.168.8.183:8080/v1",
    extractionModel: "gemini-3.6-flash",
    solutionModel: "gemini-3.6-flash",
    debuggingModel: "gemini-3.6-flash",
    language: "python",
    opacity: 1.0,
    inputMode: "image",
  };

  constructor() {
    super();
    // Match the user data path configured during app initialization.
    try {
      this.configPath = path.join(app.getPath("appData"), "interview-coder-v1", "config.json");
      console.log("Config path:", this.configPath);
    } catch {
      console.warn("Could not access user data path, using fallback");
      this.configPath = path.join(process.cwd(), "config.json");
    }

    // Ensure the initial config file exists
    this.ensureConfigExists();
  }

  /**
   * Ensure config file exists
   */
  private ensureConfigExists(): void {
    try {
      if (!fs.existsSync(this.configPath)) {
        this.saveConfig(this.defaultConfig);
      }
    } catch (err) {
      console.error("Error ensuring config exists:", err);
    }
  }

  /**
   * Validate and sanitize model selection to ensure only allowed models are used
   */
  private sanitizeModelSelection(model: string, provider: Config["apiProvider"]): string {
    if (provider === "ollama") {
      return model.trim() || "qwen2.5-coder-14b";
    }

    if (provider === "openai") {
      // Only allow gpt-4o and gpt-4o-mini for OpenAI
      const allowedModels = ["gpt-4o", "gpt-4o-mini"];
      if (!allowedModels.includes(model)) {
        console.warn(`Invalid OpenAI model specified: ${model}. Using default model: gpt-4o`);
        return "gpt-4o";
      }
      return model;
    } else if (provider === "gemini") {
      const allowedModels = ["gemini-2.5-pro", "gemini-3.6-flash"];
      if (!allowedModels.includes(model)) {
        const migratedModels: Record<string, string> = {
          "gemini-1.5-pro": "gemini-3.6-flash",
          "gemini-2.0-flash": "gemini-3.6-flash",
          "gemini-2.5-flash": "gemini-3.6-flash",
        };
        const migratedModel = migratedModels[model];
        if (migratedModel) {
          console.warn(`Migrating retired Gemini model ${model} to ${migratedModel}`);
          return migratedModel;
        }

        console.warn(
          `Invalid Gemini model specified: ${model}. Using default model: gemini-3.6-flash`,
        );
        return "gemini-3.6-flash";
      }
      return model;
    } else if (provider === "anthropic") {
      const allowedModels = [
        "claude-fable-5-1",
        "claude-3-7-sonnet-20250219",
        "claude-3-5-sonnet-20241022",
        "claude-3-opus-20240229",
      ];
      if (!allowedModels.includes(model)) {
        console.warn(
          `Invalid Anthropic model specified: ${model}. Using default model: claude-fable-5-1`,
        );
        return "claude-fable-5-1";
      }
      return model;
    }
    // Default fallback
    return model;
  }

  public loadConfig(): Config {
    try {
      if (fs.existsSync(this.configPath)) {
        const configData = fs.readFileSync(this.configPath, "utf8");
        const config = JSON.parse(configData);

        // Ensure apiProvider is a valid value
        if (
          config.apiProvider !== "openai" &&
          config.apiProvider !== "gemini" &&
          config.apiProvider !== "anthropic" &&
          config.apiProvider !== "ollama"
        ) {
          config.apiProvider = "gemini"; // Default to Gemini if invalid
        }

        if (
          config.inputMode !== "text" &&
          config.inputMode !== "text-and-image" &&
          config.inputMode !== "image"
        ) {
          config.inputMode = this.defaultConfig.inputMode;
        }

        // Sanitize model selections to ensure only allowed models are used
        if (config.extractionModel) {
          config.extractionModel = this.sanitizeModelSelection(
            config.extractionModel,
            config.apiProvider,
          );
        }
        if (config.solutionModel) {
          config.solutionModel = this.sanitizeModelSelection(
            config.solutionModel,
            config.apiProvider,
          );
        }
        if (config.debuggingModel) {
          config.debuggingModel = this.sanitizeModelSelection(
            config.debuggingModel,
            config.apiProvider,
          );
        }

        return {
          ...this.defaultConfig,
          ...config,
          apiKey: config.apiKey || "",
          extractionModel:
            config.extractionModel ||
            (config.apiProvider === "ollama"
              ? "qwen2.5vl-vision"
              : this.defaultConfig.extractionModel),
          solutionModel:
            config.solutionModel ||
            (config.apiProvider === "ollama"
              ? "qwen2.5-coder-14b"
              : this.defaultConfig.solutionModel),
          debuggingModel:
            config.debuggingModel ||
            (config.apiProvider === "ollama"
              ? "qwen2.5-coder-14b"
              : this.defaultConfig.debuggingModel),
          ollamaBaseUrl: this.normalizeOpenAICompatibleBaseUrl(
            typeof config.ollamaBaseUrl === "string"
              ? config.ollamaBaseUrl
              : typeof config.openWebUIBaseUrl === "string"
                ? config.openWebUIBaseUrl.replace(/:3000(?=\/|$)/, ":8080")
                : typeof config.openWebUIModelsUrl === "string"
                  ? config.openWebUIModelsUrl
                      .replace(/\/api\/models\/?$/i, "")
                      .replace(/:3000(?=\/|$)/, ":8080")
                  : this.defaultConfig.ollamaBaseUrl,
          ),
        };
      }

      // If no config exists, create a default one
      this.saveConfig(this.defaultConfig);
      return this.defaultConfig;
    } catch (err) {
      console.error("Error loading config:", err);
      return this.defaultConfig;
    }
  }

  /**
   * Save configuration to disk
   */
  public saveConfig(config: Config): void {
    try {
      // Ensure the directory exists
      const configDir = path.dirname(this.configPath);
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }
      // Write the config file
      fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2));
    } catch (err) {
      console.error("Error saving config:", err);
      throw err;
    }
  }

  /**
   * Update specific configuration values
   */
  public updateConfig(updates: Partial<Config>): Config {
    try {
      const currentConfig = this.loadConfig();
      if (updates.ollamaBaseUrl !== undefined) {
        updates.ollamaBaseUrl = this.normalizeOpenAICompatibleBaseUrl(updates.ollamaBaseUrl);
      }

      let provider = updates.apiProvider || currentConfig.apiProvider;

      // Auto-detect provider based on API key format if a new key is provided
      if (updates.apiKey && !updates.apiProvider) {
        // If API key starts with "sk-", it's likely an OpenAI key
        if (updates.apiKey.trim().startsWith("sk-")) {
          provider = "openai";
          console.log("Auto-detected OpenAI API key format");
        } else if (updates.apiKey.trim().startsWith("sk-ant-")) {
          provider = "anthropic";
          console.log("Auto-detected Anthropic API key format");
        } else {
          provider = "gemini";
          console.log("Using Gemini API key format (default)");
        }

        // Update the provider in the updates object
        updates.apiProvider = provider;
      }

      // If provider is changing, reset models to the default for that provider
      if (updates.apiProvider && updates.apiProvider !== currentConfig.apiProvider) {
        if (updates.apiProvider === "openai") {
          updates.extractionModel = "gpt-4o";
          updates.solutionModel = "gpt-4o";
          updates.debuggingModel = "gpt-4o";
        } else if (updates.apiProvider === "anthropic") {
          updates.extractionModel = "claude-fable-5-1";
          updates.solutionModel = "claude-fable-5-1";
          updates.debuggingModel = "claude-fable-5-1";
        } else if (updates.apiProvider === "ollama") {
          updates.extractionModel = updates.extractionModel || "qwen2.5vl-vision";
          updates.solutionModel = updates.solutionModel || "qwen2.5-coder-14b";
          updates.debuggingModel = updates.debuggingModel || "qwen2.5-coder-14b";
        } else {
          updates.extractionModel = "gemini-3.6-flash";
          updates.solutionModel = "gemini-3.6-flash";
          updates.debuggingModel = "gemini-3.6-flash";
        }
      }

      // Sanitize model selections in the updates
      if (updates.extractionModel) {
        updates.extractionModel = this.sanitizeModelSelection(updates.extractionModel, provider);
      }
      if (updates.solutionModel) {
        updates.solutionModel = this.sanitizeModelSelection(updates.solutionModel, provider);
      }
      if (updates.debuggingModel) {
        updates.debuggingModel = this.sanitizeModelSelection(updates.debuggingModel, provider);
      }

      const newConfig = { ...currentConfig, ...updates };
      if (
        newConfig.inputMode !== "text" &&
        newConfig.inputMode !== "text-and-image" &&
        newConfig.inputMode !== "image"
      ) {
        throw new Error("Invalid input mode");
      }
      this.saveConfig(newConfig);

      // Only emit update event for changes other than opacity
      // This prevents re-initializing the AI client when only opacity changes
      if (
        updates.apiKey !== undefined ||
        updates.apiProvider !== undefined ||
        updates.ollamaBaseUrl !== undefined ||
        updates.extractionModel !== undefined ||
        updates.solutionModel !== undefined ||
        updates.debuggingModel !== undefined ||
        updates.language !== undefined
      ) {
        this.emit("config-updated", newConfig);
      }

      return newConfig;
    } catch (error) {
      console.error("Error updating config:", error);
      throw error;
    }
  }

  public normalizeOpenAICompatibleBaseUrl(value: string): string {
    let url: URL;
    try {
      url = new URL(value.trim());
    } catch {
      throw new Error(
        "Enter a valid OpenAI-compatible server URL, such as http://192.168.8.183:8080/v1.",
      );
    }

    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error(
        "Server URL must use HTTP or HTTPS and must not include credentials, a query, or a fragment.",
      );
    }

    if (url.port === "11434") {
      url.port = "8080";
    }

    const pathname = url.pathname.replace(/\/+$/, "").replace(/\/(?:api\/tags|api|v1)$/i, "");
    return `${url.origin}${pathname}/v1`;
  }

  /**
   * Check if the API key is configured
   */
  public hasApiKey(): boolean {
    const config = this.loadConfig();
    return !!config.apiKey && config.apiKey.trim().length > 0;
  }

  /**
   * Validate the API key format
   */
  public isValidApiKeyFormat(
    apiKey: string,
    provider?: "openai" | "gemini" | "anthropic",
  ): boolean {
    // If provider is not specified, attempt to auto-detect
    if (!provider) {
      if (apiKey.trim().startsWith("sk-")) {
        if (apiKey.trim().startsWith("sk-ant-")) {
          provider = "anthropic";
        } else {
          provider = "openai";
        }
      } else {
        provider = "gemini";
      }
    }

    if (provider === "openai") {
      // Basic format validation for OpenAI API keys
      return /^sk-[a-zA-Z0-9]{32,}$/.test(apiKey.trim());
    } else if (provider === "gemini") {
      // Basic format validation for Gemini API keys (usually alphanumeric with no specific prefix)
      return apiKey.trim().length >= 10; // Assuming Gemini keys are at least 10 chars
    } else if (provider === "anthropic") {
      // Basic format validation for Anthropic API keys
      return /^sk-ant-[a-zA-Z0-9]{32,}$/.test(apiKey.trim());
    }

    return false;
  }

  /**
   * Get the stored opacity value
   */
  public getOpacity(): number {
    const config = this.loadConfig();
    return config.opacity !== undefined ? config.opacity : 1.0;
  }

  /**
   * Set the window opacity value
   */
  public setOpacity(opacity: number): void {
    // Ensure opacity is between 0.1 and 1.0
    const validOpacity = Math.min(1.0, Math.max(0.1, opacity));
    this.updateConfig({ opacity: validOpacity });
  }

  /**
   * Get the preferred programming language
   */
  public getLanguage(): string {
    const config = this.loadConfig();
    return config.language || "python";
  }

  /**
   * Set the preferred programming language
   */
  public setLanguage(language: string): void {
    this.updateConfig({ language });
  }

  /**
   * Test API key with the selected provider
   */
  public async testApiKey(
    apiKey: string,
    provider?: "openai" | "gemini" | "anthropic",
  ): Promise<{ valid: boolean; error?: string }> {
    // Auto-detect provider based on key format if not specified
    if (!provider) {
      if (apiKey.trim().startsWith("sk-")) {
        if (apiKey.trim().startsWith("sk-ant-")) {
          provider = "anthropic";
          console.log("Auto-detected Anthropic API key format for testing");
        } else {
          provider = "openai";
          console.log("Auto-detected OpenAI API key format for testing");
        }
      } else {
        provider = "gemini";
        console.log("Using Gemini API key format for testing (default)");
      }
    }

    if (provider === "openai") {
      return this.testOpenAIKey(apiKey);
    } else if (provider === "gemini") {
      return this.testGeminiKey(apiKey);
    } else if (provider === "anthropic") {
      return this.testAnthropicKey(apiKey);
    }

    return { valid: false, error: "Unknown API provider" };
  }

  /**
   * Test OpenAI API key
   */
  private async testOpenAIKey(apiKey: string): Promise<{ valid: boolean; error?: string }> {
    try {
      const openai = new OpenAI({ apiKey });
      // Make a simple API call to test the key
      await openai.models.list();
      return { valid: true };
    } catch (error: unknown) {
      console.error("OpenAI API key test failed:", error);

      // Determine the specific error type for better error messages
      let errorMessage = "Unknown error validating OpenAI API key";

      if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        error.status === 401
      ) {
        errorMessage = "Invalid API key. Please check your OpenAI key and try again.";
      } else if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        error.status === 429
      ) {
        errorMessage =
          "Rate limit exceeded. Your OpenAI API key has reached its request limit or has insufficient quota.";
      } else if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        error.status === 500
      ) {
        errorMessage = "OpenAI server error. Please try again later.";
      } else if (error instanceof Error) {
        errorMessage = `Error: ${error.message}`;
      }

      return { valid: false, error: errorMessage };
    }
  }

  /**
   * Test Gemini API key
   * Note: This is a simplified implementation since we don't have the actual Gemini client
   */
  private async testGeminiKey(apiKey: string): Promise<{ valid: boolean; error?: string }> {
    try {
      // For now, we'll just do a basic check to ensure the key exists and has valid format
      // In production, you would connect to the Gemini API and validate the key
      if (apiKey && apiKey.trim().length >= 20) {
        // Here you would actually validate the key with a Gemini API call
        return { valid: true };
      }
      return { valid: false, error: "Invalid Gemini API key format." };
    } catch (error: unknown) {
      console.error("Gemini API key test failed:", error);
      let errorMessage = "Unknown error validating Gemini API key";

      if (error instanceof Error) {
        errorMessage = `Error: ${error.message}`;
      }

      return { valid: false, error: errorMessage };
    }
  }

  /**
   * Test Anthropic API key
   * Note: This is a simplified implementation since we don't have the actual Anthropic client
   */
  private async testAnthropicKey(apiKey: string): Promise<{ valid: boolean; error?: string }> {
    try {
      // For now, we'll just do a basic check to ensure the key exists and has valid format
      // In production, you would connect to the Anthropic API and validate the key
      if (apiKey && /^sk-ant-[a-zA-Z0-9]{32,}$/.test(apiKey.trim())) {
        // Here you would actually validate the key with an Anthropic API call
        return { valid: true };
      }
      return { valid: false, error: "Invalid Anthropic API key format." };
    } catch (error: unknown) {
      console.error("Anthropic API key test failed:", error);
      let errorMessage = "Unknown error validating Anthropic API key";

      if (error instanceof Error) {
        errorMessage = `Error: ${error.message}`;
      }

      return { valid: false, error: errorMessage };
    }
  }
}

// Export a singleton instance
export const configHelper = new ConfigHelper();
