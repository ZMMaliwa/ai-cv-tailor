/**
 * A curated dictionary of tech skills and their common aliases.
 * Keys are the canonical name shown in the UI; values are lowercase aliases
 * matched against the text. Extend this list as you go.
 */
export const SKILLS: Record<string, string[]> = {
  JavaScript: ["javascript", "js", "es6", "ecmascript"],
  TypeScript: ["typescript", "ts"],
  Python: ["python", "python3"],
  Java: ["java"],
  "C#": ["c#", "csharp", ".net", "dotnet", "asp.net"],
  PHP: ["php", "laravel"],
  Go: ["golang"],
  SQL: ["sql", "t-sql", "pl/sql"],
  HTML: ["html", "html5"],
  CSS: ["css", "css3", "sass", "scss"],
  "Tailwind CSS": ["tailwind", "tailwindcss", "tailwind css"],
  React: ["react", "react.js", "reactjs"],
  "Next.js": ["next.js", "nextjs", "next js"],
  Angular: ["angular"],
  "Vue.js": ["vue", "vue.js", "vuejs"],
  Redux: ["redux"],
  "Node.js": ["node", "node.js", "nodejs"],
  Express: ["express", "express.js", "expressjs"],
  Django: ["django", "django rest framework", "drf"],
  FastAPI: ["fastapi"],
  Flask: ["flask"],
  "REST APIs": ["rest", "restful", "rest api", "rest apis"],
  GraphQL: ["graphql"],
  PostgreSQL: ["postgres", "postgresql"],
  MySQL: ["mysql"],
  MongoDB: ["mongodb", "mongo"],
  Supabase: ["supabase"],
  Firebase: ["firebase"],
  Redis: ["redis"],
  Docker: ["docker", "containers", "containerisation", "containerization"],
  Kubernetes: ["kubernetes", "k8s"],
  "CI/CD": ["ci/cd", "cicd", "continuous integration", "continuous delivery", "github actions", "jenkins"],
  Git: ["git", "github", "gitlab", "bitbucket"],
  AWS: ["aws", "amazon web services", "lambda", "ec2", "s3"],
  Azure: ["azure"],
  GCP: ["gcp", "google cloud"],
  Linux: ["linux", "unix", "bash"],
  Jest: ["jest"],
  Testing: ["unit testing", "unit tests", "tdd", "integration testing", "cypress", "playwright"],
  "React Native": ["react native"],
  Flutter: ["flutter", "dart"],
  Agile: ["agile", "scrum", "kanban", "sprint"],
  "AI / LLMs": ["llm", "llms", "openai", "chatgpt", "claude", "generative ai", "genai", "prompt engineering", "copilot"],
  "Machine Learning": ["machine learning", "ml", "tensorflow", "pytorch", "scikit-learn"],
  "Power BI": ["power bi", "powerbi"],
  Microservices: ["microservices", "microservice"],
};

/** Phrases that usually mark a requirement as essential rather than a nice-to-have. */
export const REQUIRED_HINTS = ["must have", "required", "requirements", "essential", "minimum", "proficient", "strong"];
export const NICE_HINTS = ["nice to have", "advantageous", "beneficial", "bonus", "preferred", "plus"];
