
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  generateReservationOwnerToken,
  getOrCreateReservationOwner,
  isReservationOwnerAvailable,
  isReservationOwnerStorageEvent,
  isValidReservationOwnerToken,
  readReservationOwnerToken,
  saveReservationOwnerToken,
} from './reservationOwner.storage';

import {
  RESERVATION_OWNER_STORAGE_KEY,
} from '../types/reservation.types';

const VALID_TOKEN = 'ab'.repeat(32);
const OTHER_TOKEN = 'cd'.repeat(32);

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('Reservation owner token validation', () => {
  it.each([
    'ab'.repeat(32),
    'AB'.repeat(32),
    '01'.repeat(32),
    'ff'.repeat(32),
    '00'.repeat(32),
  ])('accepts a valid hexadecimal token', (token) => {
    expect(
      isValidReservationOwnerToken(token),
    ).toBe(true);
  });

  it.each([
    '',
    'invalid',
    'ab'.repeat(31),
    'ab'.repeat(33),
    'zz'.repeat(32),
    ` ${VALID_TOKEN}`,
    `${VALID_TOKEN} `,
    null,
    undefined,
    123,
    true,
    {},
    [],
  ])('rejects invalid token %#', (token) => {
    expect(
      isValidReservationOwnerToken(token),
    ).toBe(false);
  });
});

describe('Reservation owner token generation', () => {
  it('generates a 64-character hexadecimal token', () => {
    const token = generateReservationOwnerToken();

    expect(token).toHaveLength(64);
    expect(token).toMatch(/^[a-f0-9]{64}$/);
  });

  it('generates a valid reservation owner token', () => {
    expect(
      isValidReservationOwnerToken(
        generateReservationOwnerToken(),
      ),
    ).toBe(true);
  });

  it('uses cryptographically secure randomness', () => {
    const random = vi.spyOn(
      globalThis.crypto,
      'getRandomValues',
    );

    generateReservationOwnerToken();

    expect(random).toHaveBeenCalledTimes(1);
    expect(random).toHaveBeenCalledWith(
      expect.any(Uint8Array),
    );

    expect(random.mock.calls[0]?.[0])
      .toHaveLength(32);
  });

  it('generates distinct tokens', () => {
    const tokens = Array.from(
      { length: 20 },
      () => generateReservationOwnerToken(),
    );

    expect(new Set(tokens).size).toBe(20);
  });

  it('does not persist a generated token automatically', () => {
    generateReservationOwnerToken();

    expect(
      localStorage.getItem(
        RESERVATION_OWNER_STORAGE_KEY,
      ),
    ).toBeNull();
  });
});

describe('Read reservation owner token', () => {
  it('returns null when no identity exists', () => {
    expect(
      readReservationOwnerToken(),
    ).toBeNull();
  });

  it('reads an existing valid token', () => {
    localStorage.setItem(
      RESERVATION_OWNER_STORAGE_KEY,
      VALID_TOKEN,
    );

    expect(
      readReservationOwnerToken(),
    ).toBe(VALID_TOKEN);
  });

  it('normalises uppercase tokens', () => {
    localStorage.setItem(
      RESERVATION_OWNER_STORAGE_KEY,
      VALID_TOKEN.toUpperCase(),
    );

    expect(
      readReservationOwnerToken(),
    ).toBe(VALID_TOKEN);
  });

  it('rejects corrupted stored tokens', () => {
    localStorage.setItem(
      RESERVATION_OWNER_STORAGE_KEY,
      'corrupted-token',
    );

    expect(
      readReservationOwnerToken(),
    ).toBeNull();
  });

  it('handles storage read failures', () => {
    vi.spyOn(
      Storage.prototype,
      'getItem',
    ).mockImplementation(() => {
      throw new Error('Storage access denied');
    });

    expect(
      readReservationOwnerToken(),
    ).toBeNull();
  });
});

describe('Save reservation owner token', () => {
  it('persists a valid token', () => {
    expect(
      saveReservationOwnerToken(VALID_TOKEN),
    ).toBe(true);

    expect(
      localStorage.getItem(
        RESERVATION_OWNER_STORAGE_KEY,
      ),
    ).toBe(VALID_TOKEN);
  });

  it('normalises uppercase tokens before saving', () => {
    expect(
      saveReservationOwnerToken(
        VALID_TOKEN.toUpperCase(),
      ),
    ).toBe(true);

    expect(
      localStorage.getItem(
        RESERVATION_OWNER_STORAGE_KEY,
      ),
    ).toBe(VALID_TOKEN);
  });

  it('rejects an invalid token', () => {
    expect(
      saveReservationOwnerToken('invalid'),
    ).toBe(false);

    expect(
      localStorage.getItem(
        RESERVATION_OWNER_STORAGE_KEY,
      ),
    ).toBeNull();
  });

  it('preserves an existing identity after invalid input', () => {
    saveReservationOwnerToken(VALID_TOKEN);

    expect(
      saveReservationOwnerToken('invalid'),
    ).toBe(false);

    expect(
      readReservationOwnerToken(),
    ).toBe(VALID_TOKEN);
  });

  it('handles browser storage quota errors', () => {
    vi.spyOn(
      Storage.prototype,
      'setItem',
    ).mockImplementation(() => {
      throw new DOMException(
        'Storage quota exceeded',
        'QuotaExceededError',
      );
    });

    expect(
      saveReservationOwnerToken(VALID_TOKEN),
    ).toBe(false);
  });

  it('rejects a write that was not persisted', () => {
    vi.spyOn(
      Storage.prototype,
      'setItem',
    ).mockImplementation(() => undefined);

    expect(
      saveReservationOwnerToken(VALID_TOKEN),
    ).toBe(false);
  });

  it('does not modify unrelated application settings', () => {
    localStorage.setItem(
      'greenchargeuk.settings',
      '{"theme":"dark"}',
    );

    saveReservationOwnerToken(VALID_TOKEN);

    expect(
      localStorage.getItem(
        'greenchargeuk.settings',
      ),
    ).toBe('{"theme":"dark"}');
  });
});

describe('Get or create reservation owner', () => {
  it('creates an identity for a new browser profile', () => {
    const owner = getOrCreateReservationOwner();

    expect(owner.status).toBe('available');
    expect(owner.token).toMatch(/^[a-f0-9]{64}$/);

    expect(
      localStorage.getItem(
        RESERVATION_OWNER_STORAGE_KEY,
      ),
    ).toBe(owner.token);
  });

  it('reuses an existing reservation identity', () => {
    localStorage.setItem(
      RESERVATION_OWNER_STORAGE_KEY,
      VALID_TOKEN,
    );

    expect(
      getOrCreateReservationOwner(),
    ).toEqual({
      token: VALID_TOKEN,
      status: 'available',
    });
  });

  it('does not generate a new token on repeated calls', () => {
    const first = getOrCreateReservationOwner();
    const second = getOrCreateReservationOwner();
    const third = getOrCreateReservationOwner();

    expect(first.status).toBe('available');
    expect(second).toEqual(first);
    expect(third).toEqual(first);
  });

  it('does not consume randomness for an existing owner', () => {
    localStorage.setItem(
      RESERVATION_OWNER_STORAGE_KEY,
      VALID_TOKEN,
    );

    const random = vi.spyOn(
      globalThis.crypto,
      'getRandomValues',
    );

    getOrCreateReservationOwner();

    expect(random).not.toHaveBeenCalled();
  });

  it('normalises and preserves an uppercase identity', () => {
    localStorage.setItem(
      RESERVATION_OWNER_STORAGE_KEY,
      VALID_TOKEN.toUpperCase(),
    );

    expect(
      getOrCreateReservationOwner(),
    ).toEqual({
      token: VALID_TOKEN,
      status: 'available',
    });

    expect(
      localStorage.getItem(
        RESERVATION_OWNER_STORAGE_KEY,
      ),
    ).toBe(VALID_TOKEN);
  });

  it('does not silently replace corrupted identity data', () => {
    const corrupted = 'corrupted-owner-token';

    localStorage.setItem(
      RESERVATION_OWNER_STORAGE_KEY,
      corrupted,
    );

    expect(
      getOrCreateReservationOwner(),
    ).toEqual({
      token: null,
      status: 'unavailable',
    });

    expect(
      localStorage.getItem(
        RESERVATION_OWNER_STORAGE_KEY,
      ),
    ).toBe(corrupted);
  });

  it('blocks identity creation when persistence fails', () => {
    vi.spyOn(
      Storage.prototype,
      'setItem',
    ).mockImplementation(() => {
      throw new Error('Storage unavailable');
    });

    expect(
      getOrCreateReservationOwner(),
    ).toEqual({
      token: null,
      status: 'unavailable',
    });
  });

  it('handles blocked storage reads', () => {
    vi.spyOn(
      Storage.prototype,
      'getItem',
    ).mockImplementation(() => {
      throw new Error('Storage unavailable');
    });

    expect(
      getOrCreateReservationOwner(),
    ).toEqual({
      token: null,
      status: 'unavailable',
    });
  });

  it('does not use insecure randomness as a fallback', () => {
    vi.spyOn(
      globalThis.crypto,
      'getRandomValues',
    ).mockImplementation(() => {
      throw new Error('Secure randomness unavailable');
    });

    expect(
      getOrCreateReservationOwner(),
    ).toEqual({
      token: null,
      status: 'unavailable',
    });

    expect(
      localStorage.getItem(
        RESERVATION_OWNER_STORAGE_KEY,
      ),
    ).toBeNull();
  });

  it('creates a new identity after browser data is cleared', () => {
    const first = getOrCreateReservationOwner();

    localStorage.clear();

    const second = getOrCreateReservationOwner();

    expect(first.status).toBe('available');
    expect(second.status).toBe('available');
    expect(second.token).not.toBe(first.token);
  });

  it('keeps saved journeys separate from reservation identity', () => {
    const journeyData = '{"version":1,"journeys":[]}';

    localStorage.setItem(
      'greenchargeuk.journeys',
      journeyData,
    );

    getOrCreateReservationOwner();

    expect(
      localStorage.getItem(
        'greenchargeuk.journeys',
      ),
    ).toBe(journeyData);
  });
});

describe('Reservation owner availability', () => {
  it('reports an available persistent identity', () => {
    saveReservationOwnerToken(VALID_TOKEN);

    expect(
      isReservationOwnerAvailable(),
    ).toBe(true);
  });

  it('initialises an identity when storage is available', () => {
    expect(
      isReservationOwnerAvailable(),
    ).toBe(true);

    expect(
      readReservationOwnerToken(),
    ).not.toBeNull();
  });

  it('reports unavailable corrupted identity data', () => {
    localStorage.setItem(
      RESERVATION_OWNER_STORAGE_KEY,
      'invalid',
    );

    expect(
      isReservationOwnerAvailable(),
    ).toBe(false);
  });

  it('reports unavailable storage', () => {
    vi.spyOn(
      Storage.prototype,
      'setItem',
    ).mockImplementation(() => {
      throw new Error('Storage denied');
    });

    expect(
      isReservationOwnerAvailable(),
    ).toBe(false);
  });
});

describe('Reservation owner storage events', () => {
  it('recognises reservation identity changes', () => {
    const event = new StorageEvent('storage', {
      key: RESERVATION_OWNER_STORAGE_KEY,
      oldValue: VALID_TOKEN,
      newValue: OTHER_TOKEN,
    });

    expect(
      isReservationOwnerStorageEvent(event),
    ).toBe(true);
  });

  it('recognises reservation identity deletion', () => {
    const event = new StorageEvent('storage', {
      key: RESERVATION_OWNER_STORAGE_KEY,
      oldValue: VALID_TOKEN,
      newValue: null,
    });

    expect(
      isReservationOwnerStorageEvent(event),
    ).toBe(true);
  });

  it('recognises browser storage clearance', () => {
    const event = new StorageEvent('storage', {
      key: null,
    });

    expect(
      isReservationOwnerStorageEvent(event),
    ).toBe(true);
  });

  it.each([
    'greenchargeuk.settings',
    'greenchargeuk.journeys',
    'unrelated-key',
  ])('ignores unrelated storage changes: %s', (key) => {
    const event = new StorageEvent('storage', {
      key,
    });

    expect(
      isReservationOwnerStorageEvent(event),
    ).toBe(false);
  });
});
