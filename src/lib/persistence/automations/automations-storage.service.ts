/**
 * Automations Storage & Persistence Service
 * 
 * Manages configuration and execution records for workbook automations
 * in PostgreSQL with transparent, non-destructive table initialization.
 */

import prisma from "@/lib/db/prisma";

export interface WorkbookAutomationRule {
  id: string;
  workbookId: string;
  name: string;
  description: string;
  triggerType: "ON_EDIT" | "MANUAL" | "SCHEDULED";
  targetSheet: string;
  config: {
    triggerColumn?: string;
    targetColumn?: string;
    actionType?: "PRICE_LIST_UPDATE" | "MODEL_COUNT" | "DUPLICATE_CHECK" | "MODEL_CHART_HIGHLIGHT" | "CUSTOM_JS";
    scriptCode?: string;
    [key: string]: any;
  };
  scriptCode?: string;
  enabled: boolean;
  lastRunAt?: string | null;
  lastStatus?: string | null;
  lastError?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

const DEFAULT_BUILTIN_AUTOMATIONS: Array<Omit<WorkbookAutomationRule, "id" | "workbookId">> = [
  {
    name: "Auto Update PriceList",
    description: "Sets 'Update in PriceList' to 'Not Required' for YES, 'Pending' for NO, or blank when 'Only for Store' changes.",
    triggerType: "ON_EDIT",
    targetSheet: "Purchase Orders",
    config: {
      triggerColumn: "Only for Store",
      targetColumn: "Update in PriceList",
      actionType: "PRICE_LIST_UPDATE",
    },
    enabled: true,
  },
  {
    name: "Auto Model Count",
    description: "Calculates number of models from 'Model No.s' range (e.g. THQ17001-THQ17004 -> 4) into 'No. of Models'.",
    triggerType: "ON_EDIT",
    targetSheet: "Purchase Orders",
    config: {
      triggerColumn: "Model No.s",
      targetColumn: "No. of Models",
      actionType: "MODEL_COUNT",
    },
    enabled: true,
  },
  {
    name: "Duplicate Model Range Detection",
    description: "Detects overlapping model ranges based on last 5 digits and highlights overlapping cells in red (#ffcccc).",
    triggerType: "ON_EDIT",
    targetSheet: "Purchase Orders",
    config: {
      triggerColumn: "Model No.s",
      actionType: "DUPLICATE_CHECK",
    },
    enabled: true,
  },
  {
    name: "Model No. Chart Auto-Highlight",
    description: "Cross-sheet sync: Highlights matched models in 'Model No. Chart' with pastel colors and attaches auto-script audit notes.",
    triggerType: "ON_EDIT",
    targetSheet: "Purchase Orders",
    config: {
      triggerColumn: "Model No.s",
      actionType: "MODEL_CHART_HIGHLIGHT",
    },
    enabled: true,
  },
];

class AutomationsStorageService {
  private initialized = false;

  /**
   * Transparently ensure the workbook_automations table exists in PostgreSQL
   */
  async ensureTable(): Promise<void> {
    if (this.initialized) return;

    try {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS workbook_automations (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          workbook_id UUID NOT NULL REFERENCES workbooks(id) ON DELETE CASCADE,
          name VARCHAR(255) NOT NULL,
          description TEXT,
          trigger_type VARCHAR(50) NOT NULL DEFAULT 'ON_EDIT',
          target_sheet VARCHAR(255) DEFAULT '*',
          config JSONB DEFAULT '{}'::jsonb,
          script_code TEXT,
          enabled BOOLEAN DEFAULT true,
          last_run_at TIMESTAMP WITH TIME ZONE,
          last_status VARCHAR(50),
          last_error TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_wb_auto_workbook_id ON workbook_automations(workbook_id);
      `);
      this.initialized = true;
    } catch (err) {
      console.warn("Table initialization note (workbook_automations):", err);
      // Fallback: still consider initialized so queries can attempt
      this.initialized = true;
    }
  }

  /**
   * Get all automations for a given workbook
   */
  async getAutomations(workbookId: string): Promise<WorkbookAutomationRule[]> {
    await this.ensureTable();

    try {
      const rows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM workbook_automations WHERE workbook_id = $1::uuid ORDER BY created_at ASC`,
        workbookId
      );

      if (rows.length === 0) {
        // Seed default built-in automations for this workbook
        await this.seedDefaults(workbookId);
        const seeded = await prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM workbook_automations WHERE workbook_id = $1::uuid ORDER BY created_at ASC`,
          workbookId
        );
        return seeded.map(this.mapRowToRule);
      }

      return rows.map(this.mapRowToRule);
    } catch (err) {
      console.warn("Failed to query workbook_automations:", err);
      // Return static default fallback
      return DEFAULT_BUILTIN_AUTOMATIONS.map((d, i) => ({
        ...d,
        id: `builtin-${i + 1}`,
        workbookId,
      }));
    }
  }

  /**
   * Save or update an automation rule
   */
  async saveAutomation(rule: Partial<WorkbookAutomationRule> & { workbookId: string; name: string }): Promise<WorkbookAutomationRule> {
    await this.ensureTable();

    const configJson = JSON.stringify(rule.config || {});
    const triggerType = rule.triggerType || "ON_EDIT";
    const targetSheet = rule.targetSheet || "*";
    const enabled = rule.enabled !== undefined ? rule.enabled : true;

    if (rule.id && !rule.id.startsWith("builtin-")) {
      const rows = await prisma.$queryRawUnsafe<any[]>(
        `UPDATE workbook_automations 
         SET name = $1, description = $2, trigger_type = $3, target_sheet = $4, config = $5::jsonb, script_code = $6, enabled = $7, updated_at = NOW()
         WHERE id = $8::uuid AND workbook_id = $9::uuid
         RETURNING *`,
        rule.name,
        rule.description || "",
        triggerType,
        targetSheet,
        configJson,
        rule.scriptCode || "",
        enabled,
        rule.id,
        rule.workbookId
      );
      if (rows.length > 0) return this.mapRowToRule(rows[0]);
    }

    const rows = await prisma.$queryRawUnsafe<any[]>(
      `INSERT INTO workbook_automations (workbook_id, name, description, trigger_type, target_sheet, config, script_code, enabled)
       VALUES ($1::uuid, $2, $3, $4, $5, $6::jsonb, $7, $8)
       RETURNING *`,
      rule.workbookId,
      rule.name,
      rule.description || "",
      triggerType,
      targetSheet,
      configJson,
      rule.scriptCode || "",
      enabled
    );

    return this.mapRowToRule(rows[0]);
  }

  /**
   * Toggle automation enabled status
   */
  async toggleAutomation(workbookId: string, ruleId: string, enabled: boolean): Promise<boolean> {
    await this.ensureTable();

    try {
      if (ruleId.startsWith("builtin-")) {
        // If it was a mock ID, query by name from defaults
        const idx = parseInt(ruleId.replace("builtin-", ""), 10) - 1;
        const def = DEFAULT_BUILTIN_AUTOMATIONS[idx];
        if (def) {
          await this.saveAutomation({
            workbookId,
            ...def,
            enabled,
          });
          return true;
        }
      }

      await prisma.$executeRawUnsafe(
        `UPDATE workbook_automations SET enabled = $1, updated_at = NOW() WHERE id = $2::uuid AND workbook_id = $3::uuid`,
        enabled,
        ruleId,
        workbookId
      );
      return true;
    } catch (err) {
      console.warn("Failed to toggle automation:", err);
      return false;
    }
  }

  /**
   * Delete custom automation
   */
  async deleteAutomation(workbookId: string, ruleId: string): Promise<boolean> {
    await this.ensureTable();
    try {
      await prisma.$executeRawUnsafe(
        `DELETE FROM workbook_automations WHERE id = $1::uuid AND workbook_id = $2::uuid`,
        ruleId,
        workbookId
      );
      return true;
    } catch (err) {
      console.warn("Failed to delete automation:", err);
      return false;
    }
  }

  /**
   * Record execution status
   */
  async recordExecution(ruleId: string, status: "SUCCESS" | "ERROR", errorMsg?: string): Promise<void> {
    if (!ruleId || ruleId.startsWith("builtin-")) return;
    try {
      await prisma.$executeRawUnsafe(
        `UPDATE workbook_automations SET last_run_at = NOW(), last_status = $1, last_error = $2 WHERE id = $3::uuid`,
        status,
        errorMsg || null,
        ruleId
      );
    } catch {
      // Non-critical audit write
    }
  }

  private async seedDefaults(workbookId: string): Promise<void> {
    for (const def of DEFAULT_BUILTIN_AUTOMATIONS) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO workbook_automations (workbook_id, name, description, trigger_type, target_sheet, config, script_code, enabled)
         VALUES ($1::uuid, $2, $3, $4, $5, $6::jsonb, $7, $8)
         ON CONFLICT DO NOTHING`,
        workbookId,
        def.name,
        def.description,
        def.triggerType,
        def.targetSheet,
        JSON.stringify(def.config),
        "",
        def.enabled
      );
    }
  }

  private mapRowToRule(row: any): WorkbookAutomationRule {
    return {
      id: String(row.id),
      workbookId: String(row.workbook_id),
      name: row.name,
      description: row.description || "",
      triggerType: row.trigger_type || "ON_EDIT",
      targetSheet: row.target_sheet || "*",
      config: typeof row.config === "string" ? JSON.parse(row.config) : (row.config || {}),
      scriptCode: row.script_code || "",
      enabled: Boolean(row.enabled),
      lastRunAt: row.last_run_at ? new Date(row.last_run_at).toISOString() : null,
      lastStatus: row.last_status || null,
      lastError: row.last_error || null,
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
    };
  }
}

export const automationsStorageService = new AutomationsStorageService();
