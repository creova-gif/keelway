import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Canonical marketing origin. Default is the Cloudflare Workers deploy
// (ADR-0050); set NEXT_PUBLIC_SITE_URL when serving from another origin.
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
  "https://kora.creativeinnovationspace.workers.dev";
