"""One-time script to run schema.sql against Supabase PostgreSQL."""
import psycopg2
import os

schema_path = os.path.join(os.path.dirname(__file__), "schema.sql")
with open(schema_path, "r") as f:
    sql = f.read()

conn = psycopg2.connect(
    host="aws-1-ap-northeast-2.pooler.supabase.com",
    port=5432,
    dbname="postgres",
    user="postgres.wrxvrkodtvvtgqkqwudx",
    password="Junaid@5005",
    sslmode="require",
    connect_timeout=15,
)
print("Connected to Supabase PostgreSQL (Seoul pooler)!")

conn.autocommit = True
cur = conn.cursor()

try:
    cur.execute(sql)
    print("\nSchema executed successfully!")
except Exception as e:
    print(f"\nError: {e}")

# Verify tables
cur.execute("""
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' ORDER BY table_name
""")
print("\nPublic tables:")
for row in cur.fetchall():
    print(f"  - {row[0]}")

# Check integration_settings columns
cur.execute("""
    SELECT column_name, data_type FROM information_schema.columns
    WHERE table_name = 'integration_settings' ORDER BY ordinal_position
""")
print("\nintegration_settings columns:")
for row in cur.fetchall():
    print(f"  - {row[0]} ({row[1]})")

cur.close()
conn.close()
