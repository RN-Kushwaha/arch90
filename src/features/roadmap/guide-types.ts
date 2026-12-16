export type Skill = {
  id: string;
  name: string;
  rating?: number;
};

export type Resource = {
  name: string;
  url: string;
};

export type Guide = {
  subject?: string;
  title: string;
  description: string;
  mastery: number;
  whatToLearn: string[];
  poc: string;
  skills: Skill[];
  proTip: string;
  additionalTopics: string[];
  interviewQuestions: string[];
  resources: Resource[];
  prev?: {
    slug: string;
    title: string;
  };
  next?: {
    slug: string;
    title: string;
  };
};
