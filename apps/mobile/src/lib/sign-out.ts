import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, Paths } from "expo-file-system";
import { Image } from "expo-image";
import { router } from "expo-router";
import { authClient } from "@/lib/auth-client";
import type { ConvexReactClient } from "@/lib/convex-react";
import { clearOfflineCache } from "@/lib/offline-cache";
import { unregisterStoredNativePushToken } from "@/lib/push";
import { isPrivateToAccount } from "@/lib/storage-keys";

/** Unsent messages, routes and photos belong to whoever was signed in, not to the phone. */
async function clearAccountData() {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter(isPrivateToAccount));
  await Promise.all([Image.clearMemoryCache(), Image.clearDiskCache()]);
  // Copies the phone makes of whatever was picked to upload.
  for (const name of ["ImagePicker", "ImageManipulator", "DocumentPicker"]) {
    const picked = new Directory(Paths.cache, name);
    if (picked.exists) picked.delete();
  }
}

/** Unregister push while the session still exists, end the session, drop cached data, leave. */
export async function signOut(convex: ConvexReactClient) {
  await unregisterStoredNativePushToken(convex).catch(() => {});
  await authClient.signOut();
  await clearOfflineCache();
  await clearAccountData().catch(() => {});
  if (router.canDismiss()) router.dismissAll();
  router.replace("/login");
}
