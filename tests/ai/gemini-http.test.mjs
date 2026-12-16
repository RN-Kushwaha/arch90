import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { test } from "node:test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const fixture = fileURLToPath(new URL("./gemini-fixture.mjs", import.meta.url));

test(
  "production chat, roadmap, ranking, and approved saves through the Gemini transport",
  { timeout: 60_000 },
  async () => {
    const { encode } = await import("next-auth/jwt");
    const dir = await mkdtemp(join(tmpdir(), "arch90-prod-ai-"));
    const env = {
      ...process.env,
      NODE_ENV: "production",
      ARCH90_DB_PATH: join(dir, "fixture.sqlite"),
      VERCEL: "",
      TURSO_DATABASE_URL: "",
      TURSO_AUTH_TOKEN: "",
      ARCH90_ALLOW_UNAUTHENTICATED_DEV: "",
      AUTH_SECRET: randomBytes(32).toString("hex"),
      AUTH_GOOGLE_ID: "fixture.apps.googleusercontent.com",
      AUTH_GOOGLE_SECRET: "fixture",
      AUTH_TRUST_HOST: "true",
      ARCH90_OWNER_EMAIL: "fixture@example.test",
      GEMINI_API_KEY: "fixture",
      GEMINI_MODEL: "gemini-flash-latest",
      NEXT_TELEMETRY_DISABLED: "1",
      GENKIT_TELEMETRY_SERVER: "",
      GENKIT_ENV: "prod",
    };
    execFileSync(process.execPath, ["--import", "tsx", "scripts/curriculum/seed.ts"], {
      cwd: root, env,
    });
    const socket = createServer().listen(0, "127.0.0.1");
    await once(socket, "listening");
    const { port } = socket.address();
    await new Promise((resolve) => socket.close(resolve));
    const base = "http://127.0.0.1:" + port;
    env.AUTH_URL = base;
    const server = spawn(
      process.execPath,
      [
        "--import",
        fixture,
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        String(port),
      ],
      { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] },
    );
    let log = "";
    for (const stream of [server.stdout, server.stderr])
      stream.on("data", (part) => {
        log = (log + part).slice(-3500);
      });
    const stopped = once(server, "exit");
    const salt = "authjs.session-token";
    const sign = async (email) =>
      salt +
      "=" +
      (await encode({
        secret: env.AUTH_SECRET,
        salt,
        token: { email, sub: "fixture" },
      }));
    try {
      let ready = false;
      for (let attempt = 0; attempt < 60; attempt++) {
        try {
          if (
            (
              await fetch(base + "/login", {
                signal: AbortSignal.timeout(1000),
              })
            ).ok
          ) {
            ready = true;
            break;
          }
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      assert.ok(ready, log);
      const cookie = await sign(env.ARCH90_OWNER_EMAIL);
      for (const path of ["/api/study", "/api/prep"]) {
        const response = await fetch(base + path + "?page=checklist", {
          headers: { cookie },
        });
        assert.equal(response.status, 200);
        const snapshot = await response.json();
        assert.equal(snapshot.topics.length, 88);
        assert.ok(snapshot.guideChapters.length > 0);
      }

      async function request(path, payload, status = 200, session = cookie) {
        const response = await fetch(base + path, {
          method: payload ? "POST" : "GET",
          redirect: "manual",
          headers: {
            cookie: session,
            ...(payload ? { "content-type": "application/json" } : {}),
          },
          body: payload && JSON.stringify(payload),
          signal: AbortSignal.timeout(10_000),
        });
        const text = await response.text();
        assert.equal(response.status, status, text.slice(0, 350) + "\n" + log);
        return path.startsWith("/api/") ? JSON.parse(text) : text;
      }
      await request("/api/ai", undefined, 401, "");
      await request(
        "/api/ai",
        undefined,
        401,
        await sign("other@example.test"),
      );
      assert.match(await request("/dashboard"), /Quick Assist/);
      assert.match(await request("/ai-chat"), /AI Architect Assistant/);
      assert.match(await request("/roadmap"), /AI roadmap/i);
      assert.match(await request("/videos"), /Video library/i);

      const first = await request("/api/ai", {
        action: "new-chat",
        requestId: randomUUID(),
      });
      const second = await request("/api/ai", {
        action: "new-chat",
        requestId: randomUUID(),
      });
      const initial = {
        action: "chat",
        id: first.id,
        version: first.version,
        requestId: randomUUID(),
        mode: "chat",
        prompt: "First question about tenant quotas",
      };
      const answer = await request("/api/ai", initial);
      assert.equal(answer.messages[1].drafts.length, 2);
      const retry = await request("/api/ai", initial);
      assert.equal(retry.version, answer.version);
      const followup = await request("/api/ai", {
        ...initial,
        version: answer.version,
        requestId: randomUUID(),
        prompt: "Follow up on the original design",
      });
      assert.equal(followup.messages.length, 4);
      assert.deepEqual(
        (await request("/api/ai?chat=" + encodeURIComponent(second.id)))
          .messages,
        [],
      );
      assert.equal((await request("/api/ai")).chats.length, 2);

      const { materials } = await request("/api/study?page=assessment");
      const [skill] = JSON.parse(
        materials.find((row) => row.kind === "guide").content,
      ).skills;
      await request("/api/study", {
        action: "tool-state",
        key: "assessment",
        version: -1,
        content: JSON.stringify({ [skill.id]: 2 }),
      });
      const availability = { weekdayMinutes: 30, weekendMinutes: 60, weeks: 2 };
      const plan = await request("/api/ai", {
        action: "roadmap",
        availability,
      });
      assert.equal(plan.roadmap.weeks.length, 2);
      assert.deepEqual((await request("/api/ai?view=roadmap")).saved, plan);

      const video = await request("/api/study", {
        action: "media-create",
        kind: "video",
        title: "Fixture video about overload",
        content: JSON.stringify({
          url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        }),
      });
      const ranked = await request("/api/ai", { action: "videos" });
      assert.deepEqual(
        ranked.recommendations.map((item) => item.id),
        [video.id],
      );

      for (const [index, draft] of answer.messages[1].drafts.entries()) {
        const draftKey = `chat:${first.id}:${initial.requestId}:${index}`;
        const input = {
          action: "save-draft",
          requestId: randomUUID(),
          draftKey,
          draft,
        };
        const saved = await request("/api/ai", input);
        assert.deepEqual(
          (await request("/api/ai?draft=" + encodeURIComponent(draftKey)))
            .saved,
          { id: saved.id, kind: draft.type },
        );
        const reopened = await request("/api/ai", {
          ...input,
          requestId: randomUUID(),
        });
        assert.equal(reopened.id, saved.id);
        assert.equal(reopened.duplicate, true);
        assert.equal((await request("/api/ai", input)).duplicate, true);
        if (draft.type === "flashcard") {
          const { cards } = await request("/api/study?page=flashcards");
          assert.ok(
            cards.some(
              (row) => row.id === saved.id && row.answer === draft.content,
            ),
          );
        } else {
          const { topics } = await request("/api/study?page=checklist");
          assert.ok(
            topics.some(
              (row) =>
                row.id === saved.id &&
                row.notes === draft.content &&
                !row.completed,
            ),
          );
        }
      }
    } finally {
      server.kill();
      await stopped;
      await rm(dir, { recursive: true, force: true });
    }
  },
);
