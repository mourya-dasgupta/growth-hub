"""Test harness for the Supabase migrations.

Creates a throwaway database, applies supabase_shim.sql and every migration in
order, then gives each test a Session whose transaction is rolled back at the
end, so tests never see each other's data.

A Session runs SQL as one of:
  "owner"  the database owner (like the SQL editor: bypasses row level security)
  "anon"   a signed-out request
  <uuid>   a signed-in request from that user
"""

import json
import os
import pathlib
import uuid

import psycopg
import pytest
from psycopg import conninfo

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
MIGRATIONS = sorted((ROOT / "supabase" / "migrations").glob("*.sql"))
SHIM = HERE / "supabase_shim.sql"
TEST_DB = "growth_hub_test"

A = uuid.UUID("00000000-0000-4000-8000-00000000000a")
B = uuid.UUID("00000000-0000-4000-8000-00000000000b")


@pytest.fixture(scope="session")
def dsn():
    admin = os.environ.get("DATABASE_URL")
    if not admin:
        pytest.exit("DATABASE_URL is not set. See supabase/tests/README.md.", returncode=2)
    with psycopg.connect(admin, autocommit=True) as conn:
        conn.execute(f"drop database if exists {TEST_DB} with (force)")
        conn.execute(f"create database {TEST_DB}")
    test_dsn = conninfo.make_conninfo(admin, dbname=TEST_DB)
    with psycopg.connect(test_dsn, autocommit=True) as conn:
        conn.execute(SHIM.read_text())
        for path in MIGRATIONS:
            conn.execute(path.read_text())
    return test_dsn


class Session:
    def __init__(self, conn):
        self.conn = conn

    def _act_as(self, cur, who):
        cur.execute("reset role")
        if who == "owner":
            cur.execute("select set_config('request.jwt.claims', '', true)")
        elif who == "anon":
            cur.execute("select set_config('request.jwt.claims', %s, true)",
                        (json.dumps({"role": "anon"}),))
            cur.execute("set local role anon")
        else:
            cur.execute("select set_config('request.jwt.claims', %s, true)",
                        (json.dumps({"sub": str(who), "role": "authenticated"}),))
            cur.execute("set local role authenticated")

    def rows(self, who, sql, params=None):
        with self.conn.cursor() as cur:
            self._act_as(cur, who)
            cur.execute(sql, params)
            return cur.fetchall() if cur.description else []

    def row(self, who, sql, params=None):
        result = self.rows(who, sql, params)
        assert len(result) == 1, result
        return result[0]

    def val(self, who, sql, params=None):
        return self.row(who, sql, params)[0]

    def error(self, who, sql, params=None):
        """Run sql expecting it to fail; return the SQLSTATE code.

        Runs inside a savepoint so the test's transaction stays usable.
        """
        try:
            with self.conn.transaction():
                self.rows(who, sql, params)
        except psycopg.Error as exc:
            return exc.sqlstate
        raise AssertionError(f"expected an error from: {sql}")


@pytest.fixture
def s(dsn):
    conn = psycopg.connect(dsn)
    conn.execute(
        "insert into auth.users (id, email) values (%s, 'a@example.test'), (%s, 'b@example.test')",
        (A, B),
    )
    try:
        yield Session(conn)
    finally:
        conn.rollback()
        conn.close()
