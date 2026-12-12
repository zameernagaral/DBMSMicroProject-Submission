/**
 * src/components/query/SchemaBrowser.jsx
 *
 * Left-panel schema browser.
 * - Collapsible table list; each row shows columns with type + PK/FK badges
 * - Click table name  → inserts "table_name" into the editor
 * - Click "Preview"   → runs SELECT * FROM table LIMIT 10
 */
import { useState } from 'react';
import {
  ChevronRight, ChevronDown, Database, Key, Link,
  Eye, Plus,
} from 'lucide-react';

const TYPE_COLOR = {
  int: 'text-muted', bigint: 'text-muted', smallint: 'text-muted',
  tinyint: 'text-muted', decimal: 'text-muted', float: 'text-muted',
  double: 'text-muted',
  varchar: 'text-muted', text: 'text-muted', char: 'text-muted',
  enum: 'text-amber-400', set: 'text-amber-400',
  date: 'text-cyan', datetime: 'text-cyan', timestamp: 'text-cyan',
  boolean: 'text-muted', bool: 'text-muted',
};
function typeColor(t) {
  const base = t?.toLowerCase().split('(')[0];
  return TYPE_COLOR[base] || 'text-slate-400';
}
function shortType(t) {
  return t?.length > 18 ? t.slice(0, 17) + '…' : t;
}

export default function SchemaBrowser({ schema, onInsertTable, onPreview }) {
  const [open, setOpen] = useState({});   // { tableName: bool }

  if (!schema?.tables) {
    return (
      <div className="px-3 py-6 text-center text-sm text-slate-600 animate-pulse">
        Loading schema…
      </div>
    );
  }

  const toggle = (name) => setOpen(prev => ({ ...prev, [name]: !prev[name] }));

  return (
    <div className="space-y-0.5">
      {schema.tables.map(table => {
        const isOpen = !!open[table.name];
        const pkCols = table.columns.filter(c => c.isPK).map(c => c.name);

        return (
          <div key={table.name} className="rounded-md overflow-hidden">
            {/* Table row */}
            <div className="flex items-center gap-1 group">
              {/* Expand toggle */}
              <button
                type="button"
                onClick={() => toggle(table.name)}
                aria-expanded={isOpen}
                aria-label={`${isOpen?'Collapse':'Expand'} ${table.name} table columns`}
                className="flex items-center gap-1.5 flex-1 min-w-0 px-2 py-2 text-left text-sm font-bold
                  text-slate-300 hover:text-white hover:bg-white/[.04] rounded-md transition"
              >
                {isOpen
                  ? <ChevronDown size={11} className="text-muted shrink-0" />
                  : <ChevronRight size={11} className="text-slate-500 shrink-0" />
                }
                <Database size={11} className="text-muted shrink-0" />
                <span className="truncate">{table.name}</span>
                <span className="ml-auto font-mono text-sm text-slate-600 shrink-0">
                  {table.columns.length}
                </span>
              </button>

              {/* Action buttons — appear on hover */}
              <div className="flex items-center gap-1 pr-1 shrink-0">
                {/* Insert table name into editor */}
                <button
                  type="button"
                  title="Insert table name into editor"
                  aria-label={`Insert ${table.name} into editor`}
                  onClick={() => onInsertTable(table.name)}
                  className="rounded-lg p-1 text-muted hover:text-ink hover:bg-bg transition"
                >
                  <Plus size={11} />
                </button>
                {/* Preview */}
                <button
                  type="button"
                  title={`SELECT * FROM ${table.name} LIMIT 10`}
                  aria-label={`Preview rows from ${table.name}`}
                  onClick={() => onPreview(table.name)}
                  className="rounded-lg p-1 text-muted hover:text-ink hover:bg-bg transition"
                >
                  <Eye size={11} />
                </button>
              </div>
            </div>

            {/* Column list */}
            {isOpen && (
              <div className="ml-4 border-l border-line/50 pl-3 pb-2 space-y-0">
                {table.columns.map(col => (
                  <div
                    key={col.name}
                    className="flex items-center gap-1.5 py-[3px] text-sm"
                  >
                    {/* PK badge */}
                    {col.isPK && (
                      <Key size={9} className="text-amber-400 shrink-0" title="Primary Key" />
                    )}
                    {/* FK badge */}
                    {col.fkTable && !col.isPK && (
                      <Link size={9} className="text-cyan shrink-0" title={`FK → ${col.fkTable}.${col.fkColumn}`} />
                    )}
                    {/* Normal column indent */}
                    {!col.isPK && !col.fkTable && (
                      <span className="w-[9px] shrink-0" />
                    )}

                    <span className="text-slate-300 font-mono truncate max-w-[90px]" title={col.name}>
                      {col.name}
                    </span>
                    <span className={`font-mono ml-auto shrink-0 ${typeColor(col.type)}`}
                      title={col.type}>
                      {shortType(col.type)}
                    </span>
                    {col.nullable && (
                      <span className="text-slate-600 shrink-0" aria-label="Nullable" title="Nullable">?</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
