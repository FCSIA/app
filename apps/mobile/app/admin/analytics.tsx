import { AdminRouteGuard } from "@/components/admin-route-guard";
import { isSuperAdmin } from "~/apps/shared/roles";
import { AnalyticsScreen } from "@/features/admin/analytics-screen";

export default function AdminAnalyticsRoute() {
  return (
    <AdminRouteGuard allow={isSuperAdmin}>
      <AnalyticsScreen />
    </AdminRouteGuard>
  );
}
