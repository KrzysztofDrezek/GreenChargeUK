
import { setTimeout as delay } from 'node:timers/promises';

import {
  fetchOpenChargeMapChargers,
  OpenChargeMapError,
} from '../services/open-charge-map.service.js';

import {
  validateChargerImport,
} from '../services/charger-quality.service.js';

import {
  saveChargerBatch,
  getChargerDatabaseSummary,
} from '../repositories/charger.repository.js';

import {
  closeDatabasePool,
} from '../database/pool.js';

import type {
  ChargerImportOptions,
} from '../types/charger.types.js';

const REQUEST_DELAY_MS = 1500;

const IMPORT_LIMIT_PER_AREA = 100;

const DEFAULT_RADIUS_KM = 60;

interface ImportArea {
  name: string;
  latitude: number;
  longitude: number;
  radiusKm?: number;
}

interface ImportArguments {
  write: boolean;
  area: string | null;
  help: boolean;
}

interface ImportSummary {
  areasProcessed: number;
  areasPassed: number;
  areasFailed: number;

  received: number;
  skippedByApiParser: number;
  rejectedByQualityCheck: number;
  duplicateStations: number;
  uniqueAccepted: number;

  inserted: number;
  updated: number;
  connectorsImported: number;
}

const IMPORT_AREAS: ImportArea[] = [
  // London and South East England
  {
    name: 'London',
    latitude: 51.5074,
    longitude: -0.1278,
  },
  {
    name: 'Brighton',
    latitude: 50.8225,
    longitude: -0.1372,
  },
  {
    name: 'Reading',
    latitude: 51.4543,
    longitude: -0.9781,
  },
  {
    name: 'Canterbury',
    latitude: 51.2802,
    longitude: 1.0789,
  },

  // South and South West England
  {
    name: 'Southampton',
    latitude: 50.9097,
    longitude: -1.4044,
  },
  {
    name: 'Bristol',
    latitude: 51.4545,
    longitude: -2.5879,
  },
  {
    name: 'Exeter',
    latitude: 50.7184,
    longitude: -3.5339,
  },
  {
    name: 'Plymouth',
    latitude: 50.3755,
    longitude: -4.1427,
  },

  // Midlands and East England
  {
    name: 'Birmingham',
    latitude: 52.4862,
    longitude: -1.8904,
  },
  {
    name: 'Nottingham',
    latitude: 52.9548,
    longitude: -1.1581,
  },
  {
    name: 'Cambridge',
    latitude: 52.2053,
    longitude: 0.1218,
  },
  {
    name: 'Norwich',
    latitude: 52.6309,
    longitude: 1.2974,
  },

  // Northern England
  {
    name: 'Leeds',
    latitude: 53.8008,
    longitude: -1.5491,
  },
  {
    name: 'Manchester',
    latitude: 53.4808,
    longitude: -2.2426,
  },
  {
    name: 'Liverpool',
    latitude: 53.4084,
    longitude: -2.9916,
  },
  {
    name: 'Sheffield',
    latitude: 53.3811,
    longitude: -1.4701,
  },
  {
    name: 'Newcastle',
    latitude: 54.9783,
    longitude: -1.6178,
  },
  {
    name: 'Carlisle',
    latitude: 54.8925,
    longitude: -2.9329,
  },

  // Scotland
  {
    name: 'Edinburgh',
    latitude: 55.9533,
    longitude: -3.1883,
  },
  {
    name: 'Glasgow',
    latitude: 55.8642,
    longitude: -4.2518,
  },
  {
    name: 'Aberdeen',
    latitude: 57.1497,
    longitude: -2.0943,
    radiusKm: 80,
  },
  {
    name: 'Inverness',
    latitude: 57.4778,
    longitude: -4.2247,
    radiusKm: 100,
  },

  // Wales
  {
    name: 'Cardiff',
    latitude: 51.4816,
    longitude: -3.1791,
  },
  {
    name: 'Bangor',
    latitude: 53.2274,
    longitude: -4.1293,
    radiusKm: 80,
  },
];

function parseArguments(
  args: string[],
): ImportArguments {
  const result: ImportArguments = {
    write: false,
    area: null,
    help: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === '--write') {
      result.write = true;
      continue;
    }

    if (argument === '--dry-run') {
      continue;
    }

    if (
      argument === '--help' ||
      argument === '-h'
    ) {
      result.help = true;
      continue;
    }

    if (argument === '--area') {
      const area = args[index + 1];

      if (!area || area.startsWith('--')) {
        throw new Error(
          'The --area argument requires an area name.',
        );
      }

      result.area = area;

      index += 1;

      continue;
    }

    throw new Error(
      `Unknown argument: ${argument ?? ''}`,
    );
  }

  if (
    result.write &&
    args.includes('--dry-run')
  ) {
    throw new Error(
      'Cannot combine --write and --dry-run.',
    );
  }

  return result;
}

function printHelp(): void {
  console.log('GreenChargeUK Charger Import');

  console.log('');

  console.log('Available options:');

  console.log(
    '  --dry-run       Validate without saving (default)',
  );

  console.log(
    '  --write         Save validated stations to PostgreSQL',
  );

  console.log(
    '  --area <name>   Import a single geographic area',
  );

  console.log(
    '  --help          Show available options',
  );

  console.log('');

  console.log('Available areas:');

  console.log(
    IMPORT_AREAS
      .map((area) => area.name)
      .join(', '),
  );
}

function selectAreas(
  requestedArea: string | null,
): ImportArea[] {
  if (requestedArea === null) {
    return IMPORT_AREAS;
  }

  const normalisedArea =
    requestedArea.trim().toLowerCase();

  const areas = IMPORT_AREAS.filter(
    (area) =>
      area.name.toLowerCase() === normalisedArea,
  );

  if (areas.length === 0) {
    throw new Error(
      `Unknown import area: ${requestedArea}`,
    );
  }

  return areas;
}

function createSummary(): ImportSummary {
  return {
    areasProcessed: 0,
    areasPassed: 0,
    areasFailed: 0,

    received: 0,
    skippedByApiParser: 0,
    rejectedByQualityCheck: 0,
    duplicateStations: 0,
    uniqueAccepted: 0,

    inserted: 0,
    updated: 0,
    connectorsImported: 0,
  };
}

async function importArea(
  area: ImportArea,
  write: boolean,
  seenExternalIds: Set<number>,
  summary: ImportSummary,
): Promise<void> {
  console.log('');

  console.log(
    '========================================',
  );

  console.log(`Area: ${area.name}`);

  console.log(
    '========================================',
  );

  const options: ChargerImportOptions = {
    countryCode: 'GB',

    limit: IMPORT_LIMIT_PER_AREA,

    latitude: area.latitude,

    longitude: area.longitude,

    radiusKm:
      area.radiusKm ?? DEFAULT_RADIUS_KM,
  };

  console.log(
    `Search radius: ${options.radiusKm} km`,
  );

  const apiResult =
    await fetchOpenChargeMapChargers(options);

  const qualityResult =
    validateChargerImport(
      apiResult,
      options,
    );

  summary.received += qualityResult.received;

  summary.skippedByApiParser +=
    qualityResult.skippedByApiParser;

  summary.rejectedByQualityCheck +=
    qualityResult.rejected;

  const uniqueChargers =
    qualityResult.chargers.filter(
      (entry) =>
        !seenExternalIds.has(
          entry.charger.externalId,
        ),
    );

  const duplicates =
    qualityResult.accepted -
    uniqueChargers.length;

  summary.duplicateStations += duplicates;

  console.log(
    `Received: ${qualityResult.received}`,
  );

  console.log(
    `Skipped by API parser: ${qualityResult.skippedByApiParser}`,
  );

  console.log(
    `Rejected by quality check: ${qualityResult.rejected}`,
  );

  console.log(
    `Duplicate stations: ${duplicates}`,
  );

  console.log(
    `Unique accepted stations: ${uniqueChargers.length}`,
  );

  if (
    qualityResult.rejectedChargers.length > 0
  ) {
    console.log('');

    console.log('Rejected stations:');

    console.table(
      qualityResult.rejectedChargers.map(
        (entry) => ({
          id: entry.externalId,

          name: entry.name,

          reason: entry.reason,

          distanceKm:
            entry.distanceKm === null
              ? null
              : Number(
                  entry.distanceKm.toFixed(2),
                ),
        }),
      ),
    );
  }

  if (qualityResult.accepted === 0) {
    throw new Error(
      `No usable charging stations found for ${area.name}.`,
    );
  }

  if (write && uniqueChargers.length > 0) {
    const saved =
      await saveChargerBatch(uniqueChargers);

    summary.inserted += saved.inserted;

    summary.updated += saved.updated;

    summary.connectorsImported +=
      saved.connectorsImported;

    console.log('');

    console.log(
      `Inserted: ${saved.inserted}`,
    );

    console.log(
      `Updated: ${saved.updated}`,
    );

    console.log(
      `Connectors imported: ${saved.connectorsImported}`,
    );
  }

  // Mark records as processed only after
  // successful validation and optional database write.

  for (const entry of uniqueChargers) {
    seenExternalIds.add(
      entry.charger.externalId,
    );
  }

  summary.uniqueAccepted +=
    uniqueChargers.length;

  if (!write) {
    console.log('');

    console.log(
      'DRY RUN: No data written to PostgreSQL.',
    );
  }

  console.log('AREA IMPORT: PASS');
}

function printSummary(
  summary: ImportSummary,
): void {
  console.log('');

  console.log(
    '========================================',
  );

  console.log('IMPORT SUMMARY');

  console.log(
    '========================================',
  );

  console.table({
    areasProcessed: summary.areasProcessed,

    areasPassed: summary.areasPassed,

    areasFailed: summary.areasFailed,

    received: summary.received,

    skippedByApiParser:
      summary.skippedByApiParser,

    rejectedByQualityCheck:
      summary.rejectedByQualityCheck,

    duplicateStations:
      summary.duplicateStations,

    uniqueAccepted:
      summary.uniqueAccepted,

    inserted: summary.inserted,

    updated: summary.updated,

    connectorsImported:
      summary.connectorsImported,
  });
}

async function main(): Promise<void> {
  const args = parseArguments(
    process.argv.slice(2),
  );

  if (args.help) {
    printHelp();
    return;
  }

  const areas = selectAreas(args.area);

  const summary = createSummary();

  const seenExternalIds = new Set<number>();

  console.log('GreenChargeUK Charger Import');

  console.log('');

  console.log(
    `Mode: ${args.write ? 'DATABASE WRITE' : 'DRY RUN'}`,
  );

  console.log(`Areas: ${areas.length}`);

  console.log(
    `Maximum requested stations: ${
      areas.length * IMPORT_LIMIT_PER_AREA
    }`,
  );

  console.log('Country: GB');

  console.log(
    'External reservation integration: DISABLED',
  );

  for (const [index, area] of areas.entries()) {
    summary.areasProcessed += 1;

    try {
      await importArea(
        area,

        args.write,

        seenExternalIds,

        summary,
      );

      summary.areasPassed += 1;
    } catch (error: unknown) {
      summary.areasFailed += 1;

      if (error instanceof OpenChargeMapError) {
        console.error(
          `Error code: ${error.code}`,
        );

        console.error(
          `Message: ${error.message}`,
        );
      } else {
        console.error(
          error instanceof Error
            ? error.message
            : 'Unexpected import error.',
        );
      }

      console.error('AREA IMPORT: FAIL');
    }

    if (index < areas.length - 1) {
      await delay(REQUEST_DELAY_MS);
    }
  }

  printSummary(summary);

  if (args.write) {
    const databaseSummary =
      await getChargerDatabaseSummary();

    console.log('');

    console.log('DATABASE SUMMARY');

    console.table(databaseSummary);
  }

  console.log('');

  if (
    summary.areasFailed === 0 &&
    summary.uniqueAccepted > 0
  ) {
    console.log(
      args.write
        ? 'CHARGER IMPORT: PASS'
        : 'CHARGER DRY RUN: PASS',
    );
  } else {
    console.error('CHARGER IMPORT: FAIL');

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
      : 'Unexpected fatal import error.',
  );

  process.exitCode = 1;
});
