# Online Code Editor

A full-stack, browser-based code editor for **Python** and **Java** with real-time collaboration, stdin support, secure sandboxed execution, and persistent snippets — built to feel like a lightweight **VS Code in the cloud**.

![Node](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Isolated_Runs-2496ED?logo=docker&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-Real--time-010101?logo=socket.io)

---

## Overview

**Online Code Editor** lets developers write code in the browser, provide program input (stdin), run it against a remote API, and see results in a terminal-style panel — without installing an IDE locally.

The project demonstrates end-to-end product thinking: JWT authentication with automatic sign-in after registration, multi-language execution, sandboxed runtimes, live multi-user editing, a minimal light/dark UI, and cloud deployment readiness.

**Ideal for:** portfolio reviews, system design discussions, and demos of full-stack + DevOps skills.

---

## Features

### Editor & execution
- **Monaco Editor** — VS Code–style editing with syntax highlighting for Python and Java, line numbers, and a resizable panel
- **Multi-language** — switch between **Python** and **Java** from the toolbar; language-specific starter templates
- **Standard input (stdin)** — dedicated input panel; one line per `input()` (Python) or `Scanner` read (Java)
- **Run code** — execute via REST API with stdout/stderr in a terminal-themed output panel
- **Smart errors** — classified timeout, syntax/compile, and runtime messages
- **Sandboxed execution** — Docker containers with CPU, memory, and network isolation (`auto` falls back to local Python/Java on the host)

### UI & experience
- **Light & dark themes** — toggle in the header (or on the auth screen); preference saved in `localStorage`; Monaco switches between `vs` and `vs-dark`
- **Minimal aesthetic** — clean white/grey light mode and zinc dark mode with DM Sans + JetBrains Mono
- **Scrollable layout** — full-page scroll when editor, input, and output exceed the viewport

### Collaboration & persistence
- **Real-time collaboration** — Socket.io syncs editor content across users in the same session
- **JWT authentication** — register and login; **registration signs you in immediately** (no second login step)
- **Save snippets** — store code per user in MongoDB; load from a sidebar with timestamps
- **Reset & templates** — one-click restore of default code and sample stdin per language

### Production-ready backend
- Environment-based configuration (`JWT`, `MongoDB`, CORS, execution mode, Docker images)
- Execution lock, stdin/output size limits (64 KB each), and 5-second timeout
- Health check endpoint for cloud hosting
- Deploy guides for **Render**, **Railway**, **Vercel**, and **Netlify**

---

## Tech stack

| Layer | Technologies |
| ----- | ------------ |
| **Frontend** | React 19, Vite, Monaco Editor, Axios, Socket.io Client, CSS theme variables |
| **Backend** | Node.js, Express 5, Socket.io, JWT, bcrypt |
| **Database** | MongoDB (native driver) |
| **Execution** | Docker (Python 3.12 Alpine, Eclipse Temurin 21 JDK) + local Python/Java fallback |
| **DevOps** | dotenv, Render/Railway blueprints, static SPA hosting |

---

## Architecture

```mermaid
flowchart TB
    subgraph Client["Browser (React + Vite)"]
        UI[Monaco Editor UI]
        Input[Stdin Panel]
        Theme[Light / Dark Theme]
        Auth[Auth / JWT]
        SocketC[Socket.io Client]
    end

    subgraph Server["Node.js API"]
        API[Express REST]
        WS[Socket.io Server]
        Runner[Code Runner]
        Py[Python Runner]
        Java[Java Runner]
    end

    subgraph Data["Data & Runtime"]
        DB[(MongoDB)]
        DockerPy[Docker Python]
        DockerJava[Docker Java]
    end

    UI --> API
    Input --> API
    Auth --> API
    SocketC --> WS
    API --> Runner
    Runner --> Py
    Runner --> Java
    Py --> DockerPy
    Java --> DockerJava
    API --> DB
    WS --> UI
```

---

## Project structure

```
online-code-editor/
├── frontend/                    # React + Vite SPA
│   ├── src/
│   │   ├── App.jsx              # Main editor layout
│   │   ├── Auth.jsx             # Login / register
│   │   ├── CodeEditor.jsx       # Monaco wrapper
│   │   ├── ThemeToggle.jsx      # Light / dark switch
│   │   ├── theme.js / useTheme.js
│   │   ├── api.js               # Axios + JWT helpers
│   │   └── socket.js            # Real-time client
│   └── dist/                    # Production build output
├── backend/                     # Express API
│   ├── src/
│   │   ├── index.js             # Server entry
│   │   ├── codeRunner.js        # Language dispatch (python | java)
│   │   ├── pythonRunner.js      # Python execution
│   │   ├── javaRunner.js        # Java compile + run
│   │   ├── dockerRunner.js      # Docker isolation
│   │   ├── localRunner.js       # Host Python / Java
│   │   └── routes/              # Auth routes
│   └── docker/
│       ├── python-runner/       # Python 3.12 image
│       └── java-runner/         # JDK 21 image
├── DEPLOYMENT.md                # Cloud deployment guide
└── README.md
```

---

## Run locally

### Prerequisites

- **Node.js** 18+
- **MongoDB** (local or [MongoDB Atlas](https://www.mongodb.com/cloud/atlas))
- **Python** 3.x (for local execution fallback)
- **Java JDK** with `javac` and `java` on `PATH` (for local Java execution fallback)
- **Docker Desktop** (optional, recommended for sandboxed execution)

### 1. Clone and configure

```bash
git clone <your-repo-url>
cd online-code-editor
```

**Backend** — copy env template:

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` (minimum):

```env
MONGODB_URI=mongodb://127.0.0.1:27017
JWT_SECRET=your-local-dev-secret
FRONTEND_URL=http://localhost:5173
CODE_EXECUTION_MODE=auto
```

**Frontend** — for local dev, leave `VITE_API_URL` unset so the Vite dev server proxies API requests to the backend (avoids CORS and Windows `localhost` quirks). Only set it for production builds:

```bash
cd ../frontend
cp .env.example .env
# Production only:
# VITE_API_URL=https://your-backend.example.com
```

### 2. Docker images (recommended for sandboxed runs)

```bash
cd backend
npm install
npm run docker:build
```

This builds both `online-code-editor-python:latest` and `online-code-editor-java:latest`. You can build individually:

```bash
npm run docker:build:python
npm run docker:build:java
```

### 3. Start the backend

```bash
cd backend
npm run dev
```

API: `http://127.0.0.1:5000` · Health: `GET /api/health`

### 4. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

App: `http://localhost:5173`

### 5. Try it

1. **Register** — you are signed in automatically and taken to the editor  
2. Pick **Python** or **Java** from the language dropdown  
3. Use the default template or write your own code  
4. Enter stdin in the **Input (stdin)** panel (e.g. `Alice` for the sample templates)  
5. Click **Run Code** — output appears in the terminal panel  
6. Toggle **Dark** / **Light** in the header  
7. Click **Save Code** — snippet appears in the sidebar  
8. Open a second browser window — edits sync in real time  

### Java notes

- Use a `public class` whose name matches the file (default template uses `Main`)
- For `Scanner`, put one line of input per read in the stdin panel
- Compile errors and runtime stack traces are shown in the terminal panel

---

## API overview

| Method | Endpoint | Auth | Description |
| ------ | -------- | ---- | ----------- |
| `POST` | `/auth/signup` | — | Create account; returns JWT + user |
| `POST` | `/auth/login` | — | Login; returns JWT + user |
| `GET` | `/auth/me` | JWT | Current user |
| `POST` | `/run` | — | Execute code (see body below) |
| `POST` | `/save` | JWT | Save snippet |
| `GET` | `/snippets` | JWT | List user snippets |
| `GET` | `/api/health` | — | Health check |

### `POST /run` body

```json
{
  "code": "print('Hello')",
  "language": "python",
  "stdin": "optional input\nsecond line\n"
}
```

| Field | Type | Required | Description |
| ----- | ---- | -------- | ----------- |
| `code` | string | Yes | Source code to execute |
| `language` | string | No | `"python"` (default) or `"java"` |
| `stdin` | string | No | Standard input passed to the program (max 64 KB) |

---

## Deployment

Step-by-step instructions for production (MongoDB Atlas, Render, Railway, Vercel, Netlify):

**[DEPLOYMENT.md](./DEPLOYMENT.md)**

Docker execution details:

**[backend/docker/README.md](./backend/docker/README.md)**

---

## Scripts

| Location | Command | Description |
| -------- | ------- | ----------- |
| `frontend` | `npm run dev` | Development server (proxies `/auth`, `/run`, etc. to backend) |
| `frontend` | `npm run build` | Production build → `dist/` |
| `frontend` | `npm run preview` | Preview production build |
| `backend` | `npm run dev` | API with hot reload |
| `backend` | `npm start` | Production API |
| `backend` | `npm run docker:build` | Build Python + Java runner images |
| `backend` | `npm run docker:build:python` | Build Python image only |
| `backend` | `npm run docker:build:java` | Build Java image only |

---

## Environment variables (backend)

| Variable | Description |
| -------- | ----------- |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret for signing JWTs |
| `FRONTEND_URL` | Allowed CORS origin(s), comma-separated |
| `CODE_EXECUTION_MODE` | `auto`, `docker`, or `local` |
| `PYTHON_CMD` | Python executable (default: `python`) |
| `DOCKER_PYTHON_IMAGE` | Docker image for Python runs |
| `DOCKER_JAVA_IMAGE` | Docker image for Java runs |
| `DOCKER_MEMORY_LIMIT` | Container memory cap (default: `128m`) |
| `DOCKER_CPU_LIMIT` | Container CPU cap (default: `0.5`) |

---

## Future improvements

- [ ] **More languages** — JavaScript, C/C++ via pluggable runtimes  
- [ ] **Private collaboration rooms** — shareable session links instead of one global room  
- [ ] **Snippet titles & folders** — organize saved code with search and tags  
- [ ] **Execution history** — log past runs with timestamps and outputs  
- [ ] **Shareable read-only snippet links** — public view without login  
- [ ] **Rate limiting** — per-user run quotas and abuse prevention  
- [ ] **Operational Transform (OT)** — finer-grained collaborative editing  
- [ ] **CI/CD pipeline** — GitHub Actions for test, build, and deploy  

---

## License

ISC

---

<p align="center">
  Built as a portfolio full-stack project — feedback and contributions welcome.
</p>
