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
  const updateLayout = useMutation(api.users.me.updateDashboardLayout).withOptimisticUpdate((store, args) => {
    const me = store.getQuery(api.users.me.me, {});
    if (me) store.setQuery(api.users.me.me, {}, { ...me, dashboardLayout: args.layout });
  });
  const { showToast } = useToast();
  const layout = resolveHomeLayout(user?.dashboardLayout);
  const hidden = HOME_WIDGETS.filter((id) => !layout.includes(id));

  async function save(next: HomeWidgetId[]) {
    if (!user) return;
    try {
      await updateLayout({ layout: mergeHomeLayout(next, user.dashboardLayout) });
    } catch (error) {
      showToast({ title: "Home not updated", body: errorMessage(error), tone: "warning" });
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
                <IconButton icon={ArrowUp} label={`Move ${HOME_WIDGET_LABELS[id]} up`} size="sm" variant="ghost" disabled={!user || index === 0} onPress={() => void save(moveHomeWidget(layout, index, index - 1))} />
                <IconButton icon={ArrowDown} label={`Move ${HOME_WIDGET_LABELS[id]} down`} size="sm" variant="ghost" disabled={!user || index === layout.length - 1} onPress={() => void save(moveHomeWidget(layout, index, index + 1))} />
                <Switch label={`Show ${HOME_WIDGET_LABELS[id]}`} value disabled={!user || layout.length === 1} onValueChange={() => void save(layout.filter((widget) => widget !== id))} />
              </View>
            }
          />
        ))}
        {hidden.map((id) => (
          <ListRow
            key={id}
            title={HOME_WIDGET_LABELS[id]}
            trailing={<Switch label={`Show ${HOME_WIDGET_LABELS[id]}`} value={false} disabled={!user} onValueChange={() => void save([...layout, id])} />}
          />
        ))}
      </RowGroup>
    </Screen>
  );
}
