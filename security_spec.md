# Security Specification — Ruang Cerita

## 1. Data Invariants
1. Every document in `/users/{userId}` and its subcollections (`ideas`, `writings`, `versions`, `journals`, `templates`, `writingDays`) belongs strictly to the authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. No user can read, list, create, update, or delete another user's documents.
3. Every document write enforces exact key allowlists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), immutable `userId` and `createdAt`, and server-enforced timestamps (`request.time`).
4. Subcollection writes (`ideas`, `writings`, `journals`, `templates`, `writingDays`) verify parent `/users/{userId}` exists (`exists(...)`), and `versions` verifies parent writing exists.
5. All string, array, and integer fields have explicit type and upper/lower size bounds to prevent denial-of-wallet and poisoning attacks.
6. Document IDs match `^[a-zA-Z0-9_\-]+$` and are bounded to 128 chars.
7. Documents in `/appFeedback/{feedbackId}` can only be created by verified Google users (`senderUid == request.auth.uid`) with `status == 'baru'`, `developerNote == ''`, `replyText == ''`, `repliedAt == null`, `replySeenByUser != true`, and server timestamps; the verified sender (`senderUid == request.auth.uid`) may update ONLY `replySeenByUser` and `updatedAt` when a developer reply exists (`replyText.size() > 0`), while reading all entries, updating (`status`, `developerNote`, `replyText`, `repliedAt`, `replySeenByUser`), and deleting are restricted exclusively to `isDeveloper()`.
8. Documents in `/sharedLinks/{shareId}/feedback/{feedbackId}` can only be created when parent `/sharedLinks/{shareId}` exists and `active == true`, with exact parent `ownerId`, `targetType`, `targetId`, `shareId == shareId`, `isRead == false`, `comment` length `3..1500`, `readerName` length `<= 80`, `chapterLabel` length `<= 120`, and `createdAt == request.time`.
9. Unauthenticated email-less `/spaces/{spaceId}` access is completely disabled (`allow read, write: if false`); all personal workspaces, shared link mutations, and feedback reads/updates strictly require a verified Google Firebase Auth account (`request.auth.token.email_verified == true` and `request.auth.uid == userId`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-user read**: Authenticated User B tries to `get` `/users/userA/journals/j1` -> `PERMISSION_DENIED`.
2. **Cross-user list**: Authenticated User B tries to `list` `/users/userA/writings` -> `PERMISSION_DENIED`.
3. **Unverified email write**: User with `email_verified: false` tries to create `/users/userA/ideas/i1` -> `PERMISSION_DENIED`.
4. **Identity spoofing**: User A tries to create `/users/userA/ideas/i1` with `userId: "userB"` -> `PERMISSION_DENIED`.
5. **Shadow field injection**: User A tries to create `/users/userA` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Client timestamp forgery**: User A tries to create `/users/userA/writings/w1` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
7. **Immutable field mutation**: User A tries to update `/users/userA/writings/w1` changing `userId` or `createdAt` -> `PERMISSION_DENIED`.
8. **Oversized ID poisoning**: User A tries to create `/users/userA/ideas/<200-char-invalid-id!>` -> `PERMISSION_DENIED`.
9. **Array overflow**: User A tries to create an Idea with `tags` array of 15 items (`> 10`) -> `PERMISSION_DENIED`.
10. **Invalid enum state**: User A tries to update an Idea with `status: "published_hack"` -> `PERMISSION_DENIED`.
11. **Oversized content poisoning**: User A tries to write a `notes` string exceeding `8000` chars on Idea -> `PERMISSION_DENIED`.
12. **Blanket root write**: Any user tries to read/write `/otherCollection/doc1` -> `PERMISSION_DENIED`.
13. **Cross-user / unfiltered feedback read or list**: Regular authenticated User B tries to `get` User A's `/appFeedback/{feedbackId}` or `list` `/appFeedback` without `where('senderUid', '==', auth.uid)` -> `PERMISSION_DENIED`.
14. **Non-developer feedback reply/status/delete attempt**: Regular authenticated User A tries to `update` (`replyText`, `repliedAt`, `status`, `developerNote`) or `delete` `/appFeedback/{feedbackId}` -> `PERMISSION_DENIED`.
15. **Feedback status/reply/sender spoofing on create**: Regular user tries to create `/appFeedback/fb1` with `status: "dibaca"`, non-empty `developerNote`/`replyText`, non-null `repliedAt`, `replySeenByUser: true`, or `senderUid != request.auth.uid` -> `PERMISSION_DENIED`.
16. **Reader feedback on paused/nonexistent share**: Visitor tries to create `/sharedLinks/{pausedShareId}/feedback/rfb_123456` -> `PERMISSION_DENIED`.
17. **Reader feedback ownerId spoofing**: Visitor tries to create `/sharedLinks/{shareId}/feedback/rfb_123456` with `ownerId != parentShare.data.ownerId` or `isRead: true` -> `PERMISSION_DENIED`.
18. **Unauthorized reader feedback read/list/delete**: Visitor or another signed-in User B tries to `get`, `list`, `update`, or `delete` `/sharedLinks/{shareId}/feedback` owned by User A -> `PERMISSION_DENIED`.
19. **Owner tampering with reader feedback comment**: Owner tries to `update` `comment` or `readerName` on `/sharedLinks/{shareId}/feedback/{feedbackId}` instead of only `isRead` -> `PERMISSION_DENIED`.
20. **Unauthorized replySeenByUser acknowledgment**: Regular User B tries to mark User A's `/appFeedback/{feedbackId}` as `replySeenByUser: true`, or User A tries to set `replySeenByUser: true` before any developer reply exists -> `PERMISSION_DENIED`.
