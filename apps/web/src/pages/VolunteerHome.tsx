/**
 * Blanket Run - Volunteer Home Page
 * Displays open needs, available lots, location status, and active claims from the API.
 */

import React from 'react';
import { Alert, Badge, Button, Card, Loader } from '@aws-amplify/ui-react';
import { Link } from 'react-router-dom';
import type { ClaimRecord, InventoryLot, ShelterNeed } from '@blanket-run/shared';
import { api, ApiClientError } from '../services/api';
import { useAuth } from '../contexts/AuthContext';

interface SectionState<T> {
  loading: boolean;
  data: T[];
  error: string | null;
}

function formatSectionError(err: unknown, resourceName: string): string {
  if (err instanceof ApiClientError) {
    if (err.isNotImplemented) {
      return `${resourceName} endpoint is not yet implemented on the backend (501 NOT_IMPLEMENTED).`;
    }
    return err.message;
  }
  return err instanceof Error ? err.message : `Failed to load ${resourceName.toLowerCase()}`;
}

export default function VolunteerHome() {
  const { user, profile, profileStatus, profileError } = useAuth();
  const [location, setLocation] = React.useState<{ lat: number; lng: number } | null>(null);
  const [permissionDenied, setPermissionDenied] = React.useState(false);

  const [claimsState, setClaimsState] = React.useState<SectionState<ClaimRecord>>({
    loading: true,
    data: [],
    error: null,
  });
  const [needsState, setNeedsState] = React.useState<SectionState<ShelterNeed>>({
    loading: true,
    data: [],
    error: null,
  });
  const [lotsState, setLotsState] = React.useState<SectionState<InventoryLot>>({
    loading: true,
    data: [],
    error: null,
  });

  const requestLocation = React.useCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
          setPermissionDenied(false);
        },
        () => {
          setPermissionDenied(true);
        }
      );
    }
  }, []);

  React.useEffect(() => {
    requestLocation();
  }, [requestLocation]);

  React.useEffect(() => {
    let active = true;

    async function loadDashboard() {
      const [claimsRes, needsRes, lotsRes] = await Promise.allSettled([
        api.getMyClaims(),
        api.browseNeeds(),
        api.browseLots({ availableOnly: true }),
      ]);

      if (!active) return;

      if (claimsRes.status === 'fulfilled') {
        setClaimsState({ loading: false, data: claimsRes.value, error: null });
      } else {
        setClaimsState({
          loading: false,
          data: [],
          error: formatSectionError(claimsRes.reason, 'My claims'),
        });
      }

      if (needsRes.status === 'fulfilled') {
        setNeedsState({ loading: false, data: needsRes.value, error: null });
      } else {
        setNeedsState({
          loading: false,
          data: [],
          error: formatSectionError(needsRes.reason, 'Shelter needs'),
        });
      }

      if (lotsRes.status === 'fulfilled') {
        setLotsState({ loading: false, data: lotsRes.value, error: null });
      } else {
        setLotsState({
          loading: false,
          data: [],
          error: formatSectionError(lotsRes.reason, 'Inventory lots'),
        });
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const activeClaims = claimsState.data.filter(
    (c) => c.status === 'RESERVED' || c.status === 'COLLECTED' || c.status === 'DISPOSITION_PENDING'
  );
  const openNeeds = needsState.data.filter((n) => n.status === 'OPEN').slice(0, 5);
  const availableLots = lotsState.data.filter((l) => l.availableQty > 0).slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Welcome to Blanket Run</h1>
        <p className="text-gray-600 mt-1">
          Coordinate donations and distribution{profile?.name ? ` • Signed in as ${profile.name}` : ''}
        </p>
      </div>

      {/* Unprovisioned Profile Warning */}
      {profileStatus === 'not_provisioned' && (
        <Alert variation="warning" heading="Backend User Profile Not Provisioned">
          {profileError} Cognito Subject: <code>{user?.sub}</code>
        </Alert>
      )}

      {/* Location Warning */}
      {permissionDenied && !location && (
        <Card variation="outlined" className="bg-yellow-50 border-yellow-200 p-4">
          <p className="text-sm text-yellow-800">
            Location access denied. Showing unsorted list of locations.
            <button type="button" onClick={requestLocation} className="ml-2 underline text-yellow-800">
              Enable location
            </button>
          </p>
        </Card>
      )}

      {/* Active Claims Summary */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">My Active Claims</h2>
        </div>
        <div className="p-4">
          {claimsState.loading ? (
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Loader size="small" /> Loading active claims...
            </div>
          ) : claimsState.error ? (
            <Alert variation="info" className="mb-3">{claimsState.error}</Alert>
          ) : activeClaims.length === 0 ? (
            <p className="text-gray-600">No active claims</p>
          ) : (
            <div className="space-y-2 mb-3">
              {activeClaims.slice(0, 3).map((claim) => (
                <Link key={claim.claimId} to={`/claims/${claim.claimId}`} className="block border rounded-lg p-3 hover:bg-gray-50">
                  <div className="flex justify-between items-center">
                    <span className="font-medium text-sm">{claim.claimId} ({claim.qty} units)</span>
                    <Badge variation={claim.status === 'RESERVED' ? 'warning' : 'info'}>{claim.status}</Badge>
                  </div>
                </Link>
              ))}
            </div>
          )}
          <Link to="/claims" className="mt-2 inline-block">
            <Button variation="primary">View All Claims</Button>
          </Link>
        </div>
      </Card>

      {/* Open Needs Section */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Open Needs Near You</h2>
        </div>
        <div className="p-4">
          {needsState.loading ? (
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Loader size="small" /> Loading open needs...
            </div>
          ) : needsState.error ? (
            <Alert variation="info">{needsState.error}</Alert>
          ) : openNeeds.length === 0 ? (
            <p className="text-gray-600">No open shelter needs available right now.</p>
          ) : (
            <div className="space-y-3">
              {openNeeds.map((need) => (
                <Link key={need.needId} to={`/needs/${need.needId}`} className="block">
                  <div className="border rounded-lg p-3 hover:bg-gray-50">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-medium">{need.shelterId}</h3>
                        <p className="text-sm text-gray-600">{need.itemType} • {need.size || 'Any size'}</p>
                      </div>
                      <Badge variation={need.priority === 1 ? 'success' : 'warning'}>{need.remainingQty} remaining</Badge>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
          <Link to="/needs" className="mt-3 inline-block">
            <Button variation="link">View All Needs</Button>
          </Link>
        </div>
      </Card>

      {/* Available Inventory Section */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Available Inventory</h2>
        </div>
        <div className="p-4">
          {lotsState.loading ? (
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Loader size="small" /> Loading available inventory...
            </div>
          ) : lotsState.error ? (
            <Alert variation="error">{lotsState.error}</Alert>
          ) : availableLots.length === 0 ? (
            <p className="text-gray-600">No available inventory lots found.</p>
          ) : (
            <div className="space-y-3">
              {availableLots.map((lot) => (
                <Link key={lot.lotId} to={`/lots/${lot.lotId}`} className="block">
                  <div className="border rounded-lg p-3 hover:bg-gray-50">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-medium">{lot.cpId}</h3>
                        <p className="text-sm text-gray-600">
                          {lot.itemType} • {lot.size || 'Any size'} • {lot.availableQty} available
                        </p>
                        <p className="text-xs text-gray-500">Condition: {lot.condition}</p>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
          <Link to="/inventory" className="mt-3 inline-block">
            <Button variation="link">Browse All Inventory</Button>
          </Link>
        </div>
      </Card>

      {/* Quick Actions */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Quick Actions</h2>
        </div>
        <div className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link to="/inventory">
              <Button variation="primary" className="w-full">Browse Lots</Button>
            </Link>
            <Link to="/needs">
              <Button variation="primary" className="w-full">Browse Needs</Button>
            </Link>
            <Link to="/claim">
              <Button variation="primary" className="w-full">Make a Claim</Button>
            </Link>
            <Link to="/claims">
              <Button className="w-full">My Claims</Button>
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
