
import {
  RESERVATION_LIMITS,
  RESERVATION_OWNER_STORAGE_KEY,
} from '../types/reservation.types';

import type {
  ReservationOwnerResult,
} from '../types/reservation.types';

// ============================================
// TOKEN VALIDATION
// ============================================

const TOKEN_PATTERN = /^[a-f0-9]{64}$/i;

export function isValidReservationOwnerToken(
  token: unknown,
): token is string {
  return (
    typeof token === 'string' &&
    token.length === RESERVATION_LIMITS.ownerTokenLength &&
    TOKEN_PATTERN.test(token)
  );
}

// ============================================
// SECURE TOKEN GENERATION
// ============================================

export function generateReservationOwnerToken(): string {
  const bytes = new Uint8Array(
    RESERVATION_LIMITS.ownerTokenBytes,
  );

  globalThis.crypto.getRandomValues(bytes);

  return Array.from(
    bytes,
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('');
}

// ============================================
// STORAGE ACCESS
// ============================================

function getStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function unavailableOwner(): ReservationOwnerResult {
  return {
    token: null,
    status: 'unavailable',
  };
}

// ============================================
// READ EXISTING OWNER
// ============================================

export function readReservationOwnerToken():
  string | null {
  const storage = getStorage();

  if (!storage) {
    return null;
  }

  try {
    const token = storage.getItem(
      RESERVATION_OWNER_STORAGE_KEY,
    );

    return isValidReservationOwnerToken(token)
      ? token.toLowerCase()
      : null;
  } catch {
    return null;
  }
}

// ============================================
// PERSIST OWNER TOKEN
// ============================================

export function saveReservationOwnerToken(
  token: string,
): boolean {
  if (!isValidReservationOwnerToken(token)) {
    return false;
  }

  const storage = getStorage();

  if (!storage) {
    return false;
  }

  const normalisedToken = token.toLowerCase();

  try {
    storage.setItem(
      RESERVATION_OWNER_STORAGE_KEY,
      normalisedToken,
    );

    return (
      storage.getItem(
        RESERVATION_OWNER_STORAGE_KEY,
      ) === normalisedToken
    );
  } catch {
    return false;
  }
}

// ============================================
// GET OR CREATE ANONYMOUS OWNER
// ============================================

export function getOrCreateReservationOwner():
  ReservationOwnerResult {
  const storage = getStorage();

  if (!storage) {
    return unavailableOwner();
  }

  try {
    const storedToken = storage.getItem(
      RESERVATION_OWNER_STORAGE_KEY,
    );

    if (isValidReservationOwnerToken(storedToken)) {
      const token = storedToken.toLowerCase();

      if (!saveReservationOwnerToken(token)) {
        return unavailableOwner();
      }

      return {
        token,
        status: 'available',
      };
    }

    // Do not silently replace a corrupted identity.
    // Existing reservations could become inaccessible.

    if (storedToken !== null) {
      return unavailableOwner();
    }

    const token = generateReservationOwnerToken();

    if (!saveReservationOwnerToken(token)) {
      return unavailableOwner();
    }

    const persistedToken = readReservationOwnerToken();

    if (!persistedToken) {
      return unavailableOwner();
    }

    return {
      token: persistedToken,
      status: 'available',
    };
  } catch {
    return unavailableOwner();
  }
}

// ============================================
// OWNER AVAILABILITY
// ============================================

export function isReservationOwnerAvailable(): boolean {
  return (
    getOrCreateReservationOwner().status ===
    'available'
  );
}

// ============================================
// STORAGE EVENT SUPPORT
// ============================================

export function isReservationOwnerStorageEvent(
  event: StorageEvent,
): boolean {
  return (
    event.key === RESERVATION_OWNER_STORAGE_KEY ||
    event.key === null
  );
}

// ============================================
// SERVICE EXPORT
// ============================================

export const reservationOwnerStorage = {
  getOrCreate: getOrCreateReservationOwner,
  read: readReservationOwnerToken,
  save: saveReservationOwnerToken,
  isAvailable: isReservationOwnerAvailable,
  isValidToken: isValidReservationOwnerToken,
  isStorageEvent: isReservationOwnerStorageEvent,
};
