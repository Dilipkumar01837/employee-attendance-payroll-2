"""Small transactional request budgets. PostgreSQL counters are shared by workers."""
import time
from threading import Lock
from fastapi import HTTPException

class RateLimiter:
    def __init__(self,store): self.store=store;self.cache={};self.lock=Lock()
    def check(self,key,limit,seconds):
        if hasattr(self.store,'dsn'):
            import psycopg
            with psycopg.connect(self.store.dsn,connect_timeout=5) as c:
                c.execute("DELETE FROM workforce_app.rate_limits WHERE window_start < now() - interval '1 day'")
                hits=c.execute('''INSERT INTO workforce_app.rate_limits(key,window_start,hits) VALUES (%s,now(),1)
                    ON CONFLICT(key) DO UPDATE SET
                    hits=CASE WHEN workforce_app.rate_limits.window_start < now()-(%s * interval '1 second') THEN 1 ELSE workforce_app.rate_limits.hits+1 END,
                    window_start=CASE WHEN workforce_app.rate_limits.window_start < now()-(%s * interval '1 second') THEN now() ELSE workforce_app.rate_limits.window_start END
                    RETURNING hits''',(key,seconds,seconds)).fetchone()[0]
        else:
            with self.lock:
                now=time.monotonic();start,hits=self.cache.get(key,(now,0))
                if now-start>=seconds: start,hits=now,0
                hits+=1;self.cache[key]=(start,hits)
        if hits>limit: raise HTTPException(429,'Too many requests. Please try again later.',headers={'Retry-After':str(seconds)})
