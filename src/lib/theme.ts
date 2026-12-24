export type Theme = "light" | "dark";

/** What the visitor picked. "system" is stored as the absence of a saved theme. */
export type ThemeChoice = Theme | "system";

export const THEME_STORAGE_KEY = "theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * Runs as a blocking inline script in <head>, before first paint, so the page never flashes
 * the wrong theme. Kept as a string because it has to execute before React hydrates.
 *
 * Reads an explicit choice from localStorage first; with none stored, follows the OS. Both
 * reads are guarded — localStorage throws in some privacy modes, and matchMedia is missing
 * in very old browsers.
 *
 * The choice itself goes on <html data-theme-choice>, so CSS can mark the selected option in
 * the theme switch before hydration too.
 */
export const THEME_INIT_SCRIPT = `
(function () {
  var root = document.documentElement;
  var stored = null;
  try {
    stored = localStorage.getItem("${THEME_STORAGE_KEY}");
  } catch (e) {}
  var choice = stored === "dark" || stored === "light" ? stored : "system";
  var isDark =
    choice === "system" ? !!window.matchMedia && window.matchMedia("${DARK_QUERY}").matches : choice === "dark";
  root.dataset.themeChoice = choice;
  root.classList.toggle("dark", isDark);
})();
`;

const listeners = new Set<() => void>();

export function subscribeToThemeChoice(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** <html> is the source of truth, so a choice still holds for this page view when storage refuses writes. */
export function getThemeChoice(): ThemeChoice {
  const choice = document.documentElement.dataset.themeChoice;
  return choice === "light" || choice === "dark" ? choice : "system";
}

export function resolveTheme(choice: ThemeChoice): Theme {
  if (choice !== "system") return choice;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

export function getAppliedTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function applyThemeChoice(choice: ThemeChoice) {
  const root = document.documentElement;
  root.dataset.themeChoice = choice;
  root.classList.toggle("dark", resolveTheme(choice) === "dark");

  try {
    if (choice === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Private modes can refuse writes; the theme still applies for this page view.
  }

  listeners.forEach((listener) => listener());
}

/** Follows the OS colour scheme for as long as the choice is "system". Returns the cleanup. */
export function followSystemTheme() {
  const query = window.matchMedia(DARK_QUERY);

  const apply = () => {
    if (getThemeChoice() !== "system") return;
    document.documentElement.classList.toggle("dark", query.matches);
  };

  query.addEventListener("change", apply);
  return () => query.removeEventListener("change", apply);
}
