/**
 * Blanket Run - Need Browse Page
 * Displays list of open shelter needs.
 */

import React from 'react';
import { Card, Badge, Button } from '@aws-amplify/ui-react';
import { Link } from 'react-router-dom';

// Mock need data for MVP
const openNeeds = [
  {
    needId: 'need_001',
    shelter: 'North Shelter',
    itemType: 'BLANKET' as const,
    size: 'ADULT' as const,
    requiredQty: 25,
    reservedQty: 15,
    inTransitQty: 0,
    deliveredQty: 0,
    remainingQty: 10,
    priority: 1,
    deadline: '2026-12-25',
    status: 'OPEN' as const,
  },
  {
    needId: 'need_002',
    shelter: 'South Shelter',
    itemType: 'JACKET' as const,
    size: 'ADULT' as const,
    requiredQty: 20,
    reservedQty: 5,
    inTransitQty: 0,
    deliveredQty: 5,
    remainingQty: 10,
    priority: 2,
    deadline: null,
    status: 'OPEN' as const,
  },
  {
    needId: 'need_003',
    shelter: 'North Shelter',
    itemType: 'JACKET' as const,
    size: 'CHILD' as const,
    requiredQty: 15,
    reservedQty: 0,
    inTransitQty: 0,
    deliveredQty: 0,
    remainingQty: 15,
    priority: 1,
    deadline: '2026-12-30',
    status: 'OPEN' as const,
    isOverCommitted: false,
  },
];

export default function NeedBrowse() {
  const [filters, setFilters] = React.useState({
    itemType: 'ALL' as string,
    size: 'ALL' as string,
    showOverCommitted: false,
  });

  // Filter needs
  const filteredNeeds = openNeeds.filter((need) => {
    if (filters.itemType !== 'ALL' && need.itemType !== filters.itemType) return false;
    if (filters.size !== 'ALL' && need.size !== filters.size) return false;
    if (filters.showOverCommitted && !need.isOverCommitted) return false;
    return need.status === 'OPEN';
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Open Shelter Needs</h1>
        <p className="text-gray-600">Find needs to help with</p>
      </div>

      {/* Filters */}
      <Card>
        <Card.Body>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <select
              className="border rounded p-2"
              value={filters.itemType}
              onChange={(e) => setFilters({...filters, itemType: e.target.value})}
            >
              <option value="ALL">All Item Types</option>
              <option value="BLANKET">Blankets</option>
              <option value="JACKET">Jackets</option>
            </select>
            <select
              className="border rounded p-2"
              value={filters.size}
              onChange={(e) => setFilters({...filters, size: e.target.value})}
            >
              <option value="ALL">All Sizes</option>
              <option value="ADULT">Adult</option>
              <option value="CHILD">Child</option>
            </select>
          </div>
        </Card.Body>
      </Card>

      {/* Needs List */}
      <div className="space-y-3">
        {filteredNeeds.map((need) => (
          <Link key={need.needId} to={`/needs/${need.needId}`} className="block">
            <Card>
              <Card.Body>
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-start gap-3">
                      <div>
                        <h3 className="font-medium text-lg">{need.shelter}</h3>
                        <p className="text-sm text-gray-600">
                          {need.itemType} • {need.size || 'Any size'}
                        </p>
                      </div>
                      {(need.isOverCommitted || need.remainingQty < 0) && (
                        <Badge color="danger" variant="error">
                          Over-committed
                        </Badge>
                      )}
                      {need.deadline && (
                        <Badge color="info">{need.deadline}</Badge>
                      )}
                    </div>

                    {/* Quantity breakdown */}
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
                  <Link to={`/needs/${need.needId}`}>
                    <Button>View & Claim</Button>
                  </Link>
                </div>
              </Card.Body>
            </Card>
          </Link>
        ))}
      </div>

      {filteredNeeds.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          No open needs match your filters
        </div>
      )}
    </div>
  );
}