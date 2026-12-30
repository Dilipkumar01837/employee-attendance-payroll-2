"""Password hashing and short-lived, revocable JWT sessions."""
import hashlib
import hmac
import secrets
from datetime import datetime, timezone
import jwt

def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()
    return salt + ":" + digest

def verify_password(password, stored):
    try:
        salt, _ = stored.split(":")
        return hmac.compare_digest(hash_password(password, salt), stored)
    except (ValueError, TypeError):
        return False

def token(secret, user_id, session_id):
    now = int(datetime.now(timezone.utc).timestamp())
    return jwt.encode({"sub": user_id, "jti": session_id, "iat": now, "exp": now + 3600,
                       "iss": "workforce-ai", "aud": "workforce-ui"}, secret, algorithm="HS256")

def claims(secret, value):
    return jwt.decode(value, secret, algorithms=["HS256"], issuer="workforce-ai", audience="workforce-ui",
                      options={"require": ["sub", "jti", "iat", "exp"]})
