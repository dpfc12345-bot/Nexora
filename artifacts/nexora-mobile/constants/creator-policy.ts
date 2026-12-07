/**
 * Proposed creator terms, not an active monetization or payout contract.
 * Keep all surfaces explicit about draft status until funding, accounting,
 * eligibility and payment/payout integrations have been approved.
 */
export const CREATOR_POLICY = {
  status: 'draft',
  paymentsEnabled: false,
  payoutsEnabled: false,
  channels: [
    { id: 'chat', creatorBasisPoints: 3000 },
    { id: 'content', creatorBasisPoints: 8000 },
    { id: 'tips', creatorBasisPoints: 9000 },
  ],
  support: {
    monthlyUsd: 1200,
    months: 3,
    selection: 'invitation',
    fundingApprovalRequired: true,
  },
} as const;

export type CreatorRevenueChannel = typeof CREATOR_POLICY.channels[number]['id'];
