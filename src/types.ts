export const EXERCISE_TOPIC_SLUGS = [
  "addition-subtraction",
  "multiplication-division",
  "order-of-operations",
  "word-problems",
] as const;

export const SUPPORTED_ARITHMETIC_TOPIC_SLUGS = [
  "addition-subtraction",
  "multiplication-division",
  "order-of-operations",
] as const;

export const EXERCISE_DIFFICULTIES = ["easy", "medium", "hard"] as const;

export const EXERCISE_GENERATION_ERROR_CODES = [
  "INVALID_REQUEST",
  "UNSUPPORTED_TOPIC",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "PROVIDER_NOT_CONFIGURED",
  "GENERATION_LIMIT_EXCEEDED",
  "GENERATION_IN_PROGRESS",
  "ADMISSION_UNAVAILABLE",
  "PROVIDER_FAILURE",
  "PROVIDER_TIMEOUT",
] as const;

export const EXERCISE_VERIFICATION_OUTCOMES = [
  "unique_answer",
  "answer_mismatch",
  "not_unique_answer",
  "unsupported_evidence",
] as const;

export const EXERCISE_VERIFICATION_PROVIDER_ERROR_CODES = ["PROVIDER_FAILURE", "PROVIDER_TIMEOUT"] as const;

export const EXERCISE_VERIFICATION_ERROR_CODES = [
  "INVALID_REQUEST",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "VERIFIER_NOT_CONFIGURED",
  "PERSISTENCE_UNAVAILABLE",
  "CANDIDATE_CONFLICT",
  "PERSISTENCE_FAILURE",
  "VERIFICATION_FAILURE",
] as const;

export const EXERCISE_APPROVAL_ERROR_CODES = [
  "INVALID_REQUEST",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "INVALID_SELECTION",
  "DATABASE_UNAVAILABLE",
  "PERSISTENCE_FAILURE",
] as const;

export const SAVED_EXERCISE_ERROR_CODES = [
  "INVALID_REQUEST",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "DATABASE_UNAVAILABLE",
  "PERSISTENCE_FAILURE",
] as const;

export type ExerciseTopicSlug = (typeof EXERCISE_TOPIC_SLUGS)[number];
export type SupportedArithmeticTopicSlug = (typeof SUPPORTED_ARITHMETIC_TOPIC_SLUGS)[number];
export type ExerciseDifficulty = (typeof EXERCISE_DIFFICULTIES)[number];
export type ExerciseGenerationErrorCode = (typeof EXERCISE_GENERATION_ERROR_CODES)[number];
export type ExerciseVerificationOutcome = (typeof EXERCISE_VERIFICATION_OUTCOMES)[number];
export type ExerciseVerificationProviderErrorCode = (typeof EXERCISE_VERIFICATION_PROVIDER_ERROR_CODES)[number];
export type ExerciseVerificationErrorCode = (typeof EXERCISE_VERIFICATION_ERROR_CODES)[number];
export type ExerciseApprovalErrorCode = (typeof EXERCISE_APPROVAL_ERROR_CODES)[number];
export type SavedExerciseErrorCode = (typeof SAVED_EXERCISE_ERROR_CODES)[number];

export interface ExerciseGenerationRequest {
  grade: 4;
  topic: ExerciseTopicSlug;
  difficulty: ExerciseDifficulty;
}

export type ArithmeticExpressionV1 =
  | { kind: "number"; value: number }
  | { kind: "add"; left: ArithmeticExpressionV1; right: ArithmeticExpressionV1 }
  | { kind: "subtract"; left: ArithmeticExpressionV1; right: ArithmeticExpressionV1 }
  | { kind: "multiply"; left: ArithmeticExpressionV1; right: ArithmeticExpressionV1 }
  | { kind: "divide"; left: ArithmeticExpressionV1; right: ArithmeticExpressionV1 };

export interface ArithmeticStructure {
  version: 1;
  expression: ArithmeticExpressionV1;
}

export interface ExerciseCandidate extends ExerciseGenerationRequest {
  id: string;
  text: string;
  proposedCanonicalAnswer: string;
  approvalStatus: "unverified";
  arithmeticStructure?: unknown;
}

export interface GeneratedExerciseCandidate extends Omit<ExerciseCandidate, "topic" | "arithmeticStructure"> {
  topic: SupportedArithmeticTopicSlug;
  arithmeticStructure: ArithmeticStructure;
}

export interface ExerciseGenerationSuccessMetadata {
  requestedCount: 5;
  validCount: 1 | 2 | 3 | 4 | 5;
  partial_batch?: true;
}

export interface ExerciseGenerationSuccess extends ExerciseGenerationSuccessMetadata {
  candidates: ExerciseCandidate[];
}

export interface ExerciseGenerationError {
  error: {
    code: ExerciseGenerationErrorCode;
    message: string;
  };
}

export interface ExerciseVerificationRequest {
  candidates: ExerciseCandidate[];
}

interface ExerciseVerificationEvidenceBase {
  rationale: string;
  verifierIdentity: string;
  verifierVersion: string;
  verifiedAt: string;
  arithmeticStructure: unknown;
  authorityVersion: number | null;
}

export type ExerciseVerificationEvidence =
  | (ExerciseVerificationEvidenceBase & {
      outcome: "unique_answer" | "answer_mismatch";
      verifiedAnswer: string;
    })
  | (ExerciseVerificationEvidenceBase & {
      outcome: "not_unique_answer" | "unsupported_evidence";
      verifiedAnswer: null;
    });

export type PersistedExerciseVerification = ExerciseVerificationEvidence & {
  verificationId: string;
  candidateId: string;
};

export interface IndeterminateExerciseVerification {
  candidateId: string;
  outcome: "indeterminate";
  error: {
    code: ExerciseVerificationProviderErrorCode;
    message: string;
  };
}

export type ExerciseVerificationResult = PersistedExerciseVerification | IndeterminateExerciseVerification;

export interface ExerciseVerificationSuccess {
  results: ExerciseVerificationResult[];
}

export interface ExerciseVerificationError {
  error: {
    code: ExerciseVerificationErrorCode;
    message: string;
  };
}

export interface ExerciseApprovalRequest {
  verificationIds: string[];
}

export interface ExerciseApprovalMapping {
  verificationId: string;
  exerciseId: string;
  created: boolean;
}

export interface ExerciseApprovalSuccess {
  mappings: ExerciseApprovalMapping[];
}

export interface ExerciseApprovalError {
  error: {
    code: ExerciseApprovalErrorCode;
    message: string;
  };
}

export const CLASS_API_ERROR_CODES = [
  "INVALID_REQUEST",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "DATABASE_UNAVAILABLE",
  "PERSISTENCE_FAILURE",
  "SERVICE_UNAVAILABLE",
] as const;

export type ClassApiErrorCode = (typeof CLASS_API_ERROR_CODES)[number];

export interface CreateClassRequest {
  name: string;
}

export interface ClassSummary {
  id: string;
  name: string;
  classCode: string;
  createdAt: string;
}

export interface ClassJoinPreview {
  name: string;
  teacherDisplayName: string | null;
  alreadyMember: boolean;
}

export interface ClassJoinSuccess {
  redirectTo: "/classes/joined";
  alreadyMember: boolean;
}

export interface JoinedClassSummary {
  id: string;
  name: string;
  teacherDisplayName: string | null;
  joinedAt: string;
}

export interface JoinedClassesSuccess {
  classes: JoinedClassSummary[];
}

export interface DisplayNameUpdateSuccess {
  displayName: string;
}

export interface CreateClassSuccess {
  class: ClassSummary;
}

export interface ListClassesSuccess {
  classes: ClassSummary[];
}

export interface InviteStudentsRequest {
  classId: string;
  emails: string[];
}

export interface InvitationDeliveryResult {
  email: string;
  status: "sent" | "refreshed" | "failed";
}

export interface InviteStudentsSuccess {
  results: InvitationDeliveryResult[];
}

export interface ClassApiError {
  error: {
    code: ClassApiErrorCode;
    message: string;
  };
}

export const CLASS_MEMBER_REMOVAL_ERROR_CODES = [
  "INVALID_REQUEST",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "MEMBER_NOT_FOUND",
  "DATABASE_UNAVAILABLE",
  "PERSISTENCE_FAILURE",
] as const;

export type ClassMemberRemovalErrorCode = (typeof CLASS_MEMBER_REMOVAL_ERROR_CODES)[number];

export interface ClassMemberRemovalSuccess {
  removed: {
    classId: string;
    studentId: string;
  };
}

export interface ClassMemberRemovalApiError {
  error: {
    code: ClassMemberRemovalErrorCode;
    message: string;
  };
}

export interface SavedExerciseFilters {
  grade: 4;
  topic: ExerciseTopicSlug;
  difficulty?: ExerciseDifficulty;
}

export interface SavedExerciseSummary extends Omit<SavedExerciseFilters, "difficulty"> {
  difficulty: ExerciseDifficulty;
  id: string;
  text: string;
  canonicalAnswer: string;
  approvedAt: string;
}

export interface SavedExerciseCursor extends SavedExerciseFilters {
  approvedAt: string;
  id: string;
}

export interface SavedExerciseSuccess {
  exercises: SavedExerciseSummary[];
  nextCursor: string | null;
}

export interface SavedExerciseError {
  error: {
    code: SavedExerciseErrorCode;
    message: string;
  };
}

export const HOMEWORK_API_ERROR_CODES = [
  "INVALID_REQUEST",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "CLASS_UNAVAILABLE",
  "EMPTY_ELIGIBLE_ROSTER",
  "INSUFFICIENT_POOL",
  "DATABASE_UNAVAILABLE",
  "PERSISTENCE_FAILURE",
] as const;

export type HomeworkApiErrorCode = (typeof HOMEWORK_API_ERROR_CODES)[number];
export type HomeworkGrade = 4;

export interface HomeworkRosterMember {
  studentId: string;
  email: string;
  joinedAt: string;
}

export interface HomeworkRosterSuccess {
  members: HomeworkRosterMember[];
}

export interface HomeworkAssignmentRequest {
  classId: string;
  studentIds: string[];
  title?: string;
  topic: ExerciseTopicSlug;
  difficulty: ExerciseDifficulty;
  exerciseCount: 1 | 2 | 3 | 4 | 5;
  idempotencyKey: string;
}

export interface HomeworkRecipientAllocation {
  studentId: string;
  exerciseIds: string[];
}

export interface HomeworkAssignmentSuccess {
  assignmentId: string;
  title: string | null;
  createdAt: string;
  assignedCount: number;
  excludedStudentIds: string[];
  excludedCount: number;
  replayed: boolean;
}

export interface HomeworkApiError {
  error: {
    code: HomeworkApiErrorCode;
    message: string;
    requiredExerciseCount?: number;
    availableExerciseCount?: number;
  };
}

export const STUDENT_HOMEWORK_API_ERROR_CODES = [
  "INVALID_REQUEST",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "HOMEWORK_UNAVAILABLE",
  "SUBMISSION_CONFLICT",
  "SCORING_UNAVAILABLE",
  "DATABASE_UNAVAILABLE",
  "PERSISTENCE_FAILURE",
] as const;

export type StudentHomeworkApiErrorCode = (typeof STUDENT_HOMEWORK_API_ERROR_CODES)[number];

export interface StudentHomeworkSummary {
  assignmentId: string;
  className: string;
  title: string | null;
  createdAt: string;
  exerciseCount: number;
  submitted: boolean;
  submittedAt: string | null;
  correctCount: number | null;
  passed: boolean | null;
  hasFeedback: boolean;
}

export interface StudentHomeworkListSuccess {
  assignments: StudentHomeworkSummary[];
}

export interface StudentHomeworkDetailAssignment {
  assignmentId: string;
  className: string;
  title: string | null;
  createdAt: string;
  exerciseCount: number;
}

export interface StudentHomeworkExercise {
  position: number;
  prompt: string;
}

export interface StudentHomeworkAnswerResult {
  position: number;
  answer: string | null;
  isCorrect: boolean;
}

export interface StudentHomeworkSubmissionResult {
  submissionId: string;
  submittedAt: string;
  correctCount: number;
  assignedCount: number;
  passed: boolean;
  answers: StudentHomeworkAnswerResult[];
}

export interface HomeworkFeedback {
  body: string;
  updatedAt: string;
}

export interface StudentHomeworkPromptDetailSuccess {
  kind: "prompts";
  assignment: StudentHomeworkDetailAssignment;
  exercises: StudentHomeworkExercise[];
  submission: StudentHomeworkSubmissionResult | null;
  feedback: HomeworkFeedback | null;
}

export interface StudentHomeworkResultOnlyDetailSuccess {
  kind: "result-only";
  assignment: StudentHomeworkDetailAssignment;
  result: StudentHomeworkSubmissionResult;
  feedback: HomeworkFeedback | null;
}

export type StudentHomeworkDetailSuccess = StudentHomeworkPromptDetailSuccess | StudentHomeworkResultOnlyDetailSuccess;

export interface StudentHomeworkSubmitRequest {
  answers: {
    position: number;
    answer: string | null;
  }[];
}

export type StudentHomeworkSubmitSuccess = StudentHomeworkSubmissionResult &
  ({ kind: "scored"; replayed: boolean } | { kind: "result-only"; replayed: true });

export interface StudentHomeworkApiError {
  error: {
    code: StudentHomeworkApiErrorCode;
    message: string;
  };
}

export const HOMEWORK_REVIEW_API_ERROR_CODES = [
  "INVALID_REQUEST",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "HOMEWORK_UNAVAILABLE",
  "FEEDBACK_NOT_ALLOWED",
  "DATABASE_UNAVAILABLE",
  "PERSISTENCE_FAILURE",
] as const;

export type HomeworkReviewApiErrorCode = (typeof HOMEWORK_REVIEW_API_ERROR_CODES)[number];

export interface TeacherClassHomeworkSummary {
  assignmentId: string;
  title: string | null;
  grade: string;
  topic: ExerciseTopicSlug;
  difficulty: ExerciseDifficulty;
  exerciseCount: number;
  createdAt: string;
  recipientCount: number;
  submittedCount: number;
  passedCount: number;
  feedbackCount: number;
}

export interface TeacherHomeworkAssignment {
  assignmentId: string;
  classId: string;
  className: string;
  title: string | null;
  grade: string;
  topic: ExerciseTopicSlug;
  difficulty: ExerciseDifficulty;
  exerciseCount: number;
  createdAt: string;
}

export interface TeacherHomeworkRecipient {
  studentId: string;
  email: string;
  isMember: boolean;
  submitted: boolean;
  submittedAt: string | null;
  correctCount: number | null;
  passed: boolean | null;
  hasFeedback: boolean;
}

export interface TeacherHomeworkAssignmentDetail {
  assignment: TeacherHomeworkAssignment;
  recipients: TeacherHomeworkRecipient[];
}

export interface TeacherHomeworkReviewAnswer {
  position: number;
  prompt: string;
  answer: string | null;
  isCorrect: boolean;
  expectedAnswer: string;
}

export interface TeacherHomeworkReviewSubmission {
  submissionId: string;
  submittedAt: string;
  correctCount: number;
  assignedCount: number;
  passed: boolean;
  answers: TeacherHomeworkReviewAnswer[];
}

export interface TeacherHomeworkSubmissionReview {
  assignment: TeacherHomeworkAssignment;
  student: {
    studentId: string;
    email: string;
    isMember: boolean;
  };
  submission: TeacherHomeworkReviewSubmission | null;
  feedback: HomeworkFeedback | null;
}

export interface HomeworkFeedbackRequest {
  feedback: string;
}

export interface HomeworkFeedbackSuccess {
  feedback: HomeworkFeedback | null;
}

export interface HomeworkReviewApiError {
  error: {
    code: HomeworkReviewApiErrorCode;
    message: string;
  };
}
