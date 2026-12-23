import { isStaff, isSuperAdmin } from "~/apps/shared/roles";
import { useConvexAuth, useQuery } from "@/lib/convex-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "~/apps/convex/src/_generated/api";

export type AppUser = NonNullable<FunctionReturnType<typeof api.users.me.me>>;

const EMPTY_ARGS = {};

export function canAccessAdminWorkspace(user: AppUser | null | undefined) {
  return isStaff(user);
}

/** Feedback can be given to someone who isn't staff, so it is asked about on its own. */
export function canReviewFeedback(user: AppUser | null | undefined) {
  return isSuperAdmin(user) || user?.canReviewFeedback === true;
}

export function useLiveCurrentUser() {
  const { isAuthenticated } = useConvexAuth();
  return useQuery(api.users.me.me, isAuthenticated ? EMPTY_ARGS : "skip");
}

// Never use persisted profile data as evidence of the active session.
export const useCurrentUser = useLiveCurrentUser;
