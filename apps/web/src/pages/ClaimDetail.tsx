/**
 * Blanket Run - Claim Detail Page
 * Shows full details of a specific claim from the API.
 */

import React from 'react';
import { Alert, Badge, Button, Card, Loader } from '@aws-amplify/ui-react';
import { useParams, Link } from 'react-router-dom';
import type { ClaimRecord } from '@blanket-run/shared';
import { api, ApiClientError } from '../services/api';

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
  const [claim, setClaim] = React.useState<ClaimRecord | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [actionMessage, setActionMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    async function loadClaim() {
      if (!claimId) {
        setError('Missing claim ID');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await api.getClaim(claimId);
        if (active) setClaim(data);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError && err.isNotImplemented
            ? 'Claim detail endpoint (GET /api/v1/claims/{claimId}) is not yet implemented on the backend (501 NOT_IMPLEMENTED).'
            : err instanceof Error
            ? err.message
            : 'Failed to load claim'
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadClaim();
    return () => {
      active = false;
    };
  }, [claimId]);

  const handleCancel = async () => {
    if (!claim) return;
    setActionMessage(null);
    try {
      const updated = await api.cancelClaim(claim.claimId);
      setClaim(updated);
      setActionMessage('Claim cancelled.');
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to cancel claim');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-gray-600">
        <Loader /> Loading claim details...
      </div>
    );
  }

  if (error || !claim) {
    return (
      <div className="space-y-4">
        <Alert variation="info">{error || 'Claim not found'}</Alert>
        <Link to="/claims">
          <Button>Back to My Claims</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Claim Details</h1>
        <Link to="/claims">
          <Button>Back to My Claims</Button>
        </Link>
      </div>

      {actionMessage && <Alert variation="info">{actionMessage}</Alert>}

      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Claim {claim.claimId}</h2>
        </div>
        <div className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-medium mb-3">Claim Information</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-gray-500">Status</dt>
                  <dd><Badge variation={statusColors[claim.status] || 'info'}>{claim.status}</Badge></dd>
                </div>
                <div>
                  <dt className="text-gray-500">Quantity</dt>
                  <dd>{claim.qty} units</dd>
                </div>
                {claim.expiresAt && (
                  <div>
                    <dt className="text-gray-500">Expires At</dt>
                    <dd>{claim.expiresAt}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div>
              <h3 className="font-medium mb-3">Details</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-gray-500">Source</dt>
                  <dd>{claim.cpId} ({claim.lotId})</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Destination</dt>
                  <dd>{claim.shelterId} ({claim.needId})</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Delivery Progress</dt>
                  <dd>
                    Delivered: {claim.deliveredQty} / {claim.qty}
                    {claim.undeliveredQty > 0 && ` (Undelivered: ${claim.undeliveredQty})`}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </Card>

      {claim.status === 'RESERVED' && (
        <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200">
            <h2 className="text-lg font-semibold">Actions</h2>
          </div>
          <div className="p-4">
            <Button colorTheme="warning" onClick={() => void handleCancel()}>
              Cancel Reservation
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
