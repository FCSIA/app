import { Redirect } from "expo-router";

/** Events live in the calendar; this keeps notification and web links working. */
export default function EventsScreen() {
  return <Redirect href="/calendar?view=events" />;
}
