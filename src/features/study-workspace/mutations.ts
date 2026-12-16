import { subjects, resolveSubject, subjectSchema, saveSubject, guideId } from "@/features/subjects/catalog";
import { InputError } from "@/lib/http/input-error";
import { createLearningTrack, learningTrackSchema, prepareDrills } from "@/features/assessment/learning-track";
import { z } from "zod";
import type { Store } from "@/lib/db/store";
import {
  bookLabelsSchema, videoProgressSchema,
  bookBookmarksSchema,
  readingProgressSchema,
  createVideoSchema,
  materialSaveSchema,
  saveVideoProgress, saveReadingProgress,
  addVideo,
  saveMaterial,
} from "@/features/library/materials";
import { toolStateSchema, saveToolState } from "@/features/workspace-tools/saved-state";
import { topicUpdateSchema, updateTopic } from "@/features/checklist/topics";
import { aiDraftSchema, saveAiDraft } from "@/features/ai/drafts";
import { questionCreateSchema, addQuestion } from "@/features/knowledge-bank/questions";
import { reviewSchema, recordReview } from "@/features/flashcards/reviews";
import { mockStartSchema, mockSaveSchema, startMock, saveMock } from "@/features/mock-interviews/mocks";
import { settingsUpdateSchema, updateSettings } from "@/features/settings/preferences";
import { contentImportSchema, importBrowserData } from "@/features/content-import/import-browser-data";

const operations = z.discriminatedUnion("action", [
  bookLabelsSchema, videoProgressSchema,
  bookBookmarksSchema,
  readingProgressSchema,
  createVideoSchema,
  toolStateSchema,
  learningTrackSchema, subjectSchema,
  topicUpdateSchema,
  aiDraftSchema,
  questionCreateSchema,
  reviewSchema,
  mockStartSchema,
  mockSaveSchema,
  materialSaveSchema,
  settingsUpdateSchema,
  contentImportSchema,
]);

export async function execute(input: unknown, store: Store, now = new Date()) {
  const op = operations.parse(input);
  if (op.action === "learning-track") {
    const resolve = async (db: import("@/lib/db/store").Query) => {
      const item = resolveSubject(await subjects(db), op.subject);
      if (!item || item.archived) throw new InputError("Add or restore this subject in Manage subjects first.");
      return item;
    };
    const item = await store.read(resolve);
    const existing = await store.read(db => db.get("SELECT json_extract(content,'$.skills') AS skills FROM materials WHERE id=?", guideId(item)));
    const skills: {name: string}[] = JSON.parse(String(existing?.skills ?? "[]"));
    const drills = await prepareDrills({...op,subject:item.id}, skills.map(skill => skill.name));
    return store.write(async db => {
      const current = await resolve(db);
      if (current.id !== item.id) throw new InputError("Subject changed. Try again.",409);
      return createLearningTrack(db,{...op,subject:current.name},drills,current.id,guideId(current),current.priority);
    });
  }
  return store.write(async (db) => {
    if ("category_id" in op && op.category_id === "programming")
      await db.run("INSERT OR IGNORE INTO categories VALUES ('programming','Programming and technical skills')");
    switch (op.action) {
      case "subject-save": return saveSubject(db,op);
      case "video-progress": return saveVideoProgress(db, op);
      case "book-labels":
      case "book-bookmarks":
      case "media-progress":
        return saveReadingProgress(db, op);
      case "media-create":
        return addVideo(db, op);
      case "tool-state":
        return saveToolState(db, op);
      case "topic":
        return updateTopic(db, op);
      case "ai-save":
        return saveAiDraft(db, op);
      case "question":
        return addQuestion(db, op);
      case "review":
        return recordReview(db, op, now);
      case "mock-start":
        return startMock(db, op, now);
      case "mock-save":
        return saveMock(db, op, now);
      case "material":
        return saveMaterial(db, op);
      case "settings":
        return updateSettings(db, op);
      case "import":
        return importBrowserData(db, op.source, op.payload);
    }
  });
}
