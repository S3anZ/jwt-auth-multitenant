import React, { useState, useEffect, useRef, useCallback } from 'react';
import { fetchDatabaseTelemetryApi, fetchTableRowsApi, fetchOrganizationsApi, API_BASE_URL } from '../lib/api';
import { User } from '../types';
import { BrandLogo } from './BrandLogo';
import {
  Database, Table, Key, Search, ZoomIn, ZoomOut, Maximize2,
  Link2, RefreshCw, ChevronRight, Rows3, GitBranch, Columns3,
  Eye, EyeOff, Hash, Copy, Check, ArrowRight, GripVertical, Minus, Download, FileText, Lock, Crown, ArrowLeft, Activity
} from 'lucide-react';

interface ColumnDef {
  name: string;
  type: string;
  primaryKey?: boolean;
  foreignKey?: string;
  isUnique?: boolean;
  isNullable?: boolean;
  defaultValue?: string;
}

interface ForeignKeyDef {
  column: string;
  referencesTable: string;
  referencesColumn: string;
  onDelete: string;
}

interface TableDef {
  name: string;
  displayName: string;
  rowCount: number;
  primaryKey: string;
  foreignKeys?: ForeignKeyDef[];
  columns: ColumnDef[];
}

interface DatabaseInspectorViewProps {
  user?: User | null;
  rawToken?: string;
  isStandaloneSuperAdminMode?: boolean;
  onBackToGateway?: () => void;
  onNotifyToast: (title: string, message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

/* ────────────────────────────────────────────
   Table icon colors per table
   ──────────────────────────────────────────── */
const TABLE_COLORS: Record<string, string> = {
  users: '#3ECF8E',
  refresh_tokens: '#6366F1',
  audit_logs: '#F59E0B',
  passkeys: '#EC4899',
  oauth_accounts: '#06B6D4',
};

const TABLE_ICONS: Record<string, string> = {
  users: '👤',
  refresh_tokens: '🔑',
  audit_logs: '📋',
  passkeys: '🛡️',
  oauth_accounts: '🔗',
};

/* ────────────────────────────────────────────
   Supabase-style type badge
   ──────────────────────────────────────────── */
function typeBadge(type: string) {
  let color = 'text-[#8B949E] bg-[#8B949E]/10';
  if (type.includes('uuid')) color = 'text-violet-400 bg-violet-500/10';
  else if (type.includes('text')) color = 'text-emerald-400 bg-emerald-500/10';
  else if (type.includes('timestamp')) color = 'text-amber-400 bg-amber-500/10';
  else if (type.includes('boolean')) color = 'text-pink-400 bg-pink-500/10';
  else if (type.includes('integer') || type.includes('int')) color = 'text-sky-400 bg-sky-500/10';
  return color;
}

/* ────────────────────────────────────────────
   ERD Node positions (fixed layout)
   ──────────────────────────────────────────── */
const INITIAL_POSITIONS: Record<string, { x: number; y: number }> = {
  users: { x: 80, y: 160 },
  refresh_tokens: { x: 520, y: 40 },
  audit_logs: { x: 520, y: 340 },
  passkeys: { x: 80, y: 480 },
  oauth_accounts: { x: 520, y: 560 },
};

/* ────────────────────────────────────────────
   Component
   ──────────────────────────────────────────── */
export function DatabaseInspectorView({
  user,
  rawToken,
  isStandaloneSuperAdminMode = false,
  onBackToGateway,
  onNotifyToast,
}: DatabaseInspectorViewProps) {
  const isSuperAdmin = user?.role === 'SuperAdmin' || isStandaloneSuperAdminMode;
  const currentOrgName = user?.organization || 'None';
  const [targetOrg, setTargetOrg] = useState<string>(isStandaloneSuperAdminMode ? 'ALL' : currentOrgName);
  const [availableOrgs, setAvailableOrgs] = useState<Array<{ name: string; slug: string }>>([]);

  // Sync targetOrg if current workspace organization changes
  useEffect(() => {
    if (!isStandaloneSuperAdminMode && user?.organization) {
      setTargetOrg(user.organization);
    }
  }, [user?.organization, isStandaloneSuperAdminMode]);

  // View: 'data' = table data browser, 'schema' = ERD visualizer
  const [viewMode, setViewMode] = useState<'data' | 'schema'>(isStandaloneSuperAdminMode ? 'schema' : 'data');

  // Load available organizations list for SuperAdmin
  useEffect(() => {
    (async () => {
      try {
        const data = await fetchOrganizationsApi();
        if (data?.organizations) {
          setAvailableOrgs(data.organizations.filter((o) => o.name !== 'None'));
        }
      } catch {}
    })();
  }, []);

  // Schema + data state
  const [tables, setTables] = useState<TableDef[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('users');
  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [rowsLoading, setRowsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [copiedCell, setCopiedCell] = useState<string | null>(null);

  // ERD interactive state
  const [nodePositions, setNodePositions] = useState(INITIAL_POSITIONS);
  const [zoomLevel, setZoomLevel] = useState(0.85);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [dragNode, setDragNode] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [hoveredRelation, setHoveredRelation] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  /* ── Load schema ── */
  useEffect(() => {
    (async () => {
      try {
        setIsLoading(true);
        const data = await fetchDatabaseTelemetryApi(rawToken, targetOrg);
        if (data?.tables) setTables(data.tables);
      } catch (err) {
        console.warn('Failed to load schema:', err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [rawToken, targetOrg]);

  /* ── Load rows when table, view or target org changes ── */
  useEffect(() => {
    if (viewMode !== 'data') return;
    let cancelled = false;
    setRowsLoading(true);
    fetchTableRowsApi(selectedTable, rawToken, targetOrg)
      .then((data) => { if (!cancelled) setRows(data.rows || []); })
      .catch(() => { if (!cancelled) setRows([]); })
      .finally(() => { if (!cancelled) setRowsLoading(false); });
    return () => { cancelled = true; };
  }, [selectedTable, viewMode, rawToken, targetOrg]);

  const activeTableDef = tables.find((t) => t.name === selectedTable);
  const filteredTables = tables.filter((t) => t.name.toLowerCase().includes(searchQuery.toLowerCase()));

  /* ── Refresh data ── */
  const handleRefresh = useCallback(async () => {
    setRowsLoading(true);
    try {
      const [schema, rowData] = await Promise.all([
        fetchDatabaseTelemetryApi(rawToken, targetOrg),
        fetchTableRowsApi(selectedTable, rawToken, targetOrg),
      ]);
      if (schema?.tables) {
        setTables(schema.tables);
        if (!schema.tables.some((t: TableDef) => t.name === selectedTable) && schema.tables.length > 0) {
          setSelectedTable(schema.tables[0].name);
        }
      }
      setRows(rowData.rows || []);
      onNotifyToast('Database Synced', `Re-synced PostgreSQL schema & ${selectedTable} rows.`, 'success');
    } catch {
      onNotifyToast('Sync Error', 'Could not reload database schema or row data.', 'error');
    } finally {
      setRowsLoading(false);
    }
  }, [selectedTable, rawToken, targetOrg, onNotifyToast]);

  /* ── SSE Real-Time Stream Auto-Sync ── */
  useEffect(() => {
    const sseUrl = `${API_BASE_URL}/telemetry/stream`;
    let eventSource: EventSource | null = null;
    let pollInterval: NodeJS.Timeout | null = null;

    try {
      eventSource = new EventSource(sseUrl);
      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'db_mutation') {
            fetchDatabaseTelemetryApi(rawToken, targetOrg).then((schema) => {
              if (schema?.tables) setTables(schema.tables);
            });
            fetchTableRowsApi(selectedTable, rawToken, targetOrg).then((rowData) => {
              if (rowData?.rows) setRows(rowData.rows);
            });
          }
        } catch {}
      };
    } catch {}

    pollInterval = setInterval(() => {
      fetchDatabaseTelemetryApi(rawToken, targetOrg).then((schema) => {
        if (schema?.tables) setTables(schema.tables);
      });
      if (viewMode === 'data') {
        fetchTableRowsApi(selectedTable, rawToken, targetOrg).then((rowData) => {
          if (rowData?.rows) setRows(rowData.rows);
        });
      }
    }, 4000);

    return () => {
      if (eventSource) eventSource.close();
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [rawToken, targetOrg, selectedTable, viewMode]);

  /* ── Copy cell ── */
  const handleCopyCell = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedCell(key);
    setTimeout(() => setCopiedCell(null), 1500);
  };

  /* ── Export CSV ── */
  const handleExportCSV = () => {
    if (!rows || rows.length === 0) {
      onNotifyToast('Export Warning', 'No rows available to export', 'warning');
      return;
    }
    const headers = Object.keys(rows[0]).join(',');
    const csvLines = rows.map((r) =>
      Object.values(r)
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[headers, ...csvLines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedTable}_export.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotifyToast('CSV Downloaded', `Exported ${rows.length} rows from ${selectedTable}`, 'success');
  };

  /* ────────────────────────────────────────────
     ERD – Pan / Zoom / Drag
     ──────────────────────────────────────────── */
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (dragNode) return;
    setIsPanning(true);
    setPanStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
  };
  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (isPanning && !dragNode) {
      setPanOffset({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
    }
    if (dragNode && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const currentCanvasX = (e.clientX - rect.left - panOffset.x) / zoomLevel;
      const currentCanvasY = (e.clientY - rect.top - panOffset.y) / zoomLevel;

      setNodePositions((prev) => ({
        ...prev,
        [dragNode]: {
          x: currentCanvasX - dragOffset.x,
          y: currentCanvasY - dragOffset.y,
        },
      }));
    }
  };
  const handleCanvasMouseUp = () => {
    setIsPanning(false);
    setDragNode(null);
  };
  const handleNodeMouseDown = (e: React.MouseEvent, tableName: string) => {
    e.stopPropagation();
    setSelectedTable(tableName);
    if (!canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const mouseXInCanvas = (e.clientX - rect.left - panOffset.x) / zoomLevel;
    const mouseYInCanvas = (e.clientY - rect.top - panOffset.y) / zoomLevel;
    const nodePos = nodePositions[tableName] || { x: 0, y: 0 };

    setDragOffset({
      x: mouseXInCanvas - nodePos.x,
      y: mouseYInCanvas - nodePos.y,
    });
    setDragNode(tableName);
  };
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoomLevel((z) => Math.max(0.4, Math.min(1.6, z - e.deltaY * 0.001)));
  };
  const resetView = () => {
    setZoomLevel(0.85);
    setPanOffset({ x: 0, y: 0 });
    setNodePositions(INITIAL_POSITIONS);
  };

  /* ── ERD relation lines ── */
  const NODE_W = 340;
  const getRelationLines = () => {
    const lines: { from: string; to: string; fromCol: string; toCol: string; onDelete: string }[] = [];
    tables.forEach((t) => {
      t.foreignKeys?.forEach((fk) => {
        lines.push({
          from: fk.referencesTable,
          to: t.name,
          fromCol: fk.referencesColumn,
          toCol: fk.column,
          onDelete: fk.onDelete,
        });
      });
    });
    return lines;
  };

  const getNodeRowHeight = (tableName: string) => {
    const t = tables.find((tb) => tb.name === tableName);
    return t ? 42 + t.columns.length * 28 : 120;
  };

  /* ────────────────────────────────────────────
     RENDER
     ──────────────────────────────────────────── */
  return (
    <div className={`flex ${isStandaloneSuperAdminMode ? 'h-screen p-4 sm:p-8 flex-col space-y-4' : 'h-[calc(100vh-7rem)]'} w-full bg-[#050505] font-mono`}>
      {isStandaloneSuperAdminMode && (
        <div className="max-w-7xl mx-auto w-full flex items-center justify-between border-b border-white/10 pb-4 shrink-0">
          <div className="flex items-center space-x-3">
            <BrandLogo size={28} />
            <span className="font-serif italic font-semibold text-lg text-[#E5E5E5]">DeployCore</span>
            <span className="text-[10px] font-mono text-[#3ECF8E] bg-[#3ECF8E]/10 border border-[#3ECF8E]/30 px-2 py-0.5 rounded">
              👑 SuperAdmin Master Database ERD Inspector
            </span>
          </div>

          {onBackToGateway && (
            <button
              onClick={onBackToGateway}
              className="px-3.5 py-1.5 bg-[#151515] hover:bg-white/10 text-xs font-mono font-semibold text-[#E5E5E5] border border-white/10 transition-colors flex items-center space-x-2"
            >
              <ArrowLeft className="w-4 h-4 text-[#C5A059]" />
              <span>← Back to Organization Gateway</span>
            </button>
          )}
        </div>
      )}

      <div className="flex flex-1 overflow-hidden w-full max-w-7xl mx-auto border border-white/10">
        {/* ═══════════ SIDEBAR ═══════════ */}
      <aside className="w-[260px] min-w-[260px] bg-[#080808] border-r border-white/10 flex flex-col">
        {/* Sidebar Header */}
        <div className="p-3 border-b border-white/10 space-y-2.5">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-md bg-[#3ECF8E]/10 flex items-center justify-center">
              <Database className="w-4 h-4 text-[#3ECF8E]" />
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <h2 className="text-[13px] font-semibold text-[#EDEDED] tracking-tight">Database ERD</h2>
                <span className="inline-flex items-center space-x-1 text-[9px] font-mono text-[#3ECF8E] bg-[#3ECF8E]/10 border border-[#3ECF8E]/30 px-1.5 py-0.2 rounded">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3ECF8E] animate-pulse"></span>
                  <span>LIVE</span>
                </span>
              </div>
              <p className="text-[10px] text-[#888888]">PostgreSQL 16 • SSE Auto-Sync</p>
            </div>
          </div>

          {/* Tenant Database Isolation Badge / SuperAdmin Master Switcher */}
          {isSuperAdmin ? (
            <div className="space-y-1">
              <label className="text-[10px] text-[#C5A059] flex items-center space-x-1 font-mono">
                <Crown className="w-3 h-3" />
                <span>SuperAdmin Master Database Selector</span>
              </label>
              <select
                value={targetOrg}
                onChange={(e) => setTargetOrg(e.target.value)}
                className="w-full bg-[#121212] border border-[#C5A059]/40 px-2 py-1 text-[11px] text-[#C5A059] font-mono focus:outline-none"
              >
                <option value="ALL">👑 All Cluster Databases (Master View)</option>
                {availableOrgs.map((org) => (
                  <option key={org.name} value={org.name}>
                    db_{org.name.toLowerCase().replace(/\s+/g, '_')}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="bg-[#050505] border border-white/10 p-2 space-y-1">
              <span className="text-[10px] text-[#3ECF8E] font-semibold flex items-center space-x-1">
                <Lock className="w-3 h-3 text-[#3ECF8E]" />
                <span>Dedicated Database: db_{currentOrgName.toLowerCase().replace(/\s+/g, '_')}</span>
              </span>
              <p className="text-[9px] text-[#888888]">
                Isolated tenant DB. Tables & records of other organizations are hidden.
              </p>
            </div>
          )}

          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-[9px] text-[#666]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tables..."
              className="w-full bg-[#050505] border border-white/10 rounded-md pl-8 pr-3 py-[7px] text-[11px] text-[#EDEDED] placeholder-[#666] focus:outline-none focus:border-[#3ECF8E]/50 transition-colors"
            />
          </div>
        </div>

        {/* View Toggle */}
        <div className="px-3 pt-3 pb-2 flex items-center space-x-1">
          <button
            onClick={() => setViewMode('data')}
            className={`flex-1 py-[6px] rounded-md text-[11px] font-medium transition-all flex items-center justify-center space-x-1.5 ${
              viewMode === 'data'
                ? 'bg-[#3ECF8E]/15 text-[#3ECF8E] border border-[#3ECF8E]/30'
                : 'text-[#888888] hover:text-[#EDEDED] hover:bg-white/5'
            }`}
          >
            <Rows3 className="w-3.5 h-3.5" />
            <span>Table Data</span>
          </button>
          <button
            onClick={() => setViewMode('schema')}
            className={`flex-1 py-[6px] rounded-md text-[11px] font-medium transition-all flex items-center justify-center space-x-1.5 ${
              viewMode === 'schema'
                ? 'bg-[#3ECF8E]/15 text-[#3ECF8E] border border-[#3ECF8E]/30'
                : 'text-[#888888] hover:text-[#EDEDED] hover:bg-white/5'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Schema</span>
          </button>
        </div>

        {/* Table list label */}
        <div className="px-3 pt-1 pb-1.5">
          <span className="text-[10px] font-semibold text-[#555] uppercase tracking-wider">Tables</span>
        </div>

        {/* Table list */}
        <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
          {isLoading ? (
            <div className="px-3 py-8 text-center text-[11px] text-[#555]">Loading schema...</div>
          ) : filteredTables.length === 0 ? (
            <div className="px-3 py-8 text-center text-[11px] text-[#555]">No tables found.</div>
          ) : (
            filteredTables.map((t) => {
              const isActive = selectedTable === t.name;
              const color = TABLE_COLORS[t.name] || '#888';
              return (
                <button
                  key={t.name}
                  onClick={() => setSelectedTable(t.name)}
                  className={`w-full px-2.5 py-2 rounded-md text-left transition-all flex items-center justify-between group ${
                    isActive
                      ? 'bg-white/10 text-[#EDEDED]'
                      : 'text-[#888888] hover:text-[#EDEDED] hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div
                      className="w-5 h-5 rounded flex items-center justify-center text-[11px] shrink-0"
                      style={{ backgroundColor: color + '18', color }}
                    >
                      <Table className="w-3 h-3" />
                    </div>
                    <span className="text-[12px] truncate">{t.name}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-[10px] text-[#888888] font-mono tabular-nums">{t.rowCount}</span>
                    {isActive && <ChevronRight className="w-3 h-3 text-[#888888]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Sidebar footer */}
        <div className="p-3 border-t border-white/10 text-[10px] text-[#888888] flex items-center justify-between">
          <span>{tables.length} tables</span>
          <span className="text-[#3ECF8E]">●</span>
        </div>
      </aside>

      {/* ═══════════ MAIN CONTENT ═══════════ */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* ─── DATA VIEW ─── */}
        {viewMode === 'data' && activeTableDef && (
          <>
            {/* Data toolbar */}
            <div className="h-11 px-4 border-b border-white/10 bg-[#080808] flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-3">
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] text-[#555]">public.</span>
                  <h3 className="text-[13px] font-semibold text-[#EDEDED]">{activeTableDef.name}</h3>
                </div>
                <div className="h-4 w-px bg-[#2a2a2a]" />
                <div className="flex items-center space-x-1.5 text-[11px] text-[#666]">
                  <Columns3 className="w-3 h-3" />
                  <span>{activeTableDef.columns.length} cols</span>
                </div>
                <div className="flex items-center space-x-1.5 text-[11px] text-[#666]">
                  <Rows3 className="w-3 h-3" />
                  <span>{rows.length} rows</span>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={handleExportCSV}
                  className="flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-[11px] text-[#3ECF8E] hover:bg-[#3ECF8E]/10 border border-[#3ECF8E]/30 transition-all font-medium"
                >
                  <Download className="w-3 h-3" />
                  <span>Export CSV</span>
                </button>

                <button
                  onClick={handleRefresh}
                  className="flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-[11px] text-[#888888] hover:text-[#EDEDED] bg-[#050505] hover:bg-white/10 border border-white/10 transition-all"
                >
                  <RefreshCw className={`w-3 h-3 ${rowsLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Column type strip */}
            <div className="px-4 py-2 border-b border-white/10 bg-[#050505] flex items-center space-x-4 overflow-x-auto shrink-0">
              {activeTableDef.columns.map((col) => (
                <div
                  key={col.name}
                  className="flex items-center space-x-1.5 shrink-0 text-[10px]"
                >
                  {col.primaryKey && <Key className="w-3 h-3 text-amber-400" />}
                  {col.foreignKey && <Link2 className="w-3 h-3 text-violet-400" />}
                  <span className="text-[#aaa]">{col.name}</span>
                  <span className={`px-1.5 py-0.5 rounded ${typeBadge(col.type)}`}>{col.type}</span>
                  {col.isUnique && <span className="text-[#3ECF8E]">UQ</span>}
                </div>
              ))}
            </div>

            {/* Data grid */}
            <div className="flex-1 overflow-auto bg-[#050505]">
              {rowsLoading ? (
                <div className="flex items-center justify-center h-full text-[12px] text-[#888888]">
                  <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                  Querying {selectedTable}...
                </div>
              ) : rows.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-[12px] text-[#888888] space-y-2">
                  <Rows3 className="w-8 h-8 text-[#333]" />
                  <span>No records in <span className="text-[#EDEDED] font-semibold">{selectedTable}</span></span>
                </div>
              ) : (
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-[#080808] border-b border-white/10">
                      <th className="px-3 py-2 text-[10px] text-[#888888] font-medium w-10 text-center">#</th>
                      {activeTableDef.columns.map((col) => (
                        <th key={col.name} className="px-3 py-2 text-[10px] text-[#888888] font-medium whitespace-nowrap">
                          <div className="flex items-center space-x-1.5">
                            {col.primaryKey && <Key className="w-2.5 h-2.5 text-amber-400" />}
                            {col.foreignKey && <Link2 className="w-2.5 h-2.5 text-violet-400" />}
                            <span>{col.name}</span>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, rowIdx) => (
                      <tr
                        key={rowIdx}
                        className="border-b border-white/5 hover:bg-white/[0.03] transition-colors group"
                      >
                        <td className="px-3 py-[7px] text-center text-[10px] text-[#666] tabular-nums">{rowIdx + 1}</td>
                        {activeTableDef.columns.map((col) => {
                          const camelKey = col.name.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
                          let val = row[camelKey] ?? row[col.name];
                          let displayVal = '';
                          if (val === null || val === undefined) displayVal = 'NULL';
                          else if (val instanceof Date || (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)))
                            displayVal = new Date(val).toLocaleString();
                          else if (typeof val === 'boolean') displayVal = val ? 'true' : 'false';
                          else displayVal = String(val);

                          const isNull = val === null || val === undefined;
                          const isMasked = displayVal === '••••••••';
                          const isUuid = col.type === 'uuid' && !isNull && !isMasked;
                          const cellKey = `${rowIdx}_${col.name}`;

                          return (
                            <td
                              key={col.name}
                              className="px-3 py-[7px] max-w-[260px] relative group/cell"
                            >
                              <div className="flex items-center space-x-1.5">
                                {isNull ? (
                                  <span className="text-[#555] italic">NULL</span>
                                ) : isMasked ? (
                                  <span className="text-[#888888] flex items-center space-x-1">
                                    <EyeOff className="w-3 h-3 text-[#666]" />
                                    <span>••••••••</span>
                                  </span>
                                ) : typeof val === 'boolean' ? (
                                  <span className={val ? 'text-[#3ECF8E]' : 'text-[#888888]'}>
                                    {displayVal}
                                  </span>
                                ) : isUuid ? (
                                  <span className="text-violet-400 truncate font-mono text-[10px]">{displayVal.slice(0, 8)}...{displayVal.slice(-4)}</span>
                                ) : (
                                  <span className="text-[#ccc] truncate">{displayVal}</span>
                                )}

                                {!isNull && !isMasked && (
                                  <button
                                    onClick={() => handleCopyCell(displayVal, cellKey)}
                                    className="opacity-0 group-hover/cell:opacity-100 p-0.5 rounded text-[#666] hover:text-[#EDEDED] transition-all"
                                    title="Copy"
                                  >
                                    {copiedCell === cellKey ? (
                                      <Check className="w-3 h-3 text-[#3ECF8E]" />
                                    ) : (
                                      <Copy className="w-2.5 h-2.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Status bar */}
            <div className="h-7 px-4 border-t border-white/10 bg-[#080808] flex items-center justify-between text-[10px] text-[#888888] shrink-0">
              <span>
                {rows.length} row{rows.length !== 1 ? 's' : ''} fetched
                {rows.length >= 100 && ' (limited to 100)'}
              </span>
              <span className="flex items-center space-x-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#3ECF8E] inline-block" />
                <span>Connected</span>
              </span>
            </div>
          </>
        )}

        {/* ─── SCHEMA / ERD VIEW ─── */}
        {viewMode === 'schema' && (
          <>
            {/* ERD toolbar */}
            <div className="h-11 px-4 border-b border-white/10 bg-[#080808] flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2 text-[12px]">
                <GitBranch className="w-4 h-4 text-[#3ECF8E]" />
                <span className="text-[#EDEDED] font-semibold">Schema Visualizer</span>
                <span className="text-[#888888]">• {tables.length} tables</span>
              </div>

              <div className="flex items-center space-x-1">
                <button
                  onClick={() => setZoomLevel((z) => Math.max(0.4, z - 0.1))}
                  className="p-1.5 rounded text-[#888888] hover:text-[#EDEDED] hover:bg-white/5 transition-colors"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] text-[#888888] w-10 text-center tabular-nums font-mono">{Math.round(zoomLevel * 100)}%</span>
                <button
                  onClick={() => setZoomLevel((z) => Math.min(1.6, z + 0.1))}
                  className="p-1.5 rounded text-[#888888] hover:text-[#EDEDED] hover:bg-white/5 transition-colors"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <div className="w-px h-4 bg-white/10 mx-1" />
                <button
                  onClick={resetView}
                  className="p-1.5 rounded text-[#888888] hover:text-[#EDEDED] hover:bg-white/5 transition-colors"
                  title="Reset View"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* ERD Canvas */}
            <div
              ref={canvasRef}
              className="flex-1 overflow-hidden relative select-none"
              style={{
                cursor: isPanning ? 'grabbing' : dragNode ? 'grabbing' : 'grab',
                background: `
                  radial-gradient(circle at 1px 1px, rgba(255,255,255,0.12) 1px, transparent 0)
                `,
                backgroundSize: '24px 24px',
                backgroundColor: '#050505',
              }}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={handleCanvasMouseUp}
              onWheel={handleWheel}
            >
              {/* Transform group */}
              <div
                style={{
                  transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
                  transformOrigin: '0 0',
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '1200px',
                  height: '1200px',
                }}
              >
                {/* SVG Relations */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ overflow: 'visible' }}>
                  <defs>
                    <marker id="arrowGreen" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 0 L 10 5 L 0 10 z" fill="#3ECF8E" />
                    </marker>
                  </defs>
                  {getRelationLines().map((line, i) => {
                    const fromPos = nodePositions[line.from];
                    const toPos = nodePositions[line.to];
                    if (!fromPos || !toPos) return null;

                    // Find which row index the FK column is in the target table
                    const targetTable = tables.find((t) => t.name === line.to);
                    const fkIndex = targetTable?.columns.findIndex((c) => c.name === line.toCol) ?? 1;
                    // From the source table PK (always row 0)
                    const fromX = fromPos.x + NODE_W;
                    const fromY = fromPos.y + 42 + 14; // header + first row center
                    const toX = toPos.x;
                    const toY = toPos.y + 42 + fkIndex * 28 + 14;

                    const isHovered = hoveredRelation === `${line.from}-${line.to}`;
                    const midX = (fromX + toX) / 2;

                    return (
                      <g
                        key={i}
                        onMouseEnter={() => setHoveredRelation(`${line.from}-${line.to}`)}
                        onMouseLeave={() => setHoveredRelation(null)}
                        style={{ pointerEvents: 'auto' }}
                      >
                        <path
                          d={`M ${fromX} ${fromY} C ${midX} ${fromY}, ${midX} ${toY}, ${toX} ${toY}`}
                          fill="none"
                          stroke={isHovered ? '#3ECF8E' : '#333'}
                          strokeWidth={isHovered ? 2.5 : 1.5}
                          markerEnd="url(#arrowGreen)"
                          className="transition-all duration-200"
                        />
                        {/* Invisible wider hitbox for easier hovering */}
                        <path
                          d={`M ${fromX} ${fromY} C ${midX} ${fromY}, ${midX} ${toY}, ${toX} ${toY}`}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={12}
                        />
                        {isHovered && (
                          <text
                            x={midX}
                            y={Math.min(fromY, toY) - 8}
                            textAnchor="middle"
                            fill="#3ECF8E"
                            fontSize="10"
                            fontFamily="monospace"
                          >
                            {line.fromCol} → {line.toCol} ({line.onDelete})
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* Table Nodes */}
                {tables.map((t) => {
                  const pos = nodePositions[t.name];
                  if (!pos) return null;
                  const color = TABLE_COLORS[t.name] || '#888';
                  const isSelected = selectedTable === t.name;

                  return (
                    <div
                      key={t.name}
                      data-erd-node
                      className="absolute select-none"
                      style={{
                        left: pos.x,
                        top: pos.y,
                        width: NODE_W,
                      }}
                      onMouseDown={(e) => handleNodeMouseDown(e, t.name)}
                    >
                      <div
                        className={`rounded-lg border shadow-xl overflow-hidden transition-all ${
                          isSelected
                            ? 'border-[#3ECF8E]/60 shadow-[#3ECF8E]/10'
                            : 'border-[#2a2a2a] hover:border-[#444]'
                        }`}
                        style={{ backgroundColor: '#141414' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTable(t.name);
                        }}
                      >
                        {/* Node header */}
                        <div
                          className="px-3 py-2.5 flex items-center justify-between cursor-grab active:cursor-grabbing"
                          style={{
                            background: `linear-gradient(135deg, ${color}12 0%, transparent 60%)`,
                            borderBottom: `1px solid ${color}25`,
                          }}
                        >
                          <div className="flex items-center space-x-2">
                            <div
                              className="w-5 h-5 rounded flex items-center justify-center text-[11px]"
                              style={{ backgroundColor: color + '20', color }}
                            >
                              <Table className="w-3 h-3" />
                            </div>
                            <span className="text-[12px] font-semibold text-[#EDEDED]">{t.name}</span>
                          </div>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1a1a1a] text-[#888]">
                            {t.rowCount} rows
                          </span>
                        </div>

                        {/* Columns */}
                        <div className="text-[11px]">
                          {t.columns.map((col, idx) => {
                            const isPk = col.primaryKey;
                            const isFk = !!col.foreignKey;
                            return (
                              <div
                                key={col.name}
                                className={`px-3 py-1 flex items-center justify-between border-b border-[#1e1e1e] last:border-b-0 ${
                                  isPk ? 'bg-amber-500/5' : isFk ? 'bg-violet-500/5' : 'hover:bg-[#1a1a1a]'
                                }`}
                              >
                                <div className="flex items-center space-x-2">
                                  {isPk && <Key className="w-3 h-3 text-amber-400 shrink-0" />}
                                  {isFk && <Link2 className="w-3 h-3 text-violet-400 shrink-0" />}
                                  {!isPk && !isFk && <Minus className="w-3 h-3 text-[#333] shrink-0" />}
                                  <span className={`${isPk ? 'text-amber-300 font-semibold' : isFk ? 'text-violet-300' : 'text-[#aaa]'}`}>
                                    {col.name}
                                  </span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  {col.isUnique && (
                                    <span className="text-[9px] text-[#3ECF8E] bg-[#3ECF8E]/10 px-1 rounded">UQ</span>
                                  )}
                                  {isFk && (
                                    <span className="text-[9px] text-violet-400 bg-violet-500/10 px-1 rounded">FK</span>
                                  )}
                                  <span className={`text-[10px] ${typeBadge(col.type)} px-1.5 py-0.5 rounded`}>
                                    {col.type.replace('timestamp with time zone', 'timestamptz')}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>
          </>
        )}
      </div>
      </div>
    </div>
  );
}
