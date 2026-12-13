# Security Specification — El Profe Analytics

## 1. Data Invariants
1. Every document under `/users/{userId}/...` belongs strictly to `{userId}` (`ownerId == userId == request.auth.uid`), verified with `request.auth.token.email_verified == true`.
2. Unauthenticated requests and unverified email tokens are denied everywhere.
3. Document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. Every string field has strict `.size()` bounds; arrays (`players` in lineups) are bounded to `<= 30` items.
5. `ownerId` and `createdAt` are immutable once created; `createdAt` and `updatedAt` must equal `request.time`.
6. Cross-user reads (`get`/`list`) are strictly blocked except for the verified bootstrapped admin (`jfcortez@unitecnica.net`).
7. On `UserProfile` creation, `rol` cannot be self-escalated to `Super Administrador` unless the verified email matches the bootstrapped admin (`jfcortez@unitecnica.net`).

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read**: `GET /users/u1/teams/t1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified email write**: `CREATE /users/u1/teams/t1` with `email_verified == false` -> `PERMISSION_DENIED`.
3. **Cross-user spoofed ownerId**: User `u2` creating `/users/u1/teams/t1` with `ownerId: "u1"` -> `PERMISSION_DENIED`.
4. **Shadow/Ghost field injection**: Create `TeamDoc` with extra field `isAdmin: true` -> `PERMISSION_DENIED` (`hasOnly` rejects).
5. **Oversized ID poisoning**: Create `/users/u1/teams/${'a'.repeat(300)}` -> `PERMISSION_DENIED` (`isValidId`).
6. **Invalid ID characters**: Create `/users/u1/teams/bad$id` -> `PERMISSION_DENIED`.
7. **Self-privilege escalation**: Non-admin user creating `/users/u2` with `rol: "Super Administrador"` -> `PERMISSION_DENIED`.
8. **Role escalation on update**: User updating `/users/u2` changing `rol` -> `PERMISSION_DENIED` (`affectedKeys().hasOnly(['nombre', 'updatedAt'])`).
9. **Client-forged timestamp**: Creating `MatchDoc` with `createdAt: Timestamp(2020-01-01)` -> `PERMISSION_DENIED` (`== request.time`).
10. **Terminal state mutation**: Updating a `finished` `MatchDoc` possession/goals as non-admin -> `PERMISSION_DENIED`.
11. **Negative possession seconds**: Updating `MatchDoc` with `possessionLocalSeconds: -10` -> `PERMISSION_DENIED`.
12. **Unbounded array injection**: Creating `LineupDoc` with 100 players -> `PERMISSION_DENIED` (`players.size() <= 30`).
