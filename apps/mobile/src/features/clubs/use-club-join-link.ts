import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui";
import { useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

/** Joins the club with a code and says how it went. */
export function useRedeemClubCode(clubId: Id<"clubs">) {
  const redeem = useMutation(api.clubs.invitations.redeemJoinCode);
  const { showToast } = useToast();

  return async (code: string) => {
    try {
      const result = await redeem({ clubId, code: code.trim().toUpperCase() });
      if (result.kind === "memberLimitReached") {
        showToast({ title: "Club is full", body: "Someone has to leave before you can join." });
        return false;
      }
      showToast({ title: result.kind === "alreadyMember" ? "Already a member" : "Joined club", tone: "success" });
      return true;
    } catch (error) {
      showToast({ title: "You didn’t join the club", body: errorMessage(error) });
      return false;
    }
  };
}

/** Finishes a shared join link: the club's own code, then a group's code. */
export function useClubJoinLink({
  clubId,
  canAccessWorkspace,
  joinCode,
  unitId,
  unitCode,
}: {
  clubId: Id<"clubs">;
  /** Undefined until the club has loaded. */
  canAccessWorkspace: boolean | undefined;
  joinCode?: string;
  unitId?: string;
  unitCode?: string;
}) {
  const redeemClubCode = useRedeemClubCode(clubId);
  const joinUnit = useMutation(api.clubs.hierarchy.join);
  const { showToast } = useToast();
  const used = useRef(new Set<string>());

  useEffect(() => {
    if (canAccessWorkspace === undefined) return;
    if (!canAccessWorkspace) {
      if (!joinCode || used.current.has(joinCode)) return;
      used.current.add(joinCode);
      void redeemClubCode(joinCode);
      return;
    }
    if (!unitId || !unitCode || used.current.has(`${unitId}:${unitCode}`)) return;
    used.current.add(`${unitId}:${unitCode}`);
    joinUnit({ clubId, unitId: unitId as Id<"clubUnits">, code: unitCode.trim().toUpperCase() })
      .then(() => showToast({ title: "Joined club group", tone: "success" }))
      .catch((error: unknown) => showToast({ title: "You didn’t join the group", body: errorMessage(error) }));
  });
}
