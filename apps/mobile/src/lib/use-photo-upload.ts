import { useState } from "react";
import { uploadImage, type SelectedImage } from "@/lib/staged-image";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

/** What the app is doing right now. `progress` is a percentage, when it is known. */
export type WorkStep = { label: string; progress?: number };

type UploadTarget<Intent> = { uploadUrl: string; uploadIntentId: Intent };

/** Uploads photos and says which step is under way, so a slow connection never looks stuck. */
export function usePhotoUpload() {
  const [step, setStep] = useState<WorkStep | null>(null);

  async function uploadPhotos<Intent, Result>(
    images: readonly SelectedImage[],
    getTarget: () => Promise<UploadTarget<Intent>>,
    finalize: (uploaded: { storageId: Id<"_storage">; uploadIntentId: Intent }) => Promise<Result>,
  ): Promise<Result[]> {
    if (!images.length) return [];
    const photos = images.length === 1 ? "photo" : `${images.length} photos`;
    const sent = images.map(() => 0);
    const showSent = () =>
      setStep({ label: `Uploading ${photos}`, progress: Math.round((sent.reduce((sum, part) => sum + part, 0) / sent.length) * 100) });
    showSent();
    const uploaded = await Promise.all(
      images.map(async (image, index) =>
        uploadImage(image, await getTarget(), (fraction) => {
          sent[index] = fraction;
          showSent();
        }),
      ),
    );
    setStep({ label: `Checking ${photos}` });
    return Promise.all(uploaded.map(finalize));
  }

  return { step, setStep, uploadPhotos };
}
