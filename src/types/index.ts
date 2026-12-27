export type UserRole = "worker" | "buyer" | "admin" | "demo_admin";
export type UserStatus = "active" | "suspended";
export type TaskStatus = "open" | "closed" | "blocked" | "archived";
export type SubmissionStatus = "pending" | "approved" | "rejected";
export type PaymentStatus = "pending" | "success" | "failed";
export type PaymentGateway = "stripe" | "bkash" | "sslcommerz";
export type WithdrawalStatus =
  | "awaiting_confirmation"
  | "pending"
  | "approved"
  | "paid"
  | "rejected"
  | "cancelled";
export type NotificationType = "info" | "success" | "warning";

export interface IUser {
  _id: string;
  name: string;
  email: string;
  photoUrl?: string;
  role: UserRole;
  coins: number;
  /** Admins only, from the Manage Users list: a second factor is on file. */
  mfaSetUp?: boolean;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ITask {
  _id: string;
  title: string;
  details: string;
  category?: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  requiredWorkers: number;
  filledWorkers: number;
  remainingWorkers: number;
  payableAmount: number;
  completionDate: string;
  submissionInfo: string;
  imageUrl?: string;
  /** Seconds a worker must have the task open before submitting (0 or missing: no minimum). */
  minSeconds?: number;
  status: TaskStatus;
  /** Set when the coins for the open slots went back to the buyer: the task is finished (see `isFinished`). */
  escrowReleasedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** Set for buyers only: the screenshot matches an earlier one (a lead for the buyer, not a verdict). */
export interface ISubmissionFlags {
  possibleDuplicateProof?: boolean;
  /** The AI proof check: "good" or "problem", or null for no opinion. A label only; a person decides. */
  aiBadge?: "good" | "problem" | null;
  aiProblems?: string[];
  aiUsernameMismatch?: { visible: string; stated: string } | null;
}

export interface ISubmission extends ISubmissionFlags {
  _id: string;
  taskId: string;
  taskTitle: string;
  taskBuyerId: string;
  taskBuyerName: string;
  workerId: string;
  workerName: string;
  workerEmail: string;
  payableAmount: number;
  details: string;
  proofLinks?: string[];
  proofImageUrl?: string;
  status: SubmissionStatus;
  /** When the system approves it if the buyer has not decided. */
  autoApproveAt?: string;
  decidedAt?: string;
  /** The buyer's user ID, or "system" for an automatic approval. */
  decidedBy?: string;
  /** For a rejection: the reward is held until this settles. */
  rejectionHold?: { windowEndsAt: string; settledAt?: string; settledAs?: string; disputeId?: string; autoReview?: boolean };
  createdAt: string;
  updatedAt: string;
}

export interface IPayment {
  _id: string;
  userId: string;
  userEmail: string;
  gateway: PaymentGateway;
  coinsPurchased: number;
  amount: number;
  currency: string;
  status: PaymentStatus;
  gatewayTransactionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IWithdrawal {
  _id: string;
  workerId: string;
  workerName: string;
  workerEmail: string;
  coinRequested: number;
  amount: number;
  paymentSystem: string;
  accountNumber: string;
  status: WithdrawalStatus;
  processedAt?: string;
  /** Admins only. */
  riskScore?: number;
  riskFlags?: { code: string; level: "review" | "hold" | "high"; message: string }[];
  externalTransactionId?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface INotification {
  _id: string;
  toUserId: string;
  toEmail: string;
  message: string;
  actionRoute?: string;
  type: NotificationType;
  isRead: boolean;
  createdAt: string;
}

export interface CoinPackage {
  id: string;
  coins: number;
  price: number;
  label: string;
  popular?: boolean;
}

export interface IMessage {
  _id: string;
  conversationId: string;
  taskId: string;
  senderId: string;
  receiverId: string;
  senderName: string;
  senderPhoto?: string;
  content: string;
  isRead: boolean;
  deliveredAt?: string;
  readAt?: string;
  createdAt: string;
}

export interface PresenceState {
  userId: string;
  online: boolean;
  /** Absent when the user hides it, or has never been seen. */
  lastSeen?: string;
}

export interface IConversation {
  conversationId: string;
  taskId: string;
  taskTitle: string;
  otherUserId: string;
  otherUserName: string;
  otherUserPhoto?: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}
