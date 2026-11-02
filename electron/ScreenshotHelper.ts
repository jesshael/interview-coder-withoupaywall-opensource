// ScreenshotHelper.ts

import path from "node:path";
import fs from "node:fs";
import { app, desktopCapturer, screen } from "electron";
import { v4 as uuidv4 } from "uuid";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export class ScreenshotHelper {
  private screenshotQueue: string[] = [];
  private extraScreenshotQueue: string[] = [];
  private readonly MAX_SCREENSHOTS = 5;

  private readonly screenshotDir: string;
  private readonly extraScreenshotDir: string;
  private readonly tempDir: string;

  private view: "queue" | "solutions" | "debug" = "queue";

  constructor(view: "queue" | "solutions" | "debug" = "queue") {
    this.view = view;

    // Initialize directories
    this.screenshotDir = path.join(app.getPath("userData"), "screenshots");
    this.extraScreenshotDir = path.join(
      app.getPath("userData"),
      "extra_screenshots"
    );
    this.tempDir = path.join(
      app.getPath("temp"),
      "interview-coder-screenshots"
    );

    // Create directories if they don't exist
    this.ensureDirectoriesExist();

    this.loadExistingScreenshots();
  }

  private ensureDirectoriesExist(): void {
    const directories = [
      this.screenshotDir,
      this.extraScreenshotDir,
      this.tempDir,
    ];

    for (const dir of directories) {
      if (!fs.existsSync(dir)) {
        try {
          fs.mkdirSync(dir, { recursive: true });
          console.log(`Created directory: ${dir}`);
        } catch (err) {
          console.error(`Error creating directory ${dir}:`, err);
        }
      }
    }
  }

  private loadExistingScreenshots(): void {
    try {
      const loadQueue = (directory: string): string[] =>
        fs
          .readdirSync(directory)
          .filter((file) => file.endsWith(".png"))
          .map((file) => {
            const screenshotPath = path.join(directory, file);
            return {
              path: screenshotPath,
              modifiedAt: fs.statSync(screenshotPath).mtimeMs,
            };
          })
          .sort((left, right) => left.modifiedAt - right.modifiedAt)
          .slice(-this.MAX_SCREENSHOTS)
          .map((screenshot) => screenshot.path);

      this.screenshotQueue = loadQueue(this.screenshotDir);
      this.extraScreenshotQueue = loadQueue(this.extraScreenshotDir);
      console.log("Restored screenshot queues:", {
        main: this.screenshotQueue.length,
        extra: this.extraScreenshotQueue.length,
      });
    } catch (err) {
      console.error("Error restoring screenshot queues:", err);
    }
  }

  public getView(): "queue" | "solutions" | "debug" {
    return this.view;
  }

  public setView(view: "queue" | "solutions" | "debug"): void {
    console.log("Setting view in ScreenshotHelper:", view);
    console.log(
      "Current queues - Main:",
      this.screenshotQueue,
      "Extra:",
      this.extraScreenshotQueue
    );
    this.view = view;
  }

  public getScreenshotQueue(): string[] {
    return this.screenshotQueue;
  }

  public getExtraScreenshotQueue(): string[] {
    console.log("Getting extra screenshot queue:", this.extraScreenshotQueue);
    return this.extraScreenshotQueue;
  }

  public clearQueues(): void {
    // Clear screenshotQueue
    this.screenshotQueue.forEach((screenshotPath) => {
      fs.unlink(screenshotPath, (err) => {
        if (err)
          console.error(`Error deleting screenshot at ${screenshotPath}:`, err);
      });
    });
    this.screenshotQueue = [];

    // Clear extraScreenshotQueue
    this.extraScreenshotQueue.forEach((screenshotPath) => {
      fs.unlink(screenshotPath, (err) => {
        if (err)
          console.error(
            `Error deleting extra screenshot at ${screenshotPath}:`,
            err
          );
      });
    });
    this.extraScreenshotQueue = [];
  }

  private async captureScreenshot(): Promise<Buffer> {
    if (process.platform === "win32") {
      try {
        return await this.captureWindowsScreenshot();
      } catch (windowsError) {
        console.warn(
          "Windows GDI screenshot failed; trying Electron capture:",
          windowsError
        );
        try {
          return await this.captureElectronScreenshot();
        } catch (electronError) {
          throw new Error(
            `Windows screenshot failed. PowerShell: ${
              windowsError instanceof Error
                ? windowsError.message
                : String(windowsError)
            }; Electron: ${
              electronError instanceof Error
                ? electronError.message
                : String(electronError)
            }`
          );
        }
      }
    }

    return this.captureElectronScreenshot();
  }

  private async captureElectronScreenshot(): Promise<Buffer> {
    try {
      console.log("Starting screenshot capture...");

      const cursorPoint = screen.getCursorScreenPoint();
      const display = screen.getDisplayNearestPoint(cursorPoint);
      const sources = await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: display.size,
      });
      const source = sources.find(
        (candidate) => candidate.display_id === String(display.id)
      );

      if (!source || source.thumbnail.isEmpty()) {
        throw new Error(`Could not capture display ${display.id}`);
      }

      const buffer = source.thumbnail.toPNG();
      if (buffer.length === 0) {
        throw new Error(`Screenshot of display ${display.id} was empty`);
      }
      console.log(
        `Screenshot captured successfully, size: ${buffer.length} bytes`
      );
      return buffer;
    } catch (error) {
      console.error("Error capturing screenshot:", error);
      throw new Error(
        `Failed to capture screenshot: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  /** Windows fallback that captures only the display under the cursor. */
  private async captureWindowsScreenshot(): Promise<Buffer> {
    console.log("Attempting Windows screenshot of the display under the cursor");
    const tempFile = path.join(this.tempDir, `ps-temp-${uuidv4()}.png`);
    try {
      const escapedTempFile = tempFile.replace(/'/g, "''");
      const psScript = `
        $ErrorActionPreference = 'Stop'
        Add-Type -AssemblyName System.Windows.Forms,System.Drawing
        $bounds = [System.Windows.Forms.Screen]::FromPoint([System.Windows.Forms.Cursor]::Position).Bounds
        $bmp = [System.Drawing.Bitmap]::new($bounds.Width, $bounds.Height)
        try {
          $graphics = [System.Drawing.Graphics]::FromImage($bmp)
          try {
            $graphics.CopyFromScreen($bounds.Left, $bounds.Top, 0, 0, $bounds.Size)
            $bmp.Save('${escapedTempFile}', [System.Drawing.Imaging.ImageFormat]::Png)
          } finally {
            $graphics.Dispose()
          }
        } finally {
          $bmp.Dispose()
        }
      `;

      await execFileAsync("powershell", [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        psScript,
      ]);

      if (!fs.existsSync(tempFile)) {
        throw new Error("PowerShell screenshot file was not created");
      }

      return await fs.promises.readFile(tempFile);
    } catch (error) {
      console.error("Windows screenshot capture failed:", error);
      throw new Error(
        `Failed to capture screenshot: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    } finally {
      try {
        if (fs.existsSync(tempFile)) {
          await fs.promises.unlink(tempFile);
        }
      } catch (cleanupError) {
        console.warn("Failed to clean up PowerShell temp file:", cleanupError);
      }
    }
  }

  public async takeScreenshot(
    hideMainWindow: () => void,
    showMainWindow: () => void
  ): Promise<string> {
    console.log("Taking screenshot in view:", this.view);
    hideMainWindow();

    // Increased delay for window hiding on Windows
    const hideDelay = process.platform === "win32" ? 500 : 300;
    await new Promise((resolve) => setTimeout(resolve, hideDelay));

    let screenshotPath = "";
    try {
      // Get screenshot buffer using cross-platform method
      const screenshotBuffer = await this.captureScreenshot();

      if (!screenshotBuffer || screenshotBuffer.length === 0) {
        throw new Error("Screenshot capture returned empty buffer");
      }

      // Save and manage the screenshot based on current view
      if (this.view === "queue") {
        screenshotPath = path.join(this.screenshotDir, `${uuidv4()}.png`);
        const screenshotDir = path.dirname(screenshotPath);
        if (!fs.existsSync(screenshotDir)) {
          fs.mkdirSync(screenshotDir, { recursive: true });
        }
        await fs.promises.writeFile(screenshotPath, screenshotBuffer);
        console.log("Adding screenshot to main queue:", screenshotPath);
        this.screenshotQueue.push(screenshotPath);
        if (this.screenshotQueue.length > this.MAX_SCREENSHOTS) {
          const removedPath = this.screenshotQueue.shift();
          if (removedPath) {
            try {
              await fs.promises.unlink(removedPath);
              console.log(
                "Removed old screenshot from main queue:",
                removedPath
              );
            } catch (error) {
              console.error("Error removing old screenshot:", error);
            }
          }
        }
      } else {
        // In solutions view, only add to extra queue
        screenshotPath = path.join(this.extraScreenshotDir, `${uuidv4()}.png`);
        const screenshotDir = path.dirname(screenshotPath);
        if (!fs.existsSync(screenshotDir)) {
          fs.mkdirSync(screenshotDir, { recursive: true });
        }
        await fs.promises.writeFile(screenshotPath, screenshotBuffer);
        console.log("Adding screenshot to extra queue:", screenshotPath);
        this.extraScreenshotQueue.push(screenshotPath);
        if (this.extraScreenshotQueue.length > this.MAX_SCREENSHOTS) {
          const removedPath = this.extraScreenshotQueue.shift();
          if (removedPath) {
            try {
              await fs.promises.unlink(removedPath);
              console.log(
                "Removed old screenshot from extra queue:",
                removedPath
              );
            } catch (error) {
              console.error("Error removing old screenshot:", error);
            }
          }
        }
      }
    } catch (error) {
      console.error("Screenshot error:", error);
      throw error;
    } finally {
      // Increased delay for showing window again
      await new Promise((resolve) => setTimeout(resolve, 200));
      showMainWindow();
    }

    return screenshotPath;
  }

  public async getImagePreview(filepath: string): Promise<string> {
    try {
      if (!fs.existsSync(filepath)) {
        console.error(`Image file not found: ${filepath}`);
        return "";
      }

      const data = await fs.promises.readFile(filepath);
      return `data:image/png;base64,${data.toString("base64")}`;
    } catch (error) {
      console.error("Error reading image:", error);
      return "";
    }
  }

  public async deleteScreenshot(
    path: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      if (fs.existsSync(path)) {
        await fs.promises.unlink(path);
      }

      if (this.view === "queue") {
        this.screenshotQueue = this.screenshotQueue.filter(
          (filePath) => filePath !== path
        );
      } else {
        this.extraScreenshotQueue = this.extraScreenshotQueue.filter(
          (filePath) => filePath !== path
        );
      }
      return { success: true };
    } catch (error) {
      console.error("Error deleting file:", error);
      return { success: false, error: error.message };
    }
  }

  public clearExtraScreenshotQueue(): void {
    // Clear extraScreenshotQueue
    this.extraScreenshotQueue.forEach((screenshotPath) => {
      if (fs.existsSync(screenshotPath)) {
        fs.unlink(screenshotPath, (err) => {
          if (err)
            console.error(
              `Error deleting extra screenshot at ${screenshotPath}:`,
              err
            );
        });
      }
    });
    this.extraScreenshotQueue = [];
  }
}
