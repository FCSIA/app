import { useRef, useState } from "react";
import { View } from "react-native";
import { ArrowDown, ArrowUp } from "lucide-react-native";
import { Screen } from "@/components/screen";
import { IconButton, ListRow, RowGroup, Switch, useToast } from "@/components/ui";
import { HOME_WIDGET_LABELS, HOME_WIDGETS, mergeHomeLayout, moveHomeWidget, resolveHomeLayout, type HomeWidgetId } from "@/features/dashboard/home-layout";
import { useLiveCurrentUser } from "@/lib/auth";
import { useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";

export default function HomeSettingsScreen() {
  const user = useLiveCurrentUser();
  const updateLayout = useMutation(api.users.me.updateDashboardLayout);
  // The order being saved, shown until the server has it.
  const [pending, setPending] = useState<HomeWidgetId[] | null>(null);
  const savingRef = useRef(false);
  const { showToast } = useToast();
  const layout = pending ?? resolveHomeLayout(user?.dashboardLayout);
  const saving = pending !== null || !user;
  const hidden = HOME_WIDGETS.filter((id) => !layout.includes(id));

  async function save(next: HomeWidgetId[]) {
    if (savingRef.current || !user) return;
    savingRef.current = true;
    setPending(next);
    try {
      await updateLayout({ layout: mergeHomeLayout(next, user.dashboardLayout) });
    } catch (error) {
      showToast({ title: "Home not updated", body: errorMessage(error), tone: "warning" });
    } finally {
      savingRef.current = false;
      setPending(null);
    }
  }

  return (
    <Screen title="Home sections">
      <RowGroup inset={spacing.lg}>
        {layout.map((id, index) => (
          <ListRow
            key={id}
            title={HOME_WIDGET_LABELS[id]}
            trailing={
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                <IconButton icon={ArrowUp} label={`Move ${HOME_WIDGET_LABELS[id]} up`} size="sm" variant="ghost" disabled={saving || index === 0} onPress={() => void save(moveHomeWidget(layout, index, index - 1))} />
                <IconButton icon={ArrowDown} label={`Move ${HOME_WIDGET_LABELS[id]} down`} size="sm" variant="ghost" disabled={saving || index === layout.length - 1} onPress={() => void save(moveHomeWidget(layout, index, index + 1))} />
                <Switch label={`Show ${HOME_WIDGET_LABELS[id]}`} value disabled={saving || layout.length === 1} onValueChange={() => void save(layout.filter((widget) => widget !== id))} />
              </View>
            }
          />
        ))}
        {hidden.map((id) => (
          <ListRow
            key={id}
            title={HOME_WIDGET_LABELS[id]}
            trailing={<Switch label={`Show ${HOME_WIDGET_LABELS[id]}`} value={false} disabled={saving} onValueChange={() => void save([...layout, id])} />}
          />
        ))}
      </RowGroup>
    </Screen>
  );
}
