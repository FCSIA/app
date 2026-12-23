import { useState } from "react";
import { Alert, View } from "react-native";
import { FileCheck2, FileWarning, KeyRound, Upload } from "lucide-react-native";
import { Button, Txt, useToast } from "@/components/ui";
import { buildCredentialsCsv, type CsvIssue, type CsvPreview } from "@/features/admin/roster-csv";
import { datedCsvName, pickCsvFile, shareCsv } from "@/features/admin/roster-file-sharing";
import { errorMessage } from "@/lib/errors";
import { useTheme } from "@/lib/theme";
import { layout, radii, spacing } from "@/lib/tokens";
import { useTask } from "@/lib/use-task";

type Credentials = Parameters<typeof buildCredentialsCsv>[0];
type UploadResult = {
  /** How many rows changed something. */
  done: number;
  skipped: number;
  errors: readonly string[];
  /** New accounts' passwords. They exist only in this result, so they are offered for sharing. */
  credentials?: Credentials;
};

/** Pick a CSV, see what's wrong with it, confirm, then send it. */
export function RosterUpload<T>({ intro, columns, parse, noun, verb, doneLabel, confirm, idColumn, passwordsName, upload }: {
  intro: string;
  columns: string;
  parse: (text: string) => CsvPreview<T>;
  noun: { one: string; many: string };
  verb: string;
  doneLabel: string;
  confirm: string;
  idColumn?: "student_id" | "administrator_id";
  passwordsName?: string;
  upload: (rows: T[]) => Promise<UploadResult>;
}) {
  const { color, cardBorder, cardShadow } = useTheme();
  const { showToast } = useToast();
  const { busy, run } = useTask();
  const [file, setFile] = useState<{ name: string; preview: CsvPreview<T> } | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);
  const preview = file?.preview;
  const count = preview?.rows.length ?? 0;
  const ready = count > 0 && !preview?.blockingIssues.length;
  const label = `${count} ${count === 1 ? noun.one : noun.many}`;

  async function choose() {
    await run("pick", "Couldn’t open that file", async () => {
      const picked = await pickCsvFile();
      if (!picked) return;
      setFile({ name: picked.name, preview: parse(picked.text) });
      setResult(null);
    });
  }

  async function sharePasswords(credentials: Credentials) {
    await shareCsv({
      fileName: datedCsvName(passwordsName ?? "temporary-passwords"),
      contents: buildCredentialsCsv(credentials, idColumn),
      dialogTitle: "Share temporary passwords",
    });
  }

  async function send() {
    if (!preview) return;
    let sent: UploadResult | null = null;
    const worked = await run("send", `${verb} failed`, async () => {
      sent = await upload(preview.rows);
    });
    if (!worked || !sent) return;
    const finished: UploadResult = sent;
    setResult(finished);
    setFile(null);
    showToast({ title: `${finished.done} ${doneLabel.toLowerCase()}`, body: `${finished.skipped} skipped`, tone: "success" });
    if (finished.credentials?.length) {
      try {
        await sharePasswords(finished.credentials);
      } catch (error) {
        showToast({ title: "Passwords weren’t shared", body: errorMessage(error, "Use Share passwords below."), tone: "warning" });
      }
    }
  }

  function askToSend() {
    const left = preview?.invalidRows ? ` ${preview.invalidRows} ${preview.invalidRows === 1 ? "row has a problem and is" : "rows have problems and are"} left out.` : "";
    Alert.alert(`${verb} ${label}?`, `${confirm}${left}`, [
      { text: "Cancel", style: "cancel" },
      { text: verb, onPress: () => void send() },
    ]);
  }

  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.sm }}>
        <Txt>{intro}</Txt>
        <Txt variant="caption" tone="muted">{columns} Up to 200 rows.</Txt>
      </View>

      {file && preview ? (
        <View style={{ gap: spacing.sm, borderRadius: radii.lg, borderWidth: cardBorder, boxShadow: cardShadow, borderColor: color("border"), backgroundColor: color("card"), padding: spacing.lg }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            {preview.issues.length ? <FileWarning size={18} color={color("destructive")} strokeWidth={1.75} /> : <FileCheck2 size={18} color={color("primary")} strokeWidth={1.75} />}
            <Txt variant="label" numberOfLines={1} style={{ flex: 1 }}>{file.name}</Txt>
          </View>
          <Txt variant="caption" tone="muted">
            {preview.totalRows} {preview.totalRows === 1 ? "row" : "rows"} · {count} ready{preview.invalidRows ? ` · ${preview.invalidRows} with problems` : ""}
          </Txt>
          <IssueList issues={preview.issues} />
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button
          title={file ? "Another file" : "Choose CSV"}
          icon={Upload}
          variant={file ? "secondary" : "primary"}
          style={{ flex: 1 }}
          loading={busy === "pick"}
          disabled={busy !== null}
          onPress={() => void choose()}
        />
        {file ? <Button title={count ? `${verb} ${count}` : verb} style={{ flex: 1 }} loading={busy === "send"} disabled={!ready || busy !== null} onPress={askToSend} /> : null}
      </View>

      {result ? (
        <View style={{ gap: spacing.md }}>
          <Txt variant="label">{result.done} {doneLabel.toLowerCase()} · {result.skipped} skipped</Txt>
          <IssueList issues={result.errors.map((message) => ({ message }))} />
          {result.credentials?.length ? (
            <>
              <Button
                title={`Share ${result.credentials.length} ${result.credentials.length === 1 ? "password" : "passwords"}`}
                icon={KeyRound}
                loading={busy === "share"}
                disabled={busy !== null}
                onPress={() => void run("share", "Couldn’t share passwords", () => sharePasswords(result.credentials!))}
              />
              <Txt variant="caption" tone="destructive">These passwords are gone once you leave this screen. Share them only through an approved school channel.</Txt>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function IssueList({ issues }: { issues: readonly CsvIssue[] }) {
  const more = issues.length - 5;
  if (!issues.length) return null;
  return (
    <View style={{ gap: layout.textGap }}>
      {issues.slice(0, 5).map((issue, index) => (
        <Txt key={index} variant="caption" tone="destructive">{issue.row ? `Line ${issue.row}: ` : ""}{issue.message}</Txt>
      ))}
      {more > 0 ? <Txt variant="caption" tone="muted">And {more} more.</Txt> : null}
    </View>
  );
}
