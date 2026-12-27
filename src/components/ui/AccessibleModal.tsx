"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface AccessibleModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
  compactMobile?: boolean;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const openModalStack: string[] = [];
let bodyScrollLockCount = 0;
let savedHtmlOverflow = "";
let savedBodyOverflow = "";

export function AccessibleModal({
  open,
  onClose,
  title,
  children,
  footer,
  maxWidth = "480px",
  compactMobile = false,
  closeOnBackdropClick = true,
  closeOnEscape = true,
}: AccessibleModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closeOnEscapeRef = useRef(closeOnEscape);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    closeOnEscapeRef.current = closeOnEscape;
  }, [closeOnEscape]);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    openModalStack.push(titleId);
    if (bodyScrollLockCount === 0) {
      savedHtmlOverflow = document.documentElement.style.overflow;
      savedBodyOverflow = document.body.style.overflow;
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
    }
    bodyScrollLockCount += 1;
    window.dispatchEvent(new CustomEvent("vk:modal-lock", { detail: { delta: 1 } }));

    const focusTimer = window.setTimeout(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (dialog.contains(document.activeElement)) return;
      const firstInput = dialog.querySelector<HTMLElement>(
        "input:not([disabled]), textarea:not([disabled]), select:not([disabled])"
      );
      if (firstInput) {
        firstInput.focus();
        return;
      }
      const focusables = dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        dialog.focus();
      }
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (openModalStack[openModalStack.length - 1] !== titleId) return;
      if (event.key === "Escape") {
        if (closeOnEscapeRef.current) {
          event.preventDefault();
          onCloseRef.current();
        }
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      );
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey) {
        if (document.activeElement === first || document.activeElement === dialogRef.current) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      const stackIdx = openModalStack.lastIndexOf(titleId);
      if (stackIdx !== -1) {
        openModalStack.splice(stackIdx, 1);
      }
      bodyScrollLockCount = Math.max(0, bodyScrollLockCount - 1);
      if (bodyScrollLockCount === 0) {
        document.documentElement.style.overflow = savedHtmlOverflow;
        document.body.style.overflow = savedBodyOverflow;
      }
      window.dispatchEvent(new CustomEvent("vk:modal-lock", { detail: { delta: -1 } }));
      previousFocusRef.current?.focus();
    };
  }, [open, titleId]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`vk-modal vk-modal--open${compactMobile ? " vk-modal--compact" : ""}`}
      role="presentation"
      data-lenis-prevent=""
      data-lenis-prevent-wheel=""
      data-lenis-prevent-touch=""
      onMouseDown={(event) => {
        if (closeOnBackdropClick && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="vk-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-lenis-prevent=""
        data-lenis-prevent-wheel=""
        data-lenis-prevent-touch=""
        style={{ maxWidth }}
      >
        <div className="vk-modal-head">
          <h2 id={titleId} className="vk-modal-title">
            {title}
          </h2>
          <button
            type="button"
            className="vk-btn vk-btn--icon vk-btn--ghost shrink-0"
            onClick={onClose}
            aria-label="Tutup dialog"
          >
            <X aria-hidden="true" />
          </button>
        </div>
        <div
          className="vk-modal-body"
          data-lenis-prevent=""
          data-lenis-prevent-wheel=""
          data-lenis-prevent-touch=""
        >
          {children}
        </div>
        {footer ? <div className="vk-modal-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
}

