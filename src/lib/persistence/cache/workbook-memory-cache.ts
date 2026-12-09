import { WorkbookEntity, SnapshotEntity, OperationEntity, IWorkbookData } from "../types";

export interface CachedWorkbookState {
  workbook: WorkbookEntity;
  worksheets: any[];
  snapshot: SnapshotEntity | null;
  uncompactedOperations: OperationEntity[];
  effectiveVersion: number;
  reconstructedData: IWorkbookData;
  cachedAt: number;
}

const workbookMemoryCache = new Map<string, CachedWorkbookState>();

export function getCachedWorkbook(id: string): CachedWorkbookState | null {
  const item = workbookMemoryCache.get(id);
  if (!item) return null;
  if (Date.now() - item.cachedAt > 180000) {
    workbookMemoryCache.delete(id);
    return null;
  }
  return item;
}

export function setCachedWorkbook(id: string, state: CachedWorkbookState) {
  if (workbookMemoryCache.size > 50) {
    const oldestKey = workbookMemoryCache.keys().next().value;
    if (oldestKey) workbookMemoryCache.delete(oldestKey);
  }
  workbookMemoryCache.set(id, state);
}

export function invalidateWorkbookCache(id?: string) {
  if (!id) {
    workbookMemoryCache.clear();
    return;
  }
  workbookMemoryCache.delete(id);
}

export { workbookMemoryCache };
