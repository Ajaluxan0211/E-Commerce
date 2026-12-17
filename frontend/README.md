# AUREXA E-Commerce — Frontend

Interactive, animated React + Vite + Tailwind CSS + Framer Motion frontend situated in `frontend/`, ready to pair with your upcoming `backend/` folder.

## Quick Start

```bash
cd frontend
npm install
npm run dev
```

## Backend Integration Ready

When you build your backend (`backend/`), create a `.env` file in `frontend/` based on `.env.example`:

```env
VITE_API_BASE_URL=http://localhost:5000
```

All API calls are centralized in `src/services/api.js`:
- `GET /api/products` — Catalog listing & query filters
- `POST /api/orders` — Cart & express checkout submission
- `POST /api/auth/login` — Customer login
- `POST /api/auth/register` — Customer registration
- `POST /api/support` — Customer support ticket submission
