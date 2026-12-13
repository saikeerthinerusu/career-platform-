# SkillBridge Career Platform

An AI-powered career recommendation, skill-gap analysis, dynamic learning roadmap, and graph-learning platform built for students and early-career engineers.

## Project Description

The SkillBridge Career Platform combines a FastAPI + SQLite backend, a React + Vite frontend, a curated NetworkX knowledge graph (linking students, skills, career roles, courses, projects, certifications, and opportunities), and a Graph Representation Learning module (`Node2Vec` and `GraphSAGE`) to recommend career paths, uncover missing skills, and predict high-affinity skill-to-role links.

## Key Features

- **JWT Authentication & Student Profiles:** Secure registration/login, academic profiles, weekly availability tracking, and self-rated skill inventories.
- **Weighted Career Matching & AI Career Agent:** Deterministic weighted career scoring (`career_engine.py`), LinUCB feedback reward adaptation, and conversational AI career guidance.
- **SkillBridge Knowledge Graph:** CSV-backed NetworkX graph spanning `student`, `skill`, `career_role`, `course`, `project`, `certification`, and `opportunity` nodes with `has_skill`, `requires`, `prerequisite_of`, `teaches`, `uses_skill`, `targets_role`, and `validates` edges.
- **Graph Representation Learning & Link Prediction (`backend/skillbridge/ml/`):**
  - **Common Neighbours** topological baseline
  - **Node2Vec + Logistic Regression** (64-d random-walk embeddings with Hadamard edge features)
  - **GraphSAGE** (2-layer `SAGEConv` with mean aggregation, BCE link-prediction loss, and negative sampling in PyTorch Geometric)
  - Multi-seed (5 seeds) 80/10/10 evaluation reporting AUC-ROC, Average Precision, F1, Accuracy, and skill-to-career Hits@10 & Precision@10.
- **Interactive Graph Explorer & Skill-Gap UI:** Interactive `vis-network` graph explorer (color-coded by node type, click-to-inspect node details & ML predictions), Model Evaluation card, and "Related skills (graph learning)" suggestions alongside missing skills.
- **Dynamic Learning Roadmaps & Opportunities:** Personalized multi-phase roadmaps, portfolio projects, and real opportunity matching with bookmarks.

## Architecture

```text
career-platform/
├── src/                        # React + Vite frontend
│   ├── api.js                  # Axios client with JWT Bearer interceptor
│   ├── components/             # Layout & ProtectedRoute
│   └── pages/                  # Dashboard, SkillGap, CareerGraph (vis-network), Roadmap, AIAgent, etc.
├── backend/                    # FastAPI + SQLAlchemy backend
│   ├── main.py                 # API routes (auth, careers, roadmap, skillbridge graph & ML endpoints)
│   ├── career_engine.py        # Weighted career match scoring
│   ├── agent_service.py        # AI Career Agent + graph-learning skill suggestions
│   ├── roadmap_service.py      # Dynamic roadmap generator + related skills enrichment
│   ├── skillbridge/
│   │   ├── data_seed/          # Curated & demo CSV datasets (skills, careers, prerequisites, etc.)
│   │   ├── graph/              # knowledge_graph.py & module2.py (NetworkX loader)
│   │   └── ml/                 # Graph-learning pipeline
│   │       ├── graph_builder.py
│   │       ├── node2vec_model.py
│   │       ├── graphsage_model.py
│   │       ├── link_prediction.py
│   │       ├── evaluate.py
│   │       ├── predictor.py
│   │       ├── run_all.py
│   │       ├── artifacts/      # node2vec_embeddings.pkl, node2vec_lr.pkl, graphsage.pt
│   │       └── results/        # link_prediction_results.{json,md}, link_prediction_table.tex, roc_curves.png
│   └── tests/                  # Pytest suite
├── mobile/                     # Expo React Native mobile app (TypeScript)
│   ├── App.tsx                 # App root with SafeArea & AuthProvider
│   └── src/
│       ├── navigation/         # Bottom tabs + stack navigator
│       ├── screens/            # Auth, Dashboard, AI Agent, Skills, Skill Gap, Careers, Roadmap, Opportunities, Profile
│       ├── services/           # Axios JWT client + AsyncStorage helpers
│       └── context/            # Auth & configurable backend URL state
├── .env.example                # Environment variable template
└── README.md
```

## Tech Stack

- **Frontend:** React 19, Vite, React Router, Axios, Recharts, `vis-network` / `vis-data`, Lucide React
- **Backend:** FastAPI, Uvicorn, SQLAlchemy, SQLite, PyJWT, `pwdlib[argon2]`, Pydantic
- **Graph & ML:** NetworkX, NumPy, Pandas, Scikit-Learn, Gensim, `node2vec`, PyTorch, PyTorch Geometric, Matplotlib
- **Testing:** Pytest, HTTPX

## Setup Instructions

### 1. Environment Variables

Copy `.env.example` to `.env` (or export the variables in your shell):

```bash
cp .env.example .env
```

Set `CAREER_JWT_SECRET` (required before starting the backend) and optionally `GEMINI_API_KEY` (for external Gemini chat replies).

### 2. Backend Setup (Windows & Cross-Platform)

> **Windows Python Note:** Use **Python 3.11–3.13** (64-bit). Prebuilt `gensim` wheels are available through Python 3.13 on Windows, avoiding the need for Microsoft Visual C++ Build Tools.

```powershell
cd backend
py -3.13 -m venv venv
.\venv\Scripts\Activate.ps1

# Install CPU build of PyTorch first (recommended on Windows without CUDA GPU)
python -m pip install --upgrade pip
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu

# Install remaining backend and ML dependencies
python -m pip install -r requirements.txt
```

Start the FastAPI server:

```powershell
$env:CAREER_JWT_SECRET = "your-secret-key"
uvicorn main:app --reload --port 8001
```

### 3. Frontend Setup

From the repository root:

```bash
npm install
npm run dev
```

The Vite dev server runs at `http://localhost:5173` and connects to the backend at `http://127.0.0.1:8001`.

### 4. Mobile App Setup (Expo React Native)

From `mobile/`:

```bash
npm install
npm run start
```

To connect from a physical phone using **Expo Go**, start the backend bound to all interfaces on port `8001`:

```powershell
uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```

Then either set `EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:8001` in `mobile/.env` (see `mobile/.env.example`) or tap the **Backend** URL toggle on the login screen / Profile screen inside the app. On Android Emulator, the app defaults to `http://10.0.2.2:8001`.

## Running the Graph-Learning ML Module

From `backend/`:

```bash
python -m skillbridge.ml.run_all
```

This command:
1. Loads the SkillBridge knowledge graph via `skillbridge.graph.module2` and converts it to an undirected learning graph with one-hot node type and skill category features.
2. Trains full-graph **Node2Vec** embeddings (`artifacts/node2vec_embeddings.pkl` & `artifacts/node2vec_lr.pkl`) and **GraphSAGE** (`artifacts/graphsage.pt`).
3. Runs a 5-seed (`42, 123, 456, 789, 2026`) link-prediction benchmark on an 80% train / 10% validation / 10% test split with 1:1 random negative sampling comparing:
   - Common Neighbours
   - Node2Vec + Logistic Regression (Hadamard product)
   - GraphSAGE (2-layer `SAGEConv`, hidden=64, output=32, mean aggregation, dropout=0.3, Adam lr=0.01, 100 epochs)

## Where to Find the Evaluation Results

After running `python -m skillbridge.ml.run_all`, the following files are generated in `backend/skillbridge/ml/results/`:

- `link_prediction_results.json` — Full per-seed and aggregated (`mean`, `std`) metrics, graph size summary, and hyperparameters (also served via `GET /api/skillbridge/ml/evaluation`).
- `link_prediction_results.md` — Markdown comparison table.
- `link_prediction_table.tex` — Standalone LaTeX `tabular` environment ready to `\input{}` in a report.
- `roc_curves.png` — 5-seed mean ± std ROC curve comparison plot.

## Running Backend Tests

From `backend/`:

```bash
pytest
```

## Screenshots

> Add UI screenshots in `docs/screenshots/` after running the web app locally:
> - **Dashboard & Career Recommendations:** `docs/screenshots/dashboard.png`
> - **Skill Gap & Related Skills (Graph Learning):** `docs/screenshots/skill_gap.png`
> - **Interactive Career Knowledge Graph & Model Evaluation Card:** `docs/screenshots/career_graph.png`
> - **ROC Curves Plot:** `backend/skillbridge/ml/results/roc_curves.png`

## Team & Credits

- **Team Members:** G V N S Jahnavi, N Sai Keerthi
- **Project Guide:** Dr. K. Praveen Kumar
- **Institution:** Velagapudi Ramakrishna Siddhartha Engineering College (VRSEC), Vijayawada
