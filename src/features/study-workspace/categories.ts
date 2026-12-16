export const categories = [
  {
    id: "react",
    name: "React Architecture & Performance",
    short: "React",
    color: "#7c3aed",
  },
  {
    id: "node",
    name: "Node.js Runtime & Microservices",
    short: "Node.js",
    color: "#059669",
  },
  {
    id: "aws",
    name: "AWS System Design & Scalability",
    short: "AWS",
    color: "#d97706",
  },
  {
    id: "leadership",
    name: "Engineering Leadership & Execution",
    short: "Leadership",
    color: "#2563eb",
  },
  { id: "programming", name: "Programming and technical skills", short: "Programming", color: "#087e83" },
] as const;
export type CategoryId = (typeof categories)[number]["id"];

export function categoryFor(value: string): CategoryId {
  if (/react|frontend|front.end|jsx|hydration/i.test(value)) return "react";
  if (/leadership|mentor|30-day|execution|communication|planning/i.test(value))
    return "leadership";
  if (/node|backend|microservice|api-design|streams|event.loop/i.test(value))
    return "node";
  return "aws";
}
