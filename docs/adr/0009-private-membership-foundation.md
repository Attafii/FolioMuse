# ADR-0009: Separate private membership foundation (draft)

Status: Draft / staged only. 2026-12-28.

Existing anonymous browsing and device-local bookmarks/collections remain available. Planned free accounts gain private synced boards and bounded new audit workflows; Pro can raise those limits. Server-verified account identity and a separately stored expiry-bound entitlement are mandatory, and provider activation is deferred. The proposed additive schema stores private reference IDs and user-authored notes, not gallery content; the existing rights, safe-projection and anti-cloning rules remain binding. Existing boards are not deleted on plan expiry. No share links or checkout in this foundation. See `docs/MEMBERSHIP_FOUNDATION.md` for explicit launch gates. This adds a separate future member layer without changing ADR-0006 or ADR-0008's existing local surfaces.
