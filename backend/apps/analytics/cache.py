import hashlib

from django.core.cache import cache

TTL = 60 * 15


def _version_key(owner_id: int) -> str:
    return f"ib:v:{owner_id}"


def key(owner_id: int, name: str, params: dict) -> str:
    version = cache.get(_version_key(owner_id)) or 1
    raw = "&".join(f"{k}={v}" for k, v in sorted(params.items()))
    return f"ib:{owner_id}:{version}:{name}:{hashlib.sha256(raw.encode()).hexdigest()[:24]}"


def bump(owner_id: int) -> None:
    """Invalidates every cached analytics response for one user after their data changes."""
    try:
        cache.incr(_version_key(owner_id))
    except ValueError:
        cache.set(_version_key(owner_id), 2, timeout=None)
