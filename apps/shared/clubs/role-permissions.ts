import type { ClubRolePermissions } from "~/apps/convex/src/validators";

export type ClubPermissionKey = keyof ClubRolePermissions;

/** What a club role can be allowed to do, in the order both apps list it. */
export const CLUB_PERMISSION_GROUPS: ReadonlyArray<{
  title: string;
  description: string;
  /** Shown only while the club tracks volunteer hours. */
  requiresVolunteerTracking?: boolean;
  items: Array<{ key: ClubPermissionKey; label: string; description: string }>;
}> = [
  {
    title: "Publishing",
    description: "Create club content and activities.",
    items: [
      {
        key: "createAnnouncementDrafts",
        label: "Announcement drafts",
        description: "Write announcements for sponsor review.",
      },
      {
        key: "createEvents",
        label: "Events",
        description: "Create events for this club.",
      },
      {
        key: "createPolls",
        label: "Polls",
        description: "Publish polls in club channels.",
      },
    ],
  },
  {
    title: "Channels",
    description: "Control channel structure, visibility, and moderation.",
    items: [
      {
        key: "createChannels",
        label: "Create channels",
        description: "Add new public, read-only, or private channels.",
      },
      {
        key: "editChannels",
        label: "Rename and edit channels",
        description: "Change channel names, descriptions, and visibility.",
      },
      {
        key: "deleteChannels",
        label: "Delete channels",
        description: "Permanently remove club channels.",
      },
      {
        key: "viewPrivateChannels",
        label: "View every private channel",
        description: "Bypass channel access filters across the club.",
      },
      {
        key: "postToReadOnlyChannels",
        label: "Post in read-only channels",
        description: "Send messages where ordinary posting is disabled.",
      },
      {
        key: "pinMessages",
        label: "Pin messages",
        description: "Pin and unpin important channel messages.",
      },
      {
        key: "moderateMessages",
        label: "Moderate messages",
        description: "Delete messages written by other people.",
      },
      {
        key: "mentionEveryone",
        label: "Mention everyone",
        description: "Use the @everyone mention in channels.",
      },
    ],
  },
  {
    title: "People",
    description: "Invite members and organize the club directory.",
    items: [
      {
        key: "inviteMembers",
        label: "Invite members",
        description: "Send invitations and use club join links.",
      },
      {
        key: "manageJoinRequests",
        label: "Manage join requests",
        description: "Approve or decline requests to join.",
      },
      {
        key: "removeMembers",
        label: "Remove members",
        description: "Remove people from the club.",
      },
      {
        key: "assignRoles",
        label: "Assign roles",
        description: "Change a member's club-wide role.",
      },
      {
        key: "manageMemberTags",
        label: "Manage member tags",
        description: "Create tags and organize members with them.",
      },
    ],
  },
  {
    title: "Volunteering",
    requiresVolunteerTracking: true,
    description: "Check submitted service hours and proof photos.",
    items: [{
      key: "reviewVolunteerHours",
      label: "Review volunteer hours",
      description: "Approve or decline other members' submitted hours and proof photos.",
    }],
  },
  {
    title: "Administration",
    description: "Change how the club itself is configured.",
    items: [
      {
        key: "manageRoles",
        label: "Manage roles",
        description: "Create, rename, and configure club roles.",
      },
      {
        key: "manageClubSettings",
        label: "Club settings",
        description: "Edit the club name, description, and appearance.",
      },
      {
        key: "manageClubStructure",
        label: "Club structure",
        description: "Organize members into school, house, room, or team units.",
      },
      {
        key: "manageJoinCodes",
        label: "Join codes",
        description: "Create and revoke shareable join codes.",
      },
    ],
  },
];
