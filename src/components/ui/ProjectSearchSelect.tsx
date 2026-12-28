"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { formatPropertyType, type PropertyType } from "@/lib/property-type";

export interface ProjectSearchOption {
  id: string;
  name: string;
  area: string;
  propertyType?: PropertyType;
}

export function formatProjectOptionLabel(
  project: Pick<ProjectSearchOption, "name" | "area">
): string {
  const area = project.area.trim();
  return area ? `${project.name} (${area})` : project.name;
}

export function filterProjectsByQuery<T extends ProjectSearchOption>(
  projects: readonly T[],
  query: string
): T[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [...projects];

  return projects.filter((project) => {
    const typeLabel = project.propertyType
      ? formatPropertyType(project.propertyType)
      : "";
    const haystack = `${project.name} ${project.area} ${typeLabel}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

export interface ProjectSearchSelectProps {
  id: string;
  projects: readonly ProjectSearchOption[];
  value: string;
  onChange: (projectId: string) => void;
  disabled?: boolean;
  loading?: boolean;
  placeholder?: string;
  emptyLabel?: string;
  loadingLabel?: string;
  invalid?: boolean;
}

interface PopoverPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function ProjectSearchSelect({
  id,
  projects,
  value,
  onChange,
  disabled = false,
  loading = false,
  placeholder = "Pilih atau cari properti...",
  emptyLabel = "Belum ada properti",
  loadingLabel = "Memuat daftar properti...",
  invalid = false,
}: ProjectSearchSelectProps) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<PopoverPosition | null>(null);

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === value) ?? null,
    [projects, value]
  );

  const filteredProjects = useMemo(
    () => filterProjectsByQuery(projects, searchQuery),
    [projects, searchQuery]
  );

  const safeActiveIndex =
    activeIndex >= 0 && activeIndex < filteredProjects.length
      ? activeIndex
      : -1;

  const isDisabled = disabled || loading;

  const computePosition = useCallback((): PopoverPosition | null => {
    const el = rootRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const spaceBelow = viewportHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const flipUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(
      140,
      Math.min(260, (flipUp ? spaceAbove : spaceBelow) - 44)
    );

    if (flipUp) {
      return {
        bottom: Math.max(8, viewportHeight - rect.top + 6),
        left: rect.left,
        width: rect.width,
        maxHeight,
      };
    }

    return {
      top: Math.max(8, rect.bottom + 6),
      left: rect.left,
      width: rect.width,
      maxHeight,
    };
  }, []);

  const openDropdown = useCallback(() => {
    if (isDisabled) return;
    setPosition(computePosition());
    setSearchQuery("");
    const currentIdx = projects.findIndex((p) => p.id === value);
    setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
    setOpen(true);
  }, [computePosition, isDisabled, projects, value]);

  const closeDropdown = useCallback(() => {
    setOpen(false);
    setSearchQuery("");
    setActiveIndex(-1);
  }, []);

  const selectProject = useCallback(
    (projectId: string) => {
      onChange(projectId);
      closeDropdown();
      inputRef.current?.blur();
    },
    [closeDropdown, onChange]
  );

  useEffect(() => {
    if (!open) return;

    let rafId = 0;
    const updatePos = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const next = computePosition();
        if (next) setPosition(next);
      });
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (rootRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      closeDropdown();
    };

    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open, computePosition, closeDropdown]);

  useEffect(() => {
    if (!open || safeActiveIndex < 0) return;
    optionRefs.current[safeActiveIndex]?.scrollIntoView({
      block: "nearest",
    });
  }, [open, safeActiveIndex]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isDisabled) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openDropdown();
        return;
      }
      if (filteredProjects.length === 0) return;
      setActiveIndex((prev) =>
        prev < filteredProjects.length - 1 ? prev + 1 : 0
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openDropdown();
        return;
      }
      if (filteredProjects.length === 0) return;
      setActiveIndex((prev) =>
        prev > 0 ? prev - 1 : filteredProjects.length - 1
      );
      return;
    }

    if (event.key === "Enter") {
      if (!open) return;
      event.preventDefault();
      const target =
        filteredProjects[safeActiveIndex] ??
        (filteredProjects.length === 1 ? filteredProjects[0] : null);
      if (target) {
        selectProject(target.id);
      }
      return;
    }

    if (event.key === "Escape") {
      if (!open) return;
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation?.();
      closeDropdown();
      inputRef.current?.blur();
    }
  };

  const displayValue = open
    ? searchQuery
    : loading
      ? loadingLabel
      : selectedProject
        ? formatProjectOptionLabel(selectedProject)
        : "";

  const inputPlaceholder = open
    ? "Ketik nama, daerah, atau kategori properti..."
    : projects.length === 0
      ? emptyLabel
      : placeholder;

  const activeOptionId =
    open && safeActiveIndex >= 0
      ? `${listboxId}-opt-${safeActiveIndex}`
      : undefined;

  return (
    <div ref={rootRef} className="relative w-full min-w-0">
      <div
        className={`bento-input flex items-center gap-1.5 !pr-1.5 ${
          invalid ? "!border-[#B91C1C]" : ""
        } ${isDisabled ? "opacity-60 cursor-not-allowed" : "cursor-text"}`}
        onClick={() => {
          if (isDisabled) return;
          if (!open) openDropdown();
          inputRef.current?.focus();
        }}
      >
        {open ? (
          <Search
            size={15}
            aria-hidden="true"
            className="shrink-0 text-[var(--vk-color-muted)]"
          />
        ) : null}
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          aria-invalid={invalid || undefined}
          disabled={isDisabled}
          value={displayValue}
          placeholder={inputPlaceholder}
          onFocus={() => {
            if (!open) openDropdown();
          }}
          onBlur={(e) => {
            const next = e.relatedTarget as Node | null;
            if (next && rootRef.current?.contains(next)) return;
            if (next && popoverRef.current?.contains(next)) return;
            closeDropdown();
          }}
          onChange={(e) => {
            if (!open) {
              setPosition(computePosition());
              setOpen(true);
            }
            setSearchQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="w-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[14px] text-[var(--vk-color-text)] placeholder:text-[var(--vk-color-muted)] focus:outline-none disabled:cursor-not-allowed"
        />
        {open && searchQuery.length > 0 ? (
          <button
            type="button"
            aria-label="Hapus pencarian properti"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              setSearchQuery("");
              setActiveIndex(0);
              inputRef.current?.focus();
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-[var(--vk-color-muted)] transition-colors hover:bg-[var(--vk-color-surface-alt)] hover:text-[var(--vk-color-text)] cursor-pointer"
          >
            <X size={14} aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          tabIndex={-1}
          disabled={isDisabled}
          aria-label={open ? "Tutup daftar properti" : "Buka daftar properti"}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            if (isDisabled) return;
            if (open) {
              closeDropdown();
              inputRef.current?.blur();
            } else {
              openDropdown();
              inputRef.current?.focus();
            }
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-[var(--vk-color-muted)] transition-colors hover:bg-[var(--vk-color-surface-alt)] hover:text-[var(--vk-color-text)] cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`transition-transform duration-150 ${
              open ? "rotate-180" : "rotate-0"
            }`}
          />
        </button>
      </div>

      {open && position && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popoverRef}
              className="fixed z-[1200] overflow-hidden rounded-xl border border-[var(--vk-color-border)] bg-[var(--vk-color-bg)] shadow-[var(--vk-shadow-2)]"
              style={{
                top: position.top,
                bottom: position.bottom,
                left: position.left,
                width: position.width,
              }}
            >
              <div
                id={listboxId}
                role="listbox"
                aria-label="Daftar properti"
                className="overflow-y-auto overscroll-contain p-1.5"
                style={{ maxHeight: position.maxHeight }}
              >
                {projects.length === 0 ? (
                  <p className="px-3 py-3 text-center text-[13px] text-[var(--vk-color-muted)]">
                    {emptyLabel}
                  </p>
                ) : filteredProjects.length === 0 ? (
                  <p className="px-3 py-3 text-center text-[13px] text-[var(--vk-color-muted)]">
                    Properti &ldquo;{searchQuery.trim()}&rdquo; tidak ditemukan.
                  </p>
                ) : (
                  filteredProjects.map((project, idx) => {
                    const isSelected = project.id === value;
                    const isActive = idx === safeActiveIndex;
                    return (
                      <button
                        key={project.id}
                        ref={(node) => {
                          optionRefs.current[idx] = node;
                        }}
                        id={`${listboxId}-opt-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => selectProject(project.id)}
                        className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border-0 px-3 py-2 text-left transition-colors duration-120 cursor-pointer ${
                          isSelected
                            ? "bg-[var(--vk-color-primary-soft)] text-[var(--vk-color-primary-text)]"
                            : isActive
                              ? "bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-text)]"
                              : "bg-transparent text-[var(--vk-color-text)] hover:bg-[var(--vk-color-surface-alt)]"
                        }`}
                      >
                        <span className="min-w-0 flex-1 truncate text-[13.5px]">
                          <span className="font-semibold">{project.name}</span>
                          {project.area.trim() ? (
                            <span
                              className={`ml-1.5 text-[12.5px] ${
                                isSelected
                                  ? "opacity-85"
                                  : "text-[var(--vk-color-muted)]"
                              }`}
                            >
                              ({project.area.trim()})
                            </span>
                          ) : null}
                        </span>
                        {project.propertyType ? (
                          <span
                            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold leading-none ${
                              isSelected
                                ? "bg-white/60 text-[var(--vk-color-primary-text)] dark:bg-black/25"
                                : "bg-[var(--vk-color-surface-alt)] text-[var(--vk-color-muted)] border border-[var(--vk-color-border)]"
                            }`}
                          >
                            {formatPropertyType(project.propertyType)}
                          </span>
                        ) : null}
                        {isSelected ? (
                          <Check
                            size={15}
                            aria-hidden="true"
                            className="shrink-0"
                          />
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
              {projects.length > 6 ? (
                <div className="border-t border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3 py-1.5 text-[11.5px] text-[var(--vk-color-muted)]">
                  Menampilkan {filteredProjects.length} dari {projects.length}{" "}
                  properti
                </div>
              ) : null}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

