/**
 * Blanket Run - Claim Card Component
 * Displays a claim with status, actions, and expiry information.
 */

import React from 'react';
import { Card, Badge, Button } from '@aws-amplify/ui-react';
import { ClaimStatus } from '@blanket-run/shared';

interface ClaimCardProps {
  claim: {
    claimId: string;
    lotId: string;
    needId: string;
    shelter: string;
    cp: string;
    itemType: string;
    size?: string;
    qty: number;
    status: ClaimStatus;
    expiresAt?: string;
    collectedAt?: string;
    deliveredQty?: number;
    undeliveredQty?: number;
  };
  onCancel: (claimId: string) => void;
  onCollect: (claimId: string) => void;
  onDeliver: (claimId: string, qty: number) => void;
  onDisposition: (claimId: string, disposition: 'RETURN_TO_LOT' | 'WRITE_OFF', remainder: number) => void;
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

export default function ClaimCard({
  claim,
  onCancel,
  onCollect,
  onDeliver,
  onDisposition
}: ClaimCardProps) {
  const [showDisposition = false, setShowDisposition] = React.useState(false);
  const [returnQty, setReturnQty] = React.useState(claim.undeliveredQty || 0);

  const isExpired = claim.status === 'RESERVED' && claim.expiresAt && new Date(claim.expiresAt) < new Date();

  const handleDisposition = (type: 'RETURN_TO_LOT' | 'WRITE_OFF') => {
    onDisposition(claim.claimId, type, returnQty);
    setShowDisposition(false);
  };

  return (
    <Card className="hover:shadow-md transition-shadow">
      <Card.Body>
        <div className="flex justify-between items-start mb-3">
          <div>
            <h3 className="font-medium text-lg">{claim.itemType}</h3>
            <p className="text-sm text-gray-600">
              {claim.size} • {claim.qty} units
            </p>
            <p className="text-xs text-gray-500">
              From: {claim.cp} → {claim.shelter}
            </p>
          </div>
          <Badge color={statusColors[claim.status]} variant="chip">
            {claim.status}
          </Badge>
        </div>

        {/* Status-specific UI */}
        {claim.status === 'RESERVED' && (
          <div className="bg-yellow-50 p-3 rounded mb-3">
            <p className="text-sm text-yellow-800">
              {isExpired
                ? 'Reservation expired. Contact organizer to reinstate.'
                : `Expires: ${claim.expiresAt ? new Date(claim.expiresAt).toLocaleString() : 'Unknown'}`}
            </p>
          </div>
        )}

        {claim.status === 'COLLECTED' && (
          <div className="bg-blue-50 p-3 rounded mb-3">
            <p className="text-sm text-blue-800">
              Quantity delivered: {claim.deliveredQty || 0} / {claim.qty}
            </p>
            {claim.undeliveredQty && claim.undeliveredQty > 0 && (
              <p className="text-xs text-blue-700">
                Undelivered: {claim.undeliveredQty} units need disposition
              </p>
            )}
          </div>
        )}

        {claim.status === 'DISPOSITION_PENDING' && (
          <Alert color="warning" className="mb-3">
            Undelivered: {claim.undeliveredQty || 0} units
          </Alert>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          {claim.status === 'RESERVED' && !isExpired && (
            <>
              <Button size="small" onClick={() => onCancel(claim.claimId)}>
                Cancel
              </Button>
              <Button color="success" size="small" onClick={() => onCollect(claim.claimId)}>
                Mark Collected
              </Button>
            </>
          )}

          {claim.status === 'COLLECTED' && claim.deliveredQty !== claim.qty && (
            <>
              <Button
                size="small"
                onClick={() => {/* Show delivery form */}}
              >
                Report Delivery
              </Button>
              <Button
                color="warning"
                size="small"
                onClick={() => setShowDisposition(true)}
              >
                Disposition Remainder
              </Button>
            </>
          )}

          {claim.status === 'DISPOSITION_PENDING' && (
            <Button
              color="success"
              size="small"
              onClick={() => setShowDisposition(true)}
            >
              Resolve Disposition
            </Button>
          )}

          {claim.status === 'EXPIRED' && (
            <Button
              color="warning"
              size="small"
              onClick={() => {/* Organizer action only */}}
            >
              View Details
            </Button>
          )}
        </div>
      </Card.Body>
    </Card>
  );
}