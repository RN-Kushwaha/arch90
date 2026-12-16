export type Theme = "light" | "dark" | "system";
export const themeStorageKey = "arch90:theme";
export const themeMedia = "(prefers-color-scheme: dark)";

export function getTheme(): Theme {
  try {
    const saved = localStorage.getItem(themeStorageKey);
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  return "system";
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme === "system"
    ? (matchMedia(themeMedia).matches ? "dark" : "light")
    : theme;
}

// Set the theme before the first paint, including on a direct link or reload.
export const themeBootstrap = `(() => {
  let saved;
  try { saved = localStorage.getItem(${JSON.stringify(themeStorageKey)}); } catch {}
  document.documentElement.dataset.theme = saved === 'light' || saved === 'dark'
    ? saved : (matchMedia(${JSON.stringify(themeMedia)}).matches ? 'dark' : 'light');
})();`;
