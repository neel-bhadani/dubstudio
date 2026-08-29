# DubStudio API

Go service behind the DubStudio frontend. It authenticates, validates, stores
uploads, and queues dubbing work. **It never runs a pipeline stage itself** —
that is the worker's job, and the two only meet through MongoDB and a shared
artifact directory.

## Layering

The dependency arrow points one way, always downward. Nothing below reaches up.

```
  cmd/server                    process: signals, HTTP server, shutdown
      │
  internal/app                  composition root — the only place that wires
      │
  internal/routes               the route table: every path, and its guards
      │
  internal/middleware           auth, admin, logging, panic recovery
      │
  internal/controllers  (C)     decode → call one service → write a view
      │
  internal/services             the business rules
      │
  internal/repositories         the only code that speaks Mongo
      │
  internal/models       (M)     entities and the rules intrinsic to them
```

`internal/views` **(V)** sits beside the controllers: it turns models into the
exact JSON the client receives. `internal/platform` holds infrastructure with
no business meaning — Mongo, SMTP, bcrypt, the artifact store, JWTs — and
`internal/ws` is the realtime hub.

The rules that keep this honest:

- A **controller** holds no business logic. If a handler is deciding something,
  that decision belongs in a service.
- A **service** never sees a bson filter, a cursor, or a driver error.
  Repositories translate `mongo.ErrNoDocuments` into `repositories.ErrNotFound`
  before it crosses the boundary.
- A **repository** never decides what is allowed. It answers queries.
- A **model** never touches the database.
- A **view** is the only thing that defines a response shape, so a password
  hash cannot leak by someone forgetting to strip it — `views.User` simply has
  no field for it.

## Request path

```
  HTTP → Recoverer → Logger → CORS → RequireAuth → [RequireAdmin] →
         Controller → Service → Repository → MongoDB
                          ↓
                     views.* → JSON
```

`RequireAuth` verifies the token *and loads the user*. That costs one indexed
lookup and buys two things: a deleted or demoted account stops being able to
act immediately rather than when its week-long token expires, and every handler
downstream can read the caller's role without another query.

## The job queue

There is no job runner in this process. A job is a row, and the worker claims
it with a **lease**:

```
  POST /api/jobs
      │  claim a credit ─── fails here costs nothing, no bytes written yet
      │  stream file to <DATA_ROOT>/jobs/<id>/source.<ext>
      │  insert { status: queued, leaseUntil: <zero time> }
      ↓
  worker: find one queued, set workerId + leaseUntil = now+90s, renew while working
      ↓
  reaper (every 30s):
      leaseUntil in the past, attempts < 3  → back to queued, resumes at its
                                              last completed stage
      leaseUntil in the past, attempts >= 3 → failed
      failed and creditCharged              → clear the flag, then refund
```

Three properties fall out of this that the previous Node backend did not have:

- **A crash is recoverable.** There, a restart left jobs marked `processing`
  forever, because the pipeline ran inside the request process.
- **A retry resumes.** Each stage checkpoints into `stages`, so a failure in
  synthesis does not redo an hour of source separation.
- **Credits are real.** `creditsUsedThisCycle` used to be written once and read
  by nobody, so every plan was effectively unlimited. The claim is now a single
  conditional update — check and increment together, because a read-then-write
  lets two concurrent uploads both see the last credit.

The refund clears the charge flag *before* returning the credit. If the refund
then fails, one credit is lost and logged; the other order would refund the
same job again after a restart.

## Storage

One directory per job, under `DATA_ROOT`:

```
  <DATA_ROOT>/jobs/<jobId>/source.mp4   the upload, written once
  <DATA_ROOT>/jobs/<jobId>/…            every intermediate the worker produces
  <DATA_ROOT>/chat/<generatedId>.png    chat attachments
```

The API and the worker mount the same volume at the same path and run as the
same UID. Media never crosses HTTP between them. Deleting a job is therefore
one `RemoveAll` with nothing stranded elsewhere.

Chat attachments are stored under a generated ObjectID, never the uploader's
filename — a client-supplied name is a path traversal waiting to happen.

## Tenancy

Every user-facing lookup is scoped by owner *in the query*, not checked after
loading. A valid id belonging to someone else returns **404, not 403**, because
a 403 confirms the resource exists.

The WebSocket enforces the same rule as REST. The socket.io implementation it
replaced joined whatever room id it was handed, so any authenticated user could
subscribe to any conversation's live messages while `GET` on the same chat
correctly returned 403.

## Configuration

`MONGO_URI` and `JWT_SECRET` are required and the process aborts without them —
an empty signing secret would verify every forged token. Everything else has a
default, and integrations degrade rather than fail: with no SMTP server the
verification link and code are logged, and signup still works.

There is no payment provider wired up. Plan changes are recorded locally and
`POST /api/billing/create-portal-session` says so with a null URL.

## Tests

`internal/routes` drives the assembled router over `httptest`, so every request
travels the real path — middleware, controller, service, repository, MongoDB.
Nothing is stubbed, because the interesting failures live in the queries
themselves: the atomic credit claim, the ownership scoping, the unique indexes
that catch a racing signup.

```sh
# One throwaway server; each test creates and drops its own database.
docker run -d --name dubstudio-test-mongo -p 27018:27017 mongo:7
MONGO_TEST_URI=mongodb://localhost:27018 go test ./...
```

Without `MONGO_TEST_URI` the integration tests skip rather than pass vacuously.

`TestRouteTable` pins the entire API surface, so adding or removing an endpoint
is a visible change rather than something a client discovers by 404ing.
