/**
 * Blanket Run - My Claims Page
 * Shows all claims for the current volunteer from the API.
 */

import React from 'react';
import { Alert, Badge, Button, Card, Loader } from '@aws-amplify/ui-react';
import { Link, useSearchParams } from 'react-router-dom';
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

export default function MyClaims() {
  const [searchParams] = useSearchParams();
  const newlyClaimedId = searchParams.get('claimed');

  const [claims, setClaims] = React.useState<ClaimRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const fetchClaims = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getMyClaims();
      setClaims(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err instanceof ApiClientError && err.isNotImplemented) {
        setError('My claims endpoint (GET /api/v1/claims/mine) is not yet implemented on the backend (501 NOT_IMPLEMENTED).');
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load claims');
      }
      setClaims([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchClaims();
  }, [fetchClaims]);

  const handleCancel = async (claimId: string) => {
    setActionError(null);
    try {
      await api.cancelClaim(claimId);
      await fetchClaims();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to cancel claim');
    }
  };

  const activeClaims = claims.filter((c) => c.status === 'RESERVED');
  const completedClaims = claims.filter((c) =>
    ['DELIVERED', 'PARTIALLY_DELIVERED', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(c.status)
  );
  const pendingDisposition = claims.filter((c) => c.status === 'DISPOSITION_PENDING');

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">My Claims</h1>
        <Link to="/claim">
          <Button variation="primary">New Claim</Button>
        </Link>
      </div>

      {newlyClaimedId && (
        <Alert variation="success">
          Reservation created successfully (Claim ID: <code>{newlyClaimedId}</code>).
        </Alert>
      )}

      {error && <Alert variation="info">{error}</Alert>}
      {actionError && <Alert variation="error">{actionError}</Alert>}

      {loading ? (
        <div className="flex items-center justify-center py-10 gap-2 text-gray-600">
          <Loader /> Loading claims...
        </div>
      ) : (
        <>
          {/* Active Claims Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 text-center">
                <p className="text-2xl font-bold text-orange-600">{activeClaims.length}</p>
                <p className="text-sm text-gray-600">Active (Reserved)</p>
              </div>
            </Card>
            <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 text-center">
                <p className="text-2xl font-bold text-green-600">
                  {claims.filter((c) => c.status === 'DELIVERED').length}
                </p>
                <p className="text-sm text-gray-600">Delivered</p>
              </div>
            </Card>
            <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 text-center">
                <p className="text-2xl font-bold text-yellow-600">{pendingDisposition.length}</p>
                <p className="text-sm text-gray-600">Needs Disposition</p>
              </div>
            </Card>
          </div>

          {/* Active Claims */}
          <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200">
              <h2 className="text-lg font-semibold">Active Reservations</h2>
            </div>
            <div className="p-4">
              {activeClaims.length === 0 ? (
                <p className="text-gray-500 py-4">No active reservations</p>
              ) : (
                <div className="space-y-3">
                  {activeClaims.map((claim) => {
                    const isOverdue = Boolean(claim.expiresAt && new Date(claim.expiresAt).getTime() < Date.now());
                    return (
                      <div key={claim.claimId} className="border rounded-lg p-4">
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <Link to={`/claims/${claim.claimId}`} className="font-medium hover:underline">
                              {claim.claimId}
                            </Link>
                            <p className="text-sm text-gray-600">
                              {claim.cpId} → {claim.shelterId}
                            </p>
                            <p className="text-xs text-gray-500">Qty: {claim.qty} units</p>
                            {isOverdue && <p className="text-xs text-red-600 font-medium">OVERDUE</p>}
                            <p className="text-xs text-gray-500">Expires: {claim.expiresAt}</p>
                          </div>
                          <Badge variation={isOverdue ? 'error' : 'warning'}>
                            {isOverdue ? 'Overdue' : 'Reserved'}
                          </Badge>
                        </div>

                        <div className="flex gap-2">
                          <Link to={`/claims/${claim.claimId}`}>
                            <Button size="small">View Details</Button>
                          </Link>
                          {!isOverdue && (
                            <Button size="small" colorTheme="warning" onClick={() => void handleCancel(claim.claimId)}>
                              Cancel
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          {/* Completed Claims */}
          <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200">
              <h2 className="text-lg font-semibold">Completed Claims</h2>
            </div>
            <div className="p-4">
              {completedClaims.length === 0 ? (
                <p className="text-gray-500 py-4">No completed claims</p>
              ) : (
                <div className="space-y-2">
                  {completedClaims.map((claim) => (
                    <Link key={claim.claimId} to={`/claims/${claim.claimId}`} className="block border rounded-lg p-3 hover:bg-gray-50">
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="font-medium">{claim.claimId}</p>
                          <p className="text-sm text-gray-600">
                            Lot {claim.lotId} • Qty {claim.qty}
                          </p>
                        </div>
                        <Badge variation={statusColors[claim.status] || 'info'}>
                          {claim.status}
                        </Badge>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
