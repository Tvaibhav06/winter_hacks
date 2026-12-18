/**
 * Blanket Run - Shelter Coordinator Dashboard
 * Shows needs and claims for own shelter.
 */

import React from 'react';
import { Card, Button, Badge, Input } from '@aws-amplify/ui-react';
import { Link } from 'react-router-dom';

// Mock data for MVP
const myNeeds = [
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
    status: 'OPEN' as const,
    deadline: '2026-12-25',
    overdueClaims: 1,
  },
  {
    needId: 'need_002',
    shelter: 'North Shelter',
    itemType: 'JACKET' as const,
    size: 'ADULT' as const,
    requiredQty: 20,
    reservedQty: 5,
    inTransitQty: 0,
    deliveredQty: 5,
    remainingQty: 10,
    priority: 2,
    status: 'OPEN' as const,
    deadline: null,
    overdueClaims: 0,
  },
];

const relatedClaims = [
  {
    claimId: 'clm_001',
    lotId: 'lot_001',
    itemType: 'BLANKET' as const,
    qty: 3,
    status: 'RESERVED' as const,
    expiresAt: '2026-12-18 13:00:00',
  },
  {
    claimId: 'clm_002',
    lotId: 'lot_002',
    itemType: 'JACKET' as const,
    qty: 2,
    status: 'DELIVERED' as const,
    expiresAt: null,
  },
];

export default function ShelterDashboard() {
  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [formData, setFormData] = React.useState({
    itemType: 'BLANKET' as string,
    size: 'ANY' as string,
    requiredQty: 0,
    priority: 1,
    deadline: '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // TODO: Implement actual API call
    console.log('Create need:', formData);
    setShowCreateForm(false);
  };

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    if (!isNaN(val) && val >= 0) {
      setFormData({ ...formData, requiredQty: val });
    }
  };

  const totalRequired = myNeeds.reduce((sum, need) => sum + need.requiredQty, 0);
  const totalReserved = myNeeds.reduce((sum, need) => sum + need.reservedQty, 0);
  const totalDelivered = myNeeds.reduce((sum, need) => sum + need.deliveredQty, 0);
  const totalRemaining = myNeeds.reduce((sum, need) => sum + need.remainingQty, 0);

  const hasOverCommitted = myNeeds.some(n => n.remainingQty < 0);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Shelter Dashboard</h1>
        <Button onClick={() => setShowCreateForm(true)}>
          Create New Need
        </Button>
      </div>

      {/* Over-commitment Alert */}
      {hasOverCommitted && (
        <Card className="bg-yellow-50 border-yellow-200">
          <Card.Body>
            <h3 className="font-medium text-yellow-800">Over-commitment Detected</h3>
            <p className="text-sm text-yellow-700">
              Some needs have more reserved/in-transit items than requested. Review claims and consider cancellation.
            </p>
          </Card.Body>
        </Card>
      )}

      {/* Need Summary */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Need Summary</h2>
        </Card.Header>
        <Card.Body>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold text-primary-600">{myNeeds.length}</p>
              <p className="text-sm text-gray-600">Active Needs</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-red-600">{totalRequired}</p>
              <p className="text-sm text-gray-600">Required</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-warning-600">{totalReserved}</p>
              <p className="text-sm text-gray-600">Reserved</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-green-600">{totalDelivered}</p>
              <p className="text-sm text-gray-600">Delivered</p>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Needs List */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">My Needs</h2>
        </Card.Header>
        <Card.Body>
          <div className="space-y-3">
            {myNeeds.map((need) => (
              <Link key={need.needId} to={`/needs/${need.needId}`} className="block">
                <div className="border rounded-lg p-4 hover:bg-gray-50">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h3 className="font-medium">{need.itemType}</h3>
                      <p className="text-sm text-gray-600">{need.size || 'Any size'}</p>
                    </div>
                    <div className="flex gap-2">
                      {need.remainingQty < 0 && (
                        <Badge color="danger" variant="error">Over-committed</Badge>
                      )}
                      {need.deadline && (
                        <Badge color="info">{need.deadline}</Badge>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center text-sm">
                    <div>
                      <p className="text-gray-500">Required</p>
                      <p className="font-medium">{need.requiredQty}</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Reserved</p>
                      <p className={`font-medium ${need.reservedQty > 0 ? 'text-warning-600' : 'text-gray-600'}`}>
                        {need.reservedQty}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">In Transit</p>
                      <p className="font-medium">{need.inTransitQty}</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Remaining</p>
                      <p className={`font-medium ${need.remainingQty < 0 ? 'text-danger-600' : 'text-green-600'}`}>
                        {Math.max(0, need.remainingQty)}
                        {need.remainingQty < 0 && ` (over: ${Math.abs(need.remainingQty)})`}
                      </p>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </Card.Body>
      </Card>

      {/* Linked Claims */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Linked Claims</h2>
        </Card.Header>
        <Card.Body>
          <p className="text-sm text-gray-600 mb-4">
            Claims against your needs (showing {relatedClaims.length} total)
          </p>
          <div className="space-y-2">
            {relatedClaims.map((claim) => (
              <div key={claim.claimId} className="border rounded-lg p-3">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="font-medium">{claim.lotId}</p>
                    <p className="text-sm text-gray-600">{claim.itemType} × {claim.qty}</p>
                  </div>
                  <Badge color={claim.status === 'RESERVED' ? 'warning' : claim.status === 'DELIVERED' ? 'success' : 'info'}>
                    {claim.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Card.Body>
      </Card>

      {/* Create Need Modal */}
      {showCreateForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <Card className="w-full max-w-md mx-4">
            <Card.Header>
              <h2 className="text-lg font-semibold">Create New Need</h2>
            </Card.Header>
            <Card.Body>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Item Type</label>
                  <select
                    className="w-full"
                    value={formData.itemType}
                    onChange={(e) => setFormData({ ...formData, itemType: e.target.value })}
                  >
                    <option value="BLANKET">Blanket</option>
                    <option value="JACKET">Jacket</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Size (Optional)</label>
                  <select
                    className="w-full"
                    value={formData.size}
                    onChange={(e) => setFormData({ ...formData, size: e.target.value })}
                  >
                    <option value="ANY">Any size</option>
                    <option value="ADULT">Adult</option>
                    <option value="CHILD">Child</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Required Quantity</label>
                  <Input
                    type="number"
                    value={formData.requiredQty}
                    onChange={handleQuantityChange}
                    min="1"
                    placeholder="Enter quantity"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Priority (1-5)</label>
                  <select
                    className="w-full"
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value, 10) })}
                  >
                    <option value={1}>1 - Highest</option>
                    <option value={2}>2 - High</option>
                    <option value={3}>3 - Medium</option>
                    <option value={4}>4 - Low</option>
                    <option value={5}>5 - Lowest</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Deadline (Optional)</label>
                  <Input
                    type="date"
                    value={formData.deadline}
                    onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                  />
                </div>

                <div className="flex gap-2 justify-end">
                  <Button type="button" variant="outlined" onClick={() => setShowCreateForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Create Need</Button>
                </div>
              </form>
            </Card.Body>
          </Card>
        </div>
      )}
    </div>
  );
}