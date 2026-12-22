# Measure an API with k6

The numbers of a local run are relative. They compare two versions on one computer. They do not predict production latency, and they show no effect of a CDN, a region, or the network.

## Start a safe copy

1. Create the work directory with `d=$(mktemp -d "${TMPDIR:?}/apiaudit.XXXXXX")`. Register its removal at once, and remove only `"${d:?}"`.
2. Export the committed code into it with `git archive`. Ignored files, for example `.env`, are then not in the copy. If the repository tracks `.env` files, delete them from the copy without reading them.
3. Install the locked dependencies in the copy, and make the production build there. A development server gives wrong numbers. Before you run a script of the repository, read it. Do not run a script that loads env files.
4. Create the database. Apply the schema with the owner role. If the project has a separate runtime role, start the app with that role. For PostgreSQL, use `pg-test` and the fixture rules in [the PostgreSQL reference of Database Audit](../../database-audit/references/postgres.md). For another engine, use a disposable local instance that you created.
5. Load synthetic data at a realistic volume, with at least two users in different tenants. Use a seed script of the project only if it writes only to the fixture. If a seed is missing, tell the user how much seed work is necessary before you start. State the row counts.
6. Find the settings that select the runtime mode and the listen address. Keep the production rules for authentication and logging, because a test mode can skip work.
7. Start the app with a clean environment (`env -i`), and pass only the variables that it needs. Each value points to the fixture, to a local stub, or is a fake value.
8. Replace each outside service with a local stub that answers after a fixed delay. State the delay. If the address of a service is fixed in the code, leave out the endpoints that call it. Turn off background workers that call outside services. On macOS, start the app inside a network block, so that a forgotten call or telemetry cannot leave the computer:

   ```sh
   sandbox-exec -p '(version 1)(allow default)(deny network-outbound (remote ip "*:*"))(allow network-outbound (remote ip "localhost:*"))' <start command>
   ```

   On another system, look at the open connections of the process during the run, for example with `lsof -nP -i -a -p <pid>`. If one goes to another computer, stop.
9. After the start, make sure that the open port listens only on `127.0.0.1`, and that the app uses the fixture database. If one of these is not true, stop the app. Do not change the code to fix it.

If a step fails because the app needs a real credential, do not search for one. Report the measurement as not done.

## The k6 script

Write the script in the work directory. This is the smallest useful form:

```javascript
import http from 'k6/http';

export const options = {
  scenarios: {
    orders: {
      executor: 'constant-arrival-rate',
      rate: 50,
      timeUnit: '1s',
      duration: '40s',
      preAllocatedVUs: 50,
      maxVUs: 200,
    },
  },
  maxRedirects: 0,
  summaryTrendStats: ['p(50)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    'http_req_duration{name:orders}': ['p(99)<60000'],
    http_req_failed: ['rate==0'],
    dropped_iterations: ['count==0'],
  },
};

export default function () {
  const id = 1 + Math.floor(Math.random() * 5000);
  http.get(`http://127.0.0.1:3000/orders/${id}`, {
    headers: { authorization: `Bearer ${__ENV.FIXTURE_TOKEN}` },
    tags: { name: 'orders' },
  });
}
```

Run it with `agent-heavy -- k6 run --no-usage-report script.js`. Without the flag, k6 sends a usage report to Grafana.

- Use a fixed arrival rate. With a fixed number of users, a slow server receives fewer requests, and the result looks better than it is.
- The threshold on the `name` tag makes k6 print the percentiles of that endpoint. The limit of 60 seconds is only there to make the line appear.
- The example uses one user. For a real run, load a list of fixture users from a file. For each user, set the token, the tenant header, and the IDs that this user can read. Many different IDs and users stop a cache from winning by repetition.
- Take the rate from the expected load of the project. If none exists, choose a rate that the old version serves without errors, and state it.
- Do not import scripts from a URL, and do not use k6 Cloud.
- If a request can write, restore the same data before each run. A `GET` request can write too, for example when it applies waiting changes. Finish such work before the warm-up.

## Runs that count

- Warm up the app before each run, until the p95 of two runs of 30 seconds in a row differs by less than 10%. Do not count the warm-up.
- A run with dropped iterations or unexpected errors does not count. Raise `maxVUs` or lower the rate, and run again. Look for a rate limit of the app first. If you raise or turn off a rate limit for the run, say so.
- Each percentile needs enough slow requests above it. As a rule of thumb, use 2,000 requests for p95 and 10,000 requests for p99 for each endpoint. With fewer requests, report the lower percentile only.
- Measure each endpoint alone, then all of them together. Together shows the waits for shared pools and locks.
- k6 and the app share one computer. If k6 uses most of the CPU, it measures itself. Look at its CPU use during the run, and lower the rate if necessary.
- Close other heavy work on the computer. `agent-heavy` keeps other agent jobs away.

## Noise

For a first look without a fix, run the current version at least three times. When you compare a fix, use the old runs of the alternating order below. The noise is the highest value minus the lowest value of the same percentile. Report it beside each result.

## Keep or revert

Build the old version in one directory. Make a second copy, apply the diff of the fix there, and build it. Both use the same fixture data. Measure only the endpoints that the fix touches. Before you start, name the percentile that decides, usually p95. Run the versions in alternating order, old then new, five times each. If you run all old versions first, a computer that gets slower looks like a slower fix.

For one endpoint, ten runs of 2,000 requests at 50 requests per second take about 7 minutes. Add the warm-up, the build, and the seed work, and state the expected time when you ask the user. A comparison of p99 needs five times as long.

Keep the fix only if all of these are true:

- The new version is faster in each of the five pairs. By chance alone, that happens in about 3% of cases.
- The median gain is larger than the noise.
- After the last fix, one run of all endpoints together shows that no other endpoint got slower by more than its noise.
- The responses are the same.

## Breaking point (optional)

This run raises the load until the app fails its limit. Use the `ramping-arrival-rate` executor with `startRate`, `timeUnit`, `preAllocatedVUs`, `maxVUs`, and one stage, for example `stages: [{ target: 500, duration: '120s' }]`. Stop the run at the limit:

```javascript
thresholds: {
  'http_req_duration{name:orders}': [{ threshold: 'p(95)<200', abortOnFail: true, delayAbortEval: '10s' }],
  dropped_iterations: [{ threshold: 'count==0', abortOnFail: true }],
},
```

The time of the stop gives the rate at the limit. Report what failed first: the CPU, the event loop, the database pool, or a stub. The rate is valid only for this computer. It does not give the capacity of production.

## CPU profile (optional)

For Node.js, start the app with `node --cpu-prof --cpu-prof-dir="$d/prof"`, send the normal load, and stop the app with `SIGTERM`. Node.js writes the profile only if the app handles the signal and exits. If no file appears, use a preload file (`-r`) in the work directory that calls `process.exit(0)` on `SIGTERM`.

The profile is JSON. Add the `timeDeltas` for each function in `samples`, and report the functions of the project with the most time. In the same preload file, `monitorEventLoopDelay` from `node:perf_hooks` shows how long the event loop was blocked. For another runtime, use its built-in profiler. If it has none, do not install one.

## Same responses

Record the old version once, before the first fix. For each endpoint, record the status, the body, and the headers that clients use: content type, caching, cookies, and CORS. Record these cases:

1. A normal request
2. The same request as a second user in another tenant
3. The same request without sign-in
4. A request with bad input
5. An empty result, and the last page of a list

Mask only values that must differ, for example timestamps and generated IDs. List each masked field. If the responses differ, the fix is wrong. Do not record again to make the check pass. Run the check once more while the load runs, because mixed-up users show only with parallel requests.

## Clean up

Do this also when a step fails:

1. Stop the app and the stubs that you started, by their process IDs.
2. Run `pg-test stop <id>`.
3. Remove the work directory. Keep both copies and all recordings inside it, so that nothing remains.
