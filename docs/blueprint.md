# **App Name**: Architeck

## Core Features:

- Authentication & Redirection: Implement authentication using NextAuth.js with Google Login. Redirect unauthenticated users to login/signup/forgot pages, and redirect authenticated users to /dashboard.
- Dashboard: Display graph charts (using a library like Recharts or Chart.js) and widgets for recent activities to visualize key learning metrics.
- Self-Assessment: Interactive forms on the assessment page for users to evaluate their current knowledge. Store the assessment results, and let users update their assessments at any time.
- Personalized Roadmap: Dynamically generate a roadmap/plan based on the user's self-assessment results, outlining a week-by-week plan to becoming a software architect. The roadmap uses an LLM as a tool to decide if, and when, a skill should be part of the users personalized roadmap.
- AI Architect Chat: Integrate an AI chat feature where users can ask questions and receive guidance related to software architecture concepts.
- Learning Resources: Implement features for video library, study materials, quick notes, documents, flashcards, diagrams, and a whiteboard.

## Style Guidelines:

- Primary color: Deep purple (#6750A4) to evoke sophistication and learning.
- Background color: Light gray (#F2F0F7), a desaturated version of the primary, for a clean, professional look.
- Accent color: Teal (#50A48B), an analogous hue, to highlight key actions and elements.
- Body font: 'Inter', a grotesque-style sans-serif, for the body.
- Headline font: 'Space Grotesk', a sans-serif, for a computerized, techy look.
- Use Radix UI Icons for consistent, clean, and modern icons throughout the application.
- Standard admin layout with a sidebar navigation and topbar for user information and settings.
- Subtle animations for transitions and feedback on user interactions.