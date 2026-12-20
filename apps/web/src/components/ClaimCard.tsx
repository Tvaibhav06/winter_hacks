/**
 * Blanket Run - Claim Card Component
 * Displays a claim with status, cancellation action, and expiry information.
 */

import React from 'react';
import { Card, Badge, Button } from '@aws-amplify/ui-react';
import { Link } from 'react-router-dom';
import { ClaimStatus } from '@blanket-run/shared';

interface ClaimCardProps {
  claim: {
    claimId: string;
    lotId: string;
    needId: string;
    shelter: string;
    cp: string;
    itemType?: string;
    size?: string;
    qty: number;
    status: ClaimStatus;
    expiresAt?: string;
  };
  onCancel?: (claimId: string) => void;
}

const statusColors: Record<ClaimStatus, 'success' | 'warning' | 'error' | 'info'> = {
  RESERVED: 'warning',
  CANCELLED: 'info',
  EXPIRED: 'error',
  COLLECTED: 'info',
  DELIVERED: 'success',
  DISPOSITION_PENDING: 'warning',
  PARTIALLY_DELIVERED: 'warning',
  FAILED: 'error',
};

export default function ClaimCard({ claim, onCancel }: ClaimCardProps) {
  const isExpired = claim.status === 'RESERVED' && claim.expiresAt && new Date(claim.expiresAt) < new Date();

  return (
    <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
      <div className="p-4">
        <div className="flex justify-between items-start mb-3">
          <div>
            <h3 className="font-medium text-lg">{claim.itemType || claim.claimId}</h3>
            <p className="text-sm text-gray-600">
              {claim.size ? `${claim.size} • ` : ''}{claim.qty} units
            </p>
            <p className="text-xs text-gray-500">
              From: {claim.cp} → {claim.shelter}
            </p>
          </div>
          <Badge variation={statusColors[claim.status] || 'info'}>
            {claim.status}
          </Badge>
        </div>

        {claim.status === 'RESERVED' && (
          <div className="bg-yellow-50 p-3 rounded mb-3">
            <p className="text-sm text-yellow-800">
              {isExpired
                ? 'Reservation expired.'
                : `Expires: ${claim.expiresAt ? new Date(claim.expiresAt).toLocaleString() : 'Unknown'}`}
            </p>
          </div>
        )}

        <div className="flex gap-2">
          <Link to={`/claims/${claim.claimId}`}>
            <Button size="small">View Details</Button>
          </Link>
          {claim.status === 'RESERVED' && !isExpired && onCancel && (
            <Button size="small" colorTheme="warning" onClick={() => onCancel(claim.claimId)}>
              Cancel
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
