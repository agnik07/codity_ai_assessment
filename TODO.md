# TODO - Distributed Job Scheduler

## Step 1: Backend concurrency fix
- [x] Patch `backend/src/execution/execution.service.ts` `claimNextJob()` to correct correlated concurrency-limit SQL.

- [ ] Ensure transaction + locking semantics remain safe.

## Step 2: Frontend theme integration + redesign
- [ ] Wrap app in `ThemeProvider` (wire into `frontend/src/main.tsx`).
- [ ] Remove forced `dark` class from `frontend/index.html`.
- [ ] Add Day/Night toggle UI into `frontend/src/components/layout.tsx`.
- [ ] Redesign sidebar/top header and add modern visuals (gradients, better cards, hover/active states).

## Step 3: Validate
- [ ] Run `backend` tests.
- [ ] Run `frontend` production build.
- [ ] (Optional) Run `docker-compose up` to validate end-to-end.

