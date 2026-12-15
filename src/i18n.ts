// Modified by Alief Neutron, 2026: Indonesian localization and fork branding. Apache-2.0.
import { APP_NAME, brandText } from "./brand";
import { indonesian } from "./locales/id";
import { english } from "./locales/en";

export type AppLanguage = "zh-CN" | "en" | "id";

const LANGUAGE_STORAGE_KEY = "maam_language";
const translations: Readonly<Record<string, string>> = english;

function loadLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === "zh-CN" || saved === "en" || saved === "id") return saved;
  } catch {
  }
  return "id";
}

let language = loadLanguage();
document.documentElement.lang = language;
document.title = APP_NAME;

export function getLanguage(): AppLanguage {
  return language;
}

export function setLanguage(next: AppLanguage): void {
  language = next;
  document.documentElement.lang = next;
  document.title = APP_NAME;
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
  } catch {
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type MessageValue = string | number | boolean | null | undefined;

function interpolate(message: string, values: MessageValue[]): string {
  if (values.length === 0) return message;
  return message.replace(/\{(\d+)\}/g, (placeholder, index) =>
    Number(index) < values.length ? String(values[Number(index)]) : placeholder
  );
}

function translate(source: string): string {
  const en = Object.hasOwn(translations, source) ? translations[source] : source;
  const message = language === "zh-CN" ? source
    : language === "id" ? (indonesian[en] ?? en) : en;
  return brandText(message);
}

export function t(source: string, ...values: MessageValue[]): string {
  return interpolate(translate(source), values);
}

export function tHtml(source: string, ...values: MessageValue[]): string {
  return interpolate(escapeHtml(translate(source)), values);
}
