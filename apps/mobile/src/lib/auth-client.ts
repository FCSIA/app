import { convexClient } from "@convex-dev/better-auth/client/plugins";
import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";
import * as SecureStore from "expo-secure-store";
import { APP_SCHEME, convexSiteUrl } from "./env";
import { createSessionFetch } from "./session-fetch";

export const authClient: any = createAuthClient({
  baseURL: convexSiteUrl,
  basePath: "/api/auth",
  fetchOptions: {
    customFetchImpl: createSessionFetch({
      request: (input, init) => fetch(input, init),
      hasSession: () => String(authClient.getCookie()).includes("session_token"),
    }),
  },
  plugins: [
    usernameClient(),
    expoClient({
      scheme: APP_SCHEME,
      storagePrefix: "ia-app",
      storage: SecureStore
    }) as any,
    convexClient()
  ]
});
