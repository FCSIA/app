import { router } from "expo-router";
import { Compass } from "lucide-react-native";
import { Screen } from "@/components/screen";
import { Button, Empty } from "@/components/ui";

/** Shown for old or mistyped links, instead of the router's developer page. */
export default function NotFoundScreen() {
  return (
    <Screen title="Page not found">
      <Empty
        icon={Compass}
        title="This page isn’t here"
        body="The link may be old, or the page may have moved."
        action={<Button title="Go to Home" size="sm" onPress={() => router.replace("/")} />}
      />
    </Screen>
  );
}
