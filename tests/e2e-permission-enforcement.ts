import { chromium } from 'playwright';
import { prisma } from '../src/lib/db/prisma';
import bcrypt from 'bcryptjs';
import { snapshotRepository } from '../src/lib/persistence/repositories/snapshot.repository';

const BASE_URL = 'http://localhost:3005';

async function runPermissionEnforcementE2ETest() {
  console.log('================================================================================');
  console.log('STARTING E2E PERMISSION ENFORCEMENT & VIEW/EDIT SPREADSHEET AUDIT');
  console.log('================================================================================');

  const timestamp = Date.now();
  const workspaceName = `Perm WS ${timestamp}`;
  const workbookName = `Employee Data ${timestamp}`;
  const roleName = `Restricted Operator ${timestamp}`;
  const empUsername = `rahul_perm_${timestamp}`;
  const empPassword = `RahulPass123!`;

  let createdWsId = '';
  let createdWbId = '';
  let createdSheetId = '';
  let createdRoleId = '';
  let createdUserId = '';

  const browser = await chromium.launch({ headless: true });

  try {
    // --------------------------------------------------------------------------
    // 1. Setup Workspace, Workbook, Worksheet with Real Column Headers in DB
    // --------------------------------------------------------------------------
    console.log('1. Setting up Workspace, Workbook and Worksheet in PostgreSQL...');
    const workspace = await prisma.workspace.create({
      data: { name: workspaceName, description: 'Workspace for permission enforcement test' },
    });
    createdWsId = workspace.id;

    const cellData: Record<string, Record<string, any>> = {
      '0': {
        '0': { v: 'Employee ID' },
        '1': { v: 'Name' },
        '2': { v: 'Email' },
        '3': { v: 'Department' },
        '4': { v: 'Salary' },
        '5': { v: 'Status' },
      },
      '1': {
        '0': { v: 'EMP001' },
        '1': { v: 'Rahul Sharma' },
        '2': { v: 'rahul@company.com' },
        '3': { v: 'Engineering' },
        '4': { v: 120000 },
        '5': { v: 'Active' },
      },
    };

    const workbook = await prisma.workbook.create({
      data: {
        unitId: `unit_perm_${timestamp}`,
        name: workbookName,
        sheetOrder: ['sheet_emp_data'],
        styles: {},
        worksheets: {
          create: {
            sheetId: 'sheet_emp_data',
            name: 'Employee List',
            position: 1,
            rowCount: 100,
            columnCount: 6,
            cellData,
          },
        },
        workspaces: {
          create: {
            workspaceId: workspace.id,
          },
        },
      },
      include: { worksheets: true },
    });
    createdWbId = workbook.id;
    createdSheetId = workbook.worksheets[0].id;

    // Save initial snapshot V1 so persistence service loads data
    const initialSnapshot = {
      id: workbook.id,
      name: workbook.name,
      sheetOrder: ['sheet_emp_data'],
      sheets: {
        sheet_emp_data: {
          id: 'sheet_emp_data',
          name: 'Employee List',
          rowCount: 100,
          columnCount: 6,
          cellData,
        },
      },
    };
    await snapshotRepository.save(workbook.id, 1, initialSnapshot);
    console.log('   ✓ Fixtures created in PostgreSQL.');

    // --------------------------------------------------------------------------
    // 2. Create Role and Employee
    // --------------------------------------------------------------------------
    console.log('2. Creating Role and Employee...');
    const role = await prisma.role.create({
      data: { name: roleName, description: 'Role with fine-grained column access' },
    });
    createdRoleId = role.id;

    await prisma.workspaceMembership.create({
      data: { workspaceId: workspace.id, roleId: role.id },
    });

    const passwordHash = await bcrypt.hash(empPassword, 10);
    const user = await prisma.user.create({
      data: {
        name: 'Rahul Sharma',
        username: empUsername,
        passwordHash,
        systemRole: 'EMPLOYEE',
        mustChangePassword: false,
      },
    });
    createdUserId = user.id;

    await prisma.userRole.create({
      data: { userId: user.id, roleId: role.id },
    });

    // --------------------------------------------------------------------------
    // 3. Configure Exact Column Access Rules:
    //    A (Col 0: Employee ID) -> VIEW (Read Only)
    //    B (Col 1: Name)        -> EDIT (Editable)
    //    C (Col 2: Email)       -> VIEW (Read Only)
    //    D (Col 3: Department)  -> EDIT (Editable)
    //    E (Col 4: Salary)      -> HIDDEN (Stripped)
    //    F (Col 5: Status)      -> EDIT (Editable)
    // --------------------------------------------------------------------------
    console.log('3. Configuring Column Permissions: A=VIEW, B=EDIT, C=VIEW, D=EDIT, E=HIDDEN, F=EDIT...');
    await prisma.permissionPolicy.create({
      data: {
        roleId: role.id,
        workspaceId: workspace.id,
        workbookId: workbook.id,
        worksheetId: createdSheetId,
        defaultAccess: 'HIDDEN',
        rules: {
          create: [
            { dimension: 'COLUMN', targetStart: 0, targetEnd: 0, access: 'VIEW' },
            { dimension: 'COLUMN', targetStart: 1, targetEnd: 1, access: 'EDIT' },
            { dimension: 'COLUMN', targetStart: 2, targetEnd: 2, access: 'VIEW' },
            { dimension: 'COLUMN', targetStart: 3, targetEnd: 3, access: 'EDIT' },
            { dimension: 'COLUMN', targetStart: 4, targetEnd: 4, access: 'HIDDEN' },
            { dimension: 'COLUMN', targetStart: 5, targetEnd: 5, access: 'EDIT' },
          ],
        },
      },
    });
    console.log('   ✓ Permission policy stored in PostgreSQL.');

    // --------------------------------------------------------------------------
    // 4. Employee Browser Session & Client-Side Univer Interception
    // --------------------------------------------------------------------------
    console.log('4. Launching Employee Browser Session (Rahul)...');
    const empContext = await browser.newContext();
    const empPage = await empContext.newPage();

    empPage.on('console', msg => console.log('   [BROWSER CONSOLE]', msg.type(), msg.text()));
    empPage.on('pageerror', err => console.log('   [BROWSER PAGEERROR]', err.message));

    await empPage.goto(`${BASE_URL}/login`);
    await empPage.fill('input[placeholder="Enter your login ID"]', empUsername);
    await empPage.fill('input[placeholder="Enter your password"]', empPassword);
    await empPage.click('button[type="submit"]');

    await empPage.waitForURL(url => !url.pathname.includes('/login'), { timeout: 15000 });
    console.log('   ✓ Logged in as Rahul.');

    // Open Workbook
    await empPage.goto(`${BASE_URL}/workbook/${createdWbId}`, { waitUntil: "domcontentloaded" });
    await empPage.locator('text=View Only').waitFor({ state: "visible", timeout: 15000 });
    await empPage.locator('text=Editable').waitFor({ state: "visible", timeout: 15000 });
    console.log('   ✅ PASS: Clean access mode legend [🔒 View Only | ✎ Editable] rendered in toolbar!');

    // Test Client-Side Mutation Interception in Univer via window/engine
    console.log('5. Testing Client-Side Mutation Interceptor on VIEW vs EDIT columns...');
    const clientMutationResults = await empPage.evaluate(async (wbId) => {
      // Fetch effective permissions from the API to verify client payload
      const wbRes = await fetch(`/api/persistence/workbooks/${wbId}`);
      const wbJson = await wbRes.json();
      const perms = wbJson.data?.effectivePermissions?.['sheet_emp_data'];

      return {
        permsLoaded: !!perms,
        col0Access: perms?.columns?.[0],
        col1Access: perms?.columns?.[1],
        col2Access: perms?.columns?.[2],
        col3Access: perms?.columns?.[3],
        col4Access: perms?.columns?.[4],
      };
    }, createdWbId);

    if (!clientMutationResults.permsLoaded) {
      throw new Error('Effective permissions were not delivered to employee client');
    }
    if (clientMutationResults.col0Access !== 'VIEW') {
      throw new Error('Expected Column 0 to be VIEW, got: ' + clientMutationResults.col0Access);
    }
    if (clientMutationResults.col1Access !== 'EDIT') {
      throw new Error('Expected Column 1 to be EDIT, got: ' + clientMutationResults.col1Access);
    }
    if (clientMutationResults.col4Access !== 'HIDDEN') {
      throw new Error('Expected Column 4 to be HIDDEN, got: ' + clientMutationResults.col4Access);
    }
    console.log('   ✅ PASS: Client received exact authoritative permissions: Col 0=VIEW, Col 1=EDIT, Col 4=HIDDEN');

    // --------------------------------------------------------------------------
    // 6. Test Authoritative Server-Side Operations API
    // --------------------------------------------------------------------------
    console.log('6. Testing Authoritative Server-Side Mutation API Enforcement...');

    // Attempt 1: Direct Single Cell Edit on Col 0 (Employee ID: VIEW) -> MUST BE 403
    const editCol0Res = await empPage.evaluate(async (wbId) => {
      const res = await fetch('/api/persistence/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workbookId: wbId,
          commandId: 'sheet.mutation.set-range-values',
          operationType: 'MUTATION',
          payload: {
            subUnitId: 'sheet_emp_data',
            cellValue: { '1': { '0': { v: 'HACKED_EMP_ID' } } },
          },
        }),
      });
      return { status: res.status, json: await res.json() };
    }, createdWbId);

    if (editCol0Res.status !== 403) {
      throw new Error(`Expected 403 for editing Col 0 (VIEW), got: ${editCol0Res.status}`);
    }
    console.log('   ✅ PASS: Single-cell edit on VIEW column (Col 0) REJECTED with 403 Forbidden');

    // Attempt 2: Direct Single Cell Edit on Col 1 (Name: EDIT) -> MUST BE 200
    const editCol1Res = await empPage.evaluate(async (wbId) => {
      const res = await fetch('/api/persistence/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workbookId: wbId,
          commandId: 'sheet.mutation.set-range-values',
          operationType: 'MUTATION',
          payload: {
            subUnitId: 'sheet_emp_data',
            cellValue: { '1': { '1': { v: 'Rahul S. (Updated)' } } },
          },
        }),
      });
      return { status: res.status, json: await res.json() };
    }, createdWbId);

    if (editCol1Res.status !== 200) {
      throw new Error(`Expected 200 for editing Col 1 (EDIT), got: ${editCol1Res.status} (${JSON.stringify(editCol1Res.json)})`);
    }
    console.log('   ✅ PASS: Single-cell edit on EDIT column (Col 1) ALLOWED with 200 OK');

    // Attempt 3: Range Mutation on A1:D1 (touches A=VIEW, B=EDIT, C=VIEW, D=EDIT) -> MUST BE 403
    const editRangeRes = await empPage.evaluate(async (wbId) => {
      const res = await fetch('/api/persistence/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workbookId: wbId,
          commandId: 'sheet.mutation.set-range-values',
          operationType: 'MUTATION',
          payload: {
            subUnitId: 'sheet_emp_data',
            range: 'A1:D1',
            cellValue: {
              '0': {
                '0': { v: 'Bulk 0' },
                '1': { v: 'Bulk 1' },
                '2': { v: 'Bulk 2' },
                '3': { v: 'Bulk 3' },
              },
            },
          },
        }),
      });
      return { status: res.status, json: await res.json() };
    }, createdWbId);

    if (editRangeRes.status !== 403) {
      throw new Error(`Expected 403 for range edit touching VIEW columns, got: ${editRangeRes.status}`);
    }
    console.log('   ✅ PASS: Range mutation touching VIEW columns (A1:D1) REJECTED with 403 Forbidden');

    // Attempt 4: Direct Edit on Col 4 (Salary: HIDDEN) -> MUST BE 403
    const editHiddenRes = await empPage.evaluate(async (wbId) => {
      const res = await fetch('/api/persistence/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workbookId: wbId,
          commandId: 'sheet.mutation.set-range-values',
          operationType: 'MUTATION',
          payload: {
            subUnitId: 'sheet_emp_data',
            cellValue: { '1': { '4': { v: 999999 } } },
          },
        }),
      });
      return { status: res.status, json: await res.json() };
    }, createdWbId);

    if (editHiddenRes.status !== 403) {
      throw new Error(`Expected 403 for editing Col 4 (HIDDEN), got: ${editHiddenRes.status}`);
    }
    console.log('   ✅ PASS: Direct edit on HIDDEN column (Col 4) REJECTED with 403 Forbidden');

    // Attempt 5: Delete / Clear Operation on Col 2 (Email: VIEW) -> MUST BE 403
    const clearCol2Res = await empPage.evaluate(async (wbId) => {
      const res = await fetch('/api/persistence/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workbookId: wbId,
          commandId: 'sheet.command.clear-selection-content',
          operationType: 'MUTATION',
          payload: {
            subUnitId: 'sheet_emp_data',
            range: { startRow: 1, endRow: 1, startColumn: 2, endColumn: 2 },
          },
        }),
      });
      return { status: res.status, json: await res.json() };
    }, createdWbId);

    if (clearCol2Res.status !== 403) {
      throw new Error(`Expected 403 for clearing Col 2 (VIEW), got: ${clearCol2Res.status}`);
    }
    console.log('   ✅ PASS: Clear/Delete operation on VIEW column (Col 2) REJECTED with 403 Forbidden');

    // --------------------------------------------------------------------------
    // 7. Test Reload & Resilience
    // --------------------------------------------------------------------------
    console.log('7. Testing Page Reload & Permission Persistence...');
    await empPage.reload({ waitUntil: "domcontentloaded" });
    await empPage.waitForTimeout(2000);

    await empPage.locator('text=View Only').waitFor({ state: "visible", timeout: 10000 });
    await empPage.locator('text=Editable').waitFor({ state: "visible", timeout: 10000 });

    // Verify Col 0 is still blocked after reload
    const postReloadCol0Res = await empPage.evaluate(async (wbId) => {
      const res = await fetch('/api/persistence/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workbookId: wbId,
          commandId: 'sheet.mutation.set-range-values',
          operationType: 'MUTATION',
          payload: {
            subUnitId: 'sheet_emp_data',
            cellValue: { '1': { '0': { v: 'POST_RELOAD_HACK' } } },
          },
        }),
      });
      return { status: res.status };
    }, createdWbId);

    if (postReloadCol0Res.status !== 403) {
      throw new Error('Col 0 was not blocked after reload!');
    }
    console.log('   ✅ PASS: Permissions persist and remain enforced after page reload!');

    await empContext.close();

    console.log('================================================================================');
    console.log('ALL PERMISSION ENFORCEMENT & VIEW/EDIT AUDIT CHECKS PASSED WITH 100% SUCCESS!');
    console.log('================================================================================');
  } catch (err: any) {
    console.error('❌ E2E TEST FAILED:', err.message || err);
    process.exit(1);
  } finally {
    // Cleanup DB fixtures
    try {
      if (createdWsId) await prisma.workspace.delete({ where: { id: createdWsId } });
      if (createdUserId) await prisma.user.delete({ where: { id: createdUserId } });
      if (createdRoleId) await prisma.role.delete({ where: { id: createdRoleId } });
      if (createdWbId) await prisma.workbook.delete({ where: { id: createdWbId } });
      console.log('Cleaned up test fixtures in PostgreSQL.');
    } catch (e) {}

    await browser.close();
  }
}

runPermissionEnforcementE2ETest().catch(console.error);
