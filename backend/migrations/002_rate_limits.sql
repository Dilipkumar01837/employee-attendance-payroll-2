CREATE TABLE workforce_app.rate_limits (
 key text PRIMARY KEY, window_start timestamptz NOT NULL, hits integer NOT NULL CHECK(hits>0)
);
CREATE INDEX rate_limit_window_idx ON workforce_app.rate_limits(window_start);
