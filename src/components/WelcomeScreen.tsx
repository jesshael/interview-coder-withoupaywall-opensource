import React, { useEffect, useRef } from 'react';
import { Button } from './ui/button';

interface WelcomeScreenProps {
  onOpenSettings: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onOpenSettings }) => {
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const content = contentRef.current
    if (!content) return

    const updateDimensions = () => {
      window.electronAPI.updateContentDimensions({
        width: content.scrollWidth,
        height: content.scrollHeight
      })
    }

    const resizeObserver = new ResizeObserver(updateDimensions)
    resizeObserver.observe(content)
    updateDimensions()

    return () => resizeObserver.disconnect()
  }, [])

  return (
    <div
      ref={contentRef}
      className="w-[400px] max-w-[calc(100vw-24px)] overflow-x-hidden bg-black p-3"
    >
      <div
        className="w-full min-w-0 bg-black border border-white/10 rounded-xl p-5 shadow-lg"
      >
        <h1 className="text-2xl font-bold text-white mb-6 flex flex-wrap items-center gap-2">
          <span>Stealth</span>
          <span className="text-sm font-normal px-2 py-0.5 bg-blue-500/20 text-blue-400 rounded-md">Unlocked Edition</span>
        </h1>
        
        <div className="mb-8">
          <h2 className="text-lg font-medium text-white mb-3">Welcome to Stealth</h2>
          <p className="text-white/70 text-sm mb-4">
            This application helps you ace technical interviews by providing AI-powered
            solutions to coding problems.
          </p>
          <div className="bg-white/5 border border-white/10 rounded-lg p-4 mb-4">
            <h3 className="text-white/90 font-medium mb-2">Global Shortcuts</h3>
            <ul className="space-y-2">
              <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 text-sm">
                <span className="text-white/70">Toggle Visibility</span>
                <span className="text-white/90">Ctrl+B / Cmd+B</span>
              </li>
              <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 text-sm">
                <span className="text-white/70">Take Screenshot</span>
                <span className="text-white/90">Ctrl+H / Cmd+H</span>
              </li>
              <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 text-sm">
                <span className="text-white/70">Delete Last Screenshot</span>
                <span className="text-white/90">Ctrl+L / Cmd+L</span>
              </li>
              <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 text-sm">
                <span className="text-white/70">Read Image</span>
                <span className="text-white/90">Ctrl+T / Cmd+T</span>
              </li>
              <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 text-sm">
                <span className="text-white/70">Solve extracted question</span>
                <span className="text-white/90">Ctrl+Enter / Cmd+Enter</span>
              </li>
              <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                <span className="text-white/70">Add Copied Text to Question</span>
                <span className="text-white/90">Ctrl+W / Cmd+W</span>
              </li>
              <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                <span className="text-white/70">Dictate with Microphone</span>
                <span className="text-white/90">Ctrl+I / Cmd+I</span>
              </li>
              <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                <span className="text-white/70">Listen to Headphone Audio</span>
                <span className="text-white/90">Ctrl+O / Cmd+O</span>
              </li>
              <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                <span className="text-white/70">Move Window</span>
                <span className="text-white/90">Ctrl+Arrow Keys</span>
              </li>
              <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                <span className="text-white/70">Reset View</span>
                <span className="text-white/90">Ctrl+R / Cmd+R</span>
              </li>
              <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                <span className="text-white/70">Quit App</span>
                <span className="text-white/90">Ctrl+Q / Cmd+Q</span>
              </li>
            </ul>
          </div>
        </div>
        
        <div className="bg-white/5 border border-white/10 rounded-lg p-4 mb-6">
          <h3 className="text-white/90 font-medium mb-2">Getting Started</h3>
          <p className="text-white/70 text-sm mb-3">
            Before using the application, you need to configure your OpenAI API key.
          </p>
          <Button 
            className="w-full px-4 py-3 bg-white text-black rounded-xl font-medium hover:bg-white/90 transition-colors flex items-center justify-center gap-2"
            onClick={onOpenSettings}
          >
            Open Settings
          </Button>
        </div>
        
        <div className="text-white/40 text-xs text-center">
          Start by taking screenshots of your coding problem (Ctrl+H / Cmd+H)
        </div>
      </div>
    </div>
  );
};