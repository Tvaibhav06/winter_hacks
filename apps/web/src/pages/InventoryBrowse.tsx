/**
 * Blanket Run - Inventory Browse Page
 * Displays list/map of available inventory lots with filters.
 */

import React from 'react';
import { Card, Badge, Button, Select } from '@aws-amplify/ui-react';
import { Link } from 'react-router-dom';

// Mock data for MVP
const lotFilters = {
  itemType: 'ALL' as string,
  size: 'ALL' as string,
  condition: 'ALL' as string,
  availableOnly: true,
};

const mockLots = [
  {
    lotId: 'lot_001',
    cp: 'North Collection Center',
    itemType: 'BLANKET' as const,
    size: 'ADULT' as const,
    condition: 'GOOD' as const,
    available: 25,
    reserved: 15,
    distance: '0.5 km',
    lastUpdated: '2026-12-18 10:30 AM'
  },
  {
    lotId: 'lot_002',
    cp: 'South Relief Hub',
    itemType: 'JACKET' as const,
    size: 'ADULT' as const,
    condition: 'GOOD' as const,
    available: 20,
    reserved: 0,
    distance: '1.2 km',
    lastUpdated: '2026-12-18 09:15 AM'
  },
];

export default function InventoryBrowse() {
  const [filters, setFilters] = React.useState(lotFilters);
  const [view, setView] = React.useState<'list' | 'map'>('list');

  // Filter lots based on current filters
  const filteredLots = mockLots.filter((lot) => {
    if (filters.itemType !== 'ALL' && lot.itemType !== filters.itemType) return false;
    if (filters.size !== 'ALL' && lot.size !== filters.size) return false;
    if (filters.condition !== 'ALL' && lot.condition !== filters.condition) return false;
    if (filters.availableOnly && lot.available <= 0) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Inventory Browse</h1>
        <div className="flex gap-2">
          <Button
            onClick={() => setView('map')}
            variant={view === 'map' ? 'primary' : 'outlined'}
          >
            Map View
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <Card.Body>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Select
              value={filters.itemType}
              onChange={(e) => setFilters({...filters, itemType: e.detail.value as string || 'ALL'})}
            >
              <option value="ALL">All Item Types</option>
              <option value="BLANKET">Blankets</option>
              <option value="JACKET">Jackets</option>
            </Select>
            <Select
              value={filters.size}
              onChange={(e) => setFilters({...filters, size: e.detail.value as string || 'ALL'})}
            >
              <option value="ALL">All Sizes</option>
              <option value="ADULT">Adult</option>
              <option value="CHILD">Child</option>
            </Select>
            <Select
              value={filters.condition}
              onChange={(e) => setFilters({...filters, condition: e.detail.value as string || 'ALL'})}
            >
              <option value="ALL">All Conditions</option>
              <option value="NEW">New</option>
              <option value="GOOD">Good</option>
              <option value="FAIR">Fair</option>
              <option value="DAMAGED">Damaged</option>
            </Select>
            <div className="flex items-center">
              <input
                type="checkbox"
                id="available"
                checked={filters.availableOnly}
                onChange={(e) => setFilters({...filters, availableOnly: e.target.checked})}
              />
              <label htmlFor="available" className="ml-2 text-sm">Available only</label>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Results */}
      {view === 'list' ? (
        <div className="space-y-3">
          {filteredLots.map((lot) => (
            <Link key={lot.lotId} to={`/lots/${lot.lotId}`} className="block">
              <Card>
                <Card.Body>
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h3 className="font-medium text-lg">{lot.cp}</h3>
                      <div className="text-sm text-gray-600 space-x-4">
                        <span>{lot.itemType} × {lot.size}</span>
                        <span>Condition: {lot.condition}</span>
                        <span>{lot.distance}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-4 text-sm">
                        <span><strong>{lot.available}</strong> available</span>
                        {lot.reserved > 0 && (
                          <span className="text-gray-500">{lot.reserved} reserved</span>
                        )}
                        <span className="text-gray-500 text-xs">Updated: {lot.lastUpdated}</span>
                      </div>
                    </div>
                    <Link to={`/lots/${lot.lotId}`}>
                      <Button>View & Claim</Button>
                    </Link>
                  </div>
                </Card.Body>
              </Card>
            </Link>
          ))}

          {filteredLots.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              No lots match your filters
            </div>
          )}
        </div>
      ) : (
        <div className="border rounded-lg h-96 flex items-center justify-center bg-gray-100">
          <p>Map view (requires Leaflet/OpenStreetMap integration)</p>
        </div>
      )}
    </div>
  );
}