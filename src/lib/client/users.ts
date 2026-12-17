import type { Actor } from "./types";

/** Seed users from CONTRACT.md. */
export const SEED_USERS: readonly Actor[] = [
  { id: "creator-1", role: "Creator" },
  { id: "creator-2", role: "Creator" },
  { id: "reviewer-1", role: "Reviewer" },
];

export const DEFAULT_USER: Actor = { id: "creator-1", role: "Creator" };

const STORAGE_KEY = "approval-desk:user";

export function loadStoredUser(): Actor | null {
  try {
    const id = window.localStorage.getItem(STORAGE_KEY);
    return SEED_USERS.find((u) => u.id === id) ?? null;
  } catch {
    return null;
  }
}

export function saveStoredUser(user: Actor): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, user.id);
  } catch {
    // Storage can be unavailable (private mode); the switcher still works for this session.
  }
}
