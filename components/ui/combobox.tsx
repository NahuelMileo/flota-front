"use client";

import { Fragment, useId, useMemo, useRef, useState, type ReactElement } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { normalizeText } from "@/lib/normalize-text";
import { cn } from "@/lib/utils";

export type ComboboxOption = {
  label: string;
  value: string;
  /** Rótulo del grupo; se muestra una vez, cuando cambia respecto de la opción anterior. */
  group?: string;
};

export function Combobox({
  options,
  value,
  onValueChange,
  placeholder = "Seleccionar...",
  searchPlaceholder = "Buscar...",
  emptyMessage = "Sin resultados.",
  disabled,
  className,
  trigger,
}: {
  options: ComboboxOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  /** Reemplaza el botón con forma de campo (ej. los filtros de listado). */
  trigger?: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(
    () =>
      options.filter((o) =>
        normalizeText(o.label).includes(normalizeText(search.trim()))
      ),
    [options, search]
  );

  function choose(next: string) {
    onValueChange(next);
    setOpen(false);
  }

  // Con flechas, la opción activa tiene que quedar a la vista dentro de la lista.
  function scrollToIndex(index: number) {
    requestAnimationFrame(() => {
      listRef.current
        ?.querySelector<HTMLElement>(`[data-index="${index}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setSearch("");
          setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));
          requestAnimationFrame(() => {
            inputRef.current?.focus();
            scrollToIndex(Math.max(0, options.findIndex((o) => o.value === value)));
          });
        }
      }}
    >
      <PopoverTrigger
        render={
          trigger ?? <button
            type="button"
            disabled={disabled}
            className={cn(
              "flex h-9 w-full items-center justify-between rounded-lg border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
              !selected && "text-muted-foreground",
              className
            )}
          >
            <span className="truncate">
              {selected ? selected.label : placeholder}
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
          </button>
        }
      />
      <PopoverContent align="start" className="w-72 gap-0 p-0">
        <div className="border-b p-2">
          <Input
            ref={inputRef}
            placeholder={searchPlaceholder}
            value={search}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={filtered[activeIndex] ? `${listId}-${activeIndex}` : undefined}
            onChange={(e) => {
              setSearch(e.target.value);
              setActiveIndex(0);
              scrollToIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (filtered.length === 0) return;
                const step = e.key === "ArrowDown" ? 1 : -1;
                const next = (activeIndex + step + filtered.length) % filtered.length;
                setActiveIndex(next);
                scrollToIndex(next);
              } else if (e.key === "Enter" && filtered[activeIndex]) {
                e.preventDefault();
                choose(filtered[activeIndex].value);
              }
            }}
          />
        </div>
        <div ref={listRef} id={listId} role="listbox" className="max-h-64 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-2 py-4 text-center text-sm text-muted-foreground">
              {emptyMessage}
            </p>
          ) : (
            filtered.map((option, index) => (
              <Fragment key={option.value}>
              {!search.trim() && option.group && option.group !== filtered[index - 1]?.group && (
                <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground first:pt-0">
                  {option.group}
                </p>
              )}
              <button
                id={`${listId}-${index}`}
                data-index={index}
                type="button"
                role="option"
                aria-selected={option.value === value}
                tabIndex={-1}
                onClick={() => choose(option.value)}
                onMouseMove={() => setActiveIndex(index)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm",
                  index === activeIndex && "bg-accent text-accent-foreground"
                )}
              >
                <Check
                  className={cn(
                    "h-4 w-4 shrink-0",
                    option.value === value ? "opacity-100" : "opacity-0"
                  )}
                />
                <span className="truncate">{option.label}</span>
              </button>
              </Fragment>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
