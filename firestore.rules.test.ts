/**
 * Security Rules Specification Verification (Dirty Dozen Adversarial Payloads)
 * Refer to security_spec.md for the 12 adversarial test cases enforced by firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const dirtyDozenSecurityCases: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Cross-user journal read',
    targetPath: '/users/userA/journals/j1',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(userId) checks request.auth.uid == userId',
  },
  {
    id: 2,
    name: 'Cross-user writings list',
    targetPath: '/users/userA/writings',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(userId) && resource.data.userId == request.auth.uid',
  },
  {
    id: 3,
    name: 'Unverified email write',
    targetPath: '/users/userA/ideas/i1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 4,
    name: 'Identity spoofing in Idea payload',
    targetPath: '/users/userA/ideas/i1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidIdea enforces data.userId == userId && data.userId == request.auth.uid',
  },
  {
    id: 5,
    name: 'Shadow field injection (isAdmin)',
    targetPath: '/users/userA',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidUserProfile enforces data.keys().hasOnly([...])',
  },
  {
    id: 6,
    name: 'Client timestamp forgery on Writing create',
    targetPath: '/users/userA/writings/w1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time && incoming().updatedAt == request.time',
  },
  {
    id: 7,
    name: 'Immutable field mutation on Writing update',
    targetPath: '/users/userA/writings/w1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().userId == existing().userId && incoming().createdAt == existing().createdAt && affectedKeys().hasOnly(...)',
  },
  {
    id: 8,
    name: 'Oversized / invalid ID poisoning',
    targetPath: '/users/userA/ideas/invalid!id',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(ideaId) enforces <= 128 chars matching ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 9,
    name: 'Array overflow on Idea tags (>10)',
    targetPath: '/users/userA/ideas/i1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidIdea enforces data.tags.size() <= 10',
  },
  {
    id: 10,
    name: 'Invalid enum status on Idea update',
    targetPath: '/users/userA/ideas/i1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidIdea enforces data.status in [benih, dikembangkan, draf, selesai]',
  },
  {
    id: 11,
    name: 'Oversized notes string (>8000 chars)',
    targetPath: '/users/userA/ideas/i1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidIdea enforces data.notes.size() <= 8000',
  },
  {
    id: 12,
    name: 'Blanket root collection access',
    targetPath: '/otherCollection/doc1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'Global catch-all match /{document=**} { allow read, write: if false; }',
  },
  {
    id: 13,
    name: 'Cross-user or unfiltered feedback get/list attempt',
    targetPath: '/appFeedback/fb1',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow get/list requires isDeveloper() || (isVerifiedUser() && resource.data.senderUid == request.auth.uid)',
  },
  {
    id: 14,
    name: 'Non-developer feedback reply/status/delete attempt',
    targetPath: '/appFeedback/fb1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow update/delete on /appFeedback requires isDeveloper()',
  },
  {
    id: 15,
    name: 'Feedback status, reply, or sender spoofing on create',
    targetPath: '/appFeedback/fb1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'create requires senderUid == request.auth.uid, status == baru, developerNote == empty, replyText == empty, repliedAt == null, replySeenByUser != true',
  },
  {
    id: 16,
    name: 'Unauthorized or premature replySeenByUser update',
    targetPath: '/appFeedback/fb1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'sender update allows only replySeenByUser + updatedAt when existing().senderUid == request.auth.uid and existing().replyText.size() > 0',
  },
  {
    id: 17,
    name: 'Global lockdown of legacy /spaces collection',
    targetPath: '/spaces/spc_12345678901234567890',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'match /spaces/{document=**} { allow read, write: if false; }',
  },
  {
    id: 18,
    name: 'Unauthorized /spaces write attempt',
    targetPath: '/spaces/spc_12345678901234567890/writings/w1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'match /spaces/{document=**} { allow read, write: if false; }',
  },
  {
    id: 19,
    name: 'Unauthorized sharedLinks mutation by non-owner or unauthenticated user',
    targetPath: '/sharedLinks/shr_1234567890123456',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() && existing().ownerId == request.auth.uid',
  },
];


