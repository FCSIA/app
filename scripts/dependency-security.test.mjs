import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { generateKeyPairSync, verify } from "node:crypto";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const forge = require("node-forge");
const braces = require("braces");
const deepmerge = require("deepmerge");
const zod = require("zod");
const { getAssetSize } = require("metro/private/Assets");
const { privateKey: pem } = generateKeyPairSync("rsa", {
  modulusLength: 1024,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "pkcs1", format: "pem" },
});
const privateKey = forge.pki.privateKeyFromPem(pem);
const publicKey = forge.pki.setRsaPublicKey(privateKey.n, privateKey.e);
const digest = forge.md.sha256.create().update("dependency patch regression").digest().getBytes();
const { asn1 } = forge;
const node = (type, constructed, value) =>
  asn1.create(asn1.Class.UNIVERSAL, type, constructed, value);

function signature({ parameters, extra }) {
  const algorithm = [node(asn1.Type.OID, false, asn1.oidToDer(forge.oids.sha256).getBytes())];
  if (parameters) algorithm.push(node(asn1.Type.NULL, false, ""));
  if (extra) algorithm.push(node(asn1.Type.OCTETSTRING, false, "unexpected child"));
  const info = node(asn1.Type.SEQUENCE, true, [
    node(asn1.Type.SEQUENCE, true, algorithm),
    node(asn1.Type.OCTETSTRING, false, digest),
  ]);
  return forge.pki.rsa.encrypt(asn1.toDer(info).getBytes(), privateKey, 0x01);
}

test("RSA verification accepts valid DigestInfo with and without NULL parameters", () => {
  for (const parameters of [true, false]) {
    assert.equal(publicKey.verify(digest, signature({ parameters, extra: false })), true);
  }
});

test("RSA verification rejects extra nested DigestAlgorithm children (GHSA-86w9-cpqp-85rv)", () => {
  for (const parameters of [true, false]) {
    assert.throws(
      () => publicKey.verify(digest, signature({ parameters, extra: true })),
      /valid RSASSA-PKCS1-v1_5 DigestInfo/,
    );
  }
});

test("upstream node-forge retains Buffer PEM compatibility", () => {
  assert.equal(require("node-forge/package.json").version, "1.4.4");
  assert.equal(forge.pki.privateKeyFromPem(Buffer.from(pem)).n.toString(), privateKey.n.toString());
});

test("Ed25519 rejects a forged signature with an identity public key (GHSA-6889-vf6x-f3g5)", () => {
  const message = Buffer.from("dependency security regression");
  const publicKey = Buffer.alloc(32);
  publicKey[0] = 1;
  const signature = Buffer.alloc(64);
  signature[0] = 1;
  assert.equal(forge.ed25519.verify({ message, publicKey, signature }), false);

  const keyPair = forge.ed25519.generateKeyPair({ seed: Buffer.alloc(32, 7) });
  const validSignature = forge.ed25519.sign({ message, privateKey: keyPair.privateKey });
  assert.equal(forge.ed25519.verify({ message, publicKey: keyPair.publicKey, signature: validSignature }), true);
  assert.equal(forge.ed25519.verify({ message: Buffer.from("tampered"), publicKey: keyPair.publicKey, signature: validSignature }), false);
});

test("Expo code signing round-trips certificates and produces valid manifest signatures", () => {
  const expoSigning = require("@expo/code-signing-certificates");
  const certificate = expoSigning.generateSelfSignedCodeSigningCertificate({
    keyPair: { privateKey, publicKey },
    validityNotBefore: new Date(Date.now() - 60_000),
    validityNotAfter: new Date(Date.now() + 60_000),
    commonName: "dependency regression only",
  });
  const restored = expoSigning.convertCertificatePEMToCertificate(
    expoSigning.convertCertificateToCertificatePEM(certificate),
  );
  expoSigning.validateSelfSignedCertificate(restored, { privateKey, publicKey });
  const manifest = Buffer.from('{"id":"test-manifest"}');
  const signature = Buffer.from(expoSigning.signBufferRSASHA256AndVerify(privateKey, restored, manifest), "base64");
  const key = forge.pki.publicKeyToPem(publicKey);
  assert.equal(verify("sha256", manifest, key, signature), true);
  assert.equal(verify("sha256", Buffer.from("tampered"), key, signature), false);
});

test("Forge TLS ignores stray handshakes after close and refuses unsupported compression", () => {
  const errors = [];
  const client = () => forge.tls.createConnection({
    server: false, connected() {}, tlsDataReady() {}, dataReady() {}, closed() {},
    error(_connection, error) { errors.push(error.message); },
  });
  const closed = client();
  closed.handshake();
  closed.process(forge.util.hexToBytes("15030100020100"));
  assert.equal(closed.session, null);
  assert.doesNotThrow(() => closed.process(forge.util.hexToBytes("160301000402000000")));
  const compression = client();
  compression.handshake();
  const hello = forge.util.createBuffer();
  hello.putBytes("\x03\x01" + "\x00".repeat(32) + "\x00\x00\x2f\xff");
  const handshake = forge.util.createBuffer();
  handshake.putByte(2);
  handshake.putInt24(hello.length());
  handshake.putBytes(hello.getBytes());
  const record = forge.util.createBuffer();
  record.putBytes("\x16\x03\x01");
  record.putInt16(handshake.length());
  record.putBytes(handshake.getBytes());
  assert.doesNotThrow(() => compression.process(record.getBytes()));
  assert.ok(errors.includes("Unsupported compression method."));
});

test("Forge HTTP trims adversarial whitespace without quadratic backtracking", () => {
  const http = require("node-forge/lib/http");
  vm.runInNewContext(`
    const response = http.createResponse();
    const value = "x" + " ".repeat(1_000_000) + "x";
    response.setField("X-Test", value + "  ");
    assert.equal(response.getField("X-Test"), value);
  `, { http, assert }, { timeout: 2000 });
});

test("fixed Zod rejects oversized collections before validating their elements", () => {
  let visited = 0;
  const element = zod.z.string().superRefine(() => { visited += 1; });
  for (const [schema, input] of [
    [zod.z.array(element).max(2), ["a", "b", "c"]],
    [zod.z.set(element).max(2), new Set(["a", "b", "c"])],
    [zod.z.map(element, element).max(2), new Map([["a", "a"], ["b", "b"], ["c", "c"]])],
  ]) {
    const result = schema.safeParse(input);
    assert.equal(result.success, false);
    assert.deepEqual(result.error.issues.map(({ code }) => code), ["too_big"]);
  }
  assert.equal(visited, 0);
  assert.deepEqual(zod.z.array(element).max(2).parse(["a", "b"]), ["a", "b"]);
  assert.equal(visited, 2);
});

test("every locked node-forge installation uses the reviewed upstream security release", () => {
  const lock = JSON.parse(readFileSync(new URL("../bun.lock", import.meta.url), "utf8").replace(/,\s*([}\]])/g, "$1"));
  const ids = Object.values(lock.packages).map(([id]) => id).filter((id) => id.startsWith("node-forge@"));
  assert.deepEqual([...new Set(ids)], ["node-forge@1.4.4"]);
  const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(manifest.overrides["node-forge"], "1.4.4");
  assert.equal(manifest.patchedDependencies["node-forge@1.4.0"], undefined);
});

test("audit exceptions expire and cover only the reviewed package versions", () => {
  const lock = JSON.parse(readFileSync(new URL("../bun.lock", import.meta.url), "utf8").replace(/,\s*([}\]])/g, "$1"));
  // OSV ignores an advisory globally. Guard every instance, including nested
  // versions, so an update cannot silently inherit a reviewed exception.
  const scopes = {
    deepmerge: ["4.3.1"],
    zod: ["3.25.76", "4.6.7"],
    picomatch: ["2.3.2", "4.0.7"],
    "better-auth": ["1.6.22"],
    "@better-auth/core": ["1.6.22"],
    "@better-auth/drizzle-adapter": ["1.6.22"],
    "@better-auth/kysely-adapter": ["1.6.22"],
    "@better-auth/expo": ["1.6.22"],
    "@convex-dev/better-auth": ["0.12.2"],
  };
  for (const [name, versions] of Object.entries(scopes)) {
    const ids = Object.values(lock.packages).map(([id]) => id).filter((id) => id.startsWith(`${name}@`));
    assert.ok(ids.length > 0, `Missing reviewed package ${name}; remove its exception`);
    assert.deepEqual([...new Set(ids)].sort(), versions.map((version) => `${name}@${version}`).sort());
  }
  const config = readFileSync(new URL("../osv-scanner.toml", import.meta.url), "utf8");
  const blocks = config.split("[[IgnoredVulns]]").slice(1);
  assert.deepEqual(blocks.map((block) => block.match(/id = "([^"]+)"/)[1]).sort(), [
    "GHSA-mrhx-c7xc-m3w5",
    "GHSA-44jh-23m7-hpcf", "GHSA-965c-763c-88jm", "GHSA-q84f-53jg-9ppm", "GHSA-r4xp-prcw-77qf",
    "GHSA-q747-mqgr-4gh7",
    "GHSA-fc5q-39xc-vjpf",
  ].sort());
  const expectedMetadata = {
    "GHSA-q747-mqgr-4gh7": { owner: "@daivik-debuger", reviewed: "2026-12-23", expiry: "2027-02-22" },
  };
  for (const block of blocks) {
    const id = block.match(/id = "([^"]+)"/)[1];
    const meta = expectedMetadata[id] ?? { owner: "@rebanto", reviewed: "2026-11-17", expiry: "2027-01-16" };
    assert.ok(block.includes(`owner ${meta.owner}`), `Unexpected owner in ${id}`);
    assert.ok(block.includes(`Reviewed ${meta.reviewed}`), `Unexpected review date in ${id}`);
    const expiry = block.match(/ignoreUntil = (\d{4}-\d{2}-\d{2})/)[1];
    assert.equal(expiry, meta.expiry);
    const reviewedAt = Date.parse(`${meta.reviewed}T00:00:00Z`);
    const reviewWindow = Date.parse(`${expiry}T00:00:00Z`) - reviewedAt;
    assert.ok(reviewWindow >= 60 * 86400000 && reviewWindow <= 90 * 86400000, "Review window must be 60-90 days");
    assert.ok(Date.now() < Date.parse(`${expiry}T00:00:00Z`), `Expired audit exception: ${block}`);
  }
  assert.doesNotMatch(config, /\[\[PackageOverrides\]\]/);
  assert.doesNotMatch(config, /GHSA-gcqx-w48m-w2h4/, "Withdrawn deepmerge advisory must not be ignored");
});

test("every locked picomatch rejects repeated wildcard backtracking and retains ordinary globs", { timeout: 25_000 }, () => {
  const lock = JSON.parse(readFileSync(new URL("../bun.lock", import.meta.url), "utf8").replace(/,\s*([}\]])/g, "$1"));
  const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const packages = Object.entries(lock.packages).filter(([, [id]]) => id.startsWith("picomatch@"));
  assert.ok(packages.length > 0);
  for (const [key, [id]] of packages) {
    let requester = require;
    for (const parent of key.split("/").slice(0, -1)) requester = createRequire(requester.resolve(parent));
    const entry = requester.resolve("picomatch");
    const version = JSON.parse(readFileSync(join(dirname(entry), "package.json"), "utf8")).version;
    assert.equal(id, `picomatch@${version}`);
    assert.equal(manifest.patchedDependencies[id], `patches/${id}.patch`);
    // Run the actual match in a time-bounded child: a regression must fail
    // rather than block the test runner on exponential regex backtracking.
    const result = spawnSync("node", ["-e", `
      const assert = require('node:assert/strict');
      const pm = require(process.argv[1]);
      for (const pattern of ['+(*)', '*(*)', '+(*a)', '*(*a)', '+(a*)', '+(a*b)', '+(a*|b)', '+([a*b)']) {
        assert.equal(pm(pattern)('a'.repeat(80) + '!'), false, pattern);
        assert.equal(pm(pattern)(pattern), true, pattern + ' becomes literal');
      }
      assert.equal(pm('**/*.ts')('src/nested/app.ts'), true);
      assert.equal(pm('**/*.ts')('src/app.js'), false);
      assert.equal(pm('+(foo|bar)')('foobarfoo'), true);
      assert.equal(pm('*(foo|bar)')('foobar'), true);
      assert.equal(pm('+([*])')('***'), true);
      assert.equal(pm('+(\\\\*)')('***'), true);
      assert.equal(pm('src/*.ts')('src/nested/app.ts'), false);
    `, entry], { encoding: "utf8", timeout: 3_000 });
    assert.equal(result.error, undefined, `${key}: ${result.error?.message}`);
    assert.equal(result.status, 0, `${key}: ${result.stderr}`);
  }
});

function globInstallations() {
  const nextPlugin = createRequire(require.resolve("@next/eslint-plugin-next"));
  return new Set([require.resolve("glob/package.json"), nextPlugin.resolve("glob/package.json")]);
}

test("security-reviewed packages stay on their fixed releases", () => {
  const lock = JSON.parse(readFileSync(new URL("../bun.lock", import.meta.url), "utf8").replace(/,\s*([}\]])/g, "$1"));
  for (const [name, version] of Object.entries({
    next: "16.4.6",
    hono: "4.13.26",
    "@hono/node-server": "2.1.8",
    domutils: "4.1.2",
    "es-toolkit": "1.53.1",
    parse5: "8.1.1",
    "postcss-selector-parser": "7.1.8",
  })) {
    const instances = Object.values(lock.packages).map(([id]) => id).filter(id => id.startsWith(`${name}@`));
    assert.ok(instances.length > 0, `Missing security-reviewed ${name}`);
    assert.deepEqual([...new Set(instances)], [`${name}@${version}`]);
  }
});

test("css-select works with the fixed domutils through react-native-svg's adapter shape", () => {
  const { default: cssSelect } = createRequire(require.resolve("react-native-svg/package.json", {
    paths: [join(import.meta.dirname, "../apps/mobile")],
  }))("css-select");
  const element = (name, props = {}, children = []) => {
    const node = { tag: name, props, children, parent: null };
    for (const child of children) child.parent = node;
    return node;
  };
  const isTag = (node) => typeof node === "object";
  const getChildren = (node) => node.children ?? [];
  const adapter = {
    isTag,
    getChildren,
    getParent: (node) => node.parent ?? null,
    getSiblings: (node) => (node.parent ? getChildren(node.parent) : []),
    getName: (node) => node.tag,
    getAttributeValue: (node, name) => node.props[name],
    hasAttrib: (node, name) => name in node.props,
    getText: () => "",
    removeSubsets: (nodes) => nodes,
    existsOne: (predicate, nodes) => nodes.some((node) => isTag(node)
      && (predicate(node) || adapter.existsOne(predicate, getChildren(node)))),
    findAll: (predicate, nodes) => nodes.flatMap((node) => (isTag(node)
      ? [...(predicate(node) ? [node] : []), ...adapter.findAll(predicate, getChildren(node))]
      : [])),
    findOne: (predicate, nodes) => adapter.findAll(predicate, nodes)[0] ?? null,
  };
  const path = element("path", { class: "mark", fill: "red" });
  const rect = element("rect", { class: "mark" });
  const root = element("svg", {}, [element("g", { id: "logo" }, [path]), rect]);
  const select = (query) => cssSelect(query, root, { xmlMode: true, adapter });
  assert.deepEqual(select(".mark"), [path, rect]);
  assert.deepEqual(select("#logo > path[fill=red]"), [path]);
  assert.deepEqual(select("g + rect"), [rect]);
  assert.deepEqual(select("rect:not(.mark)"), []);
});

test("upstream minimatch bounds preprocessing while retaining ordinary matches", async () => {
  for (const globPackage of globInstallations()) {
    const fromGlob = createRequire(globPackage);
    const root = dirname(fromGlob.resolve("minimatch/package.json"));
    for (const format of ["commonjs", "esm"]) {
      const file = join(root, "dist", format, "index.js");
      const { Minimatch } = format === "commonjs" ? require(file) : await import(pathToFileURL(file).href);
      const pattern = Array(30).fill("**/../a/b").join("/");
      assert.throws(
        () => vm.runInNewContext("new Minimatch(pattern, { optimizationLevel: 2, braceExpandMax: 64 })", { Minimatch, pattern }, { timeout: 2000 }),
        { name: "RangeError", message: /too many patterns/ },
      );
      const ordinary = new Minimatch("**/../a/b/**/../c/d", { optimizationLevel: 2 });
      assert.equal(ordinary.set.length, 4);
      assert.equal(ordinary.match("../a/b/../c/d"), true);
      assert.equal(ordinary.match("x/a/b/y/c/d"), true);
      const large = new Minimatch("{x,*}/{0..999}", { optimizationLevel: 2 });
      assert.equal(large.match("x/5"), true);
      assert.equal(large.match("y/999"), true);
      assert.equal(large.match("y/1000"), false);
      assert.equal(large.match(".y/5"), false);
    }
  }
  const legacy = require("minimatch");
  assert.equal(require("minimatch/package.json").version, "3.1.5");
  assert.equal(legacy.Minimatch.prototype.firstPhasePreProcess, undefined);
  assert.doesNotMatch(readFileSync(require.resolve("minimatch"), "utf8"), /firstPhasePreProcess|optimizationLevel/);
  assert.equal(legacy("src/app.ts", "src/**/*.ts"), true);
});

test("glob CJS/ESM cancellation stops all four walker entry points and normal traversal works", async () => {
  const fixture = mkdtempSync(join(tmpdir(), "ia-glob-security-"));
  try {
    mkdirSync(join(fixture, "nested"));
    writeFileSync(join(fixture, "a.ts"), "test");
    writeFileSync(join(fixture, "nested", "b.ts"), "test");
    writeFileSync(join(fixture, "nested", "ignored.txt"), "test");
    for (const packageFile of globInstallations()) {
      for (const format of ["commonjs", "esm"]) {
        const root = join(dirname(packageFile), "dist", format);
        const walkerFile = join(root, "walker.js");
        const { GlobUtil } = format === "commonjs" ? require(walkerFile) : await import(pathToFileURL(walkerFile).href);
        for (const method of ["walkCB", "walkCB2", "walkCBSync", "walkCB2Sync"]) {
          const controller = new AbortController();
          const walker = new GlobUtil([], {}, { platform: process.platform, signal: controller.signal });
          const mustNotContinue = () => { throw new Error(`Continued after abort: ${method}`); };
          let callbacks = 0;
          const done = () => { callbacks += 1; };
          controller.abort();
          if (method === "walkCB" || method === "walkCBSync") {
            walker[method === "walkCB" ? "walkCB2" : "walkCB2Sync"] = mustNotContinue;
            walker[method]({}, [], done);
          } else {
            walker[method]({}, [], { processPatterns: mustNotContinue }, done);
          }
          assert.equal(callbacks, 1);
        }
        const index = join(root, "index.js");
        const glob = format === "commonjs" ? require(index) : await import(pathToFileURL(index).href);
        const options = { cwd: fixture, posix: true };
        const expected = ["a.ts", "nested/b.ts"];
        assert.deepEqual((await glob.glob("**/*.ts", options)).sort(), expected);
        assert.deepEqual(glob.globSync("**/*.ts", options).sort(), expected);
        const streamed = [];
        for await (const file of glob.globStream("**/*.ts", options)) streamed.push(file);
        assert.deepEqual(streamed.sort(), expected);
      }
    }
  } finally {
    assert.equal(dirname(resolve(fixture)), resolve(tmpdir()));
    assert.match(basename(fixture), /^ia-glob-security-/);
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("Metro reads PNG and GIF dimensions after the image-size security upgrade", () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aE1EAAAAASUVORK5CYII=", "base64");
  const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  assert.deepEqual(getAssetSize("png", png, "pixel.png"), { width: 1, height: 1 });
  assert.deepEqual(getAssetSize("gif", gif, "pixel.gif"), { width: 1, height: 1 });
  assert.equal(getAssetSize("txt", Buffer.from("text"), "text.txt"), null);
});

test("braces rejects excessive string nesting before recursive AST processing (GHSA-vfj7-8cjw-p6xm)", () => {
  for (const [open, close] of [["{", "}"], ["(", ")"]]) {
    const pattern = open.repeat(4000) + "a" + close.repeat(4000);
    for (const method of ["parse", "compile", "stringify", "expand"]) {
      for (const maxDepth of [undefined, 10000, Infinity, NaN]) {
        assert.throws(() => braces[method](pattern, { maxDepth }), /exceeds max depth/);
      }
    }
    assert.doesNotThrow(() => braces.parse(open.repeat(100) + "a" + close.repeat(100)));
    assert.throws(() => braces.parse(open.repeat(101) + "a" + close.repeat(101)), /exceeds max depth/);
  }
  assert.throws(() => braces.parse("({a,b})", { maxDepth: 1 }), /exceeds max depth/);
  assert.doesNotThrow(() => braces.parse("({a,b})", { maxDepth: 2 }));
});

test("braces guards direct AST inputs and cyclic parent chains", () => {
  for (const method of ["compile", "stringify", "expand"]) {
    let ast = { type: "text", value: "a" };
    for (let index = 0; index < 1000; index += 1) ast = { type: "brace", nodes: [ast] };
    assert.throws(() => braces[method]({ type: "root", nodes: [ast] }), /exceeds max depth/);
  }
  const ast = { type: "paren", nodes: [{ type: "text", value: "a" }] };
  ast.parent = ast;
  assert.throws(
    () => vm.runInNewContext("braces.expand(ast)", { braces, ast }, { timeout: 1000 }),
    /AST parent chain contains a cycle/,
  );
});

test("braces retains ordinary glob expansion and escapeInvalid output", () => {
  assert.deepEqual(braces.expand("src/{app,lib}/file-{1..3}.ts"), [
    "src/app/file-1.ts", "src/app/file-2.ts", "src/app/file-3.ts",
    "src/lib/file-1.ts", "src/lib/file-2.ts", "src/lib/file-3.ts",
  ]);
  assert.deepEqual(braces.expand("foo/({a,b})"), ["foo/(a)", "foo/(b)"]);
  assert.equal(braces.compile("a/{b,c}/d"), "a/(b|c)/d");
  for (const pattern of ["{{a}}", "{a,{b}}", "{{x}y}", "{a,{b,{c}}}", "{}{a}"]) {
    assert.equal(braces.stringify(pattern, { escapeInvalid: true }), pattern);
  }
});


test("deepmerge rejects prototype keys from both merge inputs (GHSA-gcqx-w48m-w2h4)", () => {
  for (const entry of ["deepmerge", "deepmerge/dist/umd.js"]) {
    const merge = require(entry);
    const poisoned = JSON.parse('{"__proto__":{"injected":true},"nested":{"safe":1}}');
    for (const [target, source] of [
      [Object.create(null), poisoned],
      [{ nested: null }, { nested: poisoned }],
      [poisoned, { ordinary: true }],
    ]) {
      const result = merge(target, source);
      assert.equal(result.injected, undefined);
      assert.equal(result.nested?.injected, undefined);
      assert.equal(Object.getPrototypeOf(result), Object.prototype);
      assert.equal(Object.hasOwn(result, "__proto__"), false);
    }
  }
  assert.deepEqual(deepmerge({ a: { b: 1 }, list: [1] }, { a: { c: 2 }, list: [2] }), {
    a: { b: 1, c: 2 }, list: [1, 2],
  });
});

test("Better Auth audit exceptions remain limited to the pinned reviewed configuration", () => {
  const lock = JSON.parse(readFileSync(new URL("../bun.lock", import.meta.url), "utf8").replace(/,\s*([}\]])/g, "$1"));
  const names = ["better-auth", "@better-auth/drizzle-adapter", "@better-auth/kysely-adapter"];
  for (const name of names) {
    const instances = Object.values(lock.packages).filter(([id]) => id.startsWith(`${name}@`));
    assert.ok(instances.length > 0);
    for (const [id] of instances) assert.equal(id, `${name}@1.6.22`);
  }
  const source = readFileSync(new URL("../apps/convex/src/auth.ts", import.meta.url), "utf8");
  const ast = ts.createSourceFile("auth.ts", source, ts.ScriptTarget.Latest, true);
  const pluginImports = ast.statements.filter((node) => ts.isImportDeclaration(node) && node.moduleSpecifier.text === "better-auth/plugins");
  assert.equal(pluginImports.length, 1);
  assert.deepEqual(pluginImports[0].importClause.namedBindings.elements.map((binding) => [
    binding.propertyName?.text ?? binding.name.text, binding.name.text,
  ]), [["admin", "admin"], ["username", "username"]]);
  const integration = require("@convex-dev/better-auth/package.json");
  assert.equal(integration.peerDependencies["better-auth"], ">=1.6.9 <1.7.0");
  let options;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "createAuthOptions") options = node.initializer.body;
    ts.forEachChild(node, visit);
  }
  visit(ast);
  while (ts.isParenthesizedExpression(options) || ts.isSatisfiesExpression(options)) options = options.expression;
  assert.ok(ts.isObjectLiteralExpression(options));
  // Fail closed if new options, spreads, providers or plugin calls are added.
  const properties = options.properties;
  assert.ok(properties.every((property) => ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property)));
  assert.deepEqual(properties.map((property) => property.name.getText(ast)).sort(), [
    "secret", "baseURL", "basePath", "trustedOrigins", "database", "disabledPaths", "session", "emailAndPassword", "plugins",
  ].sort());
  const database = properties.find((property) => property.name.getText(ast) === "database").initializer;
  assert.equal(database.getText(ast), "authComponent.adapter(ctx)");
  const plugins = properties.find((property) => property.name.getText(ast) === "plugins").initializer;
  assert.ok(ts.isArrayLiteralExpression(plugins));
  assert.ok(plugins.elements.every(ts.isCallExpression));
  assert.deepEqual(plugins.elements.map((plugin) => plugin.expression.getText(ast)), [
    "createLoginRateLimitPlugin",
    "username",
    "admin",
    "createCliSignInPlugin",
    "createCliDeviceAuthorization",
    "expo",
    "convex",
  ]);
  assert.doesNotMatch(source, /(?:magicLink|genericOAuth|oauthProxy|deviceAuthorization|phoneNumber|drizzleAdapter|kyselyAdapter)\s*\(/);
});
