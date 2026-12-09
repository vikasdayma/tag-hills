export type AccessLevel = 'VIEW' | 'EDIT' | 'HIDDEN';
export type PermissionDimension = 'COLUMN' | 'ROW' | 'CELL';

export interface EffectivePermissions {
  workbookId: string;
  worksheetId: string;
  defaultAccess: AccessLevel;
  columns: Record<number, AccessLevel>;   // col index -> access
  rows: Array<{ start: number; end: number; access: AccessLevel }>;
  cells: Record<string, AccessLevel>;     // row,col -> access
}

export interface WorkspaceAccess {
  workspaceId: string;
  workspaceName: string;
  workbookId: string;
  workbookName: string;
  worksheetAccess: WorksheetAccess[];
}

export interface WorksheetAccess {
  worksheetId: string;   // prisma DB id
  sheetId: string;       // univer sheet id
  name: string;
  hasAccess: boolean;
}
