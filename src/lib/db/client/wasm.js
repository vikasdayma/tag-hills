
Object.defineProperty(exports, "__esModule", { value: true });

const {
  Decimal,
  objectEnumValues,
  makeStrictEnum,
  Public,
  getRuntime,
  skip
} = require('./runtime/index-browser.js')


const Prisma = {}

exports.Prisma = Prisma
exports.$Enums = {}

/**
 * Prisma Client JS version: 5.22.0
 * Query Engine version: 605197351a3c8bdd595af2d2a9bc3025bca48ea2
 */
Prisma.prismaVersion = {
  client: "5.22.0",
  engine: "605197351a3c8bdd595af2d2a9bc3025bca48ea2"
}

Prisma.PrismaClientKnownRequestError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientKnownRequestError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)};
Prisma.PrismaClientUnknownRequestError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientUnknownRequestError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientRustPanicError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientRustPanicError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientInitializationError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientInitializationError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientValidationError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientValidationError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.NotFoundError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`NotFoundError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.Decimal = Decimal

/**
 * Re-export of sql-template-tag
 */
Prisma.sql = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`sqltag is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.empty = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`empty is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.join = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`join is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.raw = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`raw is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.validator = Public.validator

/**
* Extensions
*/
Prisma.getExtensionContext = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`Extensions.getExtensionContext is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.defineExtension = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`Extensions.defineExtension is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}

/**
 * Shorthand utilities for JSON filtering
 */
Prisma.DbNull = objectEnumValues.instances.DbNull
Prisma.JsonNull = objectEnumValues.instances.JsonNull
Prisma.AnyNull = objectEnumValues.instances.AnyNull

Prisma.NullTypes = {
  DbNull: objectEnumValues.classes.DbNull,
  JsonNull: objectEnumValues.classes.JsonNull,
  AnyNull: objectEnumValues.classes.AnyNull
}



/**
 * Enums
 */

exports.Prisma.TransactionIsolationLevel = makeStrictEnum({
  ReadUncommitted: 'ReadUncommitted',
  ReadCommitted: 'ReadCommitted',
  RepeatableRead: 'RepeatableRead',
  Serializable: 'Serializable'
});

exports.Prisma.WorkbookScalarFieldEnum = {
  id: 'id',
  unitId: 'unitId',
  name: 'name',
  description: 'description',
  sheetOrder: 'sheetOrder',
  styles: 'styles',
  appVersion: 'appVersion',
  locale: 'locale',
  currentVersion: 'currentVersion',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.WorksheetScalarFieldEnum = {
  id: 'id',
  workbookId: 'workbookId',
  sheetId: 'sheetId',
  name: 'name',
  position: 'position',
  rowCount: 'rowCount',
  columnCount: 'columnCount',
  hidden: 'hidden',
  tabColor: 'tabColor',
  freeze: 'freeze',
  rowData: 'rowData',
  columnData: 'columnData',
  mergeData: 'mergeData',
  cellData: 'cellData',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.WorkbookSnapshotScalarFieldEnum = {
  id: 'id',
  workbookId: 'workbookId',
  versionNumber: 'versionNumber',
  snapshotData: 'snapshotData',
  sizeBytes: 'sizeBytes',
  checksum: 'checksum',
  description: 'description',
  createdAt: 'createdAt'
};

exports.Prisma.WorkbookOperationScalarFieldEnum = {
  id: 'id',
  workbookId: 'workbookId',
  sequenceNumber: 'sequenceNumber',
  commandId: 'commandId',
  operationType: 'operationType',
  payload: 'payload',
  baseVersion: 'baseVersion',
  resultingVersion: 'resultingVersion',
  actor: 'actor',
  createdAt: 'createdAt'
};

exports.Prisma.WorkbookVersionScalarFieldEnum = {
  id: 'id',
  workbookId: 'workbookId',
  versionNumber: 'versionNumber',
  snapshotId: 'snapshotId',
  baseOperationSeq: 'baseOperationSeq',
  endOperationSeq: 'endOperationSeq',
  changeSummary: 'changeSummary',
  createdAt: 'createdAt'
};

exports.Prisma.WorkbookCellCommentScalarFieldEnum = {
  id: 'id',
  workbookId: 'workbookId',
  sheetId: 'sheetId',
  row: 'row',
  column: 'column',
  cellRef: 'cellRef',
  content: 'content',
  authorId: 'authorId',
  authorName: 'authorName',
  authorRole: 'authorRole',
  resolved: 'resolved',
  resolvedAt: 'resolvedAt',
  resolvedBy: 'resolvedBy',
  parentId: 'parentId',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.CellNoteScalarFieldEnum = {
  id: 'id',
  workbookId: 'workbookId',
  sheetId: 'sheetId',
  row: 'row',
  col: 'col',
  cellRef: 'cellRef',
  content: 'content',
  createdBy: 'createdBy',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.UserScalarFieldEnum = {
  id: 'id',
  employeeId: 'employeeId',
  name: 'name',
  username: 'username',
  passwordHash: 'passwordHash',
  systemRole: 'systemRole',
  status: 'status',
  mustChangePassword: 'mustChangePassword',
  tokenVersion: 'tokenVersion',
  lastLoginAt: 'lastLoginAt',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.WorkspaceScalarFieldEnum = {
  id: 'id',
  name: 'name',
  description: 'description',
  status: 'status',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.UserWorkbookAssignmentScalarFieldEnum = {
  id: 'id',
  userId: 'userId',
  workspaceId: 'workspaceId',
  workbookId: 'workbookId',
  allowedWorksheetIds: 'allowedWorksheetIds',
  assignedAt: 'assignedAt',
  assignedBy: 'assignedBy'
};

exports.Prisma.WorkspaceWorkbookScalarFieldEnum = {
  id: 'id',
  workspaceId: 'workspaceId',
  workbookId: 'workbookId',
  displayName: 'displayName',
  position: 'position',
  createdAt: 'createdAt'
};

exports.Prisma.RoleScalarFieldEnum = {
  id: 'id',
  name: 'name',
  description: 'description',
  status: 'status',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.UserRoleScalarFieldEnum = {
  id: 'id',
  userId: 'userId',
  roleId: 'roleId',
  assignedAt: 'assignedAt',
  assignedBy: 'assignedBy'
};

exports.Prisma.WorkspaceMembershipScalarFieldEnum = {
  id: 'id',
  roleId: 'roleId',
  workspaceId: 'workspaceId',
  grantedAt: 'grantedAt'
};

exports.Prisma.PermissionPolicyScalarFieldEnum = {
  id: 'id',
  roleId: 'roleId',
  workspaceId: 'workspaceId',
  workbookId: 'workbookId',
  worksheetId: 'worksheetId',
  defaultAccess: 'defaultAccess',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.PermissionRuleScalarFieldEnum = {
  id: 'id',
  policyId: 'policyId',
  dimension: 'dimension',
  targetStart: 'targetStart',
  targetEnd: 'targetEnd',
  targetColumn: 'targetColumn',
  access: 'access',
  notes: 'notes',
  createdAt: 'createdAt'
};

exports.Prisma.AuditLogScalarFieldEnum = {
  id: 'id',
  actorId: 'actorId',
  actorName: 'actorName',
  action: 'action',
  targetType: 'targetType',
  targetId: 'targetId',
  targetDescription: 'targetDescription',
  metadata: 'metadata',
  createdAt: 'createdAt'
};

exports.Prisma.SpreadsheetConnectionScalarFieldEnum = {
  id: 'id',
  name: 'name',
  description: 'description',
  connectionType: 'connectionType',
  status: 'status',
  sourceWorkspaceId: 'sourceWorkspaceId',
  sourceWorkbookId: 'sourceWorkbookId',
  sourceWorksheetId: 'sourceWorksheetId',
  sourceColumnId: 'sourceColumnId',
  sourceColumnName: 'sourceColumnName',
  targetWorkspaceId: 'targetWorkspaceId',
  targetWorkbookId: 'targetWorkbookId',
  targetWorksheetId: 'targetWorksheetId',
  targetColumnId: 'targetColumnId',
  targetColumnName: 'targetColumnName',
  lookupConfig: 'lookupConfig',
  syncDirection: 'syncDirection',
  lastSyncAt: 'lastSyncAt',
  errorMessage: 'errorMessage',
  createdById: 'createdById',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.SortOrder = {
  asc: 'asc',
  desc: 'desc'
};

exports.Prisma.JsonNullValueInput = {
  JsonNull: Prisma.JsonNull
};

exports.Prisma.NullableJsonNullValueInput = {
  DbNull: Prisma.DbNull,
  JsonNull: Prisma.JsonNull
};

exports.Prisma.QueryMode = {
  default: 'default',
  insensitive: 'insensitive'
};

exports.Prisma.JsonNullValueFilter = {
  DbNull: Prisma.DbNull,
  JsonNull: Prisma.JsonNull,
  AnyNull: Prisma.AnyNull
};

exports.Prisma.NullsOrder = {
  first: 'first',
  last: 'last'
};
exports.UserSystemRole = exports.$Enums.UserSystemRole = {
  ADMIN: 'ADMIN',
  EMPLOYEE: 'EMPLOYEE'
};

exports.UserStatus = exports.$Enums.UserStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE'
};

exports.WorkspaceStatus = exports.$Enums.WorkspaceStatus = {
  ACTIVE: 'ACTIVE',
  ARCHIVED: 'ARCHIVED'
};

exports.RoleStatus = exports.$Enums.RoleStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE'
};

exports.AccessLevel = exports.$Enums.AccessLevel = {
  VIEW: 'VIEW',
  EDIT: 'EDIT',
  HIDDEN: 'HIDDEN'
};

exports.PermissionDimension = exports.$Enums.PermissionDimension = {
  COLUMN: 'COLUMN',
  ROW: 'ROW',
  CELL: 'CELL'
};

exports.ConnectionType = exports.$Enums.ConnectionType = {
  REFERENCE: 'REFERENCE',
  LOOKUP: 'LOOKUP',
  ONE_WAY_SYNC: 'ONE_WAY_SYNC',
  TWO_WAY_SYNC: 'TWO_WAY_SYNC'
};

exports.ConnectionStatus = exports.$Enums.ConnectionStatus = {
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
  ERROR: 'ERROR',
  BROKEN: 'BROKEN'
};

exports.Prisma.ModelName = {
  Workbook: 'Workbook',
  Worksheet: 'Worksheet',
  WorkbookSnapshot: 'WorkbookSnapshot',
  WorkbookOperation: 'WorkbookOperation',
  WorkbookVersion: 'WorkbookVersion',
  WorkbookCellComment: 'WorkbookCellComment',
  CellNote: 'CellNote',
  User: 'User',
  Workspace: 'Workspace',
  UserWorkbookAssignment: 'UserWorkbookAssignment',
  WorkspaceWorkbook: 'WorkspaceWorkbook',
  Role: 'Role',
  UserRole: 'UserRole',
  WorkspaceMembership: 'WorkspaceMembership',
  PermissionPolicy: 'PermissionPolicy',
  PermissionRule: 'PermissionRule',
  AuditLog: 'AuditLog',
  SpreadsheetConnection: 'SpreadsheetConnection'
};

/**
 * This is a stub Prisma Client that will error at runtime if called.
 */
class PrismaClient {
  constructor() {
    return new Proxy(this, {
      get(target, prop) {
        let message
        const runtime = getRuntime()
        if (runtime.isEdge) {
          message = `PrismaClient is not configured to run in ${runtime.prettyName}. In order to run Prisma Client on edge runtime, either:
- Use Prisma Accelerate: https://pris.ly/d/accelerate
- Use Driver Adapters: https://pris.ly/d/driver-adapters
`;
        } else {
          message = 'PrismaClient is unable to run in this browser environment, or has been bundled for the browser (running in `' + runtime.prettyName + '`).'
        }
        
        message += `
If this is unexpected, please open an issue: https://pris.ly/prisma-prisma-bug-report`

        throw new Error(message)
      }
    })
  }
}

exports.PrismaClient = PrismaClient

Object.assign(exports, Prisma)
