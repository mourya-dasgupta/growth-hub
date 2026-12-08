# Database tests

The suite applies `supabase_shim.sql` (test stand-ins for Supabase's roles and `auth.uid()`) and every migration to a throwaway database, then checks security, validation and scoring.

It needs a disposable Postgres 15 or later and a superuser connection string. It creates and drops a database called `growth_hub_test`. Never point it at the real project.

```bash
pip install -r supabase/tests/requirements.txt
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres pytest -q supabase/tests
```

No Postgres to hand? Start one with Docker:

```bash
docker run -d --name growth-hub-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:17
```

CI runs the same suite against a `postgres:17` service.
