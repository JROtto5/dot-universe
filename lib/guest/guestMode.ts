/**
 * Guest mode: play without an account.
 *
 * A guest has no Supabase user. Progress lives in this browser's localStorage
 * only; nothing is written to Supabase (no cloud saves, leaderboard entries,
 * stats, achievements or daily-challenge rows). Signing in turns guest mode off.
 */

const GUEST_FLAG_KEY = 'dotuniverse_guest'

/** Owner id used for guest save slots stored in localStorage. Never sent to Supabase. */
export const GUEST_USER_ID = 'guest-local'

export function readGuestFlag(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(GUEST_FLAG_KEY) === '1'
  } catch {
    return false
  }
}

export function writeGuestFlag(on: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (on) window.localStorage.setItem(GUEST_FLAG_KEY, '1')
    else window.localStorage.removeItem(GUEST_FLAG_KEY)
  } catch {
    /* storage unavailable (private mode quota etc.) - guest still works for this tab */
  }
}
