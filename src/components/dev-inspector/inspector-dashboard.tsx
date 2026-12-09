"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Layers,
  BookOpen,
  FileSpreadsheet,
  Grid,
  Box,
  Rows,
  Palette,
  Combine,
  FunctionSquare,
  Filter,
  CheckSquare,
  Bookmark,
  BarChart3,
  Image as ImageIcon,
  Terminal,
  Activity,
  Package,
  HardDrive,
  Code2,
  ListOrdered,
  Database,
  ArrowLeft,
  Search,
  ExternalLink,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Copy,
  Download,
  Info,
  RefreshCw,
  Eye,
  Sliders,
  Save,
  Clock,
  History,
  RotateCcw,
  Zap,
  Cpu,
  Check,
} from "lucide-react";

import { SafeJsonTree } from "./safe-json-tree";
import { UniverCanvas, SAMPLE_WORKBOOK_DATA, LiveEventLog } from "./univer-canvas";
import { inspectObject, parseA1Coordinate, parseA1Range, indexToColName } from "@/lib/univer/safe-inspect";
import { API_INVENTORY, ApiInventoryItem } from "@/lib/univer/api-inventory-data";
import { PERSISTENCE_CANDIDATES, PersistenceCandidate } from "@/lib/univer/persistence-candidates-data";
import { univerAdapter } from "@/lib/persistence/adapters/univer-adapter";
import { IWorkbookData } from "@/lib/persistence/types";
import { deepSanitizeJson } from "@/lib/persistence/serialization/mutation-serializer";

export function InspectorDashboard() {
  const [activeTab, setActiveTab] = useState<string>("database");
  const [selectedSheetId, setSelectedSheetId] = useState<string>("sheet-sales");
  const [cellCoordInput, setCellCoordInput] = useState<string>("A1");
  const [rangeInput, setRangeInput] = useState<string>("A1:E6");
  const [selectedStyleId, setSelectedStyleId] = useState<string>("s_header");
  const [selectedRawTarget, setSelectedRawTarget] = useState<string>("workbook");
  const [captureEvents, setCaptureEvents] = useState<boolean>(true);
  const [eventLogs, setEventLogs] = useState<LiveEventLog[]>([]);
  const [inventoryCategory, setInventoryCategory] = useState<string>("ALL");
  const [inventorySearch, setInventorySearch] = useState<string>("");
  const [persistenceFilter, setPersistenceFilter] = useState<string>("ALL");
  const [liveInstances, setLiveInstances] = useState<any>(null);
  const [showLiveSheet, setShowLiveSheet] = useState<boolean>(true);

  // Persistence & Database State
  const [dbStats, setDbStats] = useState<any>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [dbWorkbooks, setDbWorkbooks] = useState<any[]>([]);
  const [selectedDbWbId, setSelectedDbWbId] = useState<string>("");
  const [liveWorkbookData, setLiveWorkbookData] = useState<IWorkbookData | null>(null);
  const [isLoadingWorkbook, setIsLoadingWorkbook] = useState<boolean>(true);
  const [workbookLoadError, setWorkbookLoadError] = useState<string | null>(null);

  const [dbSnapshots, setDbSnapshots] = useState<any[]>([]);
  const [dbOperations, setDbOperations] = useState<any[]>([]);
  const [dbVersions, setDbVersions] = useState<any[]>([]);
  const [selectedSnapshotData, setSelectedSnapshotData] = useState<any>(null);
  const [autosaveEnabled, setAutosaveEnabled] = useState<boolean>(true);
  const [autosaveStatus, setAutosaveStatus] = useState<string>("idle");
  const [customSummaryInput, setCustomSummaryInput] = useState<string>("");
  const [isSavingSnapshot, setIsSavingSnapshot] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [restoredMsg, setRestoredMsg] = useState<string | null>(null);

  // Benchmark State
  const [benchmarkSize, setBenchmarkSize] = useState<"small" | "medium" | "large">("medium");
  const [isRunningBenchmark, setIsRunningBenchmark] = useState<boolean>(false);
  const [benchmarkResult, setBenchmarkResult] = useState<any>(null);

  console.log(`[UNIVER DEBUG] Dashboard render | activeTab: ${activeTab} | selectedDbWbId: ${selectedDbWbId || "none"} | isLoadingWb: ${isLoadingWorkbook}`);

  // Unified single-step initial loader: Prevents multiple loading waterfall cycles
  const loadInitialData = useCallback(async () => {
    setIsLoadingStats(true);
    setIsLoadingWorkbook(true);
    setWorkbookLoadError(null);
    console.log("[UNIVER DEBUG] Dashboard initial load START");

    try {
      const [statsRes, wbRes] = await Promise.all([
        fetch("/api/persistence/stats"),
        fetch("/api/persistence/workbooks"),
      ]);
      const [statsJson, wbJson] = await Promise.all([statsRes.json(), wbRes.json()]);

      if (statsJson.success) setDbStats(statsJson.data);

      if (wbJson.success && wbJson.data.length > 0) {
        setDbWorkbooks(wbJson.data);
        const targetWbId = wbJson.data[0].id;
        console.log(`[UNIVER DEBUG] Selected workbook ID: ${targetWbId}`);
        setSelectedDbWbId(targetWbId);

        console.log(`[UNIVER DEBUG] Workbook fetch START: ${targetWbId}`);
        const [targetWbRes, snapRes, opRes, verRes] = await Promise.all([
          fetch(`/api/persistence/workbooks/${targetWbId}`),
          fetch(`/api/persistence/snapshots?workbookId=${targetWbId}`),
          fetch(`/api/persistence/operations?workbookId=${targetWbId}&startSeq=1`),
          fetch(`/api/persistence/versions?workbookId=${targetWbId}`),
        ]);
        const [targetWbJson, snapJson, opJson, verJson] = await Promise.all([
          targetWbRes.json(),
          snapRes.json(),
          opRes.json(),
          verRes.json(),
        ]);

        if (targetWbJson.success && targetWbJson.data.reconstructedData) {
          console.log(`[UNIVER DEBUG] Workbook fetch SUCCESS: ${targetWbId}`);
          setLiveWorkbookData(targetWbJson.data.reconstructedData);
          if (targetWbJson.data.reconstructedData.sheetOrder?.length > 0) {
            setSelectedSheetId(targetWbJson.data.reconstructedData.sheetOrder[0]);
          }
        } else {
          console.log(`[UNIVER DEBUG] Workbook fetch ERROR: ${targetWbJson.error}`);
          setWorkbookLoadError(targetWbJson.error || "Failed to load workbook data");
        }

        if (snapJson.success) {
          setDbSnapshots(snapJson.data);
          if (snapJson.data.length > 0) {
            setSelectedSnapshotData(snapJson.data[0].snapshotData);
          }
        }
        if (opJson.success) setDbOperations(opJson.data);
        if (verJson.success) setDbVersions(verJson.data);
      }
    } catch (err: any) {
      console.error("[UNIVER DEBUG] Dashboard initial load ERROR:", err);
      setWorkbookLoadError(err.message || "Failed to load database state");
    } finally {
      setIsLoadingStats(false);
      setIsLoadingWorkbook(false);
      console.log("[UNIVER DEBUG] Dashboard initial load COMPLETE");
    }
  }, []);

  // Explicit workbook switcher: Only runs when user clicks to switch
  const handleSwitchWorkbook = useCallback(async (newWbId: string) => {
    if (!newWbId || newWbId === selectedDbWbId) return;
    console.log(`[UNIVER DEBUG] Workbook switch START: ${newWbId}`);
    setSelectedDbWbId(newWbId);
    setIsLoadingWorkbook(true);
    setWorkbookLoadError(null);

    try {
      const [wbRes, snapRes, opRes, verRes] = await Promise.all([
        fetch(`/api/persistence/workbooks/${newWbId}`),
        fetch(`/api/persistence/snapshots?workbookId=${newWbId}`),
        fetch(`/api/persistence/operations?workbookId=${newWbId}&startSeq=1`),
        fetch(`/api/persistence/versions?workbookId=${newWbId}`),
      ]);
      const [wbJson, snapJson, opJson, verJson] = await Promise.all([
        wbRes.json(),
        snapRes.json(),
        opRes.json(),
        verRes.json(),
      ]);

      if (wbJson.success && wbJson.data.reconstructedData) {
        console.log(`[UNIVER DEBUG] Workbook switch SUCCESS: ${newWbId}`);
        setLiveWorkbookData(wbJson.data.reconstructedData);
        if (wbJson.data.reconstructedData.sheetOrder?.length > 0) {
          setSelectedSheetId(wbJson.data.reconstructedData.sheetOrder[0]);
        }
      } else {
        console.log(`[UNIVER DEBUG] Workbook switch ERROR: ${wbJson.error}`);
        setWorkbookLoadError(wbJson.error || "Failed to load workbook data");
      }

      if (snapJson.success) {
        setDbSnapshots(snapJson.data);
        if (snapJson.data.length > 0) {
          setSelectedSnapshotData(snapJson.data[0].snapshotData);
        }
      }
      if (opJson.success) setDbOperations(opJson.data);
      if (verJson.success) setDbVersions(verJson.data);
    } catch (err: any) {
      console.error("[UNIVER DEBUG] Workbook switch ERROR:", err);
      setWorkbookLoadError(err.message || "Failed to switch workbook");
    } finally {
      setIsLoadingWorkbook(false);
      console.log(`[UNIVER DEBUG] Workbook switch COMPLETE: ${newWbId}`);
    }
  }, [selectedDbWbId]);

  // Refresh DB Stats & Workbooks list only
  const refreshDbStatsOnly = useCallback(async () => {
    setIsLoadingStats(true);
    try {
      const [statsRes, wbRes] = await Promise.all([
        fetch("/api/persistence/stats"),
        fetch("/api/persistence/workbooks"),
      ]);
      const [statsJson, wbJson] = await Promise.all([statsRes.json(), wbRes.json()]);
      if (statsJson.success) setDbStats(statsJson.data);
      if (wbJson.success) setDbWorkbooks(wbJson.data);
    } catch (e) {
      console.error("Failed to refresh db stats:", e);
    } finally {
      setIsLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleEngineReady = useCallback((instances: any) => {
    setLiveInstances(instances);
  }, []);

  const handleEventLogged = useCallback(async (log: LiveEventLog) => {
    setEventLogs((prev) => [log, ...prev.slice(0, 99)]);

    // Check if persistent command
    if (
      autosaveEnabled &&
      selectedDbWbId &&
      log.type === "COMMAND_EXECUTED" &&
      log.commandId &&
      univerAdapter.isPersistentCommand({ id: log.commandId })
    ) {
      try {
        setAutosaveStatus("saving");
        const res = await fetch("/api/persistence/operations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workbookId: selectedDbWbId,
            commandId: log.commandId,
            operationType: "MUTATION",
            payload: deepSanitizeJson(log.payload) || {},
            baseVersion: dbStats?.latestOperationSeq || 1,
            actor: "interactive-dev-inspector",
          }),
        });

        if (res.ok) {
          setAutosaveStatus("saved");
          setTimeout(() => setAutosaveStatus("idle"), 2500);

          // Update operations log & stats in the background WITHOUT resetting canvas loading state
          const [opRes, statsRes] = await Promise.all([
            fetch(`/api/persistence/operations?workbookId=${selectedDbWbId}&startSeq=1`),
            fetch("/api/persistence/stats"),
          ]);
          const [opJson, statsJson] = await Promise.all([opRes.json(), statsRes.json()]);
          if (opJson.success) setDbOperations(opJson.data);
          if (statsJson.success) setDbStats(statsJson.data);
        }
      } catch (e) {
        console.error("Autosave command capture error:", e);
        setAutosaveStatus("error");
      }
    }
  }, [autosaveEnabled, selectedDbWbId, dbStats?.latestOperationSeq]);

  const handleCreateSnapshot = useCallback(async () => {
    if (!selectedDbWbId) return;
    setIsSavingSnapshot(true);
    try {
      let snapshotData: any = liveWorkbookData || SAMPLE_WORKBOOK_DATA;
      if (liveInstances?.workbook) {
        try {
          snapshotData = univerAdapter.extractSnapshot(liveInstances.workbook);
        } catch (e) {
          console.warn("Falling back to active snapshot:", e);
        }
      }

      const res = await fetch("/api/persistence/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workbookId: selectedDbWbId,
          snapshotData,
          changeSummary: customSummaryInput || "Manual Checkpoint Snapshot",
        }),
      });

      if (res.ok) {
        setSaveSuccessMsg("Snapshot saved successfully to PostgreSQL!");
        setCustomSummaryInput("");
        setTimeout(() => setSaveSuccessMsg(null), 3000);

        // Update snapshots list & stats in background WITHOUT resetting canvas loading state
        const [snapRes, verRes, statsRes] = await Promise.all([
          fetch(`/api/persistence/snapshots?workbookId=${selectedDbWbId}`),
          fetch(`/api/persistence/versions?workbookId=${selectedDbWbId}`),
          fetch("/api/persistence/stats"),
        ]);
        const [snapJson, verJson, statsJson] = await Promise.all([
          snapRes.json(),
          verRes.json(),
          statsRes.json(),
        ]);
        if (snapJson.success) setDbSnapshots(snapJson.data);
        if (verJson.success) setDbVersions(verJson.data);
        if (statsJson.success) setDbStats(statsJson.data);
      }
    } catch (err: any) {
      console.error("Snapshot error:", err);
    } finally {
      setIsSavingSnapshot(false);
    }
  }, [selectedDbWbId, liveWorkbookData, liveInstances?.workbook, customSummaryInput]);

  const handleRestoreVersion = useCallback(async (targetVersion: number) => {
    if (!selectedDbWbId) return;
    try {
      const res = await fetch("/api/persistence/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workbookId: selectedDbWbId,
          targetVersion,
        }),
      });

      if (res.ok) {
        const json = await res.json();
        setRestoredMsg(`Successfully reconstructed version V${targetVersion} from database!`);
        setSelectedSnapshotData(json.data.reconstructedData);
        setLiveWorkbookData(json.data.reconstructedData);
        setTimeout(() => setRestoredMsg(null), 4000);
      }
    } catch (e: any) {
      console.error("Restore error:", e);
    }
  }, [selectedDbWbId]);

  const handleRunBenchmark = useCallback(async () => {
    setIsRunningBenchmark(true);
    setBenchmarkResult(null);
    try {
      const res = await fetch("/api/persistence/benchmark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ size: benchmarkSize }),
      });
      const data = await res.json();
      if (data.success) {
        setBenchmarkResult(data.metrics);
      }
    } catch (err) {
      console.error("Benchmark failed:", err);
    } finally {
      setIsRunningBenchmark(false);
    }
  }, [benchmarkSize]);

  const activeWorkbook = liveWorkbookData || SAMPLE_WORKBOOK_DATA;

  const currentSheetData = useMemo(() => {
    if (!activeWorkbook.sheets) return null;
    return (
      activeWorkbook.sheets[selectedSheetId] ||
      Object.values(activeWorkbook.sheets)[0] ||
      null
    );
  }, [selectedSheetId, activeWorkbook]);

  // Overview metrics calculations
  const overviewStats = useMemo(() => {
    let populatedCells = 0;
    let formulaCount = 0;
    let mergeCount = 0;

    if (activeWorkbook.sheets) {
      Object.values(activeWorkbook.sheets).forEach((sheet: any) => {
        if (sheet.mergeData) {
          mergeCount += sheet.mergeData.length;
        }
        if (sheet.cellData) {
          Object.values(sheet.cellData).forEach((row: any) => {
            Object.values(row).forEach((cell: any) => {
              if (cell?.v !== undefined && cell?.v !== "") populatedCells++;
              if (cell?.f) formulaCount++;
            });
          });
        }
      });
    }

    const styleCount = Object.keys(activeWorkbook.styles || {}).length;
    const sheetCount = Object.keys(activeWorkbook.sheets || {}).length;

    return {
      univerVersion: "0.2.15",
      installedPackagesCount: 16,
      workbooksCount: dbWorkbooks.length || 1,
      sheetCount,
      populatedCells,
      formulaCount,
      mergeCount,
      styleCount,
    };
  }, [activeWorkbook, dbWorkbooks]);

  // Cell inspection details
  const cellDetails = useMemo(() => {
    if (!currentSheetData) return { valid: false, error: "No active sheet loaded" };
    const parsed = parseA1Coordinate(cellCoordInput);
    if (!parsed) {
      return { valid: false, error: "Invalid A1 format (e.g. A1, E6, B3)" };
    }
    const { row, col } = parsed;
    const rowObj = currentSheetData.cellData?.[row];
    const cellObj = rowObj?.[col] || null;

    let styleObj: any = null;
    let styleId: string | null = null;
    if (cellObj?.s) {
      if (typeof cellObj.s === "string") {
        styleId = cellObj.s;
        styleObj = (activeWorkbook.styles as any)?.[cellObj.s] || null;
      } else {
        styleObj = cellObj.s;
      }
    }

    return {
      valid: true,
      coord: cellCoordInput.toUpperCase(),
      row,
      col,
      value: cellObj?.v !== undefined ? cellObj.v : "(empty)",
      formula: cellObj?.f || null,
      cellType: cellObj?.t !== undefined ? `Type ${cellObj.t}` : "Default (Auto)",
      styleId,
      styleObj,
      rawCell: cellObj,
    };
  }, [cellCoordInput, currentSheetData, activeWorkbook]);

  // Range inspection details
  const rangeDetails = useMemo(() => {
    if (!currentSheetData) return { valid: false, error: "No active sheet loaded" };
    const parsed = parseA1Range(rangeInput);
    if (!parsed) {
      return { valid: false, error: "Invalid range format (e.g. A1:E6, B2:D10)" };
    }
    const { startRow, endRow, startCol, endCol } = parsed;
    const matrix: any[][] = [];
    const formulas: any[][] = [];
    const styles: any[][] = [];

    for (let r = startRow; r <= endRow; r++) {
      const rowVals: any[] = [];
      const rowForms: any[] = [];
      const rowStyles: any[] = [];
      for (let c = startCol; c <= endCol; c++) {
        const cell = currentSheetData.cellData?.[r]?.[c];
        rowVals.push(cell?.v !== undefined ? cell.v : "");
        rowForms.push(cell?.f || "");
        rowStyles.push(cell?.s || "");
      }
      matrix.push(rowVals);
      formulas.push(rowForms);
      styles.push(rowStyles);
    }

    const rowCount = endRow - startRow + 1;
    const colCount = endCol - startCol + 1;

    return {
      valid: true,
      range: rangeInput.toUpperCase(),
      startRow,
      endRow,
      startCol,
      endCol,
      rowCount,
      colCount,
      totalCells: rowCount * colCount,
      matrix,
      formulas,
      styles,
    };
  }, [rangeInput, currentSheetData]);

  // Filtered API inventory
  const filteredInventory = useMemo(() => {
    return API_INVENTORY.filter((item) => {
      const matchCat = inventoryCategory === "ALL" || item.category === inventoryCategory;
      const matchSearch =
        !inventorySearch ||
        item.apiName.toLowerCase().includes(inventorySearch.toLowerCase()) ||
        item.notes.toLowerCase().includes(inventorySearch.toLowerCase()) ||
        item.sourcePackage.toLowerCase().includes(inventorySearch.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [inventoryCategory, inventorySearch]);

  // Filtered Persistence candidates
  const filteredPersistence = useMemo(() => {
    return PERSISTENCE_CANDIDATES.filter((item) => {
      if (persistenceFilter === "ALL") return true;
      return item.tier === persistenceFilter;
    });
  }, [persistenceFilter]);

  const tabs = [
    { id: "database", label: "DATABASE (Postgres)", icon: Database, highlight: true },
    { id: "persistence-ctrl", label: "PERSISTENCE (Live)", icon: Save, highlight: true },
    { id: "operations", label: "OPERATIONS (Log)", icon: Terminal, highlight: true },
    { id: "snapshots", label: "SNAPSHOTS (Checkpoints)", icon: HardDrive, highlight: true },
    { id: "versions", label: "VERSIONS (History)", icon: History, highlight: true },
    { id: "benchmark", label: "BENCHMARK (Engine)", icon: Zap, highlight: true },
    { id: "overview", label: "1. Overview", icon: Layers },
    { id: "workbook", label: "2. Workbook", icon: BookOpen },
    { id: "worksheets", label: "3. Worksheets", icon: FileSpreadsheet },
    { id: "cells", label: "4. Cells", icon: Grid },
    { id: "ranges", label: "5. Ranges", icon: Box },
    { id: "rows-cols", label: "6. Rows & Cols", icon: Rows },
    { id: "styles", label: "7. Styles", icon: Palette },
    { id: "merges", label: "8. Merges", icon: Combine },
    { id: "formulas", label: "9. Formulas", icon: FunctionSquare },
    { id: "filters", label: "10. Filters", icon: Filter },
    { id: "validation", label: "11. Validation", icon: CheckSquare },
    { id: "named-ranges", label: "12. Named Ranges", icon: Bookmark },
    { id: "charts", label: "13. Charts", icon: BarChart3 },
    { id: "images", label: "14. Images", icon: ImageIcon },
    { id: "commands", label: "15. Commands", icon: Terminal },
    { id: "events", label: "16. Events", icon: Activity },
    { id: "plugins", label: "17. Plugins", icon: Package },
    { id: "serialization", label: "18. Serialization", icon: HardDrive },
    { id: "raw-objects", label: "19. Raw Objects", icon: Code2 },
    { id: "api-inventory", label: "20. API Inventory", icon: ListOrdered },
    { id: "persistence", label: "21. Architecture Candidates", icon: Database },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-100 font-sans">
      {/* Top Header */}
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-3.5 flex items-center justify-between sticky top-0 z-30 shadow-md">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
            title="Back to Home"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-sky-500/20 text-sky-400 border border-sky-500/30 flex items-center justify-center font-bold font-mono text-sm">
              U
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-white tracking-wide">
                  Univer Laboratory &amp; Persistence Architecture
                </h1>
                <span className="text-[11px] font-mono font-bold bg-sky-950 text-sky-300 border border-sky-800 px-2 py-0.5 rounded-full">
                  v0.2.15
                </span>
                <span
                  className={`text-[11px] font-mono px-2 py-0.5 rounded-full flex items-center gap-1 border ${
                    dbStats?.connected
                      ? "bg-emerald-950 text-emerald-300 border-emerald-800"
                      : "bg-amber-950 text-amber-300 border-amber-800"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      dbStats?.connected ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                    }`}
                  />
                  {dbStats?.connected ? "PostgreSQL Connected" : "PostgreSQL Checking..."}
                </span>
                {liveWorkbookData && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-purple-950 text-purple-300 border border-purple-800 flex items-center gap-1">
                    <Database className="h-3 w-3" />
                    <span>Loaded: {activeWorkbook.name}</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Connected directly to PostgreSQL &bull; Relational Metadata + Snapshot JSONB + Operations Log + Version Checkpoints
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowLiveSheet(!showLiveSheet)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
              showLiveSheet
                ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                : "bg-sky-600 border-sky-500 text-white hover:bg-sky-500"
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>{showLiveSheet ? "Hide Live Grid" : "Show Live Grid"}</span>
          </button>
        </div>
      </header>

      {/* Live Canvas View (Collapsible) */}
      {showLiveSheet && (
        <div className="bg-slate-900/60 border-b border-slate-800 p-4">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Eye className="h-4 w-4 text-sky-400" />
                <span>Live Database-Connected Spreadsheet Canvas</span>
                <span className="text-[10px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded">
                  Source: PostgreSQL `univer_test_db`
                </span>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                Cell edits capture commands and persist directly to PostgreSQL `workbook_operations`
              </span>
            </div>
            <div className="rounded-xl overflow-hidden border border-slate-800 bg-white">
              <UniverCanvas
                workbookData={liveWorkbookData}
                isLoading={isLoadingWorkbook}
                loadError={workbookLoadError}
                onRetry={() => handleSwitchWorkbook(selectedDbWbId)}
                onEngineReady={handleEngineReady}
                onEventLogged={handleEventLogged}
                captureEvents={captureEvents}
              />
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs Bar */}
      <div className="bg-slate-900 border-b border-slate-800 px-6 overflow-x-auto shrink-0 shadow-inner">
        <div className="flex items-center gap-1.5 py-2.5 min-w-max">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isActive
                    ? tab.highlight
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-xs"
                      : "bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-xs"
                    : tab.highlight
                    ? "bg-slate-800/80 text-emerald-400 border border-slate-700 hover:bg-slate-800"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isActive ? "text-emerald-400" : "opacity-80"}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6">
        {/* ======================================================= */}
        {/* TAB: DATABASE (PostgreSQL Status & Selector) */}
        {/* ======================================================= */}
        {activeTab === "database" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between p-4 rounded-xl bg-slate-900 border border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Database className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    PostgreSQL Persistence Database: <span className="font-mono text-emerald-400">univer_test_db</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Live relational schema driving the active spreadsheet canvas
                  </p>
                </div>
              </div>

              <button
                onClick={refreshDbStatsOnly}
                disabled={isLoadingStats}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingStats ? "animate-spin" : ""}`} />
                <span>Refresh Database Stats</span>
              </button>
            </div>

            {/* Database Metrics Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                <span className="text-xs font-medium text-slate-400">Total Workbooks</span>
                <p className="text-2xl font-bold font-mono text-white">{dbStats?.workbooksCount ?? 0}</p>
                <span className="text-[11px] text-slate-500 font-mono">Table: `workbooks`</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                <span className="text-xs font-medium text-slate-400">Total Worksheets</span>
                <p className="text-2xl font-bold font-mono text-sky-400">{dbStats?.worksheetsCount ?? 0}</p>
                <span className="text-[11px] text-slate-500 font-mono">Table: `worksheets`</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                <span className="text-xs font-medium text-slate-400">Snapshot Checkpoints</span>
                <p className="text-2xl font-bold font-mono text-purple-400">{dbStats?.snapshotsCount ?? 0}</p>
                <span className="text-[11px] text-slate-500 font-mono">
                  Storage: {((dbStats?.totalSnapshotBytes ?? 0) / 1024).toFixed(2)} KB
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                <span className="text-xs font-medium text-slate-400">Operations in Journal</span>
                <p className="text-2xl font-bold font-mono text-emerald-400">{dbStats?.operationsCount ?? 0}</p>
                <span className="text-[11px] text-slate-500 font-mono">Table: `workbook_operations`</span>
              </div>
            </div>

            {/* Registered Database Workbooks Table */}
            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Workbooks in Database ({dbWorkbooks.length}) &bull; Click to Mount in Live Canvas
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <th className="p-2.5">Database UUID</th>
                      <th className="p-2.5">Univer Unit ID</th>
                      <th className="p-2.5">Name</th>
                      <th className="p-2.5">Current Version</th>
                      <th className="p-2.5">Last Updated</th>
                      <th className="p-2.5">Canvas State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {dbWorkbooks.map((wb) => (
                      <tr
                        key={wb.id}
                        className={`hover:bg-slate-800/40 ${selectedDbWbId === wb.id ? "bg-slate-800/60" : ""}`}
                      >
                        <td className="p-2.5 font-bold text-sky-400">{wb.id}</td>
                        <td className="p-2.5 font-bold text-emerald-400">{wb.unitId}</td>
                        <td className="p-2.5 font-sans font-semibold text-white">{wb.name}</td>
                        <td className="p-2.5 font-bold text-purple-400">V{wb.currentVersion}</td>
                        <td className="p-2.5 text-slate-400">{new Date(wb.updatedAt).toLocaleString()}</td>
                        <td className="p-2.5">
                          {selectedDbWbId === wb.id ? (
                            <span className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold flex items-center gap-1 w-fit">
                              <Check className="h-3 w-3" /> Mounted in Canvas
                            </span>
                          ) : (
                            <button
                              onClick={() => handleSwitchWorkbook(wb.id)}
                              className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold transition-colors"
                            >
                              Load &amp; Mount
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB: PERSISTENCE (Live Controller) */}
        {/* ======================================================= */}
        {activeTab === "persistence-ctrl" && (
          <div className="space-y-6">
            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
                    <Save className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-white">Live Persistence &amp; Autosave Controller</h2>
                    <p className="text-xs text-slate-400">
                      Captures meaningful Univer mutations in real time and persists to PostgreSQL
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setAutosaveEnabled(!autosaveEnabled)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      autosaveEnabled
                        ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${autosaveEnabled ? "bg-white animate-pulse" : "bg-slate-500"}`} />
                    <span>{autosaveEnabled ? "Autosave Active" : "Autosave Paused"}</span>
                  </button>

                  <span className="text-xs bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-lg font-mono text-slate-300">
                    Status: <span className="font-bold text-sky-400 uppercase">{autosaveStatus}</span>
                  </span>
                </div>
              </div>

              {saveSuccessMsg && (
                <div className="p-3 bg-emerald-950/40 border border-emerald-800 rounded-lg text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>{saveSuccessMsg}</span>
                </div>
              )}

              {/* Manual Snapshot Form */}
              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={customSummaryInput}
                  onChange={(e) => setCustomSummaryInput(e.target.value)}
                  placeholder="Snapshot change summary (e.g. Added Q3 totals & formula)..."
                  className="flex-1 min-w-[260px] px-3 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500"
                />
                <button
                  onClick={handleCreateSnapshot}
                  disabled={isSavingSnapshot || !selectedDbWbId}
                  className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{isSavingSnapshot ? "Saving Checkpoint..." : "Create Snapshot Checkpoint"}</span>
                </button>
              </div>
            </div>

            {/* Selected Database Workbook Summary */}
            {selectedDbWbId && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                  <span className="text-xs font-medium text-slate-400">Selected Target Workbook</span>
                  <p className="text-sm font-bold font-mono text-sky-400 truncate">{selectedDbWbId}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                  <span className="text-xs font-medium text-slate-400">Snapshots Recorded</span>
                  <p className="text-sm font-bold font-mono text-purple-400">{dbSnapshots.length} Checkpoints</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                  <span className="text-xs font-medium text-slate-400">Operations Journaled</span>
                  <p className="text-sm font-bold font-mono text-emerald-400">{dbOperations.length} Mutations</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB: OPERATIONS (Journal Log) */}
        {/* ======================================================= */}
        {activeTab === "operations" && (
          <div className="space-y-6">
            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                <span>Workbook Operations Journal (`workbook_operations`)</span>
                <span className="font-mono text-emerald-400 text-xs">{dbOperations.length} Total Operations</span>
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <th className="p-2.5">Seq #</th>
                      <th className="p-2.5">Command ID</th>
                      <th className="p-2.5">Type</th>
                      <th className="p-2.5">Version Transition</th>
                      <th className="p-2.5">Actor</th>
                      <th className="p-2.5">Payload Preview</th>
                      <th className="p-2.5">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {dbOperations.map((op) => (
                      <tr key={op.id}>
                        <td className="p-2.5 font-bold text-sky-400">#{op.sequenceNumber}</td>
                        <td className="p-2.5 font-bold text-white">{op.commandId}</td>
                        <td className="p-2.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-950 text-purple-300 border border-purple-800">
                            {op.operationType}
                          </span>
                        </td>
                        <td className="p-2.5 text-slate-300">
                          V{op.baseVersion} &rarr; <span className="font-bold text-emerald-400">V{op.resultingVersion}</span>
                        </td>
                        <td className="p-2.5 text-slate-400">{op.actor || "anonymous"}</td>
                        <td className="p-2.5 text-slate-400 max-w-xs truncate">
                          {JSON.stringify(op.payload)}
                        </td>
                        <td className="p-2.5 text-slate-500">{new Date(op.createdAt).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                    {dbOperations.length === 0 && (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-slate-500 italic">
                          No operations recorded for this workbook yet. Perform edits in the live grid to append operations.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB: SNAPSHOTS (Checkpoints) */}
        {/* ======================================================= */}
        {activeTab === "snapshots" && (
          <div className="space-y-6">
            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                <span>Checkpoint Snapshots (`workbook_snapshots`)</span>
                <span className="font-mono text-purple-400 text-xs">{dbSnapshots.length} Snapshots</span>
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <th className="p-2.5">Version</th>
                      <th className="p-2.5">Size</th>
                      <th className="p-2.5">SHA-256 Checksum</th>
                      <th className="p-2.5 font-sans">Change Description</th>
                      <th className="p-2.5">Created At</th>
                      <th className="p-2.5">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {dbSnapshots.map((snap) => (
                      <tr key={snap.id}>
                        <td className="p-2.5 font-bold text-sky-400">V{snap.versionNumber}</td>
                        <td className="p-2.5 font-bold text-emerald-400">{(snap.sizeBytes / 1024).toFixed(2)} KB</td>
                        <td className="p-2.5 text-slate-400 max-w-[200px] truncate">{snap.checksum}</td>
                        <td className="p-2.5 font-sans text-slate-200">{snap.description}</td>
                        <td className="p-2.5 text-slate-500">{new Date(snap.createdAt).toLocaleString()}</td>
                        <td className="p-2.5">
                          <button
                            onClick={() => setSelectedSnapshotData(snap.snapshotData)}
                            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px]"
                          >
                            View Snapshot
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedSnapshotData && (
              <SafeJsonTree
                title="Selected Database Snapshot Tree (IWorkbookData)"
                data={selectedSnapshotData}
                initialExpandDepth={3}
                filename="db-snapshot.json"
              />
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB: VERSIONS (History & Recovery) */}
        {/* ======================================================= */}
        {activeTab === "versions" && (
          <div className="space-y-6">
            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                <span>Version Timeline &amp; Reconstruction (`workbook_versions`)</span>
                <span className="font-mono text-sky-400 text-xs">{dbVersions.length} Versions</span>
              </h3>

              {restoredMsg && (
                <div className="p-3 bg-sky-950/40 border border-sky-800 rounded-lg text-sky-300 text-xs flex items-center gap-2">
                  <Check className="h-4 w-4 text-sky-400" />
                  <span>{restoredMsg}</span>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <th className="p-2.5">Version Number</th>
                      <th className="p-2.5">Linked Snapshot ID</th>
                      <th className="p-2.5">Operation Range</th>
                      <th className="p-2.5 font-sans">Change Summary</th>
                      <th className="p-2.5">Created At</th>
                      <th className="p-2.5">Historical Restore</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {dbVersions.map((v) => (
                      <tr key={v.id}>
                        <td className="p-2.5 font-bold text-emerald-400 text-sm">V{v.versionNumber}</td>
                        <td className="p-2.5 font-mono text-sky-300">{v.snapshotId || "—"}</td>
                        <td className="p-2.5 text-slate-400">
                          {v.baseOperationSeq ? `Seq ${v.baseOperationSeq} – ${v.endOperationSeq}` : "Base V1"}
                        </td>
                        <td className="p-2.5 font-sans text-slate-200">{v.changeSummary}</td>
                        <td className="p-2.5 text-slate-500">{new Date(v.createdAt).toLocaleString()}</td>
                        <td className="p-2.5">
                          <button
                            onClick={() => handleRestoreVersion(v.versionNumber)}
                            className="px-2.5 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-semibold flex items-center gap-1"
                          >
                            <RotateCcw className="h-3 w-3" /> Restore V{v.versionNumber}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB: BENCHMARK (Engine & DB Latency) */}
        {/* ======================================================= */}
        {activeTab === "benchmark" && (
          <div className="space-y-6">
            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                    <Zap className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-white">Univer Database &amp; Snapshot Benchmarking Suite</h2>
                    <p className="text-xs text-slate-400">
                      Evaluates snapshot generation, SHA-256 calculation, Postgres write latency, operation append, and read times
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <select
                    value={benchmarkSize}
                    onChange={(e) => setBenchmarkSize(e.target.value as any)}
                    className="px-3 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none"
                  >
                    <option value="small">Small (~250 Cells, 1 Sheet)</option>
                    <option value="medium">Medium (~4,500 Cells, 3 Sheets)</option>
                    <option value="large">Large (~50,000 Cells, 5 Sheets)</option>
                  </select>

                  <button
                    onClick={handleRunBenchmark}
                    disabled={isRunningBenchmark}
                    className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs"
                  >
                    <Cpu className={`h-3.5 w-3.5 ${isRunningBenchmark ? "animate-spin" : ""}`} />
                    <span>{isRunningBenchmark ? "Running Test..." : "Execute Benchmark"}</span>
                  </button>
                </div>
              </div>
            </div>

            {benchmarkResult && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                    <span className="text-xs font-medium text-slate-400">Snapshot JSON Size</span>
                    <p className="text-2xl font-bold font-mono text-emerald-400">{benchmarkResult.snapshotSizeFormatted}</p>
                    <span className="text-[11px] text-slate-500 font-mono">{benchmarkResult.snapshotSizeBytes} bytes</span>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                    <span className="text-xs font-medium text-slate-400">PostgreSQL DB Write Latency</span>
                    <p className="text-2xl font-bold font-mono text-sky-400">{benchmarkResult.dbWriteTimeMs} ms</p>
                    <span className="text-[11px] text-slate-500 font-mono">Workbook + Sheets + Snapshot V1</span>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                    <span className="text-xs font-medium text-slate-400">Operation Append Latency</span>
                    <p className="text-2xl font-bold font-mono text-purple-400">{benchmarkResult.opAppendTimeMs} ms</p>
                    <span className="text-[11px] text-slate-500 font-mono">Single atomic mutation journaled</span>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                    <span className="text-xs font-medium text-slate-400">DB Read &amp; Parse Latency</span>
                    <p className="text-2xl font-bold font-mono text-amber-400">{benchmarkResult.dbReadTimeMs} ms</p>
                    <span className="text-[11px] text-slate-500 font-mono">Full snapshot + uncompacted ops</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono space-y-2">
                  <div className="flex justify-between py-1 border-b border-slate-800">
                    <span className="text-slate-500">SHA-256 Checksum Computed:</span>
                    <span className="text-slate-300 truncate max-w-md">{benchmarkResult.checksum}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-800">
                    <span className="text-slate-500">Snapshot Generation in Memory:</span>
                    <span className="text-slate-300">{benchmarkResult.genTimeMs} ms</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Total Lifecycle Roundtrip:</span>
                    <span className="text-emerald-400 font-bold">{benchmarkResult.totalRoundtripMs} ms</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB 1: OVERVIEW */}
        {/* ======================================================= */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
                <span className="text-xs font-medium text-slate-400">Active Workbook</span>
                <div className="mt-2">
                  <span className="text-base font-bold font-sans text-white truncate block">{activeWorkbook.name}</span>
                  <span className="text-xs text-emerald-400 font-mono font-bold">V{activeWorkbook.appVersion || "0.2.15"}</span>
                </div>
                <span className="text-[11px] text-slate-500 mt-2 font-mono">Unit ID: {activeWorkbook.id}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
                <span className="text-xs font-medium text-slate-400">Active Worksheets</span>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-2xl font-bold font-mono text-sky-400">{overviewStats.sheetCount}</span>
                  <span className="text-xs text-slate-400">Sheets in DB</span>
                </div>
                <span className="text-[11px] text-slate-500 mt-2 font-mono">
                  Order: {activeWorkbook.sheetOrder?.join(", ")}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
                <span className="text-xs font-medium text-slate-400">Populated Cells &amp; Formulas</span>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-2xl font-bold font-mono text-emerald-400">{overviewStats.populatedCells}</span>
                  <span className="text-xs text-amber-300 font-mono">({overviewStats.formulaCount} formulas)</span>
                </div>
                <span className="text-[11px] text-slate-500 mt-2">Sparse cell coordinate matrix</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
                <span className="text-xs font-medium text-slate-400">Shared Styles &amp; Merges</span>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-2xl font-bold font-mono text-purple-400">{overviewStats.styleCount}</span>
                  <span className="text-xs text-slate-400">Styles / {overviewStats.mergeCount} Merges</span>
                </div>
                <span className="text-[11px] text-slate-500 mt-2">Workbook styles lookup dictionary</span>
              </div>
            </div>

            {/* Feature Detection Matrix */}
            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-sky-400" />
                Univer 0.2.15 Feature &amp; API Availability Status
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-200">Core Workbook &amp; Sheets</span>
                    <p className="text-[11px] text-slate-500">@univerjs/core, @univerjs/sheets</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[10px] font-bold">
                    AVAILABLE
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-200">Formula Calculation Engine</span>
                    <p className="text-[11px] text-slate-500">@univerjs/engine-formula</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[10px] font-bold">
                    AVAILABLE
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-200">Sheets UI &amp; Rendering Engine</span>
                    <p className="text-[11px] text-slate-500">@univerjs/sheets-ui, @univerjs/ui</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[10px] font-bold">
                    AVAILABLE
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-200">Number Formatting</span>
                    <p className="text-[11px] text-slate-500">@univerjs/engine-numfmt</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[10px] font-bold">
                    AVAILABLE
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-200">Filters &amp; Filter Conditions</span>
                    <p className="text-[11px] text-slate-500">@univerjs/sheets-filter</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-rose-950 text-rose-400 border border-rose-800 text-[10px] font-bold">
                    NOT INSTALLED
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-200">Data Validation Rules</span>
                    <p className="text-[11px] text-slate-500">@univerjs/sheets-data-validation</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-rose-950 text-rose-400 border border-rose-800 text-[10px] font-bold">
                    NOT INSTALLED
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB 2: WORKBOOK */}
        {/* ======================================================= */}
        {activeTab === "workbook" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Database Workbook Metadata</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-800">
                    <span className="text-slate-500">Unit ID:</span>
                    <span className="font-mono text-sky-300 font-semibold">{activeWorkbook.id}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-800">
                    <span className="text-slate-500">Name:</span>
                    <span className="font-semibold text-white">{activeWorkbook.name}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-800">
                    <span className="text-slate-500">App Version:</span>
                    <span className="font-mono text-emerald-400">{activeWorkbook.appVersion}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-800">
                    <span className="text-slate-500">Locale:</span>
                    <span className="font-mono text-slate-300">{activeWorkbook.locale}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Sheet Order:</span>
                    <span className="font-mono text-slate-300">{activeWorkbook.sheetOrder?.join(", ")}</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-2 p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Workbook Class Prototype Methods (Verified on Univer 0.2.15)
                </h3>
                <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto font-mono text-[11px]">
                  {[
                    "getUnitId()",
                    "getName()",
                    "setName(name)",
                    "getSnapshot()",
                    "save()",
                    "load(data)",
                    "getStyles()",
                    "getActiveSheet()",
                    "setActiveSheet(sheet)",
                    "getWorksheets()",
                    "getSheets()",
                    "getSheetOrders()",
                    "getSheetBySheetId(id)",
                    "getSheetBySheetName(name)",
                    "getSheetByIndex(idx)",
                    "getSheetSize()",
                    "addWorksheet(id, index, data)",
                    "removeSheet(id)",
                    "getRev()",
                    "incrementRev()",
                    "setRev(rev)",
                    "dispose()",
                  ].map((method) => (
                    <span
                      key={method}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-sky-400 font-medium"
                    >
                      {method}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <SafeJsonTree
              title="Database Workbook Snapshot (IWorkbookData)"
              data={activeWorkbook}
              initialExpandDepth={2}
              filename="univer-database-workbook-snapshot.json"
            />
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB 3: WORKSHEETS */}
        {/* ======================================================= */}
        {activeTab === "worksheets" && (
          <div className="space-y-6">
            <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-xs font-bold text-slate-400 px-2">Select Worksheet Tab:</span>
              {activeWorkbook.sheetOrder?.map((sId) => {
                const sheet = (activeWorkbook.sheets as any)?.[sId];
                const isSelected = selectedSheetId === sId;
                return (
                  <button
                    key={sId}
                    onClick={() => setSelectedSheetId(sId)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
                      isSelected
                        ? "bg-sky-600 text-white shadow-xs"
                        : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                    }`}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>{sheet?.name || sId}</span>
                    <span className="text-[10px] font-mono opacity-70">({sId})</span>
                  </button>
                );
              })}
            </div>

            {currentSheetData && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                  <span className="text-[11px] text-slate-500 font-medium">Grid Dimensions</span>
                  <p className="text-lg font-bold font-mono text-white">
                    {currentSheetData.rowCount} Rows &times; {currentSheetData.columnCount} Cols
                  </p>
                  <span className="text-[10px] text-slate-400">Total capacity: {currentSheetData.rowCount * currentSheetData.columnCount}</span>
                </div>

                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                  <span className="text-[11px] text-slate-500 font-medium">Frozen Panes</span>
                  <p className="text-lg font-bold font-mono text-sky-400">
                    {currentSheetData.freeze ? `ySplit: ${currentSheetData.freeze.ySplit}, xSplit: ${currentSheetData.freeze.xSplit}` : "None"}
                  </p>
                  <span className="text-[10px] text-slate-400">Header lock coordinates</span>
                </div>

                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                  <span className="text-[11px] text-slate-500 font-medium">Tab Color &amp; Hidden</span>
                  <div className="flex items-center gap-2 mt-1">
                    <div
                      className="h-4 w-4 rounded-full border border-slate-700"
                      style={{ backgroundColor: currentSheetData.tabColor || "#94a3b8" }}
                    />
                    <span className="font-mono text-xs text-white">{currentSheetData.tabColor || "(default)"}</span>
                    <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">
                      Hidden: {currentSheetData.hidden || 0}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                  <span className="text-[11px] text-slate-500 font-medium">Merges Defined</span>
                  <p className="text-lg font-bold font-mono text-purple-400">
                    {currentSheetData.mergeData?.length || 0} Merged Ranges
                  </p>
                  <span className="text-[10px] text-slate-400">Cell span rectangles</span>
                </div>
              </div>
            )}

            {currentSheetData && (
              <SafeJsonTree
                title={`Database Worksheet Snapshot: ${currentSheetData.name} (${selectedSheetId})`}
                data={currentSheetData}
                initialExpandDepth={3}
                filename={`sheet-${selectedSheetId}-snapshot.json`}
              />
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB 4: CELLS */}
        {/* ======================================================= */}
        {activeTab === "cells" && (
          <div className="space-y-6">
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="text-xs font-bold text-slate-300">Inspect Cell Coordinate:</label>
                  <input
                    type="text"
                    value={cellCoordInput}
                    onChange={(e) => setCellCoordInput(e.target.value)}
                    placeholder="e.g. A1, E6, B3"
                    className="w-24 px-3 py-1.5 font-mono text-sm font-bold bg-slate-950 border border-slate-700 rounded-lg text-sky-400 focus:outline-none focus:border-sky-500 uppercase"
                  />
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500">Quick Samples:</span>
                  {["A1", "A2", "C3", "C7", "E5"].map((coord) => (
                    <button
                      key={coord}
                      onClick={() => setCellCoordInput(coord)}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 font-mono text-slate-300 text-[11px]"
                    >
                      {coord}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {cellDetails.valid ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                    <span>Database Parsed Cell Attributes</span>
                    <span className="font-mono text-sky-400 text-sm">{cellDetails.coord}</span>
                  </h3>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1.5 border-b border-slate-800">
                      <span className="text-slate-500">Matrix Coordinate (Row, Col):</span>
                      <span className="font-mono text-slate-200">
                        Row {cellDetails.row} (0-indexed) &bull; Col {cellDetails.col} ({indexToColName(cellDetails.col!)})
                      </span>
                    </div>

                    <div className="flex justify-between py-1.5 border-b border-slate-800">
                      <span className="text-slate-500">Stored Value (`v`):</span>
                      <span className="font-mono font-bold text-emerald-400">{String(cellDetails.value)}</span>
                    </div>

                    <div className="flex justify-between py-1.5 border-b border-slate-800">
                      <span className="text-slate-500">Formula (`f`):</span>
                      <span className="font-mono font-bold text-amber-300">
                        {cellDetails.formula || <span className="text-slate-600 font-normal font-sans">None</span>}
                      </span>
                    </div>

                    <div className="flex justify-between py-1.5 border-b border-slate-800">
                      <span className="text-slate-500">Cell Value Type (`t`):</span>
                      <span className="font-mono text-slate-300">{cellDetails.cellType}</span>
                    </div>

                    <div className="flex justify-between py-1.5">
                      <span className="text-slate-500">Style ID (`s`):</span>
                      <span className="font-mono text-purple-300">{cellDetails.styleId || "(inline / none)"}</span>
                    </div>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Resolved Style for {cellDetails.coord}
                  </h3>
                  {cellDetails.styleObj ? (
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between py-1 border-b border-slate-800">
                        <span className="text-slate-500">Font &amp; Weight:</span>
                        <span className="font-mono text-slate-300">
                          {cellDetails.styleObj.ff || "Default"} &bull; {cellDetails.styleObj.fs || 11}pt &bull;{" "}
                          {cellDetails.styleObj.bl ? "Bold" : "Regular"}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-800">
                        <span className="text-slate-500">Background Fill (`bg`):</span>
                        <div className="flex items-center gap-1.5 font-mono text-slate-300">
                          {cellDetails.styleObj.bg?.rgb && (
                            <span
                              className="h-3.5 w-3.5 rounded border border-slate-700 inline-block"
                              style={{ backgroundColor: cellDetails.styleObj.bg.rgb }}
                            />
                          )}
                          <span>{cellDetails.styleObj.bg?.rgb || "Transparent"}</span>
                        </div>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-800">
                        <span className="text-slate-500">Text Color (`cl`):</span>
                        <span className="font-mono text-slate-300">{cellDetails.styleObj.cl?.rgb || "#000000"}</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-slate-500">Number Format Pattern:</span>
                        <span className="font-mono text-sky-400">{cellDetails.styleObj.n?.pattern || "General"}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic py-4 text-center">
                      No custom style applied to this cell. Inherits sheet default style.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-4 bg-rose-950/40 border border-rose-800 rounded-xl text-rose-300 text-xs">
                {cellDetails.error}
              </div>
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB 5: RANGES */}
        {/* ======================================================= */}
        {activeTab === "ranges" && (
          <div className="space-y-6">
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="text-xs font-bold text-slate-300">Inspect Range (A1 Notation):</label>
                  <input
                    type="text"
                    value={rangeInput}
                    onChange={(e) => setRangeInput(e.target.value)}
                    placeholder="e.g. A1:E6, B2:D10"
                    className="w-36 px-3 py-1.5 font-mono text-sm font-bold bg-slate-950 border border-slate-700 rounded-lg text-sky-400 focus:outline-none focus:border-sky-500 uppercase"
                  />
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500">Sample Ranges:</span>
                  {["A1:E6", "A2:E4", "C2:D6", "A1:A5"].map((r) => (
                    <button
                      key={r}
                      onClick={() => setRangeInput(r)}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 font-mono text-slate-300 text-[11px]"
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {rangeDetails.valid ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">
                    Bounding Box: Rows {(rangeDetails.startRow ?? 0) + 1} &ndash; {(rangeDetails.endRow ?? 0) + 1}, Cols{" "}
                    {indexToColName(rangeDetails.startCol ?? 0)} &ndash; {indexToColName(rangeDetails.endCol ?? 0)}
                  </span>
                  <span className="font-mono text-sky-400 font-bold">
                    {rangeDetails.rowCount} rows &times; {rangeDetails.colCount} cols = {rangeDetails.totalCells} cells
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3 overflow-x-auto">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Values Extracted from Database for Range {rangeDetails.range}
                  </h3>
                  <table className="w-full text-xs font-mono border-collapse border border-slate-800 text-left">
                    <thead>
                      <tr className="bg-slate-950 text-slate-400">
                        <th className="p-2 border border-slate-800 w-12 text-center">Row</th>
                        {Array.from({ length: rangeDetails.colCount ?? 0 }, (_, i) => (
                          <th key={i} className="p-2 border border-slate-800 text-center">
                            {indexToColName((rangeDetails.startCol ?? 0) + i)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(rangeDetails.matrix ?? []).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-800/40">
                          <td className="p-2 border border-slate-800 text-center text-slate-500 font-bold bg-slate-950">
                            {(rangeDetails.startRow ?? 0) + rIdx + 1}
                          </td>
                          {row.map((val, cIdx) => (
                            <td key={cIdx} className="p-2 border border-slate-800 text-slate-200">
                              {val !== "" ? String(val) : <span className="text-slate-600">&bull;</span>}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-rose-950/40 border border-rose-800 rounded-xl text-rose-300 text-xs">
                {rangeDetails.error}
              </div>
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* TAB 21: PERSISTENCE CANDIDATES */}
        {/* ======================================================= */}
        {activeTab === "persistence" && (
          <div className="space-y-6">
            <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                    <Database className="h-4 w-4 text-emerald-400" />
                    Persistence Candidates Report
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Classification of every Univer data structure for hybrid PostgreSQL storage
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400 font-medium">Filter Tier:</span>
                  <select
                    value={persistenceFilter}
                    onChange={(e) => setPersistenceFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none"
                  >
                    <option value="ALL">All Tiers ({PERSISTENCE_CANDIDATES.length})</option>
                    <option value="MUST PERSIST">MUST PERSIST</option>
                    <option value="SHOULD PERSIST">SHOULD PERSIST</option>
                    <option value="OPTIONAL">OPTIONAL</option>
                    <option value="RUNTIME ONLY">RUNTIME ONLY</option>
                    <option value="DO NOT PERSIST">DO NOT PERSIST</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <th className="p-2.5">Data Object</th>
                      <th className="p-2.5">Persistence Tier</th>
                      <th className="p-2.5">Storage Classification</th>
                      <th className="p-2.5 font-sans">Architectural Rationale</th>
                      <th className="p-2.5">Recommended Schema Mapping</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {filteredPersistence.map((c, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/30">
                        <td className="p-2.5">
                          <span className="font-bold text-white font-sans">{c.itemName}</span>
                          <p className="text-[10px] text-sky-400 font-mono mt-0.5">{c.univerDataModelKey}</p>
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              c.tier === "MUST PERSIST"
                                ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                                : c.tier === "SHOULD PERSIST"
                                ? "bg-sky-950 text-sky-300 border border-sky-800"
                                : c.tier === "OPTIONAL"
                                ? "bg-amber-950 text-amber-300 border border-amber-800"
                                : "bg-rose-950 text-rose-300 border border-rose-800"
                            }`}
                          >
                            {c.tier}
                          </span>
                        </td>
                        <td className="p-2.5">
                          <span className="font-bold text-purple-300">{c.storageFormat}</span>
                        </td>
                        <td className="p-2.5 font-sans text-slate-300 text-[11px] max-w-xs">{c.rationale}</td>
                        <td className="p-2.5 text-slate-400 text-[11px] font-mono">{c.recommendedDbMapping}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
