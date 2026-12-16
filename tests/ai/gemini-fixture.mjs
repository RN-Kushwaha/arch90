import assert from "node:assert/strict";

const fetchReal = globalThis.fetch;
const week = {
  category: "node",
  title: "Design for overload",
  drill: "Explain when to reject work during a traffic spike.",
  deliverable: "A load budget and a diagram of the rejection point.",
  successCheck: "Defend tail latency and recovery behavior.",
};

function findInput(object, key) {
  if (typeof object === "string") {
    try {
      return findInput(JSON.parse(object), key);
    } catch {
      return undefined;
    }
  }
  if (!object || typeof object !== "object") return;
  if (Object.hasOwn(object, key)) return object;
  for (const child of Object.values(object)) {
    const found = findInput(child, key);
    if (found) return found;
  }
}

let requests = 0;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "generativelanguage.googleapis.com")
    return fetchReal(input, init);
  assert.match(url.pathname, /\/interactions$/);
  const request = JSON.parse(init.body);
  const serialized = JSON.stringify(request);
  assert.equal(request.model, "gemini-flash-latest");
  const planInput = findInput(request, "requiredWeekCount");
  const videoInput = findInput(request, "videos");
  let response;
  if (planInput?.assessment) {
    assert.equal(planInput.weeklyMinutes, 270);
    assert.ok(planInput.assessment.some((item) => item.rating === 2));
    response = { focus: "Lead with backpressure", weeks: [week, week] };
  } else if (videoInput?.assessment) {
    const candidate = videoInput.videos.find(
      (item) => item.title === "Fixture video about overload",
    );
    assert.ok(candidate);
    response = {
      recommendations: [
        {
          id: candidate.id,
          reason: "Matches your overload gap.",
          exercise: "Draw the rejection point.",
        },
        {
          id: "not-in-library",
          reason: "Invalid discovery",
          exercise: "Should be filtered.",
        },
        {
          id: candidate.id,
          reason: "Duplicate result",
          exercise: "Should be filtered.",
        },
      ],
    };
  } else {
    if (serialized.includes("Follow up on the original design"))
      assert.match(
        serialized,
        /First question about tenant quotas.*Prefer a tenant cap/s,
      );
    response = {
      answer: "Prefer a tenant cap; compare rejection to buffering.",
      drafts: [
        {
          type: "flashcard",
          category: "node",
          title: "Why bound queues during overload?",
          content:
            "Bounded queues protect memory and keep tail latency predictable.",
        },
        {
          type: "checklist",
          category: "node",
          title: "Draw the tenant overload boundary",
          content:
            "Mark the rejection point and explain how the service recovers.",
        },
      ],
    };
  }
  return Response.json({
    id: "fixture-" + ++requests,
    status: "completed",
    steps: [
      {
        type: "model_output",
        content: [{ type: "text", text: JSON.stringify(response) }],
      },
    ],
  });
};
