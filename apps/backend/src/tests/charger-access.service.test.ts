
import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  CHARGER_ACCESS_CATEGORIES,
  classifyChargerAccess,
  isValidAccessCategory,
  canCreateDemoReservation,
  requiresAccessConfirmation,
  hasUnrestrictedPublicAccess,
} from '../services/charger-access.service.js';

// ============================================
// ACCESS CLASSIFICATION
// ============================================

describe('classifyChargerAccess', () => {
  it('classifies unrestricted public access', () => {
    expect(
      classifyChargerAccess('Public'),
    ).toEqual({
      category: 'public',

      type: 'public',

      originalUsageType: 'Public',

      isPublic: true,

      membershipRequired: false,

      priorNoticeRequired: false,

      paymentAtLocation: false,

      bookingEligibility: 'allowed',

      accessRequirement: 'none',
    });
  });

  it('classifies public payment at location', () => {
    expect(
      classifyChargerAccess(
        'Public - Pay At Location',
      ),
    ).toEqual({
      category: 'public',

      type: 'public_pay_at_location',

      originalUsageType:
        'Public - Pay At Location',

      isPublic: true,

      membershipRequired: false,

      priorNoticeRequired: false,

      paymentAtLocation: true,

      bookingEligibility: 'allowed',

      accessRequirement: 'none',
    });
  });

  it('classifies membership-required stations', () => {
    expect(
      classifyChargerAccess(
        'Public - Membership Required',
      ),
    ).toEqual({
      category: 'membership',

      type: 'public_membership_required',

      originalUsageType:
        'Public - Membership Required',

      isPublic: true,

      membershipRequired: true,

      priorNoticeRequired: false,

      paymentAtLocation: false,

      bookingEligibility:
        'confirmation_required',

      accessRequirement: 'membership',
    });
  });

  it('classifies public stations requiring notice', () => {
    expect(
      classifyChargerAccess(
        'Public - Notice Required',
      ),
    ).toEqual({
      category: 'prior_notice',

      type: 'public_notice_required',

      originalUsageType:
        'Public - Notice Required',

      isPublic: true,

      membershipRequired: false,

      priorNoticeRequired: true,

      paymentAtLocation: false,

      bookingEligibility:
        'confirmation_required',

      accessRequirement: 'prior_arrangement',
    });
  });

  it('classifies privately owned stations requiring notice', () => {
    expect(
      classifyChargerAccess(
        'Privately Owned - Notice Required',
      ),
    ).toEqual({
      category: 'prior_notice',

      type: 'private_notice_required',

      originalUsageType:
        'Privately Owned - Notice Required',

      isPublic: false,

      membershipRequired: false,

      priorNoticeRequired: true,

      paymentAtLocation: false,

      bookingEligibility:
        'confirmation_required',

      accessRequirement: 'prior_arrangement',
    });
  });

  it('classifies stations restricted to staff and customers', () => {
    expect(
      classifyChargerAccess(
        'Private - For Staff, Visitors or Customers',
      ),
    ).toEqual({
      category: 'restricted',

      type: 'private_staff_visitors_customers',

      originalUsageType:
        'Private - For Staff, Visitors or Customers',

      isPublic: false,

      membershipRequired: false,

      priorNoticeRequired: false,

      paymentAtLocation: false,

      bookingEligibility:
        'confirmation_required',

      accessRequirement: 'authorisation',
    });
  });

  it('classifies private restricted access', () => {
    expect(
      classifyChargerAccess(
        'Private - Restricted Access',
      ),
    ).toEqual({
      category: 'restricted',

      type: 'private_restricted',

      originalUsageType:
        'Private - Restricted Access',

      isPublic: false,

      membershipRequired: false,

      priorNoticeRequired: false,

      paymentAtLocation: false,

      bookingEligibility:
        'confirmation_required',

      accessRequirement: 'authorisation',
    });
  });

  it('classifies unknown access', () => {
    expect(
      classifyChargerAccess('(Unknown)'),
    ).toEqual({
      category: 'unknown',

      type: 'unknown',

      originalUsageType: '(Unknown)',

      isPublic: null,

      membershipRequired: false,

      priorNoticeRequired: false,

      paymentAtLocation: false,

      bookingEligibility: 'unavailable',

      accessRequirement: 'unknown',
    });
  });

  it('classifies missing access information', () => {
    expect(
      classifyChargerAccess(null),
    ).toEqual({
      category: 'unknown',

      type: 'unknown',

      originalUsageType: null,

      isPublic: null,

      membershipRequired: false,

      priorNoticeRequired: false,

      paymentAtLocation: false,

      bookingEligibility: 'unavailable',

      accessRequirement: 'unknown',
    });
  });
});

// ============================================
// NORMALISATION AND UNKNOWN VALUES
// ============================================

describe('access normalisation', () => {
  it.each([
    'PUBLIC',
    'public',
    '  Public  ',
    'PuBlIc',
  ])('normalises public access: %s', (value) => {
    expect(
      classifyChargerAccess(value).category,
    ).toBe('public');
  });

  it.each([
    'PUBLIC - MEMBERSHIP REQUIRED',
    'public - membership required',
    'Public-Membership Required',
    'Public – Membership Required',
    'Public — Membership Required',
    'Public   -   Membership   Required',
    '  Public - Membership Required  ',
  ])('normalises membership access: %s', (value) => {
    const result = classifyChargerAccess(value);

    expect(result.category).toBe('membership');

    expect(result.membershipRequired).toBe(true);
  });

  it.each([
    '',
    '   ',
    null,
    undefined,
    '(Unknown)',
    'Unknown',
    'Unsupported access category',
    'Future access type',
  ])('handles unknown access: %s', (value) => {
    const result = classifyChargerAccess(value);

    expect(result.category).toBe('unknown');

    expect(result.isPublic).toBeNull();

    expect(result.bookingEligibility)
      .toBe('unavailable');
  });

  it('preserves original access information', () => {
    const result = classifyChargerAccess(
      'Public – Membership Required',
    );

    expect(result.originalUsageType).toBe(
      'Public – Membership Required',
    );
  });

  it('preserves unknown future categories', () => {
    const result = classifyChargerAccess(
      'Future access type',
    );

    expect(result.originalUsageType).toBe(
      'Future access type',
    );

    expect(result.category).toBe('unknown');
  });

  it('returns independent classification objects', () => {
    const first = classifyChargerAccess(
      'Public',
    );

    first.category = 'restricted';

    const second = classifyChargerAccess(
      'Public',
    );

    expect(second.category).toBe('public');
  });
});

// ============================================
// CATEGORY VALIDATION
// ============================================

describe('isValidAccessCategory', () => {
  it('contains exactly five supported categories', () => {
    expect(CHARGER_ACCESS_CATEGORIES).toEqual([
      'public',
      'membership',
      'prior_notice',
      'restricted',
      'unknown',
    ]);
  });

  it.each([
    'public',
    'membership',
    'prior_notice',
    'restricted',
    'unknown',
  ])('accepts valid category: %s', (value) => {
    expect(
      isValidAccessCategory(value),
    ).toBe(true);
  });

  it.each([
    '',
    'PUBLIC',
    'private',
    'members',
    'available',
    'occupied',
    null,
    undefined,
    123,
    true,
    {},
    [],
  ])('rejects invalid category: %s', (value) => {
    expect(
      isValidAccessCategory(value),
    ).toBe(false);
  });
});

// ============================================
// DEMO RESERVATION ELIGIBILITY
// ============================================

describe('canCreateDemoReservation', () => {
  it.each([
    'Public',
    'Public - Pay At Location',
  ])('allows public booking: %s', (value) => {
    expect(
      canCreateDemoReservation(value),
    ).toBe(true);

    expect(
      canCreateDemoReservation(value, false),
    ).toBe(true);

    expect(
      canCreateDemoReservation(value, true),
    ).toBe(true);
  });

  it.each([
    'Public - Membership Required',
    'Public - Notice Required',
    'Privately Owned - Notice Required',
    'Private - For Staff, Visitors or Customers',
    'Private - Restricted Access',
  ])('requires confirmation for: %s', (value) => {
    expect(
      canCreateDemoReservation(value),
    ).toBe(false);

    expect(
      canCreateDemoReservation(value, false),
    ).toBe(false);

    expect(
      canCreateDemoReservation(value, true),
    ).toBe(true);
  });

  it.each([
    null,
    undefined,
    '',
    '   ',
    '(Unknown)',
    'Unknown',
    'Unsupported access type',
  ])('blocks booking with unknown access: %s', (value) => {
    expect(
      canCreateDemoReservation(value),
    ).toBe(false);

    expect(
      canCreateDemoReservation(value, false),
    ).toBe(false);

    expect(
      canCreateDemoReservation(value, true),
    ).toBe(false);
  });
});

// ============================================
// ACCESS CONFIRMATION REQUIREMENTS
// ============================================

describe('requiresAccessConfirmation', () => {
  it.each([
    'Public - Membership Required',
    'Public - Notice Required',
    'Privately Owned - Notice Required',
    'Private - For Staff, Visitors or Customers',
    'Private - Restricted Access',
  ])('requires explicit confirmation: %s', (value) => {
    expect(
      requiresAccessConfirmation(value),
    ).toBe(true);
  });

  it.each([
    'Public',
    'Public - Pay At Location',
    '(Unknown)',
    null,
    undefined,
  ])('does not require confirmation: %s', (value) => {
    expect(
      requiresAccessConfirmation(value),
    ).toBe(false);
  });
});

// ============================================
// UNRESTRICTED PUBLIC ACCESS
// ============================================

describe('hasUnrestrictedPublicAccess', () => {
  it.each([
    'Public',
    'Public - Pay At Location',
    'PUBLIC',
    'public - pay at location',
  ])('recognises unrestricted public access: %s', (value) => {
    expect(
      hasUnrestrictedPublicAccess(value),
    ).toBe(true);
  });

  it.each([
    'Public - Membership Required',
    'Public - Notice Required',
    'Privately Owned - Notice Required',
    'Private - For Staff, Visitors or Customers',
    'Private - Restricted Access',
    '(Unknown)',
    null,
    undefined,
  ])('rejects unrestricted classification: %s', (value) => {
    expect(
      hasUnrestrictedPublicAccess(value),
    ).toBe(false);
  });
});

// ============================================
// ACCESS POLICY CONSISTENCY
// ============================================

describe('access policy consistency', () => {
  it('does not confuse public membership with unrestricted access', () => {
    const value =
      'Public - Membership Required';

    const access =
      classifyChargerAccess(value);

    expect(access.isPublic).toBe(true);

    expect(
      hasUnrestrictedPublicAccess(value),
    ).toBe(false);

    expect(
      requiresAccessConfirmation(value),
    ).toBe(true);

    expect(
      canCreateDemoReservation(value),
    ).toBe(false);
  });

  it('does not treat missing payment metadata as free charging', () => {
    const access =
      classifyChargerAccess('Public');

    expect(access.paymentAtLocation).toBe(false);

    expect(access).not.toHaveProperty('isFree');

    expect(access).not.toHaveProperty('price');
  });

  it('distinguishes public and private notice requirements', () => {
    const publicAccess =
      classifyChargerAccess(
        'Public - Notice Required',
      );

    const privateAccess =
      classifyChargerAccess(
        'Privately Owned - Notice Required',
      );

    expect(publicAccess.category)
      .toBe(privateAccess.category);

    expect(publicAccess.isPublic).toBe(true);

    expect(privateAccess.isPublic).toBe(false);

    expect(publicAccess.type)
      .not.toBe(privateAccess.type);
  });

  it('does not allow confirmation to override unknown access', () => {
    expect(
      canCreateDemoReservation(
        '(Unknown)',
        true,
      ),
    ).toBe(false);
  });

  it('does not confuse access classification with live availability', () => {
    const access =
      classifyChargerAccess('Public');

    expect(access).not.toHaveProperty(
      'isAvailable',
    );

    expect(access).not.toHaveProperty(
      'isOccupied',
    );

    expect(access).not.toHaveProperty(
      'operationalStatus',
    );
  });

  it('does not infer membership from operator preference', () => {
    const access =
      classifyChargerAccess(
        'Public - Membership Required',
      );

    expect(access.membershipRequired)
      .toBe(true);

    expect(access.bookingEligibility)
      .toBe('confirmation_required');

    expect(access).not.toHaveProperty(
      'preferredOperator',
    );

    expect(access).not.toHaveProperty(
      'membershipVerified',
    );
  });
});
