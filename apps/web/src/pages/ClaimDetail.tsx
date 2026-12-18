/**
 * Blanket Run - Claim Detail Page
 * Shows full details of a specific claim.
 */

import React from 'react';
import { Card, Badge, Button } from '@aws-amplify/ui-react';
import { useParams, Link } from 'react-router-dom';

// Mock claim data
const claimData = {
  claimId: 'clm_001',
  lotId: 'lot_001',
  needId: 'need_001',
  shelter: 'North Shelter',
  cp: 'North Collection Center',
  itemType: 'BLANKET' as const,
  size: 'ADULT' as const,
  qty: 3,
  status: 'RESERVED' as const,
  expiresAt: '2026-12-18 13:00:00',
  deliveredQty: 0,
  undeliveredQty: 3,
  createdAt: '2026-12-18 10:00:00',
};

const statusColors: Record<string, 'success' | 'warning' | 'error' | 'info'> = {
  RESERVED: 'warning',
  CANCELLED: 'info',
  EXPIRED: 'error',
  COLLECTED: 'info',
  DELIVERED: 'success',
  DISPOSITION_PENDING: 'warning',
  PARTIALLY_DELIVERED: 'warning',
  FAILED: 'error',
};

export default function ClaimDetail() {
  const { claimId } = useParams<{ claimId: string }>();

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Claim Details</h1>
        <Link to="/claims">
          <Button variant="outlined">Back to My Claims</Button>
        </Link>
      </div>

      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Claim {claimId}</h2>
        </Card.Header>
        <Card.Body>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-medium mb-3">Claim Information</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-gray-500">Status</dt>
                  <dd><Badge color={statusColors[claimData.status]} variant="chip">{claimData.status}</Badge></dd>
                </div>
                <div>
                  <dt className="text-gray-500">Item</dt>
                  <dd>{claimData.itemType} × {claimData.size}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Quantity</dt>
                  <dd>{claimData.qty} units</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Created</dt>
                  <dd>{claimData.createdAt}</dd>
                </div>
                {claimData.expiresAt && (
                  <div>
                    <dt className="text-gray-500">Expires At</dt>
                    <dd>{claimData.expiresAt}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div>
              <h3 className="font-medium mb-3">Details</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-gray-500">Source</dt>
                  <dd>{claimData.cp} ({claimData.lotId})</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Destination</dt>
                  <dd>{claimData.shelter} ({claimData.needId})</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Delivery Progress</dt>
                  <dd>
                    Delivered: {claimData.deliveredQty} / {claimData.qty}
                    {claimData.undeliveredQty > 0 && ` (Undelivered: ${claimData.undeliveredQty})`}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Actions */}
      {claimData.status === 'RESERVED' && (
        <Card>
          <Card.Header>
            <h2 className="text-lg font-semibold">Actions</h2>
          </Card.Header>
          <Card.Body>
            <div className="space-y-3">
              <Button className="w-full">Mark as Collected</Button>
              <Button variant="outlined" color="warning">Cancel Reservation</Button>
            </div>
          </Card.Body>
        </Card>
      )}

      {claimData.status === 'COLLECTED' && (
        <Card>
          <Card.Header>
            <h2 className="text-lg font-semibold">Delivery Report</h2>
          </Card.Header>
          <Card.Body>
            <div className="space-y-3">
              <p>Reported {claimData.deliveredQty} of {claimData.qty} items delivered.</p>
              {claimData.undeliveredQty > 0 && (
                <p className="text-yellow-600">
                  {claimData.undeliveredQty} items undelivered - needs disposition
                </p>
              )}
            </div>
          </Card.Body>
        </Card>
      )}
    </div>
  );
}