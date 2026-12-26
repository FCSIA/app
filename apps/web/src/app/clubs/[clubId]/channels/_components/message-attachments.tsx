'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import { FileText } from 'lucide-react';
import type { ViewerImage } from '@/components/media/image-viewer';
import type { ClubChannelMessage } from '@/components/clubs/types';
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from '@/components/ui/attachment';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import { AnimatedGif } from '@/components/media/animated-gif';
import { isGifAttachment } from '~/apps/shared/chat/gifs';
import { cn } from '@/lib/utils';
import {
  formatWebAttachmentSize,
  isWebPreviewableImage,
} from '~/apps/shared/chat/attachments';

type ClubChannelMessageAttachment = ClubChannelMessage['attachments'][number];

function getAttachmentDescription(attachment: ClubChannelMessageAttachment) {
  const extension = attachment.fileName.split('.').pop()?.trim().toUpperCase();
  return [
    extension || (isWebPreviewableImage(attachment.mimeType, attachment.fileName) ? 'Image' : 'File'),
    formatWebAttachmentSize(attachment.size),
  ]
    .filter(Boolean)
    .join(' · ');
}

// Loaded on first open, so the viewer costs the chat nothing until then.
export const ImageViewer = dynamic(
  () =>
    import('@/components/media/image-viewer').then(
      (module) => module.ImageViewer,
    ),
  { ssr: false },
);

export type ImageViewerRequest = { images: ViewerImage[]; index: number };

/**
 * Opens the channel's single image viewer. It lives outside the message rows,
 * so their gestures and context menu never see its events.
 */
export const ImageViewerContext = createContext<(request: ImageViewerRequest) => void>(
  () => {},
);

export function attachmentToViewerImage(
  attachment: ClubChannelMessageAttachment,
): ViewerImage {
  return {
    id: attachment._id,
    src: attachment.fileUrl,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    size: attachment.size,
  };
}

type ImageDimensions = { width: number; height: number };

const FALLBACK_IMAGE_DIMENSIONS: ImageDimensions = { width: 4, height: 3 };

function imageDimensions(
  width: number | undefined,
  height: number | undefined,
): ImageDimensions | null {
  if (
    width === undefined ||
    height === undefined ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }
  return { width, height };
}

function MessageImage({
  attachment,
  fillAvailableWidth = false,
  onOpenImage,
}: {
  attachment: ClubChannelMessageAttachment;
  fillAvailableWidth?: boolean;
  onOpenImage?: () => void;
}) {
  const href = attachment.fileUrl;
  const imageRef = useRef<HTMLImageElement>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [naturalDimensions, setNaturalDimensions] = useState<
    (ImageDimensions & { src: string }) | null
  >(null);
  const recordLoadedImage = useCallback(
    (image: HTMLImageElement) => {
      setLoadedSrc(href);
      if (image.naturalWidth > 0 && image.naturalHeight > 0) {
        setNaturalDimensions({
          src: href,
          width: image.naturalWidth,
          height: image.naturalHeight,
        });
      }
    },
    [href],
  );
  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) recordLoadedImage(image);
  }, [recordLoadedImage]);

  const loaded = loadedSrc === href;
  const knownDimensions =
    imageDimensions(attachment.width, attachment.height) ??
    (naturalDimensions?.src === href
      ? imageDimensions(naturalDimensions.width, naturalDimensions.height)
      : null);
  const dimensions = knownDimensions ?? FALLBACK_IMAGE_DIMENSIONS;
  const className = cn(
    'block max-w-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    fillAvailableWidth ? 'w-full' : 'w-fit',
  );
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imageRef}
      src={href}
      alt={attachment.fileName}
      width={dimensions.width}
      height={dimensions.height}
      onLoad={(event) => recordLoadedImage(event.currentTarget)}
      style={{ aspectRatio: `${dimensions.width} / ${dimensions.height}` }}
      className={cn(
        'block h-auto max-h-[min(60vh,32rem)] max-w-full rounded-xl object-contain',
        fillAvailableWidth ? 'w-full' : !knownDimensions && 'w-80',
        !loaded && 'bg-muted',
      )}
    />
  );

  if (!onOpenImage) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open ${attachment.fileName} in a new tab`}
        className={className}
      >
        {image}
      </a>
    );
  }

  return (
    <button
      type="button"
      aria-label={`View ${attachment.fileName}`}
      onClick={onOpenImage}
      className={className}
    >
      {image}
    </button>
  );
}

function MessageAttachmentCard({
  attachment,
  fillAvailableWidth = false,
  onOpenImage,
}: {
  attachment: ClubChannelMessageAttachment;
  fillAvailableWidth?: boolean;
  onOpenImage?: () => void;
}) {
  const href = attachment.fileUrl;

  if (isGifAttachment(attachment)) {
    return <AnimatedGif key={href} src={href} name={attachment.fileName} />;
  }

  if (isWebPreviewableImage(attachment.mimeType, attachment.fileName)) {
    return (
      <MessageImage
        attachment={attachment}
        fillAvailableWidth={fillAvailableWidth}
        onOpenImage={onOpenImage}
      />
    );
  }

  return (
    <Attachment
      size="sm"
      className={fillAvailableWidth ? 'w-full max-w-full' : 'max-w-72'}
    >
      <AttachmentMedia>
        <FileText />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{attachment.fileName}</AttachmentTitle>
        <AttachmentDescription>
          {getAttachmentDescription(attachment)}
        </AttachmentDescription>
      </AttachmentContent>
      <AttachmentTrigger
        asChild
        aria-label={`Open ${attachment.fileName} in a new tab`}
      >
        <a href={href} target="_blank" rel="noreferrer" />
      </AttachmentTrigger>
    </Attachment>
  );
}

export function MessageAttachments({
  attachments,
}: {
  attachments: ClubChannelMessageAttachment[];
}) {
  const openImageViewer = useContext(ImageViewerContext);
  if (attachments.length === 0) return null;

  // The viewer pages through this message's images, starting at the one tapped.
  const images = attachments.filter((attachment) =>
    isWebPreviewableImage(attachment.mimeType, attachment.fileName),
  );
  const openImage = (attachment: ClubChannelMessageAttachment) =>
    isWebPreviewableImage(attachment.mimeType, attachment.fileName)
      ? () =>
          openImageViewer({
            images: images.map(attachmentToViewerImage),
            index: images.findIndex((image) => image._id === attachment._id),
          })
      : undefined;

  if (attachments.length === 1) {
    const attachment = attachments[0];
    if (
      isWebPreviewableImage(attachment.mimeType, attachment.fileName) &&
      !isGifAttachment(attachment)
    ) {
      return (
        <div className="mt-2 max-w-full">
          <MessageAttachmentCard
            attachment={attachment}
            onOpenImage={openImage(attachment)}
          />
        </div>
      );
    }
    return (
      <AttachmentGroup className="mt-2 max-w-full gap-2 py-0">
        <MessageAttachmentCard
          attachment={attachment}
          onOpenImage={openImage(attachment)}
        />
      </AttachmentGroup>
    );
  }

  return (
    <MessageAttachmentGallery attachments={attachments} openImage={openImage} />
  );
}

function MessageAttachmentGallery({
  attachments,
  openImage,
}: {
  attachments: ClubChannelMessageAttachment[];
  openImage: (
    attachment: ClubChannelMessageAttachment,
  ) => (() => void) | undefined;
}) {
  return (
    // Swiping the gallery pages through attachments; it never starts a reply
    // or opens the club navigation.
    <section
      className="mt-2 max-w-full"
      aria-label={`${attachments.length} message attachments`}
      data-message-gallery
      data-swipe-navigation-ignore
    >
      <Carousel
        opts={{ align: 'start', containScroll: 'trimSnaps' }}
        className="max-w-full"
        aria-label="Message attachments"
      >
        <CarouselContent className="ml-0">
          {attachments.map((attachment, index) => (
            <CarouselItem
              key={attachment._id}
              // Own compositing layer per slide: iOS Safari otherwise can skip
              // painting an image that is translated into view.
              className="pl-0 [backface-visibility:hidden] [transform:translateZ(0)]"
              aria-label={`${index + 1} of ${attachments.length}: ${attachment.fileName}`}
            >
              <MessageAttachmentCard
                attachment={attachment}
                fillAvailableWidth
                onOpenImage={openImage(attachment)}
              />
            </CarouselItem>
          ))}
        </CarouselContent>

        {/* Inside the gallery: the default outside offset widened the chat
            past the screen and let it scroll sideways on phones. */}
        <CarouselPrevious
          aria-label="Previous attachment"
          className="left-2 bg-background/85 shadow-sm backdrop-blur disabled:hidden"
        />
        <CarouselNext
          aria-label="Next attachment"
          className="right-2 bg-background/85 shadow-sm backdrop-blur disabled:hidden"
        />
      </Carousel>
    </section>
  );
}
