import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const chunkSize = 100 * 1024 * 1024;
const waitLimit = 30 * 60 * 1000;

function archiveCommit(sha, cwd) {
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  if (git("rev-parse", "HEAD").trim() !== sha) {
    throw new Error("The checkout does not match the validated release commit.");
  }

  const directory = mkdtempSync(join(tmpdir(), "ia-vercel-source-"));
  const output = join(directory, "source.tgz");
  try {
    const ignoreFile = join(directory, "vercelignore");
    writeFileSync(ignoreFile, git("show", `${sha}:.vercelignore`));
    const ignored = git("ls-files", "--cached", "--ignored", `--exclude-from=${ignoreFile}`, "-z")
      .split("\0").filter(Boolean).map((file) => `:(exclude,literal)${file}`);
    git("archive", "--format=tar.gz", `--output=${output}`, sha, "--", ".", ...ignored);
    return readFileSync(output);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

export async function deployVercel({ env = process.env, cwd = process.cwd(), fetchApi = fetch, pollInterval = 10_000 } = {}) {
  const { RELEASE_SHA: sha, VERCEL_ORG_ID: teamId, VERCEL_PROJECT_ID: projectId, VERCEL_TOKEN: token } = env;
  if (!/^[a-f0-9]{40}$/.test(sha) || !teamId || !projectId || !token) {
    throw new Error("Set RELEASE_SHA to the full release commit and configure the Vercel team, project, and token.");
  }

  async function request(path, options = {}) {
    const url = new URL(path, "https://api.vercel.com");
    url.searchParams.set("teamId", teamId);
    const response = await fetchApi(url, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, ...options.headers },
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const code = body?.error?.code;
      const detail = /^[a-z0-9_]+$/i.test(code ?? "") ? ` (${code})` : "";
      throw new Error(`Vercel ${options.method ?? "GET"} ${path} returned HTTP ${response.status}${detail}.`);
    }
    return response;
  }

  const archive = archiveCommit(sha, cwd);
  const project = await (await request(`/v9/projects/${encodeURIComponent(projectId)}`)).json();
  if (project.id !== projectId || !project.name) {
    throw new Error("Vercel did not return the configured project.");
  }

  // Vercel assembles .vercel/source.tgz.partN files as a source archive,
  // the same file layout its CLI uses for --archive=tgz.
  const files = [];
  for (let offset = 0; offset < archive.length; offset += chunkSize) {
    const chunk = archive.subarray(offset, offset + chunkSize);
    const digest = createHash("sha1").update(chunk).digest("hex");
    const response = await request("/v2/files", {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(chunk.length),
        "x-vercel-digest": digest,
      },
      body: chunk,
    });
    await response.body?.cancel();
    files.push({ file: `.vercel/source.tgz.part${files.length + 1}`, sha: digest, size: chunk.length, mode: 0o666 });
  }

  const created = await (await request("/v13/deployments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: project.name,
      project: projectId,
      target: "production",
      files,
      // The API deployment needs the workspace root and install command
      // explicitly to use the repository's Bun lockfile.
      projectSettings: {
        rootDirectory: "apps/web",
        sourceFilesOutsideRootDirectory: true,
        installCommand: "bun install --frozen-lockfile",
      },
      build: { env: { NEXT_PUBLIC_APP_COMMIT: sha.slice(0, 7) } },
      meta: { releaseCommit: sha },
    }),
  })).json();
  if (!/^dpl_[a-z0-9]+$/i.test(created.id ?? "")) {
    throw new Error("Vercel did not return a deployment ID.");
  }
  console.log(`Vercel deployment ${created.id} for ${sha}`);

  const deadline = Date.now() + waitLimit;
  while (Date.now() < deadline) {
    const deployment = await (await request(`/v13/deployments/${created.id}`)).json();
    if (deployment.projectId !== projectId || deployment.target !== "production") {
      throw new Error(`Vercel deployment ${created.id} has an unexpected project or target.`);
    }
    const state = deployment.readyState;
    if (state === "CANCELED" || state?.endsWith("ERROR") || deployment.aliasError ||
        deployment.checks?.["deployment-alias"]?.state === "failed") {
      throw new Error(`Vercel deployment ${created.id} failed to reach production (${state}).`);
    }
    const promoted = deployment.readySubstate === "PROMOTED" ||
      (deployment.readySubstate == null && deployment.aliasAssigned);
    if (state === "READY" && promoted) {
      console.log(`Vercel deployment ${created.id} is serving production.`);
      return;
    }
    await delay(pollInterval);
  }
  throw new Error(`Timed out waiting for Vercel deployment ${created.id} to serve production.`);
}

if (import.meta.main) await deployVercel();
