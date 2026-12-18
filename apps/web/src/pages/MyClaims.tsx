/**
 * Blanket Run - My Claims Page
 * Shows all claims for the current volunteer.
 */

import React from 'react';
import { Card, Badge, Button } from '@aws-amplify/ui-react';
import { Link } from 'react-router-dom';

// Mock data for MVP
const myClaims = [
  {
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
    hasOverdue: true,
  },
  {
    claimId: 'clm_002',
    lotId: 'lot_003',
    needId: 'need_003',
    shelter: 'South Shelter',
    cp: 'South Relief Hub',
    itemType: 'JACKET' as const,
    size: 'CHILD' as const,
    qty: 2,
    status: 'DELIVERED' as const,
    deliveredAt: '2026-12-16 15:30:00',
    expiresAt: null,
    hasOverdue: false,
  },
  {
    claimId: 'clm_003',
    lotId: 'lot_004',
    needId: 'need_004',
    shelter: 'South Shelter',
    cp: 'South Relief Hub',
    itemType: 'JACKET' as const,
    size: 'CHILD' as const,
    qty: 5,
    status: 'DISPOSITION_PENDING' as const,
    deliveredQty: 2,
    undeliveredQty: 3,
    expiresAt: null,
    hasOverdue: false,
  },
  {
    claimId: 'clm_004',
    lotId: 'lot_002',
    needId: 'need_001',
    shelter: 'North Shelter',
    cp: 'North Collection Center',
    itemType: 'BLANKET' as const,
    size: 'ADULT' as const,
    qty: 4,
    status: 'CANCELLED' as const,
    cancelledAt: '2026-12-15 10:00:00',
    expiresAt: null,
    hasOverdue: false,
  },
  {
    claimId: 'clm_005',
    lotId: 'lot_005',
    needId: 'need_002',
    shelter: 'South Shelter',
    cp: 'North Collection Center',
    itemType: 'BLANKET' as const,
    size: 'CHILD' as const,
    qty: 3,
    status: 'EXPIRED' as const,
    expiredAt: '2026-12-15 12:00:00',
    expiresAt: null,
    hasOverdue: false,
  },
];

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

export default function MyClaims() {
  const activeClaims = myClaims.filter(c => c.status === 'RESERVED');
  const completedClaims = myClaims.filter(c =>
    ['DELIVERED', 'PARTIALLY_DELIVERED', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(c.status as string)
  );
  const pendingDisposition = myClaims.filter(c => c.status === 'DISPOSITION_PENDING');

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">My Claims</h1>

      {/* Active Claims Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <Card.Body>
            <div className="text-center">
              <p className="text-2xl font-bold text-orange-600">{activeClaims.length}</p>
              <p className="text-sm text-gray-600">Active (Reserved)</p>
            </div>
          </Card.Body>
        </Card>
        <Card>
          <Card.Body>
            <div className="text-center">
              <p className="text-2xl font-bold text-green-600">
                {myClaims.filter(c => c.status === 'DELIVERED').length}
              </p>
              <p className="text-sm text-gray-600">Delivered</p>
            </div>
          </Card.Body>
        </Card>
        <Card>
          <Card.Body>
            <div className="text-center">
              <p className="text-2xl font-bold text-yellow-600">{pendingDisposition.length}</p>
              <p className="text-sm text-gray-600">Needs Disposition</p>
            </div>
          </Card.Body>
        </Card>
      </div>

      {/* Active Claims */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Active Reservations</h2>
        </Card.Header>
        <Card.Body>
          {activeClaims.length === 0 ? (
            <p className="text-gray-500 py-4">No active reservations</p>
          ) : (
            <div className="space-y-3">
              {activeClaims.map((claim) => (
                <div key={claim.claimId} className="border rounded-lg p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h3 className="font-medium">
                        {claim.itemType}
                        {claim.size && ` × ${claim.size}`}
                      </h3>
                      <p className="text-sm text-gray-600">
                        {claim.cp} → {claim.shelter}
                      </p>
                      <p className="text-xs text-gray-500">
                        Qty: {claim.qty} units
                      </p>
                      {claim.hasOverdue && (
                        <p className="text-xs text-red-600 font-medium">OVERDUE</p>
                      )}
                      <p className="text-xs text-gray-500">
                        Expires: {claim.expiresAt}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {claim.hasOverdue ? (
                        <Badge color="error" variant="error">Overdue</Badge>
                      ) : (
                        <Badge color="warning">Reserved</Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    {claim.hasOverdue ? (
                      <>
                        <Link to={`/claims/${claim.claimId}/collect`}>
                          <Button size="small">Mark Collected</Button>
                        </Link>
                      </>
                    ) : (
                      <>
                        <Button size="small" color="warning">Cancel</Button>
                        <Link to={`/claims/${claim.claimId}/collect`}>
                          <Button size="small">Collect</Button>
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Completed Claims */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Completed Claims</h2>
        </Card.Header>
        <Card.Body>
          {completedClaims.length === 0 ? (
            <p className="text-gray-500 py-4">No completed claims</p>
          ) : (
            <div className="space-y-2">
              {completedClaims.map((claim) => (
                <div key={claim.claimId} className="border rounded-lg p-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="font-medium">{claim.lotId}</p>
                      <p className="text-sm text-gray-600">
                        {claim.itemType} × {claim.qty}
                      </p>
                      {claim.status === 'DELIVERED' && (
                        <p className="text-xs text-gray-500">
                          Delivered: {claim.deliveredAt}
                        </p>
                      )}
                      {claim.status === 'CANCELLED' && (
                        <p className="text-xs text-gray-500">
                          Cancelled: {claim.cancelledAt}
                        </p>
                      )}
                      {claim.status === 'EXPIRED' && (
                        <p className="text-xs text-gray-500">
                          Expired: {claim.expiredAt}
                        </p>
                      )}
                    </div>
                    <Badge color={statusColors[claim.status]} variant="chip">
                      {claim.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Pending Disposition */}
      {pendingDisposition.length > 0 && (
        <Card>
          <Card.Header>
            <h2 className="text-lg font-semibold">Needs Disposition</h2>
          </Card.Header>
          <Card.Body>
            <div className="space-y-3">
              {pendingDisposition.map((claim) => (
                <div key={claim.claimId} className="border rounded-lg p-4 bg-yellow-50">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h3 className="font-medium">Partial Delivery</h3>
                      <p className="text-sm text-gray-600">
                        Claimed: {claim.qty} | Delivered: {claim.deliveredQty} | Undelivered: {claim.undeliveredQty}
                      </p>
                    </div>
                    <Badge color="warning">DISPOSITION_PENDING</Badge>
                  </div>
                  <Button size="small" color="info">Resolve Disposition</Button>
                </div>
              ))}
            </div>
          </Card.Body>
        </Card>
      )}
    </div>
  );
}