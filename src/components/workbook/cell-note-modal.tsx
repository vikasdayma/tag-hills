"use client";

import React, { useState, useEffect } from "react";
import { StickyNote, Trash2, X, Check } from "lucide-react";

interface CellNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  cellRef: string;
  row: number;
  column: number;
  sheetId: string;
  initialNote?: string;
  onSaveNote: (note: string) => Promise<void> | void;
  onDeleteNote: () => Promise<void> | void;
}

export function CellNoteModal({
  isOpen,
  onClose,
  cellRef,
  initialNote = "",
  onSaveNote,
  onDeleteNote,
}: CellNoteModalProps) {
  const [note, setNote] = useState(initialNote);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setNote(initialNote || "");
    }
  }, [isOpen, initialNote]);

  if (!isOpen) return null;

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      await onSaveNote(note.trim());
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await onDeleteNote();
      setNote("");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-[#fffef0] border-2 border-amber-300 rounded-2xl w-full max-w-sm shadow-2xl p-5 space-y-4 animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-amber-200/80">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-amber-200 text-amber-900 flex items-center justify-center shadow-xs">
              <StickyNote className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold text-amber-950 uppercase tracking-wider">Cell Note</span>
                <span className="px-1.5 py-0.2 rounded bg-amber-200/70 text-amber-900 font-mono text-[11px] font-bold">
                  {cellRef}
                </span>
              </div>
              <p className="text-[10px] text-amber-800/80 mt-0.5">Static plain-text annotation (no replies/threads)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-amber-800/70 hover:text-amber-950 p-1 rounded-md hover:bg-amber-200/50 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Note Body */}
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <textarea
              autoFocus
              rows={4}
              placeholder={`Type static note for cell ${cellRef}...`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  handleSave();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  onClose();
                }
              }}
              className="w-full p-3 text-xs bg-white/90 border border-amber-300 rounded-xl text-slate-900 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 focus:outline-none resize-none font-sans shadow-inner placeholder-amber-900/40"
            />
            <div className="flex items-center justify-between mt-1 text-[10px] text-amber-800/70">
              <span>Press <kbd className="bg-amber-200/60 px-1 py-0.2 rounded font-mono">Ctrl+Enter</kbd> to save</span>
              <span>{note.length} characters</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-between pt-1 border-t border-amber-200/60">
            {initialNote ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="px-2.5 py-1.5 rounded-lg text-rose-700 hover:bg-rose-100/80 text-xs font-bold transition-colors flex items-center gap-1 disabled:opacity-50"
                title="Delete this note"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-900 hover:bg-amber-200/50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-amber-950 font-bold text-xs transition-all flex items-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{saving ? "Saving..." : "Save Note"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
