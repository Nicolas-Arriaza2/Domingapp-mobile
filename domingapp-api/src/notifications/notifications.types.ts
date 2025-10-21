export type LikeReceivedPayload = { fromUserId: string };
export type PaymentApprovedPayload = { paymentId: string; kind: 'ticket' | 'subscription'; refId: string };
export type PaymentPendingPayload = { ticketId?: string; subscriptionId?: string; createdAt: string };
export type SubExpirySoonPayload = { subscriptionId: string; endsAt: string; daysLeft: number };
export type SubExpiredPayload = { subscriptionId: string; endedAt: string };

export type AnyPayload =
  | LikeReceivedPayload
  | PaymentApprovedPayload
  | PaymentPendingPayload
  | SubExpirySoonPayload
  | SubExpiredPayload;
