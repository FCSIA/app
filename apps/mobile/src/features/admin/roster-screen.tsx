import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Download } from "lucide-react-native";
import { AppDetailHeader } from "@/components/screen";
import { SwipePages } from "@/components/swipe-pages";
import { Button, Txt, useToast } from "@/components/ui";
import { buildStudentExportCsv, rosterPreview } from "@/features/admin/roster-csv";
import { datedCsvName, shareCsv } from "@/features/admin/roster-file-sharing";
import { RosterUpload } from "@/features/admin/roster-upload";
import { useAction, useConvex, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { previewAdministratorRosterCsv } from "~/apps/shared/roster/administrator-roster-csv";
import { previewStudentBulkUpdateCsv, previewStudentImportCsv } from "~/apps/shared/roster/student-roster-csv";
import { readStudentRoster } from "~/apps/shared/student-roster-export";

const STUDENTS = { one: "student", many: "students" };
const ADMINISTRATORS = { one: "administrator", many: "administrators" };

export function RosterScreen() {
  const importStudents = useAction(api.users.admin.importStudents);
  const updateStudents = useAction(api.users.admin.updateStudents);
  const importAdministrators = useAction(api.users.admin.importAdministrators);

  return (
    <SwipePages
      header={(menu) => <AppDetailHeader title="Roster" menu={menu} />}
      pages={[
        {
          id: "add",
          title: "Add",
          content: (
            <RosterUpload
              intro="Create student accounts from a spreadsheet saved as CSV."
              columns="Needs first name, last name and student ID. Email, grade, major and minor are optional."
              parse={(text) => rosterPreview(previewStudentImportCsv(text))}
              noun={STUDENTS}
              verb="Add"
              doneLabel="Added"
              confirm="This creates real accounts. Student IDs that already exist are skipped. You’ll get a file of temporary passwords to share."
              passwordsName="student-temporary-passwords"
              upload={async (rows) => {
                const { created, skipped, errors, generatedCredentials } = await importStudents({ rows });
                return { done: created, skipped, errors, credentials: generatedCredentials };
              }}
            />
          ),
        },
        {
          id: "update",
          title: "Update",
          content: (
            <RosterUpload
              intro="Change grades and pathways for students who already have accounts."
              columns="Needs student ID and at least one of grade level, major pathway or minor pathway."
              parse={(text) => rosterPreview(previewStudentBulkUpdateCsv(text))}
              noun={STUDENTS}
              verb="Update"
              doneLabel="Updated"
              confirm="This replaces what’s saved now. An empty cell clears that value."
              upload={async (rows) => {
                const { updated, skipped, errors } = await updateStudents({ rows });
                return { done: updated, skipped, errors };
              }}
            />
          ),
        },
        {
          id: "admins",
          title: "Admins",
          content: (
            <RosterUpload
              intro="Create administrator accounts."
              columns="Needs first name, last name, administrator ID and email."
              parse={(text) => rosterPreview(previewAdministratorRosterCsv(text))}
              noun={ADMINISTRATORS}
              verb="Add"
              doneLabel="Added"
              confirm="This gives them admin access to the school. IDs that already exist are skipped. You’ll get a file of temporary passwords to share."
              idColumn="administrator_id"
              passwordsName="administrator-temporary-passwords"
              upload={async (rows) => {
                const { created, skipped, errors, generatedCredentials } = await importAdministrators({ rows });
                return { done: created, skipped, errors, credentials: generatedCredentials };
              }}
            />
          ),
        },
        { id: "export", title: "Export", content: <RosterExport /> },
      ]}
    />
  );
}

function RosterExport() {
  const { showToast } = useToast();
  const convex = useConvex();
  const count = useQuery(api.users.admin.count, { roleGroup: "students" });
  const [exporting, setExporting] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function exportStudents() {
    if (!count || request.current) return;
    const current = new AbortController();
    request.current = current;
    setExporting(true);
    try {
      const rows = await readStudentRoster((args) => convex.query(api.users.admin.exportStudentsPage, args), current.signal);
      if (current.signal.aborted) return;
      await shareCsv({ fileName: datedCsvName("student-roster"), contents: buildStudentExportCsv(rows), dialogTitle: "Share student roster", signal: current.signal });
    } catch (error) {
      if (!current.signal.aborted) showToast({ title: "List not exported", body: errorMessage(error), tone: "warning" });
    } finally {
      request.current = null;
      if (!current.signal.aborted) setExporting(false);
    }
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <Txt>Save every student’s name, ID, email, grade and pathways as a CSV.</Txt>
      <Button
        title={count === undefined ? "Loading students" : count === 0 ? "No students yet" : `Export ${count} ${count === 1 ? "student" : "students"}`}
        icon={Download}
        loading={exporting}
        disabled={!count || exporting}
        onPress={() => void exportStudents()}
      />
      <Txt variant="caption" tone="destructive">This file holds student records. Keep it only in approved school storage.</Txt>
    </View>
  );
}
