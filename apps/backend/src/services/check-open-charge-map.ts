
import {
  fetchOpenChargeMapChargers,
  OpenChargeMapError,
} from './open-charge-map.service.js';

import type {
  ChargerImportOptions,
} from '../types/charger.types.js';

interface DiagnosticScenario {
  name: string;
  options: ChargerImportOptions;
}

const scenarios: DiagnosticScenario[] = [
  {
    name: 'United Kingdom',
    options: {
      countryCode: 'GB',
      limit: 10,
    },
  },
  {
    name: 'Leeds - 20 km radius',
    options: {
      countryCode: 'GB',
      limit: 5,
      latitude: 53.8008,
      longitude: -1.5491,
      radiusKm: 20,
    },
  },
  {
    name: 'London - 20 km radius',
    options: {
      countryCode: 'GB',
      limit: 5,
      latitude: 51.5074,
      longitude: -0.1278,
      radiusKm: 20,
    },
  },
];

async function runScenario(
  scenario: DiagnosticScenario,
): Promise<boolean> {
  console.log('');
  console.log('========================================');
  console.log(`Scenario: ${scenario.name}`);
  console.log('========================================');

  try {
    const result = await fetchOpenChargeMapChargers(
      scenario.options,
    );

    console.log(`Country: ${result.countryCode}`);
    console.log(`Received: ${result.received}`);
    console.log(`Accepted: ${result.accepted}`);
    console.log(`Skipped: ${result.skipped}`);
    console.log(`Fetched at: ${result.fetchedAt}`);

    if (result.chargers.length === 0) {
      console.error(
        'FAIL: No charging stations were returned.',
      );

      return false;
    }

    console.table(
      result.chargers.map((charger) => ({
        id: charger.externalId,
        name: charger.name,
        city: charger.city ?? 'Unknown',
        postcode: charger.postcode ?? 'Unknown',
        country: charger.countryCode,
        operator: charger.operator ?? 'Unknown',
        connectors: charger.connectors.length,
      })),
    );

    const firstCharger = result.chargers[0];

    if (firstCharger) {
      console.log('');
      console.log('Sample charging station:');

      console.log(
        JSON.stringify(firstCharger, null, 2),
      );
    }

    const firstAttribution = result.attribution[0];

    if (firstAttribution) {
      console.log('');
      console.log('Sample data attribution:');

      console.log(
        JSON.stringify(firstAttribution, null, 2),
      );
    }

    const validCountry = result.chargers.every(
      (charger) => charger.countryCode ===
        scenario.options.countryCode,
    );

    const validCoordinates = result.chargers.every(
      (charger) =>
        Number.isFinite(charger.latitude) &&
        Number.isFinite(charger.longitude) &&
        charger.latitude >= -90 &&
        charger.latitude <= 90 &&
        charger.longitude >= -180 &&
        charger.longitude <= 180,
    );

    const uniqueIds = new Set(
      result.chargers.map(
        (charger) => charger.externalId,
      ),
    );

    const noDuplicates =
      uniqueIds.size === result.chargers.length;

    const validLimit =
      result.chargers.length <=
      (scenario.options.limit ?? 100);

    console.log('');
    console.log(`Country validation: ${validCountry}`);
    console.log(`GPS validation: ${validCoordinates}`);
    console.log(`No duplicate IDs: ${noDuplicates}`);
    console.log(`Result limit respected: ${validLimit}`);

    const passed =
      validCountry &&
      validCoordinates &&
      noDuplicates &&
      validLimit;

    console.log(
      `SCENARIO: ${passed ? 'PASS' : 'FAIL'}`,
    );

    return passed;
  } catch (error: unknown) {
    if (error instanceof OpenChargeMapError) {
      console.error(`Error code: ${error.code}`);
      console.error(`HTTP status: ${error.statusCode}`);
      console.error(`Message: ${error.message}`);
    } else {
      console.error(
        error instanceof Error
          ? error.message
          : 'Unexpected diagnostic error.',
      );
    }

    console.log('SCENARIO: FAIL');

    return false;
  }
}

async function main(): Promise<void> {
  console.log('GreenCharge UK');
  console.log('Open Charge Map API Diagnostics');

  let passed = 0;

  for (const scenario of scenarios) {
    if (await runScenario(scenario)) {
      passed += 1;
    }
  }

  const failed = scenarios.length - passed;

  console.log('');
  console.log('========================================');
  console.log('DIAGNOSTIC SUMMARY');
  console.log('========================================');
  console.log(`Scenarios: ${scenarios.length}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed === 0) {
    console.log('OPEN CHARGE MAP API: PASS');
  } else {
    console.log('OPEN CHARGE MAP API: FAIL');

    process.exitCode = 1;
  }
}

main().catch(() => {
  console.error(
    'Open Charge Map diagnostics terminated unexpectedly.',
  );

  process.exitCode = 1;
});
