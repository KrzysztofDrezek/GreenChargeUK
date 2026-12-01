
import { useState } from 'react';

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';

import '@testing-library/jest-dom/vitest';

import JourneyLocationConfiguration from './JourneyLocationConfiguration';

import type {
  JourneyLocationConfigurationProps,
} from './JourneyLocationConfiguration';

import type {
  JourneyWaypointInput,
} from '../../types/journey.types';

// ============================================
// MOCKS
// ============================================

vi.mock('../../hooks/useSettings', () => ({
  useSettings: () => ({
    settings: {
      language: 'en',

      accessibility: {
        fontScale: 100,
        simplifiedInterface: false,
      },
    },
  }),
}));

vi.mock('../common/LocationSearch', () => ({
  default: ({ label }: { label: string }) => (
    <div>{label}</div>
  ),
}));

vi.mock('../common/LocationPickerDialog', () => ({
  default: () => null,
}));

// ============================================
// TEST CONFIGURATION
// ============================================

const NOW = '2026-12-01T10:00:00.000Z';

const DEFAULT_DEPARTURE =
  '2026-12-01T10:30:00.000Z';

const QUICK_OPTIONS = [
  {
    label: 'In 15 minutes',
    minutes: 15,
  },
  {
    label: 'In 30 minutes',
    minutes: 30,
  },
  {
    label: 'In 1 hour',
    minutes: 60,
  },
  {
    label: 'In 2 hours',
    minutes: 120,
  },
  {
    label: 'In 24 hours',
    minutes: 1440,
  },
];

function createProps(
  overrides: Partial<JourneyLocationConfigurationProps> = {},
): JourneyLocationConfigurationProps {
  return {
    origin: null,
    destination: null,
    waypoints: [],
    departureAt: DEFAULT_DEPARTURE,

    onOriginChange: vi.fn(),
    onDestinationChange: vi.fn(),
    onSwapLocations: vi.fn(),
    onDepartureChange: vi.fn(),
    onResetDeparture: vi.fn(),
    onAddWaypoint: vi.fn(),
    onRemoveWaypoint: vi.fn(),
    onWaypointLocationChange: vi.fn(),
    onWaypointDurationChange: vi.fn(),
    onMoveWaypoint: vi.fn(),

    ...overrides,
  };
}

function ControlledConfiguration({
  disabled = false,
}: {
  disabled?: boolean;
}) {
  const [departureAt, setDepartureAt] =
    useState(DEFAULT_DEPARTURE);

  return (
    <JourneyLocationConfiguration
      {...createProps()}
      departureAt={departureAt}
      onDepartureChange={setDepartureAt}
      onResetDeparture={() =>
        setDepartureAt(DEFAULT_DEPARTURE)
      }
      disabled={disabled}
    />
  );
}

function getQuickButton(label: string) {
  return screen.getByRole('button', {
    name: label,
  });
}

function getDepartureInput() {
  return screen.getByLabelText(
    'Planned departure',
  );
}

beforeEach(() => {
  vi.useFakeTimers();

  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  cleanup();

  vi.useRealTimers();

  vi.restoreAllMocks();
});

// ============================================
// BASIC RENDERING
// ============================================

describe('Journey location configuration', () => {
  it('renders the journey configuration', () => {
    render(
      <JourneyLocationConfiguration
        {...createProps()}
      />,
    );

    expect(
      screen.getByRole('heading', {
        name: 'Journey locations',
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('heading', {
        name: 'Departure date and time',
      }),
    ).toBeInTheDocument();
  });

  it('renders all five quick departure options', () => {
    render(<ControlledConfiguration />);

    for (const option of QUICK_OPTIONS) {
      expect(
        getQuickButton(option.label),
      ).toBeInTheDocument();
    }
  });

  it('does not highlight an unselected preset', () => {
    render(<ControlledConfiguration />);

    for (const option of QUICK_OPTIONS) {
      expect(
        getQuickButton(option.label),
      ).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    }
  });
});

// ============================================
// QUICK DEPARTURE OPTIONS
// ============================================

describe('Quick departure selection', () => {
  it.each(QUICK_OPTIONS)(
    'calculates the departure for $label',
    ({ label, minutes }) => {
      const onDepartureChange = vi.fn();

      render(
        <JourneyLocationConfiguration
          {...createProps({
            onDepartureChange,
          })}
        />,
      );

      fireEvent.click(
        getQuickButton(label),
      );

      const expected = new Date(
        Date.parse(NOW) +
          minutes * 60_000,
      ).toISOString();

      expect(
        onDepartureChange,
      ).toHaveBeenCalledWith(expected);
    },
  );

  it.each(QUICK_OPTIONS)(
    'highlights $label when selected',
    ({ label }) => {
      render(
        <ControlledConfiguration />,
      );

      fireEvent.click(
        getQuickButton(label),
      );

      expect(
        getQuickButton(label),
      ).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      for (const option of QUICK_OPTIONS) {
        if (option.label !== label) {
          expect(
            getQuickButton(option.label),
          ).toHaveAttribute(
            'aria-pressed',
            'false',
          );
        }
      }
    },
  );

  it('clears the previous selection', () => {
    render(<ControlledConfiguration />);

    fireEvent.click(
      getQuickButton('In 15 minutes'),
    );

    fireEvent.click(
      getQuickButton('In 2 hours'),
    );

    expect(
      getQuickButton('In 15 minutes'),
    ).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    expect(
      getQuickButton('In 2 hours'),
    ).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('preserves selection as time passes', () => {
    const { rerender } = render(
      <ControlledConfiguration />,
    );

    fireEvent.click(
      getQuickButton('In 2 hours'),
    );

    vi.setSystemTime(
      new Date('2026-12-01T10:10:00.000Z'),
    );

    rerender(
      <ControlledConfiguration />,
    );

    expect(
      getQuickButton('In 2 hours'),
    ).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('updates the departure input', () => {
    render(<ControlledConfiguration />);

    fireEvent.click(
      getQuickButton('In 2 hours'),
    );

    expect(
      getDepartureInput(),
    ).toHaveValue('2026-12-01T12:00');
  });

  it('clears the selection after manual editing', () => {
    render(<ControlledConfiguration />);

    fireEvent.click(
      getQuickButton('In 2 hours'),
    );

    fireEvent.change(
      getDepartureInput(),
      {
        target: {
          value: '2026-12-01T15:00',
        },
      },
    );

    for (const option of QUICK_OPTIONS) {
      expect(
        getQuickButton(option.label),
      ).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    }
  });

  it('clears the selection after reset', () => {
    render(<ControlledConfiguration />);

    fireEvent.click(
      getQuickButton('In 24 hours'),
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Reset',
      }),
    );

    for (const option of QUICK_OPTIONS) {
      expect(
        getQuickButton(option.label),
      ).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    }

    expect(
      getDepartureInput(),
    ).toHaveValue('2026-12-01T10:30');
  });
});

// ============================================
// TIMEZONE HANDLING
// ============================================

describe('UK departure timezone', () => {
  it('converts a winter departure using GMT', () => {
    const onDepartureChange = vi.fn();

    render(
      <JourneyLocationConfiguration
        {...createProps({
          onDepartureChange,
        })}
      />,
    );

    fireEvent.change(
      getDepartureInput(),
      {
        target: {
          value: '2026-12-01T14:00',
        },
      },
    );

    expect(
      onDepartureChange,
    ).toHaveBeenCalledWith(
      '2026-12-01T14:00:00.000Z',
    );
  });

  it('converts a summer departure using BST', () => {
    const onDepartureChange = vi.fn();

    vi.setSystemTime(
      new Date('2027-07-01T10:00:00.000Z'),
    );

    render(
      <JourneyLocationConfiguration
        {...createProps({
          departureAt:
            '2027-07-01T11:00:00.000Z',

          onDepartureChange,
        })}
      />,
    );

    fireEvent.change(
      getDepartureInput(),
      {
        target: {
          value: '2027-07-01T14:00',
        },
      },
    );

    expect(
      onDepartureChange,
    ).toHaveBeenCalledWith(
      '2027-07-01T13:00:00.000Z',
    );
  });

  it('rejects a nonexistent spring clock-change time', () => {
    const onDepartureChange = vi.fn();

    render(
      <JourneyLocationConfiguration
        {...createProps({
          onDepartureChange,
        })}
      />,
    );

    fireEvent.change(
      getDepartureInput(),
      {
        target: {
          value: '2027-03-28T01:30',
        },
      },
    );

    expect(
      onDepartureChange,
    ).toHaveBeenCalledWith('');

    expect(
      screen.getByText(
        /This local time is not valid/i,
      ),
    ).toBeInTheDocument();
  });
});

// ============================================
// INTERMEDIATE STOPS
// ============================================

describe('Intermediate journey stops', () => {
  it('allows adding an intermediate stop', () => {
    const onAddWaypoint = vi.fn();

    render(
      <JourneyLocationConfiguration
        {...createProps({
          onAddWaypoint,
        })}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: /Add intermediate stop/i,
      }),
    );

    expect(
      onAddWaypoint,
    ).toHaveBeenCalledOnce();
  });

  it('prevents adding more than five stops', () => {
    const waypoints: JourneyWaypointInput[] =
      Array.from(
        { length: 5 },
        (_, index) => ({
          id: `waypoint-${index}`,
          location: null,
          stopDurationMinutes: 0,
        }),
      );

    render(
      <JourneyLocationConfiguration
        {...createProps({ waypoints })}
      />,
    );

    expect(
      screen.getByRole('button', {
        name: /Add intermediate stop/i,
      }),
    ).toBeDisabled();
  });

  it('allows removing an intermediate stop', () => {
    const onRemoveWaypoint = vi.fn();

    render(
      <JourneyLocationConfiguration
        {...createProps({
          waypoints: [
            {
              id: 'waypoint-1',
              location: null,
              stopDurationMinutes: 30,
            },
          ],

          onRemoveWaypoint,
        })}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Remove stop 1',
      }),
    );

    expect(
      onRemoveWaypoint,
    ).toHaveBeenCalledWith('waypoint-1');
  });
});

// ============================================
// DISABLED STATE AND VALIDATION
// ============================================

describe('Configuration state', () => {
  it('disables quick options during calculation', () => {
    render(
      <ControlledConfiguration
        disabled={true}
      />,
    );

    for (const option of QUICK_OPTIONS) {
      expect(
        getQuickButton(option.label),
      ).toBeDisabled();
    }
  });

  it('disables the departure input during calculation', () => {
    render(
      <ControlledConfiguration
        disabled={true}
      />,
    );

    expect(
      getDepartureInput(),
    ).toBeDisabled();
  });

  it('displays departure validation errors', () => {
    render(
      <JourneyLocationConfiguration
        {...createProps({
          validationIssues: [
            {
              field: 'departureAt',
              message:
                'The departure time cannot be in the past.',
            },
          ],
        })}
      />,
    );

    expect(
      screen.getByText(
        'The departure time cannot be in the past.',
      ),
    ).toBeInTheDocument();

    expect(
      getDepartureInput(),
    ).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});
