import React from "react";

export const LANGUAGE_OPTIONS = [
  { value: "python", label: "Python" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "react", label: "React" },
  { value: "angular", label: "Angular" },
  { value: "vue", label: "Vue" },
  { value: "java", label: "Java" },
  { value: "golang", label: "Go" },
  { value: "cpp", label: "C++" },
  { value: "swift", label: "Swift" },
  { value: "kotlin", label: "Kotlin" },
  { value: "ruby", label: "Ruby" },
  { value: "sql", label: "SQL" },
  { value: "r", label: "R" },
  { value: "csharp", label: "C#" },
  { value: "rust", label: "Rust" },
] as const;

interface LanguageSelectorProps {
  currentLanguage: string;
  setLanguage: (language: string) => void;
  compact?: boolean;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  currentLanguage,
  setLanguage,
  compact = false,
}) => {
  const orderedLanguages = [
    ...LANGUAGE_OPTIONS.filter(({ value }) => value === currentLanguage),
    ...LANGUAGE_OPTIONS.filter(({ value }) => value !== currentLanguage),
  ];

  const handleLanguageChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLanguage = e.target.value;

    try {
      // Save language preference to electron store
      await window.electronAPI.updateConfig({ language: newLanguage });

      // Update global language variable
      window.__LANGUAGE__ = newLanguage;

      // Update state in React
      setLanguage(newLanguage);

      console.log(`Language changed to ${newLanguage}`);
    } catch (error) {
      console.error("Error updating language:", error);
    }
  };

  return (
    <div className={compact ? "" : "mb-3 px-2 space-y-1"}>
      <div
        className={
          compact ? "" : "flex items-center justify-between text-[13px] font-medium text-white/90"
        }
      >
        {!compact && <span>Language</span>}
        <select
          aria-label="Solution language"
          value={currentLanguage}
          onChange={handleLanguageChange}
          className={`bg-black/80 text-white/90 rounded px-2 py-1 outline-none border border-white/10 focus:border-white/20 ${
            compact ? "text-xs" : "text-sm"
          }`}
          style={{ WebkitAppearance: "menulist" }}
        >
          {orderedLanguages.map(({ value, label }) => (
            <option key={value} value={value} className="bg-black text-white">
              {label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
