/**
 * src/components/query/SqlEditor.jsx
 *
 * CodeMirror 6 SQL editor — PostgreSQL dialect, light theme, autocomplete,
 * line numbers, keyboard shortcut (Ctrl/Cmd+Enter → run).
 *
 * Props:
 *   value       string        current SQL text
 *   onChange    fn(string)    called on every edit
 *   onRun       fn()          called by Ctrl/Cmd+Enter
 *   schema      { tables }    from /api/query/schema — used for autocomplete
 *   readOnly    bool          optional
 */
import { useEffect, useRef, useCallback } from 'react';
import { EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { defaultKeymap, historyKeymap, history, indentWithTab } from '@codemirror/commands';
import { bracketMatching, indentOnInput, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import { sql, PostgreSQL } from '@codemirror/lang-sql';
import { autocompletion, closeBrackets } from '@codemirror/autocomplete';

// The editor shares the application surface and semantic color tokens.
const arenaTheme = EditorView.theme({
  '&': { backgroundColor: 'var(--surface)', color: 'var(--ink)', fontSize: '15px', fontFamily: "'DM Mono', monospace" },
  '.cm-content': { caretColor: 'var(--accent)', padding: '12px 0', minHeight: '160px' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)' },
  '.cm-gutters': { backgroundColor: 'var(--bg)', color: 'var(--muted)', border: 'none', borderRight: '1px solid var(--line)', paddingRight: '8px' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--accent-wash)' },
  '.cm-activeLine': { backgroundColor: 'var(--accent-wash)' },
  '.cm-selectionBackground, ::selection': { backgroundColor: 'var(--accent-wash)' },
  '.cm-matchingBracket': { color: 'var(--ink)', outline: '1px solid var(--accent)' },
  '.tok-keyword': { color: 'var(--ink)', fontWeight: 'bold' },
  '.tok-string': { color: 'var(--status-completed-text)' },
  '.tok-number': { color: 'var(--status-registration-text)' },
  '.tok-comment': { color: 'var(--muted)', fontStyle: 'italic' },
  '.tok-operator': { color: 'var(--ink)' },
  '.tok-name': { color: 'var(--ink)' },
  '.tok-typeName': { color: 'var(--status-planned-text)' },
  '.cm-tooltip.cm-tooltip-autocomplete': { backgroundColor: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: '6px' },
  '.cm-completionLabel': { color: 'var(--ink)', fontSize: '14px' },
  '.cm-completionDetail': { color: 'var(--muted)', fontSize: '13px' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--accent-wash)', color: 'var(--ink)' },
}, { dark: false });

// ---------------------------------------------------------------------------
// Build schema-aware autocomplete source from /api/query/schema response
// ---------------------------------------------------------------------------
function buildSchemaCompletion(schema) {
  if (!schema?.tables) return {};
  const tables = {};
  for (const t of schema.tables) {
    tables[t.name] = t.columns.map(c => c.name);
  }
  return tables;
}

// ---------------------------------------------------------------------------
// SqlEditor component
// ---------------------------------------------------------------------------
export default function SqlEditor({ value, onChange, onRun, schema, readOnly = false }) {
  const editorRef = useRef(null);   // DOM node
  const viewRef   = useRef(null);   // EditorView instance
  const onRunRef  = useRef(onRun);
  const onChangeRef = useRef(onChange);

  // Keep refs in sync without recreating the editor
  useEffect(() => { onRunRef.current = onRun; }, [onRun]);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  // Build the editor once
  useEffect(() => {
    if (!editorRef.current || viewRef.current) return;

    const schemaForCM = buildSchemaCompletion(schema);

    const runKeymap = keymap.of([
      {
        key: 'Ctrl-Enter',
        mac: 'Cmd-Enter',
        run: () => { onRunRef.current?.(); return true; },
      },
    ]);

    const state = EditorState.create({
      doc: value ?? '',
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        sql({ dialect: PostgreSQL, schema: schemaForCM, upperCaseKeywords: true }),
        syntaxHighlighting(defaultHighlightStyle),
        autocompletion({ override: undefined }),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        runKeymap,
        arenaTheme,
        EditorView.contentAttributes.of({ 'aria-label': 'SQL query editor' }),
        EditorView.updateListener.of(update => {
          if (update.docChanged) {
            onChangeRef.current?.(update.state.doc.toString());
          }
        }),
        EditorState.readOnly.of(readOnly),
      ],
    });

    viewRef.current = new EditorView({ state, parent: editorRef.current });

    return () => {
      viewRef.current?.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally empty — build once

  // Sync external value changes (e.g. clicking a preset loads SQL into editor)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value ?? '' },
      });
    }
  }, [value]);

  return (
    <div
      ref={editorRef}
      className="min-h-[160px] overflow-auto rounded-b-2xl"
      style={{ maxHeight: '400px' }}
    />
  );
}
