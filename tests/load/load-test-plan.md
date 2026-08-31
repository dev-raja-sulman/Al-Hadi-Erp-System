# Load Testing Plan: Peak Class Start Traffic

## Objective
Verify that the database and backend can handle a spike of concurrent class joins and recording webhooks. Specifically, simulating 100 students joining classes within a 10-minute window without connection pool exhaustion, excessive latency, or failed requests.

## Tools
- **k6**: An open-source load testing tool, written in Go and scriptable in JavaScript, designed for performance testing APIs.
- **ts-node**: Used to run a Prisma setup script to seed the database with valid test data.

## Scripts Created
1. `tests/load/setup.ts`: Connects to the database using Prisma, creates 1 Teacher, 5 Class Sessions, and 100 Students. It assigns students to classes and outputs a `test-data.json` file for k6 to use.
2. `tests/load/join-classes.js`: The k6 script. It loads the `test-data.json` file into memory. It then executes a scenario where Virtual Users (VUs) ramp up to 100 over a 10-minute period. Each VU selects a random student/class pair, hits the join API, waits briefly, and then hits the recording webhook API.

## API Endpoints Targeted
1. `POST /api/students/[studentId]/classes/[classSessionId]/join`
   - *Action*: Upserts a `ClassStudent` record, setting `attendance: 'PRESENT'` and `joinedAt: new Date()`.
   - *Purpose*: Simulates the database write overhead when a student clicks "Join Class".
2. `POST /api/webhooks/recording`
   - *Action*: Simulates a webhook payload from the video provider indicating recording has started or ended.

## Execution Steps

### 1. Install k6 and ts-node
If you haven't already, install k6 on your machine (https://k6.io/docs/get-started/installation/) and install `ts-node` globally or locally.

```bash
npm install -g ts-node
```

### 2. Run the Server
Ensure your SvelteKit server is running locally (or pointing the script to your staging environment).

```bash
npm run dev
```

### 3. Generate Test Data
Run the setup script to seed the database and generate the `test-data.json` file.

```bash
npx ts-node tests/load/setup.ts
```

### 4. Run the Load Test
Execute the k6 script. It will run for 10 minutes and print a summary report to the console.

```bash
k6 run tests/load/join-classes.js
```

## Success Criteria
- **Error Rate**: `< 1%` of HTTP requests fail.
- **Latency**: 99th percentile (p99) response time is `< 500ms`.
- **Database**: No "too many connections" or Prisma timeout errors in the server logs.
