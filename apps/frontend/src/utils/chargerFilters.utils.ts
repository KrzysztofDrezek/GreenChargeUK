
import type {
  ChargerAccessCategory,
  ChargerSortBy,
  SortDirection,
} from '../types/charger.types';

// ============================================
// GREENCHARGE UK
// Charger Filter Utilities
// ============================================

export interface ChargerFilterValues {
  operators: string[];
  accessCategories: ChargerAccessCategory[];
  connectorType: string;
  minPowerKw: number | null;
  sortBy: ChargerSortBy;
  sortDirection: SortDirection;
}

// ============================================
// DEFAULT FILTER VALUES
// ============================================

export function createDefaultChargerFilters():
  ChargerFilterValues {
  return {
    operators: [],
    accessCategories: [],
    connectorType: '',
    minPowerKw: null,
    sortBy: 'name',
    sortDirection: 'asc',
  };
}

// ============================================
// ACTIVE FILTER COUNT
// ============================================

export function countActiveChargerFilters(
  values: ChargerFilterValues,
): number {
  return (
    Number(values.operators.length > 0) +
    Number(values.accessCategories.length > 0) +
    Number(values.connectorType !== '') +
    Number(values.minPowerKw !== null)
  );
}
