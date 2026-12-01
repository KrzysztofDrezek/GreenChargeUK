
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

import SmartChargingPage from './SmartChargingPage';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  updateEnergyPreferences: vi.fn(),
  refreshAll: vi.fn(),
  refreshWindow: vi.fn(),
  refreshChargers: vi.fn(),
  useEnergy: vi.fn(),
  useChargers: vi.fn(),
  duration: 3,
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('../hooks/useSettings', () => ({
  useSettings: () => ({
    settings: {
      language: 'en',
      country: 'GB',
      accessibility: {
        simplifiedInterface: false,
        fontScale: 100,
      },
      energy: {
        defaultChargingDuration: mocks.duration,
      },
    },
    updateEnergyPreferences:
      mocks.updateEnergyPreferences,
  }),
}));

vi.mock('../hooks/useEnergy', () => ({
  useEnergy: mocks.useEnergy,
}));

vi.mock('../hooks/useChargers', () => ({
  useChargers: mocks.useChargers,
}));

vi.mock(
  '../components/dashboard/ChargingDurationSelector',
  () => ({
    ChargingDurationSelector: ({
      duration,
      onChange,
    }: {
      duration: number;
      onChange: (duration: number) => void;
    }) => (
      <div aria-label="Charging duration selector">
        {[1, 2, 3, 4, 5, 6].map((hours) => (
          <button
            key={hours}
            type="button"
            aria-pressed={duration === hours}
            onClick={() => onChange(hours)}
          >
            {hours} hours
          </button>
        ))}
      </div>
    ),
  }),
);

vi.mock(
  '../components/dashboard/EnergyForecastChart',
  () => ({
    EnergyForecastChart: () => (
      <div data-testid="energy-forecast-chart" />
    ),
  }),
);

vi.mock(
  '../components/dashboard/EnergyMixChart',
  () => ({
    EnergyMixChart: () => (
      <div data-testid="energy-mix-chart" />
    ),
  }),
);

const CHARGER_ID =
  '123e4567-e89b-42d3-a456-426614174000';

const NOW = '2027-01-10T08:00:00.000Z';
const START = '2027-01-11T12:00:00.000Z';
const END = '2027-01-11T15:00:00.000Z';

function createWindowData() {
  return {
    status: 'complete',
    durationHours: 3,
    evaluatedWindows: 91,
    fetchedAt: NOW,
    bestWindow: {
      from: START,
      to: END,
      durationHours: 3,
      averageCleanEnergyPercentage: 84.6,
      intervalCount: 6,
    },
  };
}

function createWindowState() {
  return {
    data: createWindowData(),
    status: 'success',
    isLoading: false,
    isRefreshing: false,
    isError: false,
    error: null,
    refresh: mocks.refreshWindow,
  };
}

function createEnergyState(
  bestWindow = createWindowState(),
) {
  return {
    mix: {
      data: null,
      isLoading: false,
      isRefreshing: false,
      isError: false,
    },
    bestWindow,
    refreshAll: mocks.refreshAll,
  };
}

function createStation(
  bookingEligibility = 'allowed',
) {
  return {
    id: CHARGER_ID,
    name: 'Test Charging Station',
    city: 'Leeds',
    address: 'Test Road',
    postcode: 'LS1 1AA',
    access: {
      bookingEligibility,
    },
  };
}

function createChargerState(
  stations = [createStation()],
) {
  return {
    data: {
      chargers: stations,
      total: stations.length,
      limit: 20,
      offset: 0,
    },
    status: 'success',
    isLoading: false,
    error: null,
    refresh: mocks.refreshChargers,
  };
}

function getContinueButton() {
  return screen.getByRole('button', {
    name: 'Continue to reservation',
  });
}

function searchForStation(query = 'Leeds') {
  fireEvent.change(
    screen.getByRole('searchbox'),
    {
      target: { value: query },
    },
  );

  fireEvent.click(
    screen.getByRole('button', {
      name: 'Search',
    }),
  );
}

function selectStation() {
  fireEvent.change(
    screen.getByLabelText(
      'Select a charging station',
    ),
    {
      target: {
        value: CHARGER_ID,
      },
    },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));

  mocks.duration = 3;

  mocks.useEnergy.mockReturnValue(
    createEnergyState(),
  );

  mocks.useChargers.mockImplementation(
    (_query: unknown, enabled: boolean) =>
      enabled
        ? createChargerState()
        : {
            data: null,
            status: 'idle',
            isLoading: false,
            error: null,
            refresh: mocks.refreshChargers,
          },
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Smart Charging page', () => {
  it('renders the main page heading', () => {
    render(<SmartChargingPage />);

    expect(
      screen.getByRole('heading', {
        name: 'Smart Charging',
      }),
    ).toBeInTheDocument();
  });

  it('uses the saved charging duration', () => {
    render(<SmartChargingPage />);

    expect(mocks.useEnergy)
      .toHaveBeenCalledWith(3);
  });

  it('supports all six charging durations', () => {
    render(<SmartChargingPage />);

    for (const hours of [1, 2, 3, 4, 5, 6]) {
      expect(
        screen.getByRole('button', {
          name: `${hours} hours`,
        }),
      ).toBeInTheDocument();
    }
  });

  it.each([1, 2, 3, 4, 5, 6])(
    'updates charging duration to %i hours',
    (hours) => {
      render(<SmartChargingPage />);

      fireEvent.click(
        screen.getByRole('button', {
          name: `${hours} hours`,
        }),
      );

      expect(
        mocks.updateEnergyPreferences,
      ).toHaveBeenCalledWith({
        defaultChargingDuration: hours,
      });
    },
  );

  it('displays the recommended clean energy percentage', () => {
    render(<SmartChargingPage />);

    expect(
      screen.getByText('84.60%'),
    ).toBeInTheDocument();
  });

  it('renders both energy charts', () => {
    render(<SmartChargingPage />);

    expect(
      screen.getByTestId('energy-forecast-chart'),
    ).toBeInTheDocument();

    expect(
      screen.getByTestId('energy-mix-chart'),
    ).toBeInTheDocument();
  });

  it('refreshes energy forecasts', () => {
    render(<SmartChargingPage />);

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Refresh forecasts',
      }),
    );

    expect(mocks.refreshAll)
      .toHaveBeenCalledTimes(1);
  });

  it('displays all five clean energy categories', () => {
    render(<SmartChargingPage />);

    for (const fuel of [
      'Wind',
      'Solar',
      'Hydroelectric',
      'Nuclear',
      'Biomass',
    ]) {
      expect(
        screen.getByText(fuel),
      ).toBeInTheDocument();
    }
  });
});

describe('Forecast states', () => {
  it('displays a loading message', () => {
    mocks.useEnergy.mockReturnValue({
      ...createEnergyState(),
      bestWindow: {
        ...createWindowState(),
        data: null,
        status: 'loading',
        isLoading: true,
      },
    });

    render(<SmartChargingPage />);

    expect(
      screen.getByText(
        'Analysing clean energy forecasts…',
      ),
    ).toBeInTheDocument();

    expect(getContinueButton()).toBeDisabled();
  });

  it('displays an API error', () => {
    mocks.useEnergy.mockReturnValue({
      ...createEnergyState(),
      bestWindow: {
        ...createWindowState(),
        data: null,
        status: 'error',
        isError: true,
        error: {
          message: 'Forecast service unavailable',
        },
      },
    });

    render(<SmartChargingPage />);

    expect(
      screen.getByText(
        'Forecast service unavailable',
      ),
    ).toBeInTheDocument();

    expect(getContinueButton()).toBeDisabled();
  });

  it('supports retrying a failed forecast request', () => {
    mocks.useEnergy.mockReturnValue({
      ...createEnergyState(),
      bestWindow: {
        ...createWindowState(),
        data: null,
        isError: true,
      },
    });

    render(<SmartChargingPage />);

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Try again',
      }),
    );

    expect(mocks.refreshWindow)
      .toHaveBeenCalledTimes(1);
  });

  it('handles an unavailable charging window', () => {
    mocks.useEnergy.mockReturnValue({
      ...createEnergyState(),
      bestWindow: {
        ...createWindowState(),
        data: {
          ...createWindowData(),
          status: 'unavailable',
          bestWindow: null,
        },
      },
    });

    render(<SmartChargingPage />);

    expect(
      screen.getByText(
        /No suitable consecutive charging window/,
      ),
    ).toBeInTheDocument();

    expect(getContinueButton()).toBeDisabled();
  });

  it('blocks booking from a partial forecast', () => {
    mocks.useEnergy.mockReturnValue({
      ...createEnergyState(),
      bestWindow: {
        ...createWindowState(),
        data: {
          ...createWindowData(),
          status: 'partial',
        },
      },
    });

    render(<SmartChargingPage />);

    searchForStation();
    selectStation();

    expect(getContinueButton()).toBeDisabled();
  });

  it('blocks booking while forecasts are refreshing', () => {
    mocks.useEnergy.mockReturnValue({
      ...createEnergyState(),
      bestWindow: {
        ...createWindowState(),
        isRefreshing: true,
      },
    });

    render(<SmartChargingPage />);

    searchForStation();
    selectStation();

    expect(getContinueButton()).toBeDisabled();
  });

  it('blocks a recommendation for a different duration', () => {
    mocks.duration = 6;

    render(<SmartChargingPage />);

    searchForStation();
    selectStation();

    expect(getContinueButton()).toBeDisabled();
  });
});

describe('Charging station search', () => {
  it('does not search before user input', () => {
    render(<SmartChargingPage />);

    expect(mocks.useChargers)
      .toHaveBeenCalledWith(
        expect.any(Object),
        false,
      );
  });

  it('rejects search terms shorter than two characters', () => {
    render(<SmartChargingPage />);

    searchForStation('L');

    expect(
      screen.getByText(
        /Enter at least two characters/,
      ),
    ).toBeInTheDocument();
  });

  it('searches stations using a trimmed query', () => {
    render(<SmartChargingPage />);

    searchForStation(' Leeds ');

    expect(mocks.useChargers)
      .toHaveBeenLastCalledWith(
        expect.objectContaining({
          countryCode: 'GB',
          search: 'Leeds',
          limit: 20,
          offset: 0,
        }),
        true,
      );
  });

  it('displays matching charging stations', () => {
    render(<SmartChargingPage />);

    searchForStation();

    expect(
      screen.getByRole('option', {
        name: 'Test Charging Station — Leeds',
      }),
    ).toBeInTheDocument();
  });

  it('refreshes repeated searches', () => {
    render(<SmartChargingPage />);

    searchForStation();
    searchForStation();

    expect(mocks.refreshChargers)
      .toHaveBeenCalledTimes(1);
  });

  it('handles an empty search result', () => {
    mocks.useChargers.mockReturnValue(
      createChargerState([]),
    );

    render(<SmartChargingPage />);

    searchForStation();

    expect(
      screen.getByText(
        /No matching charging stations found/,
      ),
    ).toBeInTheDocument();
  });

  it('disables unavailable charging stations', () => {
    mocks.useChargers.mockReturnValue(
      createChargerState([
        createStation('unavailable'),
      ]),
    );

    render(<SmartChargingPage />);

    searchForStation();

    expect(
      screen.getByRole('option', {
        name: 'Test Charging Station — Leeds',
      }),
    ).toBeDisabled();
  });

  it('displays access confirmation requirements', () => {
    mocks.useChargers.mockReturnValue(
      createChargerState([
        createStation('confirmation_required'),
      ]),
    );

    render(<SmartChargingPage />);

    searchForStation();
    selectStation();

    expect(
      screen.getByText(
        /Access confirmation will be required/,
      ),
    ).toBeInTheDocument();
  });
});

describe('Reservation handoff', () => {
  it('requires a selected charging station', () => {
    render(<SmartChargingPage />);

    expect(getContinueButton()).toBeDisabled();
  });

  it('enables booking after selecting a valid station', () => {
    render(<SmartChargingPage />);

    searchForStation();
    selectStation();

    expect(getContinueButton()).toBeEnabled();
  });

  it('transfers station, date and duration to Reservations', () => {
    render(<SmartChargingPage />);

    searchForStation();
    selectStation();

    fireEvent.click(getContinueButton());

    const parameters = new URLSearchParams({
      chargerId: CHARGER_ID,
      startsAt: START,
      durationHours: '3',
    });

    expect(mocks.navigate)
      .toHaveBeenCalledWith(
        `/reservations?${parameters.toString()}`,
      );
  });

  it('blocks reservation windows in the past', () => {
    vi.setSystemTime(
      new Date('2027-01-12T08:00:00.000Z'),
    );

    render(<SmartChargingPage />);

    searchForStation();
    selectStation();

    fireEvent.click(getContinueButton());

    expect(
      screen.getByText(
        /The recommended charging window has passed/,
      ),
    ).toBeInTheDocument();

    expect(mocks.navigate)
      .not.toHaveBeenCalled();
  });

  it('clears the selected charger after a new search', () => {
    render(<SmartChargingPage />);

    searchForStation();
    selectStation();

    expect(getContinueButton()).toBeEnabled();

    searchForStation('Manchester');

    expect(getContinueButton()).toBeDisabled();
  });

  it('provides navigation to the charger catalogue', () => {
    render(<SmartChargingPage />);

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Explore charging stations',
      }),
    );

    expect(mocks.navigate)
      .toHaveBeenCalledWith('/chargers');
  });
});
