import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type ActivityLogCategory = "batch" | "analysis" | "training" | "system";
export type ActivityLogStatus = "success" | "warning" | "error" | "info";
export type ActivityLogSource = "nextjs" | "python" | "typescript";

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  category: ActivityLogCategory;
  source: ActivityLogSource;
  actor: string;
  action: string;
  target: string;
  status: ActivityLogStatus;
  details: string;
  metadata?: Record<string, string | number | boolean | null>;
}

type NewActivityLog = Omit<ActivityLogEntry, "id" | "timestamp">;

const LOG_DIRECTORY = path.join(process.cwd(), "data", "activity-logs");

export function writeActivityLog(event: NewActivityLog): void {
  const timestamp = new Date().toISOString();
  const id = `LOG-${Date.now()}-${randomUUID()}`;
  const entry: ActivityLogEntry = { ...event, id, timestamp };
  const temporaryPath = path.join(LOG_DIRECTORY, `${id}.tmp`);

  try {
    fs.mkdirSync(LOG_DIRECTORY, { recursive: true });
    fs.writeFileSync(temporaryPath, JSON.stringify(entry, null, 2), {
      encoding: "utf8",
      flag: "wx",
    });
    fs.renameSync(temporaryPath, path.join(LOG_DIRECTORY, `${id}.json`));
  } catch (error) {
    console.error("[Activity Log Error] Could not write local audit event.", error);
    try {
      if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
    } catch (cleanupError) {
      console.error("[Activity Log Error] Could not clean up an incomplete event.", cleanupError);
    }
  }
}

export function readActivityLogs(limit = 500): ActivityLogEntry[] {
  if (!fs.existsSync(LOG_DIRECTORY)) return [];

  return fs
    .readdirSync(LOG_DIRECTORY)
    .filter((name) => name.endsWith(".json"))
    .map((name) => {
      const filePath = path.join(LOG_DIRECTORY, name);
      return JSON.parse(fs.readFileSync(filePath, "utf8")) as ActivityLogEntry;
    })
    .sort((left, right) => right.timestamp.localeCompare(left.timestamp))
    .slice(0, limit);
}

export function deleteActivityLogs(ids: string[]) {
  const requestedIds = new Set(ids);
  const matchingFiles: Array<{ id: string; path: string }> = [];

  if (!fs.existsSync(LOG_DIRECTORY)) {
    return { deletedIds: [], notFoundIds: ids };
  }

  for (const name of fs.readdirSync(LOG_DIRECTORY).filter((file) => file.endsWith(".json"))) {
    const filePath = path.join(LOG_DIRECTORY, name);
    const entry = JSON.parse(fs.readFileSync(filePath, "utf8")) as ActivityLogEntry;
    if (requestedIds.has(entry.id)) {
      matchingFiles.push({ id: entry.id, path: filePath });
    }
  }

  for (const file of matchingFiles) {
    fs.unlinkSync(file.path);
  }

  const deletedIds = matchingFiles.map((file) => file.id);
  const deletedIdSet = new Set(deletedIds);
  return {
    deletedIds,
    notFoundIds: ids.filter((id) => !deletedIdSet.has(id)),
  };
}
