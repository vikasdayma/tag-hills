import { NextRequest, NextResponse } from "next/server";
import { workbookPersistenceService } from "@/lib/persistence/services/workbook-persistence.service";
import { automationsStorageService } from "@/lib/persistence/automations/automations-storage.service";
import {
  searchNotesInWorkbook,
  checkPackingListReminders,
  executeDuplicateModelCheck,
  runAllAutomationsOnWorkbook,
} from "@/lib/persistence/automations/workbook-automations";
import { getSessionFromRequest } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { canAccessWorkbook } from "@/lib/permissions/engine";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
  }

  const workbookId = params.id;
  if (session.systemRole !== "ADMIN") {
    const hasAccess = await canAccessWorkbook(session.sub, workbookId);
    if (!hasAccess) {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }
  }

  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get("action");

  try {
    // 1. Search in Notes across all sheets
    if (action === "search-notes") {
      const query = searchParams.get("query") || "(by auto script)";
      const loadResult = await workbookPersistenceService.loadWorkbook(workbookId);
      if (!loadResult?.reconstructedData) {
        return NextResponse.json({ success: false, error: "Workbook data not found" }, { status: 404 });
      }

      const results = searchNotesInWorkbook(loadResult.reconstructedData, query);
      return NextResponse.json({
        success: true,
        data: {
          query,
          count: results.length,
          results,
        },
      });
    }

    // 2. Packing List Reminder Report
    if (action === "packing-list") {
      const loadResult = await workbookPersistenceService.loadWorkbook(workbookId);
      if (!loadResult?.reconstructedData) {
        return NextResponse.json({ success: false, error: "Workbook data not found" }, { status: 404 });
      }

      const sheets = loadResult.reconstructedData.sheets || {};
      let poSheet = null;
      for (const [k, s] of Object.entries<any>(sheets)) {
        const name = (s.name || "").toLowerCase();
        if (name === "purchase orders" || k === "sheet-1") {
          poSheet = s;
          break;
        }
      }

      const report = checkPackingListReminders(loadResult.workbook?.name || "Purchase Orders", poSheet);
      return NextResponse.json({
        success: true,
        data: report,
      });
    }

    // 3. Duplicate Models Audit
    if (action === "audit-duplicates") {
      const loadResult = await workbookPersistenceService.loadWorkbook(workbookId);
      if (!loadResult?.reconstructedData) {
        return NextResponse.json({ success: false, error: "Workbook data not found" }, { status: 404 });
      }

      const sheets = loadResult.reconstructedData.sheets || {};
      let poSheet = null;
      for (const [k, s] of Object.entries<any>(sheets)) {
        const name = (s.name || "").toLowerCase();
        if (name === "purchase orders" || k === "sheet-1") {
          poSheet = s;
          break;
        }
      }

      const dupReport = executeDuplicateModelCheck(poSheet);
      return NextResponse.json({
        success: true,
        data: dupReport,
      });
    }

    // Default: Get configured automations list
    const automations = await automationsStorageService.getAutomations(workbookId);
    return NextResponse.json({
      success: true,
      data: { automations },
    });
  } catch (err: any) {
    console.error("[Automations API GET Error]:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
  }

  const workbookId = params.id;
  if (session.systemRole !== "ADMIN") {
    const hasAccess = await canAccessWorkbook(session.sub, workbookId);
    if (!hasAccess) {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }
  }

  try {
    const body = await request.json();
    const action = body.action || "run-all";

    // 0. Formula Health & Auto-Repair for #REF! and #NAME? errors
    if (action === "repair-formulas") {
      const loadResult = await workbookPersistenceService.loadWorkbook(workbookId);
      if (!loadResult?.reconstructedData) {
        return NextResponse.json({ success: false, error: "Workbook not found" }, { status: 404 });
      }

      const sheets = loadResult.reconstructedData.sheets || {};
      let repairedCount = 0;
      const ops: Array<{ commandId: string; payload: any }> = [];

      for (const [sheetId, sheet] of Object.entries<any>(sheets)) {
        const cellData = sheet.cellData || {};
        const matrix: Record<string, Record<string, any>> = {};

        for (const [rStr, row] of Object.entries<any>(cellData)) {
          const r = parseInt(rStr, 10);
          for (const [cStr, cell] of Object.entries<any>(row)) {
            const c = parseInt(cStr, 10);
            if (!cell) continue;

            const hasRefError = cell.v === "#REF!" || (typeof cell.f === "string" && cell.f.includes("#REF!"));
            const hasNameError = cell.v === "#NAME?" || (typeof cell.f === "string" && cell.f.includes("#NAME?"));
            const hasMalformed = typeof cell.f === "string" && (cell.f.includes("=SUM(:)") || cell.f === "=");

            if (hasRefError || hasNameError || hasMalformed) {
              if (!matrix[r]) matrix[r] = {};
              if (c === 12 && (sheet.name === "Purchase Orders" || sheetId === "sheet-1")) {
                const kVal = Number(row[10]?.v) || 0;
                const lVal = Number(row[11]?.v) || 0;
                matrix[r][c] = { v: kVal + lVal, f: `=K${r + 1}+L${r + 1}` };
              } else {
                matrix[r][c] = { v: "", f: null };
              }
              repairedCount++;
            }
          }
        }

        if (Object.keys(matrix).length > 0) {
          ops.push({
            commandId: "sheet.command.set-range-values",
            payload: {
              subUnitId: sheetId,
              cellValue: matrix,
            },
          });
        }
      }

      if (ops.length > 0) {
        await workbookPersistenceService.appendOperationsBatch({
          workbookId,
          operations: ops,
          baseVersion: loadResult.effectiveVersion || loadResult.workbook?.currentVersion || 1,
          actor: session.username || session.sub,
        });
      }

      return NextResponse.json({
        success: true,
        repairedCount,
        message: repairedCount > 0
          ? `Successfully scanned and repaired ${repairedCount} broken cell error(s)!`
          : "Health check passed: No broken #REF! or #NAME? errors detected in workbook.",
      });
    }

    // 1. Run all automations on workbook and persist changes
    if (action === "run-all") {
      const loadResult = await workbookPersistenceService.loadWorkbook(workbookId);
      if (!loadResult?.reconstructedData) {
        return NextResponse.json({ success: false, error: "Workbook not found" }, { status: 404 });
      }

      const result = runAllAutomationsOnWorkbook(loadResult.reconstructedData);

      if (result.modified && result.changes.length > 0) {
        // Group changes by sheetId and command type into Univer operations
        const ops: Array<{ commandId: string; payload: any }> = [];

        for (const change of result.changes) {
          if (change.type === "value") {
            ops.push({
              commandId: "sheet.command.set-range-values",
              payload: {
                subUnitId: change.sheetId,
                cellValue: {
                  [String(change.row)]: {
                    [String(change.col)]: { v: change.value },
                  },
                },
              },
            });
          } else if (change.type === "style" && change.style) {
            ops.push({
              commandId: "sheet.command.set-range-values",
              payload: {
                subUnitId: change.sheetId,
                cellValue: {
                  [String(change.row)]: {
                    [String(change.col)]: {
                      s: change.style,
                    },
                  },
                },
              },
            });
          }
        }

        if (ops.length > 0) {
          await workbookPersistenceService.appendOperationsBatch({
            workbookId,
            operations: ops,
            baseVersion: loadResult.effectiveVersion || loadResult.workbook?.currentVersion || 1,
            actor: session.username || session.sub,
          });
        }
      }

      return NextResponse.json({
        success: true,
        data: {
          modified: result.modified,
          changesCount: result.changes.length,
          summary: result.summary,
        },
      });
    }

    // 2. Save / Update custom automation rule
    if (action === "save") {
      if (session.systemRole !== "ADMIN") {
        return NextResponse.json({ success: false, error: "Only admins can configure custom automations" }, { status: 403 });
      }

      const rule = await automationsStorageService.saveAutomation({
        id: body.id,
        workbookId,
        name: body.name || "Custom Automation",
        description: body.description || "",
        triggerType: body.triggerType || "ON_EDIT",
        targetSheet: body.targetSheet || "*",
        config: body.config || {},
        scriptCode: body.scriptCode || "",
        enabled: body.enabled !== undefined ? body.enabled : true,
      });

      return NextResponse.json({ success: true, data: { rule } });
    }

    // 3. Toggle automation
    if (action === "toggle") {
      if (session.systemRole !== "ADMIN") {
        return NextResponse.json({ success: false, error: "Only admins can toggle automations" }, { status: 403 });
      }

      const { ruleId, enabled } = body;
      if (!ruleId) {
        return NextResponse.json({ success: false, error: "Missing ruleId" }, { status: 400 });
      }

      const ok = await automationsStorageService.toggleAutomation(workbookId, ruleId, Boolean(enabled));
      return NextResponse.json({ success: ok });
    }

    // 4. Send / Dispatch Packing List Reminder
    if (action === "send-pl-reminder") {
      const loadResult = await workbookPersistenceService.loadWorkbook(workbookId);
      const sheets = loadResult?.reconstructedData?.sheets || {};
      let poSheet = null;
      for (const [k, s] of Object.entries<any>(sheets)) {
        const name = (s.name || "").toLowerCase();
        if (name === "purchase orders" || k === "sheet-1") {
          poSheet = s;
          break;
        }
      }

      const report = checkPackingListReminders(loadResult?.workbook?.name || "Purchase Orders", poSheet);

      // Log notification in Audit Log
      try {
        await prisma.auditLog.create({
          data: {
            actorId: session.sub,
            actorName: session.name || session.username || "Admin",
            action: "PACKING_LIST_REMINDER_SENT",
            targetType: "WORKBOOK",
            targetId: workbookId,
            targetDescription: `Sent packing list reminder for ${report.totalPending} pending order(s)`,
            metadata: {
              subject: report.subject,
              totalPending: report.totalPending,
              sentTo: session.username,
              timestamp: new Date().toISOString(),
            },
          },
        });
      } catch (auditErr) {
        console.warn("Audit log notice:", auditErr);
      }

      return NextResponse.json({
        success: true,
        message: `Packing List Reminder generated for ${report.totalPending} pending order(s).`,
        data: report,
      });
    }

    return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    console.error("[Automations API POST Error]:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSessionFromRequest(request);
  if (!session || session.systemRole !== "ADMIN") {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 403 });
  }

  const workbookId = params.id;
  const automationId = request.nextUrl.searchParams.get("automationId");

  if (!automationId) {
    return NextResponse.json({ success: false, error: "Missing automationId" }, { status: 400 });
  }

  const ok = await automationsStorageService.deleteAutomation(workbookId, automationId);
  return NextResponse.json({ success: ok });
}
