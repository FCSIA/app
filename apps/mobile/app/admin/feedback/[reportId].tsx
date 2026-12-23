import { AdminRouteGuard } from "@/components/admin-route-guard";
import { canReviewFeedback } from "@/lib/auth";
import { FeedbackDetailScreen } from "@/features/admin/feedback-detail-screen";

export default function AdminFeedbackDetailRoute() {
  return (
    <AdminRouteGuard allow={canReviewFeedback}>
      <FeedbackDetailScreen />
    </AdminRouteGuard>
  );
}
