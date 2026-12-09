export type ConnectionType = "REFERENCE" | "LOOKUP" | "ONE_WAY_SYNC" | "TWO_WAY_SYNC";
export type ConnectionStatus = "ACTIVE" | "DISABLED" | "ERROR" | "BROKEN";

export interface CreateConnectionDto {
  name: string;
  description?: string | null;
  connectionType?: ConnectionType;
  sourceWorkspaceId?: string | null;
  sourceWorkbookId: string;
  sourceWorksheetId: string;
  sourceColumnId: string | number;
  sourceColumnName?: string | null;
  targetWorkspaceId?: string | null;
  targetWorkbookId: string;
  targetWorksheetId: string;
  targetColumnId: string | number;
  targetColumnName?: string | null;
  lookupConfig?: {
    sourceKeyCol?: string | number;
    targetKeyCol?: string | number;
    returnCol?: string | number;
  } | null;
  syncDirection?: string;
}

export interface UpdateConnectionDto {
  name?: string;
  description?: string | null;
  connectionType?: ConnectionType;
  status?: ConnectionStatus;
  lookupConfig?: any;
  syncDirection?: string;
}

export interface ConnectionFilterDto {
  workbookId?: string;
  workspaceId?: string;
  sourceWorkbookId?: string;
  targetWorkbookId?: string;
  status?: ConnectionStatus;
  connectionType?: ConnectionType;
}

export interface ConnectionValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface SpreadsheetConnectionEntity {
  id: string;
  name: string;
  description: string | null;
  connectionType: ConnectionType;
  status: ConnectionStatus;
  sourceWorkspaceId: string | null;
  sourceWorkbookId: string;
  sourceWorksheetId: string;
  sourceColumnId: string;
  sourceColumnName: string | null;
  targetWorkspaceId: string | null;
  targetWorkbookId: string;
  targetWorksheetId: string;
  targetColumnId: string;
  targetColumnName: string | null;
  lookupConfig: any;
  syncDirection: string;
  lastSyncAt: Date | null;
  errorMessage: string | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
  sourceWorkbook?: { id: string; name: string; unitId: string };
  targetWorkbook?: { id: string; name: string; unitId: string };
  createdBy?: { id: string; name: string; username: string } | null;
}
