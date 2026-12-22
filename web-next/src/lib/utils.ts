import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Canonical marketing origin. Default is the intended deploy target —
// as of 2026-12-22 the Vercel account is blocked (402), so set
// NEXT_PUBLIC_SITE_URL to whatever origin is actually serving the site.
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
  "https://kora-sable.vercel.app";
