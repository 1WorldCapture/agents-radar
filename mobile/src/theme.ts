import type { ThemeMode } from "./types";

export interface ThemePalette {
  bg: string;
  bgSurface: string;
  bgCard: string;
  bgCardAlt: string;
  border: string;
  text: string;
  textSecondary: string;
  muted: string;
  accent: string;
  accentBg: string;
  accentBorder: string;
  link: string;
  green: string;
  greenBg: string;
  purple: string;
  purpleBg: string;
}

export const PALETTES: Record<ThemeMode, ThemePalette> = {
  dark: {
    bg: "#090B10",
    bgSurface: "#0D1017",
    bgCard: "#121723",
    bgCardAlt: "#171D2D",
    border: "#20273D",
    text: "#E6EDF3",
    textSecondary: "#B0BAC9",
    muted: "#76839A",
    accent: "#F0A842",
    accentBg: "rgba(240, 168, 66, 0.14)",
    accentBorder: "rgba(240, 168, 66, 0.40)",
    link: "#7CC4FF",
    green: "#3FB950",
    greenBg: "rgba(63, 185, 80, 0.14)",
    purple: "#B392F0",
    purpleBg: "rgba(179, 146, 240, 0.14)",
  },
  light: {
    bg: "#F4F6FA",
    bgSurface: "#FFFFFF",
    bgCard: "#FFFFFF",
    bgCardAlt: "#EFF3F9",
    border: "#DCE2EC",
    text: "#141923",
    textSecondary: "#3B4659",
    muted: "#64748B",
    accent: "#C07408",
    accentBg: "rgba(192, 116, 8, 0.10)",
    accentBorder: "rgba(192, 116, 8, 0.35)",
    link: "#0969DA",
    green: "#1A7F37",
    greenBg: "rgba(26, 127, 55, 0.10)",
    purple: "#6639BA",
    purpleBg: "rgba(102, 57, 186, 0.10)",
  },
};
