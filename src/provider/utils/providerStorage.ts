import { readStorage, writeStorage } from "../../worker/utils/storage";

export const PROVIDER_STORAGE_KEYS = {
  PROFILE_EXTRAS: "civicshield.provider_portal.profile_extras.v1",
  NOTIF_READ_IDS: "civicshield.provider_portal.notif_read_ids.v1",
  NOTIF_DISMISSED_IDS: "civicshield.provider_portal.notif_dismissed_ids.v1",
} as const;

export type ProviderAvailability = "on_duty" | "reviewing" | "in_field" | "off_duty";

export interface ProviderProfileExtras {
  availability: ProviderAvailability;
  emergencyContact: string;
  serviceZone: string;
  shiftHours: string;
  preferences: {
    workerReportAlerts: boolean;
    overdueTaskAlerts: boolean;
    adminReturnAlerts: boolean;
  };
}

export const DEFAULT_PROVIDER_EXTRAS: ProviderProfileExtras = {
  availability: "on_duty",
  emergencyContact: "",
  serviceZone: "Dilla City Municipal Coverage",
  shiftHours: "08:00 – 17:00",
  preferences: {
    workerReportAlerts: true,
    overdueTaskAlerts: true,
    adminReturnAlerts: true,
  },
};

export function loadProviderExtras(providerKey: string): ProviderProfileExtras {
  const map = readStorage<Record<string, ProviderProfileExtras>>(
    PROVIDER_STORAGE_KEYS.PROFILE_EXTRAS,
    {}
  );
  return map[providerKey] ?? DEFAULT_PROVIDER_EXTRAS;
}

export function saveProviderExtras(providerKey: string, next: ProviderProfileExtras): void {
  const map = readStorage<Record<string, ProviderProfileExtras>>(
    PROVIDER_STORAGE_KEYS.PROFILE_EXTRAS,
    {}
  );
  writeStorage(PROVIDER_STORAGE_KEYS.PROFILE_EXTRAS, { ...map, [providerKey]: next });
}

export function loadProviderNotifState(providerKey: string): {
  readIds: string[];
  dismissedIds: string[];
} {
  const readMap = readStorage<Record<string, string[]>>(
    PROVIDER_STORAGE_KEYS.NOTIF_READ_IDS,
    {}
  );
  const dismissedMap = readStorage<Record<string, string[]>>(
    PROVIDER_STORAGE_KEYS.NOTIF_DISMISSED_IDS,
    {}
  );
  return {
    readIds: readMap[providerKey] ?? [],
    dismissedIds: dismissedMap[providerKey] ?? [],
  };
}

export function saveProviderNotifState(
  providerKey: string,
  readIds: string[],
  dismissedIds: string[]
): void {
  const readMap = readStorage<Record<string, string[]>>(
    PROVIDER_STORAGE_KEYS.NOTIF_READ_IDS,
    {}
  );
  const dismissedMap = readStorage<Record<string, string[]>>(
    PROVIDER_STORAGE_KEYS.NOTIF_DISMISSED_IDS,
    {}
  );
  writeStorage(PROVIDER_STORAGE_KEYS.NOTIF_READ_IDS, { ...readMap, [providerKey]: readIds });
  writeStorage(PROVIDER_STORAGE_KEYS.NOTIF_DISMISSED_IDS, {
    ...dismissedMap,
    [providerKey]: dismissedIds,
  });
}
