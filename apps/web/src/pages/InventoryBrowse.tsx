/**
 * Blanket Run - Inventory Browse Page
 * Displays list of available inventory lots from DynamoDB with filters.
 */

import React from 'react';
import { Alert, Button, Card, Loader } from '@aws-amplify/ui-react';
import { Link } from 'react-router-dom';
import type { InventoryLot } from '@blanket-run/shared';
import { api, ApiClientError } from '../services/api';

export default function InventoryBrowse() {
  const [filters, setFilters] = React.useState({
    itemType: 'ALL',
    size: 'ALL',
    condition: 'ALL',
    availableOnly: true,
  });
  const [lots, setLots] = React.useState<InventoryLot[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const fetchLots = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.browseLots();
      setLots(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load inventory lots');
      }
      setLots([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchLots();
  }, [fetchLots]);

  const filteredLots = lots.filter((lot) => {
    if (filters.itemType !== 'ALL' && lot.itemType !== filters.itemType) return false;
    if (filters.size !== 'ALL' && lot.size !== filters.size) return false;
    if (filters.condition !== 'ALL' && lot.condition !== filters.condition) return false;
    if (filters.availableOnly && lot.availableQty <= 0) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Inventory Browse</h1>
      </div>

      {/* Filters */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <select
              aria-label="Filter by item type"
              className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              value={filters.itemType}
              onChange={(e) => setFilters({ ...filters, itemType: e.target.value || 'ALL' })}
            >
              <option value="ALL">All Item Types</option>
              <option value="BLANKET">Blankets</option>
              <option value="JACKET">Jackets</option>
            </select>
            <select
              aria-label="Filter by size"
              className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              value={filters.size}
              onChange={(e) => setFilters({ ...filters, size: e.target.value || 'ALL' })}
            >
              <option value="ALL">All Sizes</option>
              <option value="ADULT">Adult</option>
              <option value="CHILD">Child</option>
            </select>
            <select
              aria-label="Filter by condition"
              className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              value={filters.condition}
              onChange={(e) => setFilters({ ...filters, condition: e.target.value || 'ALL' })}
            >
              <option value="ALL">All Conditions</option>
              <option value="NEW">New</option>
              <option value="GOOD">Good</option>
              <option value="FAIR">Fair</option>
              <option value="DAMAGED">Damaged</option>
            </select>
            <div className="flex items-center">
              <input
                type="checkbox"
                id="available"
                checked={filters.availableOnly}
                onChange={(e) => setFilters({ ...filters, availableOnly: e.target.checked })}
              />
              <label htmlFor="available" className="ml-2 text-sm">Available only</label>
            </div>
          </div>
        </div>
      </Card>

      {error && (
        <Alert variation="error">
          {error}
          <Button size="small" className="ml-3" onClick={() => void fetchLots()}>
            Retry
          </Button>
        </Alert>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-10 gap-2 text-gray-600">
          <Loader /> Loading inventory lots...
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLots.map((lot) => (
            <Link key={lot.lotId} to={`/lots/${lot.lotId}`} className="block">
              <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
                <div className="p-4">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h3 className="font-medium text-lg">{lot.cpId}</h3>
                      <div className="text-sm text-gray-600 space-x-4">
                        <span>{lot.itemType} × {lot.size || 'Any'}</span>
                        <span>Condition: {lot.condition}</span>
                        <span>Lot: {lot.lotId}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-4 text-sm">
                        <span><strong>{lot.availableQty}</strong> available</span>
                        {lot.reservedQty > 0 && (
                          <span className="text-gray-500">{lot.reservedQty} reserved</span>
                        )}
                        <span className="text-gray-500 text-xs">Created: {lot.createdAt}</span>
                      </div>
                    </div>
                    <Button type="button" variation="primary">View & Claim</Button>
                  </div>
                </div>
              </Card>
            </Link>
          ))}

          {filteredLots.length === 0 && !error && (
            <div className="text-center py-8 text-gray-500">
              No lots match your filters
            </div>
          )}
        </div>
      )}
    </div>
  );
}
