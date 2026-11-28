
export const CHARGER_ACCESS_CATEGORIES = [
  'public',
  'membership',
  'prior_notice',
  'restricted',
  'unknown',
] as const;

export type ChargerAccessCategory =
  typeof CHARGER_ACCESS_CATEGORIES[number];

export type ChargerAccessType =
  | 'public'
  | 'public_pay_at_location'
  | 'public_membership_required'
  | 'public_notice_required'
  | 'private_notice_required'
  | 'private_staff_visitors_customers'
  | 'private_restricted'
  | 'unknown';

export type ChargerBookingEligibility =
  | 'allowed'
  | 'confirmation_required'
  | 'unavailable';

export type ChargerAccessRequirement =
  | 'none'
  | 'membership'
  | 'prior_arrangement'
  | 'authorisation'
  | 'unknown';

export interface ChargerAccessClassification {
  category: ChargerAccessCategory;

  type: ChargerAccessType;

  originalUsageType: string | null;

  isPublic: boolean | null;

  membershipRequired: boolean;

  priorNoticeRequired: boolean;

  paymentAtLocation: boolean;

  bookingEligibility: ChargerBookingEligibility;

  accessRequirement: ChargerAccessRequirement;
}

type AccessDefinition = Omit<
  ChargerAccessClassification,
  'originalUsageType'
>;

const UNKNOWN_ACCESS: AccessDefinition = {
  category: 'unknown',

  type: 'unknown',

  isPublic: null,

  membershipRequired: false,

  priorNoticeRequired: false,

  paymentAtLocation: false,

  bookingEligibility: 'unavailable',

  accessRequirement: 'unknown',
};

const ACCESS_DEFINITIONS = new Map<
  string,
  AccessDefinition
>([
  [
    'public',
    {
      category: 'public',

      type: 'public',

      isPublic: true,

      membershipRequired: false,

      priorNoticeRequired: false,

      paymentAtLocation: false,

      bookingEligibility: 'allowed',

      accessRequirement: 'none',
    },
  ],

  [
    'public - pay at location',
    {
      category: 'public',

      type: 'public_pay_at_location',

      isPublic: true,

      membershipRequired: false,

      priorNoticeRequired: false,

      paymentAtLocation: true,

      bookingEligibility: 'allowed',

      accessRequirement: 'none',
    },
  ],

  [
    'public - membership required',
    {
      category: 'membership',

      type: 'public_membership_required',

      isPublic: true,

      membershipRequired: true,

      priorNoticeRequired: false,

      paymentAtLocation: false,

      bookingEligibility: 'confirmation_required',

      accessRequirement: 'membership',
    },
  ],

  [
    'public - notice required',
    {
      category: 'prior_notice',

      type: 'public_notice_required',

      isPublic: true,

      membershipRequired: false,

      priorNoticeRequired: true,

      paymentAtLocation: false,

      bookingEligibility: 'confirmation_required',

      accessRequirement: 'prior_arrangement',
    },
  ],

  [
    'privately owned - notice required',
    {
      category: 'prior_notice',

      type: 'private_notice_required',

      isPublic: false,

      membershipRequired: false,

      priorNoticeRequired: true,

      paymentAtLocation: false,

      bookingEligibility: 'confirmation_required',

      accessRequirement: 'prior_arrangement',
    },
  ],

  [
    'private - for staff, visitors or customers',
    {
      category: 'restricted',

      type: 'private_staff_visitors_customers',

      isPublic: false,

      membershipRequired: false,

      priorNoticeRequired: false,

      paymentAtLocation: false,

      bookingEligibility: 'confirmation_required',

      accessRequirement: 'authorisation',
    },
  ],

  [
    'private - restricted access',
    {
      category: 'restricted',

      type: 'private_restricted',

      isPublic: false,

      membershipRequired: false,

      priorNoticeRequired: false,

      paymentAtLocation: false,

      bookingEligibility: 'confirmation_required',

      accessRequirement: 'authorisation',
    },
  ],
]);

function normaliseUsageType(
  usageType: string,
): string {
  return usageType
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s*[-–—]\s*/g, ' - ');
}

// ============================================
// ACCESS CLASSIFICATION
// ============================================

export function classifyChargerAccess(
  usageType: string | null | undefined,
): ChargerAccessClassification {
  const originalUsageType =
    usageType?.trim() || null;

  if (originalUsageType === null) {
    return {
      ...UNKNOWN_ACCESS,

      originalUsageType: null,
    };
  }

  const normalisedUsageType =
    normaliseUsageType(originalUsageType);

  const definition =
    ACCESS_DEFINITIONS.get(
      normalisedUsageType,
    ) ?? UNKNOWN_ACCESS;

  return {
    ...definition,

    originalUsageType,
  };
}

// ============================================
// ACCESS CATEGORY VALIDATION
// ============================================

export function isValidAccessCategory(
  value: unknown,
): value is ChargerAccessCategory {
  return (
    typeof value === 'string' &&
    CHARGER_ACCESS_CATEGORIES.some(
      (category) => category === value,
    )
  );
}

// ============================================
// DEMO BOOKING ELIGIBILITY
// ============================================

export function canCreateDemoReservation(
  usageType: string | null | undefined,

  accessConfirmed = false,
): boolean {
  const access =
    classifyChargerAccess(usageType);

  switch (access.bookingEligibility) {
    case 'allowed':
      return true;

    case 'confirmation_required':
      return accessConfirmed;

    case 'unavailable':
      return false;
  }
}

// ============================================
// ACCESS CONFIRMATION
// ============================================

export function requiresAccessConfirmation(
  usageType: string | null | undefined,
): boolean {
  const access =
    classifyChargerAccess(usageType);

  return (
    access.bookingEligibility ===
    'confirmation_required'
  );
}

// ============================================
// GENERAL PUBLIC ACCESS
// ============================================

export function hasUnrestrictedPublicAccess(
  usageType: string | null | undefined,
): boolean {
  const access =
    classifyChargerAccess(usageType);

  return access.category === 'public';
}
