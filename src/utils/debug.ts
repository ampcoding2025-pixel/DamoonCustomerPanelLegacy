import {
  EmptyDebugSectionFlags,
  type DebugSectionFlags,
  type DebugSectionId,
} from "../types/debug";

export type { DebugSectionFlags, DebugSectionId } from "../types/debug";
export { DEBUG_SECTIONS } from "../types/debug";

let runtimeMaster = false;
let runtimeSections: DebugSectionFlags = EmptyDebugSectionFlags();

/** Sync in-memory debug flags after settings load or update — avoids MongoDB reads on hot paths. */
export function ApplyDebugRuntime(master: boolean, sections: DebugSectionFlags): void {
  runtimeMaster = master === true;
  runtimeSections = runtimeMaster ? { ...sections } : EmptyDebugSectionFlags();
}

export function IsDebugModeEnabledSync(): boolean {
  return runtimeMaster;
}

export function IsDebugSectionEnabledSync(section: DebugSectionId): boolean {
  return runtimeMaster && runtimeSections[section] === true;
}

export async function IsDebugModeEnabled(): Promise<boolean> {
  return IsDebugModeEnabledSync();
}

export async function IsDebugSectionEnabled(section: DebugSectionId): Promise<boolean> {
  return IsDebugSectionEnabledSync(section);
}
