"use client";

import {
  createContext,
  useContext,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import { CARD_SURFACE_FOREGROUND } from "@/lib/surface-classes";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { shapeMap, useShape } from "@/lib/shape-context";
import { Badge } from "@/components/ui/badge";

/** Pointer dragging can cover a panel header while its named grip owns keyboard input. */
export const PanelHeaderDragContext = createContext<
  HTMLAttributes<HTMLDivElement> | undefined
>(undefined);

/**
 * A layout that remembers a panel's settled height can reserve it here. While
 * the panel is loading it holds exactly that height (its skeleton clips inside
 * the frame), so content below does not move when the data arrives.
 */
export const PanelReservedHeightContext = createContext<number | undefined>(
  undefined,
);

type PageFrameProps = {
  children: ReactNode;
  className?: string;
};

type PanelProps = {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  actions?: ReactNode;
  href?: string;
  /** Item total shown as a chip right after the title; hidden at 0. */
  count?: number;
  /** The total is a lower bound (the source stopped counting): "N+", shown even at 0. */
  countHasMore?: boolean;
  loading?: boolean;
  loadingRows?: number;
  flush?: boolean;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  tone?: "default" | "accent";
};

export function PageFrame({ children, className }: PageFrameProps) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[1580px] flex-col gap-4 pb-8 pt-2 sm:gap-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Panel({
  title,
  description,
  action,
  actions,
  href,
  count,
  countHasMore = false,
  loading = false,
  loadingRows = 3,
  flush = false,
  children,
  className,
  contentClassName,
  tone = "default",
}: PanelProps) {
  const shape = useShape();
  const dragProps = useContext(PanelHeaderDragContext);
  const reservedHeight = useContext(PanelReservedHeightContext);
  const heldHeight = loading && reservedHeight ? reservedHeight : undefined;
  // One title anatomy with or without a link: title, count chip, then (links
  // only) the chevron at the trailing edge. Links retain a larger touch target.
  const countBadge =
    count !== undefined && (count > 0 || countHasMore) ? (
      <Badge size="sm" className="shrink-0 tabular-nums">
        {count}
        {countHasMore ? "+" : ""}
      </Badge>
    ) : null;
  return (
    <section
      className={cn(
        "flex flex-col border [--panel-inset:1rem] sm:[--panel-inset:1.25rem]",
        shape === shapeMap.pill ? "rounded-2xl" : shape.container,
        // The group is inset 4px inside the 1px panel border.
        flush && (shape === shapeMap.pill
          ? "[--panel-card-radius:calc(var(--radius-2xl)-5px)]"
          : "[--panel-card-radius:calc(var(--radius-xl)-5px)]"),
        tone === "accent"
          ? "border-transparent bg-accent"
          : cn("bg-card", CARD_SURFACE_FOREGROUND),
        heldHeight && "overflow-hidden",
        className,
      )}
      style={heldHeight ? { height: heldHeight } : undefined}
      aria-busy={loading || undefined}
    >
      {title || description || action || actions ? (
        <div
          data-slot="panel-header"
          {...dragProps}
          className={cn(
            "flex items-center justify-between gap-3 px-(--panel-inset) pt-3 sm:pt-(--panel-inset)",
            dragProps && "cursor-grab touch-none active:cursor-grabbing",
          )}
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            {title ? (
              <h3 className="text-base font-semibold tracking-tight text-foreground">
                {href ? (
                  <Link
                    href={href}
                    className="flex min-h-8 items-center gap-2 rounded-sm focus-visible:outline focus-visible:outline-ring touch-target"
                  >
                    <span className="min-w-0 truncate">{title}</span>
                    {countBadge}
                    <ChevronRight
                      aria-hidden
                      className="ml-auto size-4 shrink-0 text-muted-foreground"
                    />
                  </Link>
                ) : (
                  <span className="flex min-h-8 items-center gap-2">
                    <span className="min-w-0 truncate">{title}</span>
                    {countBadge}
                  </span>
                )}
              </h3>
            ) : null}
            {description ? (
              <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          {actions || action ? (
            <div className="shrink-0">{actions ?? action}</div>
          ) : null}
        </div>
      ) : null}
      <div
        className={cn(
          "flex-1 p-(--panel-inset)",
          flush && "px-1 pb-1 pt-1 sm:pt-(--panel-inset)",
          contentClassName,
        )}
      >
        {loading ? (
          <div role="status" aria-label="Loading" className="flex flex-col">
            {/* Rows match an inline Card row: 60px tall, text at the row inset. */}
            {Array.from({ length: loadingRows }, (_, index) => (
              <div
                key={index}
                className={cn(
                  "flex h-15 flex-col justify-center gap-2",
                  flush && "px-4",
                )}
              >
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}
