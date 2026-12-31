import React, { useEffect, useRef } from 'react';
import type { ConfirmationAction } from '../types/youtube';
import { Trash2, Send, Pencil, MessageSquareReply } from 'lucide-react';

interface ConfirmActionModalProps {
  action: ConfirmationAction | null;
  isSubmitting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  action,
  isSubmitting,
  onConfirm,
  onCancel,
}) => {
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (action) {
      setTimeout(() => confirmBtnRef.current?.focus(), 40);
    }
  }, [action]);

  if (!action) return null;

  let title = '';
  let description = '';
  let confirmLabel = 'Confirm';
  let isDestructive = false;
  let Icon = Send;

  switch (action.type) {
    case 'post_comment':
      title = 'Post comment to YouTube?';
      description = `Your comment will be posted publicly on "${action.videoTitle}" using your signed-in Google account.`;
      confirmLabel = 'Post Comment';
      Icon = Send;
      break;
    case 'reply_comment':
      title = `Reply to ${action.parentAuthor}?`;
      description = `Your reply will be posted publicly in this thread on "${action.videoTitle}".`;
      confirmLabel = 'Post Reply';
      Icon = MessageSquareReply;
      break;
    case 'edit_comment':
      title = 'Save edited comment?';
      description = `This will update your existing public comment on "${action.videoTitle}".`;
      confirmLabel = 'Save Changes';
      Icon = Pencil;
      break;
    case 'delete_comment':
      title = 'Delete this comment?';
      description = `This permanently removes your comment from "${action.videoTitle}" on YouTube. This cannot be undone.`;
      confirmLabel = 'Delete Comment';
      isDestructive = true;
      Icon = Trash2;
      break;
  }

  return (
    <div
      data-tv-scope="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onCancel();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#111114] border border-white/10 p-6 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-start gap-4">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              isDestructive
                ? 'bg-[#450A0A] text-[#FCA5A5]'
                : 'bg-[#18181C] text-white'
            }`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <h2
              id="confirm-modal-title"
              className="font-display text-xl font-semibold text-white"
            >
              {title}
            </h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-4 max-h-48 overflow-y-auto">
          <p className="text-sm text-[#F4F4F5] whitespace-pre-wrap break-words leading-relaxed">
            {action.text}
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            data-tv-focusable
            disabled={isSubmitting}
            onClick={onCancel}
            className="px-5 py-2.5 rounded-lg bg-[#18181C] hover:bg-[#27272E] border border-white/10 text-sm font-medium text-[#E4E4E7] cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            data-tv-focusable
            disabled={isSubmitting}
            onClick={onConfirm}
            className={`px-5 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60 transition-colors ${
              isDestructive
                ? 'bg-[#DC2626] hover:bg-[#EF4444]'
                : 'bg-[#E11D2E] hover:bg-[#F43F5E]'
            }`}
          >
            {isSubmitting ? 'Sending...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
