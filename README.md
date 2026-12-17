# ShipCheck

ShipCheck is a full-stack service registry for the Frigga Cloud Labs technical assessment. It gives platform teams a clear view of service ownership, environments, release-readiness scores, and production readiness.

## Features

- Service CRUD: create, list, view, update, and delete services
- Readiness scoring of `0`, `33`, `67`, or `100`
- Strict Release Gate that blocks a `Production Ready` status below `100%`
- Automatic downgrade to `Needs Review` when a readiness check is unchecked
- Search and environment/status filters
- Centralized JSON error handling for validation, casting, and API failures

## Tech Stack

- MongoDB Atlas
- Express
- React
- Vite
- Node.js
- Mongoose

## Architecture

```text
React client
    |
    | REST API (fetch)
    v
Express routes
    |
    v
Controller + Release Gate
    |
    v
Mongoose Service model
    |
    v
MongoDB Atlas
```

The request flow is: client → REST API → controller/Release Gate → Mongoose model → MongoDB Atlas.

## Repository Structure

```text
ShipCheck/
├── server/
│   ├── controllers/
│   │   └── serviceController.js
│   ├── models/
│   │   └── Service.js
│   ├── routes/
│   │   └── serviceRoutes.js
│   ├── test/
│   │   └── serviceController.test.js
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── docs/
│   └── screenshots/
│       ├── dashboard.png
│       ├── register-service.png
│       ├── readiness-checklist.png
│       └── production-ready.png
├── CODE0_NOTES.md
└── README.md
```

## REST API

All service routes are mounted under `/api/services`.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/services` | Create a service |
| `GET` | `/api/services` | List services; supports `search`, `environment`, and `status` query parameters |
| `GET` | `/api/services/:id` | Get one service by ID |
| `PATCH` | `/api/services/:id` | Update service fields or readiness checks |
| `DELETE` | `/api/services/:id` | Delete a service by ID |

## Local Setup

### Prerequisites

- Node.js and npm
- A MongoDB Atlas cluster and database credentials
- Network access from your machine to MongoDB Atlas

### 1. Clone the repository

```bash
git clone https://github.com/rxhmn1/ShipCheck.git
cd ShipCheck
```

### 2. Install dependencies

In one terminal:

```bash
cd server
npm install
```

In another terminal:

```bash
cd client
npm install
```

### 3. Configure environment variables

Copy the server template and provide your MongoDB Atlas connection string:

```bash
cd server
cp .env.example .env
```

Set `MONGODB_URI` to a MongoDB Atlas connection string and keep `PORT=5000` unless you intentionally use another port.

Copy the client template:

```bash
cd client
cp .env.example .env
```

The included local default is:

```text
VITE_API_URL=http://localhost:5000/api/services
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp` if required.

### 4. Run both servers

Start the Express API:

```bash
cd server
node server.js
```

The API listens on `http://localhost:5000` by default.

Start the Vite client in a second terminal:

```bash
cd client
npm run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`.

### 5. Run backend unit tests

```bash
cd server
npm test
```

The backend unit test suite reports `9` tests: `9` passed and `0` failed.

### 6. Build the client

```bash
cd client
npm run build
```

## Screenshots

### Dashboard

![ShipCheck service registry dashboard](docs/screenshots/dashboard.png)

### Register service

![Register service dialog](docs/screenshots/register-service.png)

### Readiness checklist
![Production-ready service state](docs/screenshots/production-ready.png)
![Service readiness checklist](docs/screenshots/readiness-checklist.png)

## AI-Assisted Development with Code0

### 1. Express and MongoDB Atlas setup

- **How Code0 helped:** Code0 reviewed the Express server entry point, environment loading, Mongoose connection flow, and DNS setup.
- **Independently verified:** `/api/health` was tested in the browser, and local Wi-Fi DNS `SRV` lookup failures and Atlas authentication were resolved independently.
- **Outcome:** The backend connects to MongoDB Atlas and serves the API on port `5000`.

### 2. Mongoose Service schema

- **How Code0 helped:** Code0 generated the Mongoose `Service` model with the readiness fields, nested boolean checks, required values, trims, and status enums.
- **Independently verified:** Schema defaults, required fields, string trimming, and enum validation rules were checked.
- **Outcome:** The model provides the data structure used by the CRUD routes and Release Gate.

### 3. CRUD API, Release Gate, and unit tests

- **How Code0 helped:** Code0 generated the service controller, routes, centralized JSON error handling, readiness calculation, and 9-test unit suite.
- **Independently verified:** `npm test` was run; it confirmed readiness scores, HTTP `400` Release Gate responses below `100%`, automatic downgrades, search/filter behavior, and deletion.
- **Outcome:** The REST API and release-readiness rules are complete and tested.

### 4. React registry SPA and end-to-end verification

- **How Code0 helped:** Code0 generated the React registry SPA and styles with metrics, service registration, filters, readiness controls, promotion enforcement, and deletion.
- **Independently verified:** The SPA was tested against the Express API and MongoDB Atlas, including live API status, score progression from `0%` through `33%`, `67%`, and `100%`, blocked promotion below `100%`, and search filtering.
- **Outcome:** The full-stack ShipCheck application is complete and verified end-to-end.
