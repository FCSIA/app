'use client';

import { ArrowLeft, ExternalLink, Share } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import Lightbox, {
  PLUGIN_ZOOM,
  useController,
  useLightboxState,
} from 'yet-another-react-lightbox';
import Counter from 'yet-another-react-lightbox/plugins/counter';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import 'yet-another-react-lightbox/plugins/counter.css';
import { useTouchPrimary } from '@/hooks/use-touch-primary';
import { useToast } from '@/hooks/use-toast';
import { canShareFile, shareFile, shareUrl } from '@/lib/share';
import { AnimatedGif } from '@/components/media/animated-gif';
import { isGifAttachment } from '~/apps/shared/chat/gifs';
import { formatWebAttachmentSize } from '~/apps/shared/chat/attachments';

declare module 'yet-another-react-lightbox' {
  interface SlideTypes {
    gif: { type: 'gif'; src: string; alt: string };
  }
}

export type ViewerImage = {
  /** Attachment id when the image belongs to a channel message. */
  id?: string;
  src: string;
  fileName: string;
  mimeType?: string;
  size?: number | null;
};

// Each image is fetched once when it comes on screen, so Share can hand the
// file itself to the share sheet inside the tap. Until it arrives, or where
// the fetch fails, Share falls back to the link.
const imageFiles = new Map<string, File | null>();
const imageFilesLoading = new Map<string, AbortController>();
const MAX_SHARE_CACHE_BYTES = 32 * 1024 * 1024;

function prefetchImageFile(image: ViewerImage | undefined) {
  for (const [src, controller] of imageFilesLoading) {
    if (src !== image?.src) {
      controller.abort();
      imageFilesLoading.delete(src);
    }
  }
  if (!image || imageFiles.has(image.src) || imageFilesLoading.has(image.src))
    return;
  const controller = new AbortController();
  imageFilesLoading.set(image.src, controller);
  void fetch(image.src, { signal: controller.signal })
    .then((response) => (response.ok ? response.blob() : null))
    .then((blob) =>
      blob
        ? new File([blob], image.fileName, {
            type: image.mimeType || blob.type || 'image/png',
          })
        : null,
    )
    .catch(() => null)
    .then((file) => {
      if (controller.signal.aborted) return;
      imageFiles.set(image.src, file);
      let bytes = [...imageFiles.values()].reduce(
        (total, entry) => total + (entry?.size ?? 0),
        0,
      );
      while (imageFiles.size > 8 || bytes > MAX_SHARE_CACHE_BYTES) {
        const oldest = imageFiles.keys().next().value!;
        bytes -= imageFiles.get(oldest)?.size ?? 0;
        imageFiles.delete(oldest);
      }
      if (imageFilesLoading.get(image.src) === controller)
        imageFilesLoading.delete(image.src);
    });
}

function viewerImageType(image: ViewerImage) {
  const extension = /\.([a-z0-9]{1,8})$/i.exec(image.fileName.trim());
  if (extension) return extension[1].toUpperCase();
  const subtype = image.mimeType
    ?.split(';', 1)[0]
    .split('/')[1]
    ?.trim()
    .replace(/^x-/, '');
  return subtype ? subtype.toUpperCase() : 'Image';
}

function viewerImageMeta(image: ViewerImage) {
  return [viewerImageType(image), formatWebAttachmentSize(image.size)]
    .filter(Boolean)
    .join(' · ');
}

function ViewerHeaderButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-white/90 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/80 active:bg-white/15 [&_svg]:size-5 [&_svg]:shrink-0"
    >
      {children}
    </button>
  );
}

function ViewerHeaderLeft({ images }: { images: ViewerImage[] }) {
  const { close } = useController();
  const { currentIndex } = useLightboxState();
  const image = images[currentIndex];
  if (!image) return null;

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <ViewerHeaderButton label="Close viewer" onClick={close}>
        <ArrowLeft aria-hidden="true" />
      </ViewerHeaderButton>
      <span
        className="min-w-0 truncate text-sm font-medium text-white"
        title={image.fileName}
      >
        {image.fileName}
      </span>
    </div>
  );
}

function ViewerHeaderMeta({ images }: { images: ViewerImage[] }) {
  const { currentIndex } = useLightboxState();
  const image = images[currentIndex];
  const meta = image ? viewerImageMeta(image) : '';
  if (!meta) return null;

  return (
    <span className="shrink-0 whitespace-nowrap text-xs text-white/75">
      {meta}
    </span>
  );
}

function ShareImageButton({ images }: { images: ViewerImage[] }) {
  const { currentIndex } = useLightboxState();
  const image = images[currentIndex];
  const { toast } = useToast();

  if (!image) return null;

  return (
    <ViewerHeaderButton
      label="Share"
      onClick={() => {
        // Decided synchronously: the share sheet needs the tap's activation.
        const file = imageFiles.get(image.src);
        const sharing =
          file && canShareFile(file)
            ? shareFile(file, { title: image.fileName })
            : shareUrl({ title: image.fileName, url: image.src });
        sharing.then(
          (result) => {
            if (result === 'copied') toast({ title: 'Image link copied' });
          },
          () =>
            toast({
              title: "Couldn't share the image",
              variant: 'destructive',
            }),
        );
      }}
    >
      <Share aria-hidden="true" />
    </ViewerHeaderButton>
  );
}

function OpenOriginalButton({ images }: { images: ViewerImage[] }) {
  const { currentIndex } = useLightboxState();
  const image = images[currentIndex];
  if (!image) return null;
  return (
    <ViewerHeaderButton
      label="Open original"
      onClick={() => window.open(image.src, '_blank', 'noopener,noreferrer')}
    >
      <ExternalLink aria-hidden="true" />
    </ViewerHeaderButton>
  );
}

/**
 * Full-screen viewer for message and announcement images: swipe between the
 * conversation's images, pinch or double-tap to zoom, and pull down to close,
 * without leaving the app.
 */
export function ImageViewer({
  images,
  index,
  open,
  onClose,
  onIndexChange,
}: {
  images: ViewerImage[];
  index: number;
  open: boolean;
  onClose: () => void;
  onIndexChange?: (index: number) => void;
}) {
  const isTouchPrimary = useTouchPrimary();
  const single = images.length <= 1;
  useEffect(() => {
    if (!open) prefetchImageFile(undefined);
    return () => prefetchImageFile(undefined);
  }, [open]);

  return (
    <Lightbox
      open={open}
      close={onClose}
      index={index}
      slides={images.map((image) => ({
        src: image.src,
        alt: image.fileName,
        ...(isGifAttachment(image) ? { type: 'gif' as const } : {}),
      }))}
      plugins={single ? [Zoom] : [Zoom, Counter]}
      carousel={{ finite: true, preload: 1, padding: 0, spacing: 16 }}
      animation={{ fade: 200, swipe: 260, zoom: 220 }}
      controller={{ closeOnPullDown: true, closeOnBackdropClick: true }}
      on={{
        entering: () => prefetchImageFile(images[index]),
        view: ({ index: viewed }) => {
          prefetchImageFile(images[viewed]);
          onIndexChange?.(viewed);
        },
      }}
      zoom={{
        maxZoomPixelRatio: 3,
        scrollToZoom: true,
        supports: ['gif'],
        maxZoom: 8,
      }}
      toolbar={{
        buttons: [
          <ViewerHeaderLeft key="header-left" images={images} />,
          <ViewerHeaderMeta key="header-meta" images={images} />,
          PLUGIN_ZOOM,
          <ShareImageButton key="share" images={images} />,
          <OpenOriginalButton key="open" images={images} />,
        ],
      }}
      render={{
        slide: ({ slide, offset, rect }) =>
          slide.type === 'gif' ? (
            <AnimatedGif
              src={slide.src}
              name={slide.alt}
              active={offset === 0}
              maxHeight={rect.height}
              maxWidth={rect.width}
            />
          ) : undefined,
        // Touch has pinch; the zoom buttons are for pointers.
        buttonZoom: isTouchPrimary ? () => null : undefined,
        buttonPrev: single ? () => null : undefined,
        buttonNext: single ? () => null : undefined,
      }}
      labels={{
        Close: 'Close viewer',
        Previous: 'Previous image',
        Next: 'Next image',
      }}
      styles={{
        // Under the app's toasts, so a "copied" toast stays visible.
        root: {
          '--yarl__portal_zindex': 90,
          '--yarl__color_backdrop': 'rgb(0 0 0 / 0.94)',
          '--yarl__counter_top': 'auto',
          '--yarl__counter_bottom':
            'calc(env(safe-area-inset-bottom, 0px) + 12px)',
          '--yarl__counter_left':
            'calc(env(safe-area-inset-left, 0px) + 12px)',
        },
        // A full-width header: back and file name on the left, metadata and
        // actions on the right, clear of the status bar and notch.
        toolbar: {
          top: 0,
          right: 0,
          bottom: 'auto',
          left: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
          gap: 4,
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 4px)',
          paddingRight: 'calc(env(safe-area-inset-right, 0px) + 4px)',
          paddingBottom: 12,
          paddingLeft: 'calc(env(safe-area-inset-left, 0px) + 4px)',
          background:
            'linear-gradient(to bottom, rgb(0 0 0 / 0.72), rgb(0 0 0 / 0.35) 55%, transparent)',
        },
      }}
    />
  );
}
