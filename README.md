# 🚀 PlacementPrep AI — AI-Powered Placement Preparation Platform

PlacementPrep AI is a full-stack, AI-powered placement preparation platform designed to help students prepare for technical interviews, improve their resumes, practice coding, and track their placement readiness through a unified dashboard.

The platform combines AI-powered interview evaluation, ATS-style resume analysis, personalized learning roadmaps, AI mentorship, and progress analytics using modern web technologies and cloud services.

<p align="center">
  <a href="https://placement-prep-ai-ft14.vercel.app/">
    <strong>🌐 Live Demo</strong>
  </a>
  &nbsp; • &nbsp;
  <a href="https://github.com/hariom-p1306/PlacementPrepAI">
    <strong>💻 GitHub Repository</strong>
  </a>
</p>

---

## ✨ Key Features

### 🤖 AI Interview Preparation

- Practice HR, DBMS, OOPS, DSA, and technical interviews.
- Generate interview questions based on selected topics and difficulty.
- Evaluate answers using the Groq LLM API.
- Receive scores, strengths, weaknesses, and improvement suggestions.
- Get ideal answers and actionable feedback.
- Timer-based interview sessions and voice input support.
- Maintain interview history and track performance.

### 📄 AI Resume Analyzer

- Upload PDF and text-based resumes.
- Extract resume content for analysis.
- Secure file uploads using AWS S3 presigned URLs.
- Generate ATS-style scores and role-specific feedback.
- Analyze skills and keyword matching.
- Identify missing skills and improvement areas.
- Maintain resume analysis history.

### 📊 Performance Dashboard

- Track completed interview sessions.
- View average interview scores.
- Monitor resume ATS scores.
- Identify weak areas and improvement opportunities.
- View recent interview and resume activity.
- Display preparation progress using analytics.

### 🧠 Personalized AI Roadmap

- Generate structured learning roadmaps.
- Create goal-oriented preparation plans.
- Identify skill gaps and learning priorities.

### 💬 AI Mentor

- Get guidance on DSA, interviews, resumes, and projects.
- Receive placement preparation suggestions.
- Interact through a conversational AI interface.

### 📝 Cover Letter Generator

- Generate role-specific cover letters.
- Customize content according to job descriptions.
- Support internship and full-time job applications.

### 💻 Coding Practice Support

- Practice DSA-oriented interview questions.
- Get AI-powered coding feedback.
- Improve problem-solving and technical interview preparation.

---

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript, Tailwind CSS |
| Backend | Next.js API Routes |
| AI Integration | Groq LLM API |
| Authentication | Clerk |
| Database | PostgreSQL |
| ORM | Prisma |
| Caching / Rate Limiting | Redis, Upstash |
| Cloud Storage | AWS S3, Presigned URLs |
| State Management | Zustand |
| Data Visualization | Recharts |
| Resume Parsing | PDF.js |
| Containerization | Docker |
| Deployment | Vercel |
| Version Control | Git, GitHub |

---

## 🏗️ System Architecture

The application follows a modular full-stack architecture. The Next.js frontend communicates with backend API routes, which handle authentication, AI integrations, database operations, rate limiting, and file storage workflows.

```mermaid
flowchart TD
    A[User] --> B[Next.js Frontend]
    B --> C[Next.js API Routes]

    C --> D[Clerk Authentication]

    C --> E[Interview APIs]
    C --> F[Resume APIs]
    C --> G[Roadmap API]
    C --> H[AI Mentor API]
    C --> I[Cover Letter API]
    C --> J[AWS S3 Upload API]

    E --> K[Groq LLM API]
    F --> K
    G --> K
    H --> K
    I --> K

    C --> L[Prisma ORM]
    L --> M[(PostgreSQL)]

    C --> N[(Redis / Upstash)]

    J --> O[AWS S3 Private Bucket]

    M --> P[Dashboard Analytics]
    P --> B
```

---

## ⚡ API Performance Optimization

A key engineering improvement in PlacementPrep AI was optimizing the response latency of frequently used backend APIs.

### Improvements Implemented

- **Parallel Database Queries:** Used `Promise.all()` to execute independent Prisma database queries concurrently instead of sequentially.
- **Lightweight User Lookup:** Introduced `getCurrentDbUserId()` to retrieve only the required internal database user ID for existing users, avoiding unnecessary full Clerk profile fetches.
- **Reduced Redundant Operations:** Removed unnecessary database queries and reused already-fetched data where possible.
- **Selective Data Retrieval:** Used Prisma `select` queries to retrieve only the required database fields.

### Benchmark Results

The following results were measured using a local Next.js production build.

| API Endpoint | Before | After | Latency Reduction |
|---|---:|---:|---:|
| Dashboard | 150.75 ms | 63.21 ms | **58.1%** |
| Interview History | 875.79 ms | 78.81 ms | **91.0%** |
| Resume History | 1170.65 ms | 77.86 ms | **93.3%** |

### Benchmark Methodology

- One warm-up request per endpoint.
- 30 measured requests per endpoint.
- Same authenticated session.
- 90 total measured requests.
- 100% successful responses in the reported benchmark run.

> **Note:** These are local production-build benchmark results, not production traffic measurements. Actual latency may vary depending on database location, network conditions, and workload.

### Optimization Documentation

For implementation details, benchmark methodology, code examples, and interview explanations:

📄 **[API Performance Optimization — Technical & Interview Guide](docs/API-Optimization-Interview-Guide.pdf)**

---

## 🔐 Secure AWS S3 Resume Uploads

PlacementPrep AI uses AWS S3 presigned URLs to upload resume files directly from the browser to a private S3 bucket.

### Upload Workflow

```text
User selects a resume
        ↓
Frontend requests a presigned URL
        ↓
Next.js API authenticates the user with Clerk
        ↓
Backend generates an AWS S3 presigned URL
        ↓
Frontend uploads directly to private S3 storage
        ↓
S3 object key is used in the resume workflow
```

### Security Considerations

- AWS credentials remain on the server.
- Files are stored in a private S3 bucket.
- Presigned URLs are temporary and time-limited.
- IAM permissions restrict access to required S3 operations.
- Upload requests are authenticated.

---

## 📡 Important API Routes

| API Route | Purpose |
|---|---|
| `/api/interview/generate` | Generates interview questions |
| `/api/interview/evaluate` | Evaluates interview answers |
| `/api/interview/history` | Retrieves interview history |
| `/api/interview/cleanup` | Cleans up incomplete sessions |
| `/api/interview/run-code` | Coding practice workflow |
| `/api/resume/analyze` | Analyzes uploaded resumes |
| `/api/resume/history` | Retrieves resume analysis history |
| `/api/upload/presigned-url` | Generates AWS S3 upload URLs |
| `/api/dashboard` | Retrieves dashboard analytics |
| `/api/roadmap` | Generates learning roadmaps |
| `/api/mentor` | Provides AI mentor guidance |
| `/api/cover-letter` | Generates cover letters |

---

## 📁 Project Structure

```text
PlacementPrepAI/
├── docs/
│   └── API-Optimization-Interview-Guide.pdf
│
├── my-app/
│   ├── prisma/
│   │   └── schema.prisma
│   │
│   ├── public/
│   │
│   ├── src/
│   │   ├── app/
│   │   │   ├── api/
│   │   │   │   ├── interview/
│   │   │   │   ├── resume/
│   │   │   │   ├── upload/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── roadmap/
│   │   │   │   ├── mentor/
│   │   │   │   └── cover-letter/
│   │   │   │
│   │   │   ├── interview/
│   │   │   ├── resume/
│   │   │   ├── roadmap/
│   │   │   ├── mentor/
│   │   │   └── cover-letter/
│   │   │
│   │   ├── components/
│   │   ├── data/
│   │   ├── features/
│   │   ├── hooks/
│   │   └── lib/
│   │
│   ├── docker-compose.yml
│   ├── Dockerfile
│   ├── package.json
│   └── README.md
│
└── README.md
```

---

## ⚙️ Local Development Setup

### Prerequisites

- Node.js
- npm
- Docker Desktop
- PostgreSQL
- Redis
- Required API credentials

### 1. Clone the Repository

```bash
git clone https://github.com/hariom-p1306/PlacementPrepAI.git

cd PlacementPrepAI/my-app
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env.local` file in the application directory.

```env
GROQ_API_KEY="your_groq_api_key"

NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="your_clerk_publishable_key"
CLERK_SECRET_KEY="your_clerk_secret_key"

DATABASE_URL="your_postgresql_database_url"
REDIS_URL="your_redis_url"

AWS_REGION="your_aws_region"
AWS_ACCESS_KEY_ID="your_aws_access_key_id"
AWS_SECRET_ACCESS_KEY="your_aws_secret_access_key"
AWS_S3_BUCKET_NAME="your_s3_bucket_name"
```

Never commit `.env`, `.env.local`, or actual credentials to GitHub.

### 4. Start Local Services

If your Docker Compose configuration includes Redis and PostgreSQL:

```bash
docker compose up -d redis postgres
```

### 5. Generate Prisma Client

```bash
npx prisma generate
```

### 6. Apply Database Schema

Use the database migration workflow configured for the project:

```bash
npx prisma migrate deploy
```

For a development database where migrations are being created:

```bash
npx prisma migrate dev
```

### 7. Start the Development Server

```bash
npm run dev
```

Open the application:

```text
http://localhost:3000
```

### 8. Run the Production Build (Optional)

To test the optimized production build locally:

```bash
npm run build
```

Start the production server on port 3001:

```bash
.\node_modules\.bin\next.cmd start -p 3001
```

Open:

```text
http://localhost:3001
```

**Note:** Use `npm run dev` for regular development. Use the production build and `next start` when testing production-mode behavior or measuring API response latency.

---

## 📚 Key Engineering Concepts

While developing PlacementPrep AI, I worked with:

- Full-stack development using Next.js and TypeScript.
- REST API design and backend workflows.
- LLM integration using the Groq API.
- Authentication and user management using Clerk.
- Relational database design with PostgreSQL and Prisma.
- Redis-based rate limiting and caching workflows.
- Parallel asynchronous operations using `Promise.all()`.
- API latency measurement and performance optimization.
- Secure AWS S3 presigned file uploads.
- IAM policies and S3 CORS configuration.
- Docker-based local development.
- Error handling, API timeouts, and fallback workflows.
- Production build debugging and deployment.

---

## 🔮 Future Improvements

- Automated CI/CD using GitHub Actions.
- Application error monitoring with Sentry.
- Background job processing with BullMQ.
- Advanced resume matching against job descriptions.
- Downloadable interview and resume reports.
- More DSA questions and practice workflows.
- Admin dashboard and platform analytics.
- Email notifications for generated reports.

---

## 👨‍💻 Author

**Hariom Patel**

Full Stack Developer | Backend Development | Next.js | TypeScript | AI Applications | DSA

- GitHub: [hariom-p1306](https://github.com/hariom-p1306)
- LinkedIn: [Hariom Patel](https://www.linkedin.com/in/hariom-patel-dev)
- Portfolio: [Portfolio Website](https://future-fs-01-ten-ashen.vercel.app/)

---

<p align="center">
  ⭐ If you find this project useful, consider giving it a star!
  <br/>
  Built with dedication to make placement preparation smarter and more accessible.
</p>