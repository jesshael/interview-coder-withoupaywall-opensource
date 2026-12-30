import { globalShortcut, app, clipboard } from "electron";
import { IShortcutsHelperDeps } from "./main";
import { configHelper } from "./ConfigHelper";

export class ShortcutsHelper {
  private deps: IShortcutsHelperDeps;

  constructor(deps: IShortcutsHelperDeps) {
    this.deps = deps;
  }

  private adjustOpacity(delta: number): void {
    const mainWindow = this.deps.getMainWindow();
    if (!mainWindow) return;

    let currentOpacity = mainWindow.getOpacity();
    let newOpacity = Math.max(0.1, Math.min(1.0, currentOpacity + delta));
    console.log(`Adjusting opacity from ${currentOpacity} to ${newOpacity}`);

    mainWindow.setOpacity(newOpacity);

    // Save the opacity setting to config without re-initializing the client
    try {
      const config = configHelper.loadConfig();
      config.opacity = newOpacity;
      configHelper.saveConfig(config);
    } catch (error) {
      console.error("Error saving opacity to config:", error);
    }

    // If we're making the window visible, also make sure it's shown and interaction is enabled
    if (newOpacity > 0.1 && !this.deps.isVisible()) {
      this.deps.toggleMainWindow();
    }
  }

  public registerGlobalShortcuts(): void {
    globalShortcut.register("CommandOrControl+W", () => {
      const mainWindow = this.deps.getMainWindow();
      if (!mainWindow || mainWindow.isDestroyed()) return;

      const text = clipboard.readText().trim();
      if (text) {
        this.deps.setView("queue");
      }
      mainWindow.webContents.send("paste-question-text", text);
    });

    globalShortcut.register("CommandOrControl+H", async () => {
      const mainWindow = this.deps.getMainWindow();
      if (mainWindow) {
        console.log("Taking screenshot...");
        try {
          const screenshotPath = await this.deps.takeScreenshot();
          const preview = await this.deps.getImagePreview(screenshotPath);
          mainWindow.webContents.send("screenshot-taken", {
            path: screenshotPath,
            preview,
          });
        } catch (error) {
          console.error("Error capturing screenshot:", error);
          if (!mainWindow.isDestroyed()) {
            mainWindow.webContents.send(
              "screenshot-error",
              error instanceof Error ? error.message : String(error),
            );
          }
        }
      }
    });

    globalShortcut.register("CommandOrControl+Enter", async () => {
      const mainWindow = this.deps.getMainWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("solve-with-voice");
      }
    });

    globalShortcut.register("CommandOrControl+T", () => {
      const mainWindow = this.deps.getMainWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("read-image");
      }
    });

    globalShortcut.register("CommandOrControl+I", () => {
      const mainWindow = this.deps.getMainWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("toggle-microphone");
      }
    });

    globalShortcut.register("CommandOrControl+O", () => {
      const mainWindow = this.deps.getMainWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("toggle-headphones");
      }
    });

    globalShortcut.register("CommandOrControl+R", () => {
      console.log("Command + R pressed. Canceling requests and resetting queues...");

      // Cancel ongoing API requests
      this.deps.processingHelper?.cancelOngoingRequests();

      // Clear both screenshot queues
      this.deps.clearQueues();

      console.log("Cleared queues.");

      // Update the view state to 'queue'
      this.deps.setView("queue");

      // Notify renderer process to switch view to 'queue'
      const mainWindow = this.deps.getMainWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("reset-view");
        mainWindow.webContents.send("reset");
      }
    });

    // Move the window with Ctrl/Cmd + Arrow keys.
    globalShortcut.register("CommandOrControl+Left", () => {
      console.log("Command/Ctrl + Left pressed. Moving window left.");
      this.deps.moveWindowLeft();
    });

    globalShortcut.register("CommandOrControl+Right", () => {
      console.log("Command/Ctrl + Right pressed. Moving window right.");
      this.deps.moveWindowRight();
    });

    globalShortcut.register("CommandOrControl+Down", () => {
      console.log("Command/Ctrl + Down pressed. Moving window down.");
      this.deps.moveWindowDown();
    });

    globalShortcut.register("CommandOrControl+Up", () => {
      console.log("Command/Ctrl + Up pressed. Moving window up.");
      this.deps.moveWindowUp();
    });

    // Keep the previous key combinations available for compatibility.
    globalShortcut.register("CommandOrControl+Alt+Left", () => {
      console.log("Command/Ctrl + Alt + Left pressed. Moving window left.");
      this.deps.moveWindowLeft();
    });

    globalShortcut.register("CommandOrControl+Alt+Right", () => {
      console.log("Command/Ctrl + Alt + Right pressed. Moving window right.");
      this.deps.moveWindowRight();
    });

    globalShortcut.register("CommandOrControl+Alt+Down", () => {
      console.log("Command/Ctrl + Alt + Down pressed. Moving window down.");
      this.deps.moveWindowDown();
    });

    globalShortcut.register("CommandOrControl+Alt+Up", () => {
      console.log("Command/Ctrl + Alt + Up pressed. Moving window up.");
      this.deps.moveWindowUp();
    });

    globalShortcut.register("CommandOrControl+B", () => {
      console.log("Command/Ctrl + B pressed. Toggling window visibility.");
      this.deps.toggleMainWindow();
    });

    globalShortcut.register("CommandOrControl+Q", () => {
      console.log("Command/Ctrl + Q pressed. Quitting application.");
      app.quit();
    });

    // Adjust opacity shortcuts
    globalShortcut.register("CommandOrControl+[", () => {
      console.log("Command/Ctrl + [ pressed. Decreasing opacity.");
      this.adjustOpacity(-0.1);
    });

    globalShortcut.register("CommandOrControl+]", () => {
      console.log("Command/Ctrl + ] pressed. Increasing opacity.");
      this.adjustOpacity(0.1);
    });

    // Zoom controls
    globalShortcut.register("CommandOrControl+-", () => {
      console.log("Command/Ctrl + - pressed. Zooming out.");
      const mainWindow = this.deps.getMainWindow();
      if (mainWindow) {
        const currentZoom = mainWindow.webContents.getZoomLevel();
        mainWindow.webContents.setZoomLevel(currentZoom - 0.5);
      }
    });

    globalShortcut.register("CommandOrControl+0", () => {
      console.log("Command/Ctrl + 0 pressed. Resetting zoom.");
      const mainWindow = this.deps.getMainWindow();
      if (mainWindow) {
        mainWindow.webContents.setZoomLevel(0);
      }
    });

    globalShortcut.register("CommandOrControl+=", () => {
      console.log("Command/Ctrl + = pressed. Zooming in.");
      const mainWindow = this.deps.getMainWindow();
      if (mainWindow) {
        const currentZoom = mainWindow.webContents.getZoomLevel();
        mainWindow.webContents.setZoomLevel(currentZoom + 0.5);
      }
    });

    // Delete last screenshot shortcut
    globalShortcut.register("CommandOrControl+L", () => {
      console.log("Command/Ctrl + L pressed. Deleting last screenshot.");
      const mainWindow = this.deps.getMainWindow();
      if (mainWindow) {
        // Send an event to the renderer to delete the last screenshot
        mainWindow.webContents.send("delete-last-screenshot");
      }
    });

    // Unregister shortcuts when quitting
    app.on("will-quit", () => {
      globalShortcut.unregisterAll();
    });
  }
}
