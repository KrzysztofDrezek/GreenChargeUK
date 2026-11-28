
import {
  searchChargers,
  findChargerById,
  countChargers,
  getChargerDatabaseSummary,
  getConnectorOptions,
  getOperatorOptions,
  findRoutingCandidates,
} from '../repositories/charger.repository.js';

import {
  closeDatabasePool,
} from '../database/pool.js';

import {
  calculateDistanceKm,
} from '../services/charger-quality.service.js';

import type {
  ChargerSearchItem,
} from '../repositories/charger.repository.js';

interface DiagnosticScenario {
  name: string;
  execute: () => Promise<void>;
}

const LEEDS_LATITUDE = 53.8008;

const LEEDS_LONGITUDE = -1.5491;

function assert(
  condition: boolean,
  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function printChargers(
  chargers: ChargerSearchItem[],
): void {
  console.table(
    chargers.map((charger) => ({
      id: charger.externalId,

      name: charger.name,

      city: charger.city,

      operator: charger.operator,

      connectors: charger.connectors.length,

      distanceKm:
        charger.distanceKm === null
          ? null
          : Number(
              charger.distanceKm.toFixed(2),
            ),
    })),
  );
}

function assertUniqueStations(
  chargers: ChargerSearchItem[],
): void {
  const ids = new Set(
    chargers.map((charger) => charger.id),
  );

  assert(
    ids.size === chargers.length,
    'Duplicate charging stations detected.',
  );
}

function assertDistanceOrder(
  chargers: ChargerSearchItem[],
): void {
  let previousDistance = -1;

  for (const charger of chargers) {
    const distance = charger.distanceKm;

    assert(
      distance !== null,
      'Expected a geographic distance.',
    );

    assert(
      distance >= previousDistance,
      'Stations are not ordered by distance.',
    );

    previousDistance = distance;
  }
}

const scenarios: DiagnosticScenario[] = [
  // ==========================================
  // 01 - DATABASE SUMMARY
  // ==========================================

  {
    name: 'Database summary',

    execute: async () => {
      const summary =
        await getChargerDatabaseSummary();

      const countryCount =
        await countChargers('GB');

      console.table(summary);

      console.log(
        `GB stations: ${countryCount}`,
      );

      assert(
        summary.chargers >= 3,
        'The database must contain at least 3 stations.',
      );

      assert(
        summary.connectors > 0,
        'No connector records found.',
      );

      assert(
        countryCount > 0 &&
        countryCount <= summary.chargers,
        'Invalid country station count.',
      );
    },
  },

  // ==========================================
  // 02 - DEFAULT SEARCH
  // ==========================================

  {
    name: 'Default search and pagination',

    execute: async () => {
      const result = await searchChargers();

      console.log(`Total: ${result.total}`);

      console.log(`Limit: ${result.limit}`);

      console.log(`Offset: ${result.offset}`);

      printChargers(result.chargers);

      assert(
        result.limit === 20,
        'Unexpected default page limit.',
      );

      assert(
        result.offset === 0,
        'Unexpected default offset.',
      );

      assert(
        result.chargers.length ===
          Math.min(20, result.total),
        'Unexpected number of returned stations.',
      );

      assert(
        result.chargers.every(
          (charger) =>
            charger.countryCode === 'GB',
        ),
        'Unexpected country in search results.',
      );

      assertUniqueStations(result.chargers);
    },
  },

  // ==========================================
  // 03 - TEXT SEARCH
  // ==========================================

  {
    name: 'Text search - Leeds',

    execute: async () => {
      const result = await searchChargers({
        search: 'Leeds',

        limit: 10,
      });

      console.log(`Matches: ${result.total}`);

      printChargers(result.chargers);

      assert(
        result.total > 0,
        'No matching stations found.',
      );

      assert(
        result.chargers.every(
          (charger) =>
            [
              charger.name,
              charger.address,
              charger.city,
              charger.postcode,
              charger.operator,
            ].some(
              (value) =>
                value
                  ?.toLowerCase()
                  .includes('leeds') === true,
            ),
        ),
        'Text search returned unrelated results.',
      );
    },
  },

  // ==========================================
  // 04 - CITY FILTER
  // ==========================================

  {
    name: 'City filter - Manchester',

    execute: async () => {
      const result = await searchChargers({
        city: 'Manchester',

        limit: 10,
      });

      console.log(`Matches: ${result.total}`);

      printChargers(result.chargers);

      assert(
        result.total > 0,
        'No stations found in Manchester.',
      );

      assert(
        result.chargers.every(
          (charger) =>
            charger.city
              ?.toLowerCase()
              .includes('manchester') === true,
        ),
        'City filter returned unrelated results.',
      );
    },
  },

  // ==========================================
  // 05 - GEOGRAPHIC SEARCH
  // ==========================================

  {
    name: 'Geographic search - Leeds',

    execute: async () => {
      const result = await searchChargers({
        latitude: LEEDS_LATITUDE,

        longitude: LEEDS_LONGITUDE,

        radiusKm: 20,

        limit: 10,
      });

      console.log(`Matches: ${result.total}`);

      printChargers(result.chargers);

      assert(
        result.chargers.length > 0,
        'No nearby charging stations found.',
      );

      for (const charger of result.chargers) {
        const distance = charger.distanceKm;

        assert(
          distance !== null &&
          distance >= 0 &&
          distance <= 20,
          'Station is outside the search radius.',
        );

        const calculatedDistance =
          calculateDistanceKm(
            LEEDS_LATITUDE,
            LEEDS_LONGITUDE,
            charger.latitude,
            charger.longitude,
          );

        assert(
          Math.abs(
            calculatedDistance - distance,
          ) < 0.001,
          'PostgreSQL and TypeScript distances differ.',
        );
      }

      assertDistanceOrder(result.chargers);

      assertUniqueStations(result.chargers);
    },
  },

  // ==========================================
  // 06 - PAGINATION
  // ==========================================

  {
    name: 'Independent pagination pages',

    execute: async () => {
      const firstPage =
        await searchChargers({
          limit: 10,

          offset: 0,
        });

      const secondPage =
        await searchChargers({
          limit: 10,

          offset: 10,
        });

      assert(
        firstPage.chargers.length === 10,
        'Unexpected first page size.',
      );

      assert(
        secondPage.chargers.length === 10,
        'Unexpected second page size.',
      );

      const firstPageIds = new Set(
        firstPage.chargers.map(
          (charger) => charger.id,
        ),
      );

      const overlap =
        secondPage.chargers.filter(
          (charger) =>
            firstPageIds.has(charger.id),
        );

      console.log(
        `First page: ${firstPage.chargers.length}`,
      );

      console.log(
        `Second page: ${secondPage.chargers.length}`,
      );

      console.log(
        `Overlapping records: ${overlap.length}`,
      );

      assert(
        overlap.length === 0,
        'Pagination returned duplicate records.',
      );

      assert(
        firstPage.total === secondPage.total,
        'Inconsistent pagination totals.',
      );
    },
  },

  // ==========================================
  // 07 - CHARGER DETAILS
  // ==========================================

  {
    name: 'Individual charger details',

    execute: async () => {
      const result = await searchChargers({
        limit: 1,
      });

      const station = result.chargers[0];

      assert(
        station !== undefined,
        'No station available for details test.',
      );

      const details =
        await findChargerById(station.id);

      assert(
        details !== null,
        'Existing station could not be retrieved.',
      );

      console.log(
        JSON.stringify(details, null, 2),
      );

      assert(
        details.id === station.id,
        'Station UUID mismatch.',
      );

      assert(
        details.externalId === station.externalId,
        'External station ID mismatch.',
      );

      assert(
        details.connectors.length ===
          station.connectors.length,
        'Connector data mismatch.',
      );

      assert(
        Boolean(details.attribution.providerName),
        'Missing data provider attribution.',
      );

      assert(
        Boolean(details.attribution.license),
        'Missing data licence.',
      );

      assert(
        Boolean(details.attribution.sourceUrl),
        'Missing original source URL.',
      );
    },
  },

  // ==========================================
  // 08 - CONNECTOR OPTIONS
  // ==========================================

  {
    name: 'Connector filter options',

    execute: async () => {
      const options =
        await getConnectorOptions('GB');

      console.table(options);

      assert(
        options.length > 0,
        'No connector filter options found.',
      );

      assert(
        options.every(
          (option) => option.stationCount > 0,
        ),
        'Invalid connector station count.',
      );

      const uniqueTypes = new Set(
        options.map(
          (option) => option.connectorType,
        ),
      );

      assert(
        uniqueTypes.size === options.length,
        'Duplicate connector filter options.',
      );
    },
  },

  // ==========================================
  // 09 - COMBINED CONNECTOR AND POWER FILTER
  // ==========================================

  {
    name: 'Combined connector and power filter',

    execute: async () => {
      const options =
        await getConnectorOptions('GB');

      const connector = options.find(
        (option) =>
          option.maximumPowerKw !== null &&
          option.maximumPowerKw >= 50,
      );

      assert(
        connector !== undefined,
        'No suitable connector type found.',
      );

      const result = await searchChargers({
        connectorType:
          connector.connectorType,

        minPowerKw: 50,

        limit: 10,
      });

      console.log(
        `Connector: ${connector.connectorType}`,
      );

      console.log('Minimum power: 50 kW');

      console.log(`Matches: ${result.total}`);

      printChargers(result.chargers);

      assert(
        result.total > 0,
        'No matching high-power stations found.',
      );

      assert(
        result.chargers.every(
          (charger) =>
            charger.connectors.some(
              (item) =>
                item.connectorType.toLowerCase() ===
                  connector.connectorType.toLowerCase() &&
                item.powerKw !== null &&
                item.powerKw >= 50,
            ),
        ),
        'Connector and power conditions were not satisfied by the same connector.',
      );
    },
  },

  // ==========================================
  // 10 - OPERATOR FILTER
  // ==========================================

  {
    name: 'Operator filter',

    execute: async () => {
      const options =
        await getOperatorOptions('GB');

      console.table(options.slice(0, 10));

      const operator = options[0];

      assert(
        operator !== undefined,
        'No operator options found.',
      );

      const result = await searchChargers({
        operator: operator.operator,

        limit: 10,
      });

      console.log(
        `Selected operator: ${operator.operator}`,
      );

      printChargers(result.chargers);

      assert(
        result.total > 0,
        'No stations found for the selected operator.',
      );

      assert(
        result.chargers.every(
          (charger) =>
            charger.operator?.toLowerCase() ===
            operator.operator.toLowerCase(),
        ),
        'Operator filter returned unrelated stations.',
      );
    },
  },

  // ==========================================
  // 11 - ROUTING CANDIDATES
  // ==========================================

  {
    name: 'OSRM routing candidate selection',

    execute: async () => {
      const candidates =
        await findRoutingCandidates({
          latitude: LEEDS_LATITUDE,

          longitude: LEEDS_LONGITUDE,

          countryCode: 'GB',

          radiusKm: 50,

          limit: 20,
        });

      printChargers(candidates);

      console.log(
        `Routing candidates: ${candidates.length}`,
      );

      assert(
        candidates.length > 0 &&
        candidates.length <= 20,
        'Invalid routing candidate count.',
      );

      assert(
        candidates.every(
          (charger) =>
            charger.distanceKm !== null &&
            charger.distanceKm <= 50,
        ),
        'Routing candidate is outside the requested area.',
      );

      assertUniqueStations(candidates);

      assertDistanceOrder(candidates);
    },
  },

  // ==========================================
  // 12 - EMPTY SEARCH RESULTS
  // ==========================================

  {
    name: 'Empty search results',

    execute: async () => {
      const result = await searchChargers({
        search:
          '__GREENCHARGE_NO_MATCH_987654321__',

        limit: 10,
      });

      console.log(`Matches: ${result.total}`);

      assert(
        result.total === 0,
        'Unexpected matching stations.',
      );

      assert(
        result.chargers.length === 0,
        'Expected an empty station array.',
      );
    },
  },
];

async function main(): Promise<void> {
  console.log('GreenChargeUK');

  console.log('Charger Repository Diagnostics');

  let passed = 0;

  let failed = 0;

  for (const [index, scenario] of scenarios.entries()) {
    console.log('');

    console.log(
      '========================================',
    );

    console.log(
      `Scenario ${index + 1}: ${scenario.name}`,
    );

    console.log(
      '========================================',
    );

    try {
      await scenario.execute();

      passed += 1;

      console.log('SCENARIO: PASS');
    } catch (error: unknown) {
      failed += 1;

      console.error(
        error instanceof Error
          ? error.message
          : 'Unexpected diagnostic error.',
      );

      console.error('SCENARIO: FAIL');
    }
  }

  console.log('');

  console.log(
    '========================================',
  );

  console.log('DIAGNOSTIC SUMMARY');

  console.log(
    '========================================',
  );

  console.log(`Scenarios: ${scenarios.length}`);

  console.log(`Passed: ${passed}`);

  console.log(`Failed: ${failed}`);

  if (failed === 0) {
    console.log('CHARGER REPOSITORY: PASS');
  } else {
    console.error('CHARGER REPOSITORY: FAIL');

    process.exitCode = 1;
  }
}

async function run(): Promise<void> {
  try {
    await main();
  } finally {
    await closeDatabasePool();
  }
}

run().catch((error: unknown) => {
  console.error(
    error instanceof Error
      ? error.message
      : 'Unexpected fatal diagnostic error.',
  );

  process.exitCode = 1;
});
