import { useState } from "react";
import { Share, View } from "react-native";
import { formatDistanceToNow } from "date-fns";
import { Link2, Share2, Trash2 } from "lucide-react-native";
import { QrCode } from "@/components/qr-code";
import { Button, CompactList, CompactListItem, CompactListSectionHeader, IconButton, Sheet, Switch, Txt, useToast } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { webOrigin } from "@/lib/env";
import { errorMessage } from "@/lib/errors";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { scheduleFriendJoinHref } from "~/apps/shared/routes";

/** Makes a link or QR code classmates can use to become friends. */
export function FriendLinkSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const links = useQuery(api.schedule.shareLinks.listMine, open ? {} : "skip");
  const create = useMutation(api.schedule.shareLinks.create);
  const revoke = useMutation(api.schedule.shareLinks.revoke);
  const { showToast } = useToast();
  const [askFirst, setAskFirst] = useState(true);
  const [creating, setCreating] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const active = (links ?? []).filter((link) => !link.revokedAt && new Date(link.expiresAt).getTime() > Date.now());

  async function createLink() {
    setCreating(true);
    try {
      const { token } = await create({ mode: askFirst ? "REQUEST" : "AUTO_ACCEPT" });
      setUrl(`${webOrigin}${scheduleFriendJoinHref(token)}`);
    } catch (error) {
      showToast({ title: "Link not created", body: errorMessage(error) });
    } finally {
      setCreating(false);
    }
  }

  async function revokeLink(linkId: Id<"studentFriendShareLinks">) {
    try {
      await revoke({ linkId });
      showToast({ title: "Link turned off" });
    } catch (error) {
      showToast({ title: "Link is still on", body: errorMessage(error) });
    }
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        setUrl(null);
        onClose();
      }}
      title="Invite with a link"
      scrollable
    >
      {url ? (
        <>
          <QrCode value={url} label="Friend link QR code" />
          <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
            A classmate can scan this, or you can send the link. It lasts 7 days.
          </Txt>
          <Button title="Share link" icon={Share2} onPress={() => void Share.share({ message: url }).catch(() => {})} />
          <Button title="Create another" variant="ghost" onPress={() => setUrl(null)} />
        </>
      ) : (
        <>
          <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Txt variant="label">Ask me first</Txt>
              <Txt variant="caption" tone="muted">
                {askFirst ? "You approve each person who uses the link." : "Anyone with the link becomes your friend."}
              </Txt>
            </View>
            <Switch label="Ask me first" value={askFirst} onValueChange={setAskFirst} />
          </View>
          <Button title="Create link" icon={Link2} loading={creating} onPress={() => void createLink()} />
          {active.length ? (
            <CompactList>
              <CompactListSectionHeader title="Active links" count={active.length} />
              {active.map((link) => (
                <CompactListItem
                  key={link.id}
                  title={`Ends in ${link.tokenHint}`}
                  detail={`${link.mode === "REQUEST" ? "You approve" : "Adds right away"} · expires ${formatDistanceToNow(new Date(link.expiresAt), { addSuffix: true })}`}
                  trailing={<IconButton icon={Trash2} label="Turn off this link" size="sm" variant="ghost" onPress={() => void revokeLink(link.id)} />}
                />
              ))}
            </CompactList>
          ) : null}
        </>
      )}
    </Sheet>
  );
}
