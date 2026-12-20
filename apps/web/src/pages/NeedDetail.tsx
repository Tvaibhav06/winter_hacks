/**
 * Blanket Run - Need Detail Page
 * Shows full details of a specific shelter need from the API.
 */

import React from 'react';
import { Alert, Badge, Button, Card, Loader } from '@aws-amplify/ui-react';
import { useParams, Link } from 'react-router-dom';
import type { ShelterNeed } from '@blanket-run/shared';
import { api, ApiClientError } from '../services/api';

export default function NeedDetail() {
  const { needId } = useParams<{ needId: string }>();
  const [need, setNeed] = React.useState<ShelterNeed | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    async function load() {
      if (!needId) {
        setError('Missing need ID');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const needs = await api.browseNeeds();
        if (!active) return;
        const found = needs.find((n) => n.needId === needId) || null;
        if (!found) {
          setError(`Need ${needId} not found.`);
        }
        setNeed(found);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiClientError && err.isNotImplemented
            ? 'Shelter needs endpoint (GET /api/v1/shelter-needs) is not yet implemented on the backend (501 NOT_IMPLEMENTED).'
            : err instanceof Error
            ? err.message
            : 'Failed to load need details'
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [needId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-gray-600">
        <Loader /> Loading need details...
      </div>
    );
  }

  if (error || !need) {
    return (
      <div className="space-y-4">
        <Alert variation="info">{error || 'Need not found'}</Alert>
        <Link to="/needs">
          <Button>Back to Needs</Button>
        </Link>
      </div>
    );
  }

  const isOverCommitted = need.remainingQty < 0;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Need Details</h1>
        <Link to="/needs">
          <Button>Back to Needs</Button>
        </Link>
      </div>

      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Need {need.needId}</h2>
        </div>
        <div className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-medium mb-3">Need Information</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-gray-500">Shelter</dt>
                  <dd>{need.shelterId}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Item Type</dt>
                  <dd>{need.itemType}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Size Constraint</dt>
                  <dd>{need.size || 'Any size'}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Status</dt>
                  <dd>
                    <Badge variation={need.status === 'OPEN' ? 'success' : 'warning'}>
                      {need.status}
                    </Badge>
                  </dd>
                </div>
                {need.deadline && (
                  <div>
                    <dt className="text-gray-500">Deadline</dt>
                    <dd>{need.deadline}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div>
              <h3 className="font-medium mb-3">Quantity Tracking</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-gray-500">Required</dt>
                  <dd className="font-medium text-lg">{need.requiredQty}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Reserved</dt>
                  <dd className="font-medium text-warning-600">{need.reservedQty}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">In Transit</dt>
                  <dd className="font-medium text-blue-600">{need.inTransitQty}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Delivered</dt>
                  <dd className="font-medium text-green-600">{need.deliveredQty}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Remaining</dt>
                  <dd className={`font-medium text-lg ${isOverCommitted ? 'text-danger-600' : 'text-success-600'}`}>
                    {Math.max(0, need.remainingQty)}
                    {isOverCommitted && ` (over: ${Math.abs(need.remainingQty)})`}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {isOverCommitted && (
            <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded">
              <p className="text-sm text-yellow-800">
                <strong>Warning:</strong> Over-committed need. More items are reserved/in-transit than required.
              </p>
            </div>
          )}
        </div>
      </Card>

      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Actions</h2>
        </div>
        <div className="p-4">
          <div className="flex flex-wrap gap-3">
            <Link to={`/claim?needId=${need.needId}`}>
              <Button variation="primary">Claim from Available Lots</Button>
            </Link>
            <Link to="/claims">
              <Button>View Claims</Button>
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
