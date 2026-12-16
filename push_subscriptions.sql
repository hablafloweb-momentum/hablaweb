CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  subscription JSONB NOT NULL,
  username TEXT DEFAULT '',
  role TEXT DEFAULT 'student',
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read/write push_subscriptions" ON push_subscriptions;
CREATE POLICY "Allow public read/write push_subscriptions"
  ON push_subscriptions FOR ALL
  USING (true)
  WITH CHECK (true);
