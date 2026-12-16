"use client";
import { usePendingAction, type Action, localTime } from "@/features/study-workspace/study-controls";
import { Search, Bell, DatabaseBackup, Download, Save, Upload } from "lucide-react";
import { maxUpload, maxSnapshotUpload } from "@/features/file-uploads/limits";
import { useState } from "react";
import { stageUpload } from "@/features/file-uploads/client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

import { type Settings } from "@/features/settings/types";
import { type Snapshot } from "@/features/study-workspace/types";


export function Preferences({ data, act }: { data: Snapshot; act: Action }) {
  const saving = !!usePendingAction("settings");
  const testing = !!usePendingAction("notification-test");
  const importing = !!usePendingAction("import");
  const [changes, setChanges] = useState<Partial<Settings>>({});
  const settings = { ...data.settings, ...changes };
  function change<K extends keyof Settings>(field: K, value: Settings[K]) {
    setChanges((previous) => ({ ...previous, [field]: value }));
  }
  const [restore, setRestore] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [legacy, setLegacy] = useState<unknown>();
  const [fileError, setFileError] = useState("");
  async function importFile(file: File | undefined) {
    if (!file) return;
    setFileError("");
    try {
      const firstLine = restore
        ? (await file.slice(0, 256).text()).split("\n", 1)[0]
        : "";
      const rows = firstLine.includes('"arch90-sqlite-rows-v2"');
      if (file.size > (rows ? maxSnapshotUpload : maxUpload))
        throw new Error(
          rows
            ? "Streamed snapshots are limited to 512 MiB. For a larger backup, restore through your database provider."
            : "Legacy JSON files are limited to 100 MiB. Use a streamed JSONL snapshot for larger Arch90 backups.",
        );
      if (restore) {
        if (
          !window.confirm(
            "Restore this full Arch90 snapshot? Current data will be backed up in SQLite before it is replaced.",
          )
        )
          return;
        await act(
          rows
            ? { action: "restore-rows", uploadId: await stageUpload(file) }
            : { action: "restore", payload: JSON.parse(await file.text()) },
          "Snapshot restored. Use Download previous restore backup to recover your prior data.",
        );
      } else
        await act({
          action: "import",
          source: file.name,
          payload: JSON.parse(await file.text()),
        });
    } catch (e) {
      setFileError(e instanceof Error ? e.message : "Could not read file");
    }
  }
  async function importBrowser() {
    const payload: Record<string, string> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)!;
      if (
        /^(assessmentResults|videoLibrary|studyMaterials|architect_documents|ebooks|whiteboardTabs|whiteboardActiveTab|lastVisitedGuide|guide-ratings-|quickNotes|flashcards|chat)/.test(
          key,
        )
      ) {
        payload[key] = localStorage.getItem(key)!;
      }
    }
    if (!Object.keys(payload).length) {
      setFileError(
        "No recognized legacy data exists at this browser origin. Import an export from the old app instead.",
      );
      return;
    }
    await act({
      action: "import",
      source: "Browser storage at " + location.origin,
      payload,
    });
  }
  return (
    <div className="stack">
      <Card>
        <CardHeader>
          <CardTitle className="workspace-section-title"><Bell size={18} aria-hidden="true" /> Study preferences &amp; reminders</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const submitted = changes;
              void act(
                { action: "settings", settings: submitted },
                "Study preferences saved.",
              ).then((saved) => {
                if (!saved) return;
                setChanges((current) => {
                  const pending = { ...current };
                  for (const field of Object.keys(submitted) as (keyof Settings)[]) {
                    if (pending[field] === submitted[field]) delete pending[field];
                  }
                  return pending;
                });
              });
            }}
          >
            <label>
              Daily study budget (minutes)
              <Input
                type="number"
                min={10}
                max={240}
                value={settings.daily_minutes}
                onChange={(e) =>
                  change("daily_minutes", Number(e.target.value))
                }
              />
            </label>
            <label>
              Timezone
              <Input
                value={settings.timezone}
                onChange={(e) => change("timezone", e.target.value)}
              />
            </label>
            <label>
              Reminder hour (0–23)
              <Input
                type="number"
                min={0}
                max={23}
                disabled={data.hostedReminders === "daily"}
                value={settings.reminder_hour}
                onChange={(e) =>
                  change("reminder_hour", Number(e.target.value))
                }
              />
            </label>
            <div className="stack">
              {!data.hostedReminders && (
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={settings.desktop_enabled}
                    onChange={(e) =>
                      change("desktop_enabled", e.target.checked)
                    }
                  />
                  macOS desktop reminders
                </label>
              )}
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={settings.slack_enabled}
                  onChange={(e) =>
                    change("slack_enabled", e.target.checked)
                  }
                />
                Slack reminders
              </label>
            </div>
            <div className="toolbar full">
              <Button icon={Save} loading={saving} type="submit" disabled={!Object.keys(changes).length}> Save preferences</Button>
              <Button icon={Bell} loading={testing}
                type="button"
                variant="outline"
                onClick={() => void act({ action: "notification-test" })}
              >
                Test notification
              </Button>
            </div>
          </form>
          <p className="muted section-space">
            Test uses saved preferences. Slack webhook:{" "}
            {data.slackConfigured ? "configured" : "not configured"}.{" "}
            {data.hostedReminders === "daily"
              ? "The deployment schedule controls when the daily Slack check runs."
              : data.hostedReminders === "hourly"
                ? "Slack reminders use your saved timezone and reminder hour."
                : "Run pnpm notifications for Mac desktop and Slack reminder checks."}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="workspace-section-title"><DatabaseBackup size={18} aria-hidden="true" /> Backups &amp; migration</CardTitle>
          <p className="muted">
            All active app data lives in SQLite. Imports preserve raw values and
            never overwrite existing progress.
          </p>
        </CardHeader>
        <CardContent className="stack">
          <div className="toolbar">
            <Button asChild variant="outline">
              <a href="/api/study?view=export&format=rows" download>
                <Download aria-hidden="true" /> Export full data snapshot
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href="/api/study?view=restore-backup&format=rows" download>
                <Download aria-hidden="true" /> Download previous restore backup
              </a>
            </Button>
            <Button icon={Upload} loading={importing} variant="outline" onClick={() => void importBrowser()}>
              Import legacy browser data
            </Button>
          </div>
          {data.hostedReminders ? (
            <p className="muted">
              To restore a hosted snapshot, run{" "}
              <code>pnpm db:restore-jsonl backup.jsonl /path/to/new.sqlite</code>.
              Import and verify that file in a new Turso database before
              switching credentials.
            </p>
          ) : (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={restore}
                onChange={(e) => setRestore(e.target.checked)}
              />
              Restore a full Arch90 snapshot instead of importing legacy materials
            </label>
          )}
          <label>
            {restore
              ? "Restore JSON or JSONL snapshot"
              : "Import old app JSON export"}
            <Input
              type="file"
              accept={restore ? "application/json,.json,.jsonl" : "application/json,.json"}
              onChange={(e) => {
                void importFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {fileError && (
            <p role="alert" className="danger">
              {fileError}
            </p>
          )}
          <p className="muted">
            Browser storage is origin-specific. An old export or the original
            origin is required for data that was never committed. Legacy imports
            retain unknown fields as immutable records; they are not silently
            interpreted as modern progress. For a consistent database-file
            backup, run <code>pnpm db:backup</code>.
          </p>
          <div className="preservation-counts">
            <span>
              <b>{data.legacy.sources}</b> original files
            </span>
            <span>
              <b>{data.legacy.commits}</b> main commits
            </span>
            <span>
              <b>{data.legacy.records}</b> raw data groups
            </span>
          </div>
          <Button icon={Search} loading={inspecting}
            variant="outline"
            onClick={() => {
              setInspecting(true);
              void fetch("/api/study?view=legacy")
                .then(async (r) => {
                  const v = await r.json();
                  if (!r.ok) throw new Error(v.error);
                  setLegacy(v);
                })
                .catch((e) => setFileError(e.message))
                .finally(() => setInspecting(false));
            }}
          >
            Inspect preserved sources & raw data
          </Button>
          {legacy !== undefined && (
            <pre className="material-content archive-preview">
              {JSON.stringify(legacy, null, 2)}
            </pre>
          )}
          <div className="stack">
            {data.imports.map((i) => (
              <div className="import-line" key={i.id}>
                <b>{i.source}</b>
                <span>
                  {i.record_count} imported records · {localTime(i.created_at)}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Notification delivery attempts</CardTitle>
        </CardHeader>
        <CardContent>
          {data.notifications.length ? (
            data.notifications.map((n) => (
              <div className="history-row" key={n.id}>
                <Badge variant="outline">
                  {n.channel} · {n.status}
                </Badge>
                <p>{n.message}</p>
                <small className="muted">{localTime(n.created_at)}</small>
              </div>
            ))
          ) : (
            <p className="muted">
              No attempts yet. Use Test notification after saving your
              preferences.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
