/**
 * Blanket Run - Need Browse Page
 * Displays list of open shelter needs from the API.
 */

import React from 'react';
import { Alert, Badge, Button, Card, Loader } from '@aws-amplify/ui-react';
import { Link } from 'react-router-dom';
import type { ShelterNeed } from '@blanket-run/shared';
import { api, ApiClientError } from '../services/api';

export default function NeedBrowse() {
  const [filters, setFilters] = React.useState({
    itemType: 'ALL',
    size: 'ALL',
    showOverCommitted: false,
  });
  const [needs, setNeeds] = React.useState<ShelterNeed[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    async function loadNeeds() {
      setLoading(true);
      setError(null);
      try {
        const data = await api.browseNeeds();
        if (active) setNeeds(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiClientError && err.isNotImplemented) {
          setError('Shelter needs endpoint (GET /api/v1/shelter-needs) is not yet implemented on the backend (501 NOT_IMPLEMENTED).');
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load shelter needs');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadNeeds();
    return () => {
      active = false;
    };
  }, []);

  const filteredNeeds = needs.filter((need) => {
    if (filters.itemType !== 'ALL' && need.itemType !== filters.itemType) return false;
    if (filters.size !== 'ALL' && need.size !== filters.size) return false;
    if (filters.showOverCommitted && need.remainingQty >= 0) return false;
    return need.status === 'OPEN';
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Open Shelter Needs</h1>
        <p className="text-gray-600">Find needs to help with</p>
      </div>

      {/* Filters */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <select
              aria-label="Filter needs by item type"
              className="border rounded p-2"
              value={filters.itemType}
              onChange={(e) => setFilters({ ...filters, itemType: e.target.value })}
            >
              <option value="ALL">All Item Types</option>
              <option value="BLANKET">Blankets</option>
              <option value="JACKET">Jackets</option>
            </select>
            <select
              aria-label="Filter needs by size"
              className="border rounded p-2"
              value={filters.size}
              onChange={(e) => setFilters({ ...filters, size: e.target.value })}
            >
              <option value="ALL">All Sizes</option>
              <option value="ADULT">Adult</option>
              <option value="CHILD">Child</option>
            </select>
          </div>
        </div>
      </Card>

      {error && <Alert variation="info">{error}</Alert>}

      {loading ? (
        <div className="flex items-center justify-center py-10 gap-2 text-gray-600">
          <Loader /> Loading shelter needs...
        </div>
      ) : (
        <div className="space-y-3">
          {filteredNeeds.map((need) => (
            <Link key={need.needId} to={`/needs/${need.needId}`} className="block">
              <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
                <div className="p-4">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-start gap-3">
                        <div>
                          <h3 className="font-medium text-lg">{need.shelterId}</h3>
                          <p className="text-sm text-gray-600">
                            {need.itemType} • {need.size || 'Any size'}
                          </p>
                        </div>
                        {need.remainingQty < 0 && (
                          <Badge variation="error">Over-committed</Badge>
                        )}
                        {need.deadline && (
                          <Badge variation="info">{need.deadline}</Badge>
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-4 gap-4 text-center text-sm">
                        <div>
                          <p className="text-gray-500">Required</p>
                          <p className="font-medium">{need.requiredQty}</p>
                        </div>
                        <div>
                          <p className="text-gray-500">Reserved</p>
                          <p className="font-medium text-warning">{need.reservedQty}</p>
                        </div>
                        <div>
                          <p className="text-gray-500">In Transit</p>
                          <p className="font-medium">{need.inTransitQty}</p>
                        </div>
                        <div>
                          <p className="text-gray-500">Remaining</p>
                          <p className={`font-medium ${need.remainingQty < 0 ? 'text-danger' : 'text-success'}`}>
                            {need.remainingQty}
                          </p>
                        </div>
                      </div>
                    </div>
                    <Button type="button" variation="primary">View & Claim</Button>
                  </div>
                </div>
              </Card>
            </Link>
          ))}

          {filteredNeeds.length === 0 && !error && (
            <div className="text-center py-8 text-gray-500">
              No open needs match your filters
            </div>
          )}
        </div>
      )}
    </div>
  );
}
