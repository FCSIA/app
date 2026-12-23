type AudienceChannel = {
  visibility: string;
  accessPolicyVersion?: number;
  accessRoleIds?: readonly string[];
  accessUnitId?: string;
  audienceKind?: string;
  audienceUnitId?: string;
  includeDescendants?: boolean;
  memberships: readonly unknown[];
};

/** Who can open a channel, in a few words. */
export function channelAudienceLabel(
  channel: AudienceChannel,
  units: readonly { _id: string; name: string }[],
  roles: readonly { _id: string; name: string }[],
) {
  if (channel.accessPolicyVersion === 2) {
    const roleNames = (channel.accessRoleIds ?? [])
      .map((roleId) => roles.find((role) => role._id === roleId)?.name)
      .filter((name): name is string => !!name);
    const unitName = units.find(
      (unit) => unit._id === channel.accessUnitId,
    )?.name;
    const filters = [
      roleNames.length === 1
        ? roleNames[0]
        : roleNames.length > 1
          ? `${roleNames.length} roles`
          : null,
      unitName ? `${unitName} branch` : null,
    ].filter(Boolean);
    const exceptions = channel.memberships.length;
    if (filters.length === 0 && exceptions === 0) return "Everyone in the club";
    if (filters.length === 0) return `${exceptions} selected ${exceptions === 1 ? "person" : "people"}`;
    return `${filters.join(" + ")}${exceptions ? ` or ${exceptions} selected` : ""}`;
  }
  if (
    channel.audienceKind === "CUSTOM" ||
    (!channel.audienceKind && channel.visibility === "PRIVATE")
  )
    return "Selected people";
  const unitName =
    units.find((unit) => unit._id === channel.audienceUnitId)?.name ?? "Unit";
  if (channel.audienceKind === "UNIT_LEADERS") return `${unitName} branch`;
  if (channel.audienceKind === "UNIT_MEMBERS")
    return `${unitName} conversation${channel.includeDescendants ? " with child units" : ""}`;
  return "Everyone in the club";
}
