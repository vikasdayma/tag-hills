import React, { useState } from "react";
import { MessageSquare, Send, X, User } from "lucide-react";

interface CellCommentPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  cellRef: string;
  row: number;
  column: number;
  sheetId: string;
  workbookId: string;
  onSubmitComment: (content: string) => Promise<void>;
}

export function CellCommentPopover({
  isOpen,
  onClose,
  cellRef,
  onSubmitComment,
}: CellCommentPopoverProps) {
  const [content, setContent] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmitComment(content.trim());
      setContent("");
      onClose();
    } catch (err: any) {
      setSubmitError(err?.message || "Failed to post comment. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-xs p-4 animate-in fade-in">
      <div className="bg-white border border-[#e2e7ff] rounded-2xl w-full max-w-sm shadow-2xl p-4 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-[#e2e7ff]">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-[#e2e7ff] text-[#004ac6] flex items-center justify-center">
              <MessageSquare className="h-3.5 w-3.5" />
            </div>
            <div>
              <span className="text-xs font-bold text-[#131b2e] block">
                Add Comment for Cell <span className="text-[#004ac6] font-mono">{cellRef}</span>
              </span>
              <span className="text-[10px] text-[#505f76] block">💬 Discussion thread for team collaboration & task assignment</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[#737686] hover:text-[#131b2e] p-1 rounded-md hover:bg-[#f2f3ff]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitError && (
          <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-mono">
            {submitError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <textarea
            autoFocus
            rows={3}
            placeholder={`Type comment or instruction for cell ${cellRef}...`}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full p-2.5 text-xs bg-[#faf8ff] border border-[#c3c6d7] rounded-xl text-[#131b2e] focus:bg-white focus:border-[#004ac6] focus:outline-none resize-none"
          />

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#505f76] hover:bg-[#f2f3ff] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !content.trim()}
              className="px-3 py-1.5 rounded-lg bg-[#004ac6] text-white text-xs font-semibold hover:bg-[#003899] disabled:opacity-40 transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Send className="h-3 w-3" />
              <span>{isSubmitting ? "Posting..." : "Post Comment"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
