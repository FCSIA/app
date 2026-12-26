"use client";

// Adapted from Fluid Functionalism's Radix ScrollArea, whose scrollbar stays
// mounted while content overflows and uses a lightweight opacity transition.
// Touch-primary devices use native overflow for platform momentum and physics.

import {
  memo,
  useCallback,
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ComponentRef,
  type PointerEventHandler,
  type ReactNode,
  type Ref,
  type UIEventHandler,
} from "react";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";

import { useTouchPrimary } from "@/hooks/use-touch-primary";
import { cn } from "@/lib/utils";
import { useShape } from "@/lib/shape-context";

const ScrollAreaContext = createContext(false);

// Radix's Viewport renders a <style> (it hides the native scrollbar) with a
// new `dangerouslySetInnerHTML` object each render, and React rewrites its
// innerHTML every time: each re-render of the area (a hover, a scroll, new
// children) replaced a stylesheet, and the next layout read restyled the
// whole page. The Viewport renders once instead (Fluid's fix): memoized, its
// only child one stable element that reads the real children from context,
// so content still updates and the Viewport (and its <style>) never
// re-renders.
const ViewportChildrenContext = createContext<ReactNode>(null);
function ViewportChildren() {
  return useContext(ViewportChildrenContext);
}
const viewportChildren = <ViewportChildren />;
const StableViewport = memo(
  forwardRef<HTMLDivElement, { className: string; onScroll: UIEventHandler<HTMLDivElement> }>(
    function StableViewport({ className, onScroll }, ref) {
      return (
        <ScrollAreaPrimitive.Viewport ref={ref} data-slot="scroll-area-viewport" onScroll={onScroll} className={className}>
          {viewportChildren}
        </ScrollAreaPrimitive.Viewport>
      );
    }
  )
);
const ScrollbarVisibleContext = createContext(true);
const SCROLL_LINGER_MS = 600;

/** Shades the side a horizontal area can still scroll toward. */
const SIDE_CUES = cn(
  "before:pointer-events-none before:absolute before:inset-y-0 before:left-[var(--pin-l,0px)] before:z-20 before:w-6 before:bg-linear-to-r before:from-(--scroll-cue-color) before:to-transparent before:opacity-0 before:transition-opacity data-more-left:before:opacity-100",
  "after:pointer-events-none after:absolute after:inset-y-0 after:right-[var(--pin-r,0px)] after:z-20 after:w-6 after:bg-linear-to-l after:from-(--scroll-cue-color) after:to-transparent after:opacity-0 after:transition-opacity data-more-right:after:opacity-100",
);

type ScrollAreaOrientation = "vertical" | "horizontal" | "both";

interface ScrollAreaProps
  extends ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root> {
  /** Which axes receive custom scrollbars. Defaults to `vertical`. */
  orientation?: ScrollAreaOrientation;
  /** Classes applied to the actual scrolling viewport. */
  viewportClassName?: string;
  /** Ref for consumers that need the actual scrolling viewport. */
  viewportRef?: Ref<HTMLDivElement>;
}

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) ref.current = value;
}

function updateViewportEdges(viewport: HTMLDivElement) {
  const atStart = viewport.scrollTop <= 1;
  const atEnd = viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 1;
  viewport.dataset.atScrollStart = String(atStart);
  viewport.dataset.atScrollEnd = String(atEnd);
  const root = viewport.parentElement;
  if (!root) return;
  root.toggleAttribute("data-more-below", !atEnd);
  root.toggleAttribute("data-more-left", viewport.scrollLeft > 1);
  root.toggleAttribute(
    "data-more-right",
    viewport.scrollLeft + viewport.clientWidth < viewport.scrollWidth - 1,
  );
}

const ScrollArea = forwardRef<
  ComponentRef<typeof ScrollAreaPrimitive.Root>,
  ScrollAreaProps
>(
  (
    {
      className,
      children,
      orientation = "vertical",
      onPointerEnter,
      onPointerLeave,
      scrollHideDelay,
      viewportClassName,
      viewportRef,
      ...props
    },
    ref,
  ) => {
    // Visibility timing is owned by the Fluid fade and scroll-linger state.
    void scrollHideDelay;

    const isTouchPrimary = useTouchPrimary();
    const [hovering, setHovering] = useState(false);
    const [scrolling, setScrolling] = useState(false);
    const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const internalViewportRef = useRef<HTMLDivElement | null>(null);

    useEffect(
      () => () => {
        if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      },
      [],
    );

    useEffect(() => {
      const viewport = internalViewportRef.current;
      if (!viewport) return;

      const update = () => updateViewportEdges(viewport);
      update();

      const resizeObserver = new ResizeObserver(update);
      resizeObserver.observe(viewport);
      if (viewport.firstElementChild instanceof HTMLElement) {
        resizeObserver.observe(viewport.firstElementChild);
      }

      const mutationObserver = new MutationObserver(update);
      mutationObserver.observe(viewport, {
        attributes: true,
        attributeFilter: ["hidden"],
        childList: true,
        subtree: true,
      });

      return () => {
        resizeObserver.disconnect();
        mutationObserver.disconnect();
      };
    }, [children, isTouchPrimary]);

    // Stable, so the memoized viewport below doesn't re-render for them.
    const viewportRefLatest = useRef(viewportRef);
    useEffect(() => {
      viewportRefLatest.current = viewportRef;
    });
    const setViewportRef = useCallback((node: HTMLDivElement | null) => {
      internalViewportRef.current = node;
      setRef(viewportRefLatest.current, node);
      if (node) requestAnimationFrame(() => updateViewportEdges(node));
    }, []);

    const handleScroll: UIEventHandler<HTMLDivElement> = useCallback((event) => {
      updateViewportEdges(event.currentTarget);
      setScrolling(true);
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(() => setScrolling(false), SCROLL_LINGER_MS);
    }, []);

    const handlePointerEnter: PointerEventHandler<HTMLDivElement> = (event) => {
      setHovering(true);
      onPointerEnter?.(event);
    };

    const handlePointerLeave: PointerEventHandler<HTMLDivElement> = (event) => {
      setHovering(false);
      onPointerLeave?.(event);
    };

    // The viewport takes keyboard focus (to scroll): its focus outline sits 1px
    // inside its edge, since the area's root clips whatever reaches outside.
    const viewportClasses = cn("size-full rounded-[inherit] focus-visible:outline-offset-[-1px]", viewportClassName);

    return (
      <ScrollAreaContext.Provider value={isTouchPrimary}>
        {isTouchPrimary ? (
          <div
            ref={ref}
            role="group"
            data-slot="scroll-area"
            aria-roledescription="scroll area"
            className={cn("relative overflow-hidden [--scroll-cue-color:rgb(0_0_0/0.11)] dark:[--scroll-cue-color:rgb(0_0_0/0.34)]", orientation !== "vertical" && SIDE_CUES, className)}
            {...props}
          >
            <div
              ref={setViewportRef}
              data-slot="scroll-area-viewport"
              tabIndex={0}
              className={cn(
                viewportClasses,
                orientation === "vertical" && "overflow-y-auto",
                orientation === "horizontal" && "overflow-x-auto",
                orientation === "both" && "overflow-auto",
              )}
              onScroll={handleScroll}
            >
              {children}
            </div>
          </div>
        ) : (
          <ScrollbarVisibleContext.Provider value={hovering || scrolling}>
            <ScrollAreaPrimitive.Root
              ref={ref}
              data-slot="scroll-area"
              type="always"
              className={cn("relative overflow-hidden [--scroll-cue-color:rgb(0_0_0/0.11)] dark:[--scroll-cue-color:rgb(0_0_0/0.34)]", orientation !== "vertical" && SIDE_CUES, className)}
              onPointerEnter={handlePointerEnter}
              onPointerLeave={handlePointerLeave}
              {...props}
            >
              <ViewportChildrenContext.Provider value={children}>
                <StableViewport
                  ref={setViewportRef}
                  className={cn(
                    viewportClasses,
                    // Radix's intrinsic table sizer prevents a vertical-only
                    // viewport from shrinking around a nested horizontal table.
                    // Horizontal/both viewports retain intrinsic content width.
                    orientation === "vertical" && "[&>div]:!block [&>div]:!min-w-0",
                  )}
                  onScroll={handleScroll}
                />
              </ViewportChildrenContext.Provider>
              {orientation !== "horizontal" ? <ScrollBar orientation="vertical" /> : null}
              {orientation !== "vertical" ? <ScrollBar orientation="horizontal" /> : null}
              {orientation === "both" ? <ScrollAreaPrimitive.Corner /> : null}
            </ScrollAreaPrimitive.Root>
          </ScrollbarVisibleContext.Provider>
        )}
      </ScrollAreaContext.Provider>
    );
  },
);

ScrollArea.displayName = "ScrollArea";

const ScrollBar = forwardRef<
  ComponentRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>,
  ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>
>(({ className, orientation = "vertical", ...props }, ref) => {
  const isTouchPrimary = useContext(ScrollAreaContext);
  const visible = useContext(ScrollbarVisibleContext);
  const shape = useShape();

  if (isTouchPrimary) return null;

  return (
    <ScrollAreaPrimitive.ScrollAreaScrollbar
      ref={ref}
      orientation={orientation}
      data-slot="scroll-area-scrollbar"
      data-visible={visible ? "" : undefined}
      className={cn(
        "group/scrollbar z-20 flex touch-none select-none",
        "pointer-events-none opacity-0 transition-opacity delay-160 duration-120 ease-out",
        "data-[visible]:pointer-events-auto data-[visible]:opacity-100 data-[visible]:delay-0 data-[visible]:duration-160",
        orientation === "vertical" && "h-full w-2.5",
        orientation === "horizontal" && "h-2.5 w-full flex-col",
        className,
      )}
      {...props}
    >
      <ScrollAreaPrimitive.ScrollAreaThumb
        data-slot="scroll-area-thumb"
        className={cn(
          "relative bg-[color-mix(in_oklab,currentColor_18%,transparent)] transition-[background-color,width,height] duration-160 ease-in-out",
          "group-hover/scrollbar:bg-[color-mix(in_oklab,currentColor_30%,transparent)] active:!bg-[color-mix(in_oklab,currentColor_40%,transparent)]",
          shape.bg,
          orientation === "vertical" &&
            "mx-auto my-1 w-1 -translate-x-0.5 group-hover/scrollbar:w-1.5",
          orientation === "horizontal" &&
            "mx-1 my-auto h-1 -translate-y-0.5 group-hover/scrollbar:h-1.5",
        )}
      />
    </ScrollAreaPrimitive.ScrollAreaScrollbar>
  );
});

ScrollBar.displayName = "ScrollBar";

export { ScrollArea, ScrollBar };
export type { ScrollAreaOrientation, ScrollAreaProps };
