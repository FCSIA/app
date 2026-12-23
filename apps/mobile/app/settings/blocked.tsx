import { useState } from "react";
import { Ban } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import { Avatar, Button, Empty, ListRow, RowGroup, useToast } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { api } from "~/apps/convex/src/_generated/api";
import { displayName } from "~/apps/shared/user-name";
import { rowInset } from "@/lib/tokens";

export default function BlockedPeopleScreen() {
  const blocked = useQuery(api.users.safety.listBlocked, {});
  const unblock = useMutation(api.users.safety.unblock);
  const [pending, setPending] = useState<string | null>(null);
  const { showToast } = useToast();

  return (
    <Screen title="Blocked people">
      <DataBoundary data={blocked && { people: blocked }}>
        {({ people }) =>
          people.length ? (
            <RowGroup inset={rowInset(40)} note="You don’t see their messages in this app, and they can’t send you friend requests.">
              {people.map((person) => {
                const name = displayName(person);
                return (
                  <ListRow
                    key={person._id}
                    leading={<Avatar person={person} size={40} />}
                    title={name}
                    trailing={
                      <Button
                        title="Unblock"
                        accessibilityLabel={`Unblock ${name}`}
                        size="sm"
                        variant="secondary"
                        loading={pending === person._id}
                        disabled={pending !== null}
                        onPress={() => {
                          setPending(person._id);
                          void unblock({ userId: person._id })
                            .catch((error) => showToast({ title: `${name} wasn’t unblocked`, body: errorMessage(error), tone: "warning" }))
                            .finally(() => setPending(null));
                        }}
                      />
                    }
                  />
                );
              })}
            </RowGroup>
          ) : (
            <Empty title="Nobody’s blocked" body="To block a student, press and hold one of their messages in a club chat." icon={Ban} />
          )
        }
      </DataBoundary>
    </Screen>
  );
}
