"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { applyTheme, getTheme, themeMedia, themeStorageKey, type Theme } from "./theme";

const choices = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export function ThemeMenu() {
  const [mode, setMode] = useState<Theme>("system");

  useEffect(() => {
    const media = window.matchMedia(themeMedia);
    function sync() {
      const theme = getTheme();
      setMode(theme);
      applyTheme(theme);
    }
    sync();
    media.addEventListener("change", sync);
    window.addEventListener("storage", sync);
    return () => {
      media.removeEventListener("change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function select(value: string) {
    const theme = value as Theme;
    try { localStorage.setItem(themeStorageKey, theme); } catch {}
    setMode(theme);
    applyTheme(theme);
  }

  const Icon = choices.find(({ value }) => value === mode)?.icon ?? Monitor;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className="topbar-icon theme-button" size="icon" variant="ghost" icon={Icon}
          aria-label="Appearance" title="Appearance" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="appearance-menu" align="end" sideOffset={5}>
        <DropdownMenuRadioGroup value={mode} onValueChange={select}>
          {choices.map(({ value, label, icon: ChoiceIcon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <ChoiceIcon size={16} aria-hidden="true" /> {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
