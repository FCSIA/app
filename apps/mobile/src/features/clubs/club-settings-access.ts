import type { FunctionReturnType } from "convex/server";
import type { api } from "~/apps/convex/src/_generated/api";

type Viewer = NonNullable<FunctionReturnType<typeof api.clubs.detail.get>>["viewer"];

/** Whether anything in club settings is this person's to change. */
export function canOpenClubSettings(viewer: Viewer | undefined) {
  return !!viewer && (
    viewer.canManageMembership ||
    viewer.canManageChannels ||
    viewer.permissions.manageRoles ||
    viewer.permissions.manageClubSettings
  );
}
