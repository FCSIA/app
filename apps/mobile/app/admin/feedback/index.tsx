import { AdminRouteGuard } from "@/components/admin-route-guard";
import { canReviewFeedback } from "@/lib/auth";
import { FeedbackInboxScreen } from "@/features/admin/feedback-inbox-screen";

export default function AdminFeedbackRoute() {
  return (
    <AdminRouteGuard allow={canReviewFeedback}>
      <FeedbackInboxScreen />
    </AdminRouteGuard>
  );
}
