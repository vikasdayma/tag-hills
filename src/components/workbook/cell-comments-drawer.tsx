import React, { useState } from "react";
import {
  MessageSquare,
  CheckCircle2,
  Trash2,
  CornerDownRight,
  Send,
  X,
  User,
  Clock,
  ExternalLink,
  ChevronRight,
  Filter,
} from "lucide-react";

export interface CellCommentItem {
  id: string;
  workbookId: string;
  sheetId: string;
  row: number;
  column: number;
  cellRef: string;
  content: string;
  authorId: string;
  authorName: string;
  authorRole?: string;
  resolved: boolean;
  resolvedAt?: string;
  resolvedBy?: string;
  parentId?: string;
  createdAt: string;
  updatedAt: string;
  replies?: CellCommentItem[];
}

interface CellCommentsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  comments: CellCommentItem[];
  workbookId: string;
  activeSheetId?: string;
  currentUserId?: string;
  onAddReply: (parentId: string, content: string) => Promise<void>;
  onToggleResolve: (commentId: string, currentResolved: boolean) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onSelectCell?: (sheetId: string, row: number, column: number) => void;
}

export function CellCommentsDrawer({
  isOpen,
  onClose,
  comments,
  workbookId,
  activeSheetId,
  currentUserId,
  onAddReply,
  onToggleResolve,
  onDeleteComment,
  onSelectCell,
}: CellCommentsDrawerProps) {
  const [replyInputs, setReplyInputs] = useState<Record<string, string>>({});
  const [submittingReply, setSubmittingReply] = useState<Record<string, boolean>>({});
  const [filterState, setFilterState] = useState<"all" | "open" | "resolved">("open");

  if (!isOpen) return null;

  const filteredComments = comments.filter((c) => {
    if (filterState === "open") return !c.resolved;
    if (filterState === "resolved") return c.resolved;
    return true;
  });

  const handleReplySubmit = async (parentId: string) => {
    const text = (replyInputs[parentId] || "").trim();
    if (!text) return;

    setSubmittingReply((prev) => ({ ...prev, [parentId]: true }));
    try {
      await onAddReply(parentId, text);
      setReplyInputs((prev) => ({ ...prev, [parentId]: "" }));
    } finally {
      setSubmittingReply((prev) => ({ ...prev, [parentId]: false }));
    }
  };

  return (
    <aside className="fixed top-0 right-0 h-full w-96 bg-white border-l border-[#e2e7ff] shadow-2xl z-50 flex flex-col animate-in slide-in-from-right duration-200">
      {/* Header */}
      <div className="p-4 border-b border-[#e2e7ff] bg-[#faf8ff] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[#e2e7ff] text-[#004ac6] flex items-center justify-center">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#131b2e]">Cell Comments</h2>
            <p className="text-[11px] text-[#505f76]">{comments.length} discussion threads</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-[#737686] hover:text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
          title="Close Comments Sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="px-4 py-2 bg-white border-b border-[#e2e7ff] flex items-center gap-1.5">
        <button
          onClick={() => setFilterState("open")}
          className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
            filterState === "open"
              ? "bg-[#004ac6] text-white"
              : "bg-[#f2f3ff] text-[#505f76] hover:bg-[#e2e7ff]"
          }`}
        >
          Open ({comments.filter((c) => !c.resolved).length})
        </button>
        <button
          onClick={() => setFilterState("resolved")}
          className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
            filterState === "resolved"
              ? "bg-[#004ac6] text-white"
              : "bg-[#f2f3ff] text-[#505f76] hover:bg-[#e2e7ff]"
          }`}
        >
          Resolved ({comments.filter((c) => c.resolved).length})
        </button>
        <button
          onClick={() => setFilterState("all")}
          className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
            filterState === "all"
              ? "bg-[#004ac6] text-white"
              : "bg-[#f2f3ff] text-[#505f76] hover:bg-[#e2e7ff]"
          }`}
        >
          All ({comments.length})
        </button>
      </div>

      {/* Thread List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#f8f9ff]">
        {filteredComments.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-[#737686]">
            <MessageSquare className="h-10 w-10 text-[#c3c6d7] mb-2" />
            <p className="text-xs font-semibold text-[#131b2e]">No {filterState} comments</p>
            <p className="text-[11px] text-[#737686] mt-0.5">
              Select any cell in the spreadsheet and click &quot;Add Comment&quot; in the toolbar to start a discussion.
            </p>
          </div>
        ) : (
          filteredComments.map((thread) => (
            <div
              key={thread.id}
              className={`rounded-xl border transition-all ${
                thread.resolved
                  ? "bg-slate-50 border-slate-200 opacity-75"
                  : "bg-white border-[#e2e7ff] shadow-sm hover:border-[#004ac6]"
              } p-3.5 space-y-3`}
            >
              {/* Card Top: Cell Ref Badge & Actions */}
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => onSelectCell?.(thread.sheetId, thread.row, thread.column)}
                  className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#e2e7ff] hover:bg-[#d0d8ff] text-[#004ac6] text-[11px] font-mono font-bold transition-colors"
                  title="Jump to this cell"
                >
                  <span>Cell {thread.cellRef}</span>
                  <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onToggleResolve(thread.id, thread.resolved)}
                    className={`p-1 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors ${
                      thread.resolved
                        ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                        : "text-[#505f76] hover:bg-[#f2f3ff] hover:text-emerald-700"
                    }`}
                    title={thread.resolved ? "Reopen comment thread" : "Mark as resolved"}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span className="text-[10px]">{thread.resolved ? "Resolved" : "Resolve"}</span>
                  </button>

                  <button
                    onClick={() => onDeleteComment(thread.id)}
                    className="p-1 rounded-md text-[#737686] hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    title="Delete discussion thread"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Author & Main Content */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <div className="w-5 h-5 rounded-full bg-[#004ac6] text-white flex items-center justify-center text-[10px] font-bold">
                      {thread.authorName.charAt(0).toUpperCase()}
                    </div>
                    <span className="font-bold text-[#131b2e]">{thread.authorName}</span>
                    {thread.authorRole && (
                      <span className="text-[10px] bg-[#f2f3ff] text-[#505f76] px-1.5 py-0.2 rounded font-mono">
                        {thread.authorRole}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#737686] flex items-center gap-1">
                    <Clock className="h-2.5 w-2.5" />
                    {(() => {
                      try {
                        const d = new Date(thread.createdAt);
                        return isNaN(d.getTime()) ? "Just now" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                      } catch {
                        return "Just now";
                      }
                    })()}
                  </span>
                </div>
                <p className="text-xs text-[#131b2e] whitespace-pre-wrap leading-relaxed pl-6">
                  {thread.content}
                </p>
              </div>

              {/* Nested Replies */}
              {thread.replies && thread.replies.length > 0 && (
                <div className="pl-6 pt-2 border-t border-[#e2e7ff] space-y-2.5">
                  {thread.replies.map((reply) => (
                    <div key={reply.id} className="space-y-1 bg-[#faf8ff] p-2 rounded-lg border border-[#e2e7ff]/60">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#131b2e]">{reply.authorName}</span>
                        <span className="text-[10px] text-[#737686]">
                          {(() => {
                            try {
                              const d = new Date(reply.createdAt);
                              return isNaN(d.getTime()) ? "Just now" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                            } catch {
                              return "Just now";
                            }
                          })()}
                        </span>
                      </div>
                      <p className="text-xs text-[#131b2e] whitespace-pre-wrap">{reply.content}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Reply Input Form */}
              {!thread.resolved && (
                <div className="pt-2 border-t border-[#e2e7ff]">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleReplySubmit(thread.id);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      placeholder="Reply to this thread..."
                      value={replyInputs[thread.id] || ""}
                      onChange={(e) =>
                        setReplyInputs((prev) => ({ ...prev, [thread.id]: e.target.value }))
                      }
                      className="flex-1 px-2.5 py-1 text-xs bg-[#faf8ff] border border-[#c3c6d7] rounded-lg text-[#131b2e] focus:bg-white focus:border-[#004ac6] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={submittingReply[thread.id] || !replyInputs[thread.id]?.trim()}
                      className="p-1.5 rounded-lg bg-[#004ac6] text-white hover:bg-[#003899] disabled:opacity-40 transition-colors"
                      title="Send reply"
                    >
                      <Send className="h-3 w-3" />
                    </button>
                  </form>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
