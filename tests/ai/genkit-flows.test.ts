import assert from "node:assert/strict";
import { test } from "node:test";
import { genkit } from "genkit";
import { defineFlows } from "@/features/ai/genkit";

test("Genkit passes recent turns and validates coaching, roadmap, and ranked video output", async () => {
  const ai = genkit({ model: "fixture" });
  const week = {
    title: "Backpressure and overload",
    category: "node",
    drill: "Explain how queue limits affect tail latency in 12 minutes.",
    deliverable: "A load budget and a diagram of where to reject work.",
    successCheck: "Explain how the service recovers under sustained overload.",
  };
  const outputs = [
    { answer: "Compare a bounded queue with immediate rejection.", drafts: [] },
    { focus: "Start with backpressure", weeks: [week, week] },
    {
      recommendations: [
        {
          id: "video-1",
          reason: "Covers queues",
          exercise: "Draw the queue and failure path.",
        },
      ],
    },
  ];
  let call = 0;
  ai.defineModel(
    {
      name: "fixture",
      supports: { multiturn: true, systemRole: true, output: ["text", "json"] },
    },
    async (request) => {
      if (call === 0) {
        assert.ok(
          request.messages.some((msg) =>
            msg.content.some((part) => part.text?.includes("previous design")),
          ),
        );
      }
      return {
        finishReason: "stop",
        message: {
          role: "model",
          content: [{ text: JSON.stringify(outputs[call++]) }],
        },
      };
    },
  );
  const flow = defineFlows(ai);
  const assessment = [{ category: "node", skill: "Backpressure", rating: 2 }];
  const coached = await flow.coach({
    prompt: "Continue the review",
    mode: "chat",
    history: [
      { role: "user", content: [{ text: "previous design" }] },
      { role: "model", content: [{ text: "start with limits" }] },
    ],
  });
  assert.match(coached.answer, /bounded queue/);
  const roadmap = await flow.roadmap({
    availability: { weekdayMinutes: 30, weekendMinutes: 60, weeks: 2 },
    assessment,
  });
  assert.equal(roadmap.weeks.length, 2);
  const videos = await flow.videos({
    assessment,
    videos: [
      { id: "video-1", title: "A talk on queues", channel: "", tags: [] },
    ],
  });
  assert.equal(videos.recommendations[0].id, "video-1");
});
