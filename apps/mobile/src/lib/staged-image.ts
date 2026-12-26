import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { STAGED_IMAGE_TYPES_LABEL, isStagedImageType } from "~/apps/shared/limits";

export type SelectedImage = { uri: string; mimeType: string; name: string };

/** Opens the photo library. `problem` says why any chosen photo was left out. */
export async function pickImages({ limit, maxBytes }: { limit: number; maxBytes: number }) {
  const images: SelectedImage[] = [];
  let problem: string | null = null;
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: limit > 1,
    selectionLimit: limit,
    // Re-encodes iPhone HEIC photos as JPEG, which the server accepts.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    quality: 0.7,
  });
  for (const asset of result.assets ?? []) {
    const mimeType = asset.mimeType ?? "image/jpeg";
    if (!isStagedImageType(mimeType)) {
      problem = `Choose a ${STAGED_IMAGE_TYPES_LABEL} image`;
    } else if ((new File(asset.uri).size ?? 0) > maxBytes) {
      problem = `Each image must be ${Math.round(maxBytes / (1024 * 1024))} MB or smaller`;
    } else {
      images.push({ uri: asset.uri, mimeType, name: asset.fileName ?? "Attached image" });
    }
  }
  return { images, problem };
}

/** Sends a photo to an upload address and returns what the finalize actions need. */
export async function uploadImage<Intent>(
  image: SelectedImage,
  { uploadUrl, uploadIntentId }: { uploadUrl: string; uploadIntentId: Intent },
  /** Called with how much has been sent, from 0 to 1. */
  onProgress?: (fraction: number) => void,
) {
  const task = new File(image.uri).createUploadTask(uploadUrl, {
    httpMethod: "POST",
    headers: { "Content-Type": image.mimeType },
    mimeType: image.mimeType,
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) onProgress?.(Math.min(1, bytesSent / totalBytes));
    },
  });
  const response = await task.uploadAsync().finally(() => task.release());
  if (response.status < 200 || response.status >= 300) throw new Error("The image could not be uploaded.");
  const { storageId } = JSON.parse(response.body) as { storageId: Id<"_storage"> };
  return { storageId, uploadIntentId };
}
