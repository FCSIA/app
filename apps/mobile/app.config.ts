import type { ExpoConfig } from "expo/config";
import { type ConfigPlugin, withEntitlementsPlist, withPlugins } from "expo/config-plugins";

const easProjectId = process.env.EAS_PROJECT_ID;
const expoOwner = process.env.EXPO_ACCOUNT_OWNER;
const personalTeamBuild = process.env.EXPO_IOS_PERSONAL_TEAM === "1";
const iosAppleTeamId = process.env.IOS_APPLE_TEAM_ID;
const universalLinkHost =
  process.env.EXPO_PUBLIC_UNIVERSAL_LINK_HOST ??
  "app.innovationacademy.fcsia.org";

const notificationsPlugin: NonNullable<ExpoConfig["plugins"]>[number] = [
  "expo-notifications",
  {
    icon: "./assets/ia-orbit-notification.png",
    color: "#f95b01",
    defaultChannel: "default",
  },
];

// Config mods execute from the end of the plugin chain toward the beginning.
// Register this before expo-notifications so it removes the entitlement after
// the notifications plugin adds it.
const withoutPaidAppleCapabilities: ConfigPlugin = (config) =>
  withEntitlementsPlist(config, (entitlementsConfig) => {
    delete entitlementsConfig.modResults["aps-environment"];
    delete entitlementsConfig.modResults[
      "com.apple.developer.associated-domains"
    ];
    return entitlementsConfig;
  });

/** What Apple's privacy report lists. Keep it in step with the App Privacy answers in App Store Connect. */
const collectedData = [
  "Name",
  "EmailAddress",
  "UserID",
  "DeviceID",
  "PhotosorVideos",
  "OtherUserContent",
  "CustomerSupport",
].map((type) => ({
  NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${type}`,
  NSPrivacyCollectedDataTypeLinked: true,
  NSPrivacyCollectedDataTypeTracking: false,
  NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
}));

const config: ExpoConfig = {
  name: "Innovation Academy",
  slug: "innovation-academy",
  scheme: process.env.EXPO_PUBLIC_APP_SCHEME ?? "ia-app",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/ia-orbit-default.png",
  userInterfaceStyle: "automatic",
  privacy: "unlisted",
  owner: expoOwner,
  description:
    "Native Innovation Academy app for school announcements, clubs, schedules, events, Flex Friday, and notifications.",
  primaryColor: "#f95b01",
  ios: {
    icon: "./assets/ia-orbit.icon",
    // Designed for phones. An iPad runs it at phone size.
    supportsTablet: false,
    bundleIdentifier: process.env.IOS_BUNDLE_IDENTIFIER ?? "org.fcsia.app",
    buildNumber: process.env.IOS_BUILD_NUMBER ?? "1",
    appleTeamId: personalTeamBuild
      ? iosAppleTeamId
      : (iosAppleTeamId ?? "H597TPM2HA"),
    associatedDomains: personalTeamBuild
      ? undefined
      : [`applinks:${universalLinkHost}`],
    infoPlist: {
      // Short enough to fit under the icon. iOS cuts off anything past about 11 letters.
      CFBundleDisplayName: "IA App",
      ITSAppUsesNonExemptEncryption: false,
      // A test build talks to a backend on the same Wi-Fi, and iOS shows this when it asks.
      ...(personalTeamBuild
        ? { NSLocalNetworkUsageDescription: "IA App connects to the test server on your Wi-Fi." }
        : {}),
    },
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: collectedData,
    },
  },
  android: {
    package: process.env.ANDROID_PACKAGE ?? "org.fcsia.app",
    versionCode: Number(process.env.ANDROID_VERSION_CODE ?? 1),
    adaptiveIcon: {
      foregroundImage: "./assets/ia-orbit-adaptive.png",
      backgroundColor: "#f95b01",
    },
    permissions: ["POST_NOTIFICATIONS", "READ_MEDIA_IMAGES"],
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: "https", host: universalLinkHost }],
        category: ["BROWSABLE", "DEFAULT"],
      },
      {
        action: "VIEW",
        data: [{ scheme: process.env.EXPO_PUBLIC_APP_SCHEME ?? "ia-app" }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  plugins: [
    "expo-router",
    // Sessions are saved without Face ID, and photos come from the library, so the app asks for neither Face ID, camera nor microphone.
    ["expo-secure-store", { faceIDPermission: false }],
    [
      "expo-image-picker",
      {
        photosPermission: "IA App opens your photos when you add one to your profile, a club, an announcement or feedback.",
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    "@react-native-community/datetimepicker",
    "expo-font",
    "expo-image",
    "expo-sharing",
    [
      "expo-splash-screen",
      // Plain dark, because the icon flies in from below in src/components/launch-animation.tsx.
      { image: "./assets/launch-blank.png", imageWidth: 120, backgroundColor: "#0d1015" },
    ],
    "expo-status-bar",
    ["react-native-enriched-markdown", { enableMath: false }],
    [
      "expo-build-properties",
      {
        ios: {
          deploymentTarget: "16.4",
        },
      },
    ],
  ],
  updates: easProjectId
    ? {
        fallbackToCacheTimeout: 0,
        url: `https://u.expo.dev/${easProjectId}`,
      }
    : undefined,
  runtimeVersion: {
    policy: "appVersion",
  },
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appUrl: `https://${universalLinkHost}`,
    eas: easProjectId ? { projectId: easProjectId } : undefined,
    nativePushEnabled: !personalTeamBuild,
  },
};

// Static plugins resolve relative to `_internal.projectRoot`, which Expo only
// provides to the dynamic config function, so apply them inside it.
export default ({ config: context }: { config: Partial<ExpoConfig> }) =>
  withPlugins({ ...config, _internal: context._internal }, [
    ...(personalTeamBuild ? [withoutPaidAppleCapabilities] : []),
    notificationsPlugin,
  ]);
