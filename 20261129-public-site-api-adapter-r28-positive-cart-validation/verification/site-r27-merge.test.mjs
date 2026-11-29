import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(path.join(root, relative), "utf8");

test("R27 keeps the R6 logo assets and responsive sizes", () => {
  const header = read("source/app/site-interactions.tsx");
  const layout = read("source/app/layout.tsx");
  const css = read("source/styles.css");
  assert.match(header, /className="brand brand-header"/u);
  assert.match(header, /src="\/images\/tonles-logo-slogan-header\.svg"/u);
  assert.match(layout, /src="\/images\/tonles-logo-slogan-dark\.png"/u);
  assert.equal(existsSync(path.join(root, "source/public/images/tonles-logo-slogan-header.svg")), true);
  assert.equal(existsSync(path.join(root, "source/public/images/tonles-logo-slogan-dark.png")), true);
  assert.match(css, /\.brand-logo \{ display: block; width: 125px;/u);
  assert.match(css, /\.brand-footer \.brand-logo \{ width: 112px; \}/u);
  assert.match(css, /\.brand-logo \{ width: 113px; \}/u);
  assert.match(css, /\.brand-logo \{ width: 105px; \}/u);
  assert.match(css, /\.menu-toggle \{ margin-left: auto; \}/u);
});

test("R27 keeps the platform feed and isolated runtime env while using a new image tag", () => {
  const compose = read("source/deploy/compose.yaml");
  const unit = read("source/deploy/listvennitsa-site.service");
  const guard = read("source/deploy/verify_runtime_env.py");
  const dockerfile = read("source/deploy/Dockerfile");
  assert.match(compose, /^\s+image:\s*listvennitsa-site:20261129-r27\s*$/mu);
  assert.match(compose, /\/home\/leadbot\/listvennitsa-site\/shared\/site-api\.env/u);
  assert.match(compose, /required:\s*false/u);
  assert.doesNotMatch(compose, /LIST_SITE_STOCK_VALIDATION_TOKEN\s*:/u);
  assert.match(unit, /^ExecStartPre=.*verify_runtime_env\.py$/mu);
  assert.match(unit, /^ExecStart=.*docker compose .* up --no-build$/mu);
  assert.match(guard, /PRIVATE_FILE_MODE = 0o600/u);
  assert.match(dockerfile, /^FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS build$/mu);
  assert.match(dockerfile, /^FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS runtime$/mu);
});

test("R27 describes hidden stock and leaves the existing request form non-transmitting", () => {
  const home = read("source/app/page.tsx");
  const layout = read("source/app/layout.tsx");
  const request = read("source/app/site-interactions.tsx");
  assert.match(home, /Остатки сайт не отображает/u);
  assert.match(layout, /Розничные цены — из платформы · остатки посетителям не показываются/u);
  assert.doesNotMatch(layout, /цены и наличие уточняйте у менеджера/u);
  const requestForm = request.slice(request.indexOf("export function RequestForm()"));
  assert.match(requestForm, /event\.preventDefault\(\)/u);
  assert.match(requestForm, /Заявка не отправлена/u);
  assert.doesNotMatch(requestForm, /\bfetch\s*\(|sendBeacon|action\s*=/u);
});
