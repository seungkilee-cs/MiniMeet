# MiniMeet Setup, Startup, and Testing Guide

This document outlines the complete instructions required to set up the MiniMeet application, including the NestJS backend, React frontend, and all necessary external services.

## Prerequisites
- **Node.js**: v18 or later is recommended.
- **Docker**: For running external databases and services.
- **npm** or **Yarn**: Package manager.

---

## 1. Local Infrastructure Setup

MiniMeet uses several services defined in `docker-compose.yml`:
- **MySQL** (Relational Database)
- **MongoDB** (NoSQL Database)
- **Redis** (In-Memory Data Store / Cache)
- **Elasticsearch** (Search Engine)

### Start Services
From the root of the project, run:
```bash
docker-compose up -d
```
This will start all required services in the background.

---

## 2. Server Setup (Backend)

The backend is a NestJS application located in the `minimeet-server` directory.

### Installation
Navigate to the server directory and install dependencies:
```bash
cd minimeet-server
npm install
```

### Starting the Server
Start the server in development mode (with hot reloading):
```bash
npm run start:dev
```

### Testing the Server
Run the automated test suite:
```bash
# Unit tests
npm run test

# End-to-End tests
npm run test:e2e
```

---

## 3. Client Setup (Frontend)

The frontend is a React application located in the `minimeet-client` directory.

### Installation
Navigate to the client directory and install dependencies:
```bash
cd minimeet-client
npm install
```

### Starting the Client
Start the React development server:
```bash
npm start
```
The application should automatically open in your browser at `http://localhost:3000`.

### Testing the Client
Run the React test suite in watch mode:
```bash
npm test
```

---

## 4. Overall Development Workflow

1. Ensure Docker Desktop is running.
2. Run `docker-compose up -d` in the root folder.
3. Open a terminal, run `cd minimeet-server && npm run start:dev`.
4. Open a second terminal, run `cd minimeet-client && npm start`.
5. Access the application on `http://localhost:3000`.
