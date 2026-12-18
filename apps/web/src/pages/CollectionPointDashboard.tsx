/**
 * Blanket Run - Collection Point Manager Dashboard
 * Shows assigned points, inventory, and lot creation.
 */

import React from 'react';
import { Card, Button, Badge, Input } from '@aws-amplify/ui-react';
import { useAuthState } from '@aws-amplify/ui-react';

// Mock data for MVP - would be replaced with real API calls
const mockLots = [
  {
    lotId: 'lot_001',
    itemType: 'BLANKET' as const,
    size: 'ADULT' as const,
    condition: 'GOOD' as const,
    totalQty: 40,
    availableQty: 25,
    reservedQty: 15,
    inTransitQty: 0,
    deliveredQty: 0,
    writtenOffQty: 0,
    createdAt: '2026-12-18 09:00 AM',
  },
  {
    lotId: 'lot_002',
    itemType: 'JACKET' as const,
    size: 'ADULT' as const,
    condition: 'GOOD' as const,
    totalQty: 20,
    availableQty: 20,
    reservedQty: 0,
    inTransitQty: 0,
    deliveredQty: 0,
    writtenOffQty: 0,
    createdAt: '2026-12-18 09:15 AM',
  },
];

export default function CollectionPointDashboard() {
  const { user } = useAuthState();
  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [formData, setFormData] = React.useState({
    itemType: 'BLANKET' as string,
    size: 'ADULT' as string,
    condition: 'GOOD' as string,
    totalQty: 0,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // TODO: Implement actual API call
    console.log('Create lot:', formData);
    setShowCreateForm(false);
    setFormData({
      itemType: 'BLANKET',
      size: 'ADULT',
      condition: 'GOOD',
      totalQty: 0,
    });
  };

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    if (!isNaN(val) && val >= 0) {
      setFormData({ ...formData, totalQty: val });
    }
  };

  const totalInventory = mockLots.reduce((sum, lot) => sum + lot.totalQty, 0);
  const totalAvailable = mockLots.reduce((sum, lot) => sum + lot.availableQty, 0);
  const totalReserved = mockLots.reduce((sum, lot) => sum + lot.reservedQty, 0);
  const totalInTransit = mockLots.reduce((sum, lot) => sum + lot.inTransitQty, 0);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Collection Point Dashboard</h1>
        <Button onClick={() => setShowCreateForm(true)}>
          Add New Lot
        </Button>
      </div>

      {/* Inventory Summary */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Inventory Summary</h2>
        </Card.Header>
        <Card.Body>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold text-primary-600">{totalInventory}</p>
              <p className="text-sm text-gray-600">Total Units</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-green-600">{totalAvailable}</p>
              <p className="text-sm text-gray-600">Available</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-warning-600">{totalReserved}</p>
              <p className="text-sm text-gray-600">Reserved</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-blue-600">{totalInTransit}</p>
              <p className="text-sm text-gray-600">In Transit</p>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Lots List */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Inventory Lots</h2>
        </Card.Header>
        <Card.Body>
          <div className="space-y-3">
            {mockLots.map((lot) => (
              <div key={lot.lotId} className="border rounded-lg p-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-medium">
                      {lot.lotId} - {lot.itemType} × {lot.size}
                    </h3>
                    <p className="text-sm text-gray-600">Condition: {lot.condition}</p>
                    <p className="text-xs text-gray-500">Created: {lot.createdAt}</p>
                  </div>
                  <Badge color={lot.availableQty > 0 ? 'success' : 'warning'}>
                    {lot.availableQty} available
                  </Badge>
                </div>

                <div className="mt-3 grid grid-cols-4 gap-4 text-center text-sm">
                  <div>
                    <p className="text-gray-500">Total</p>
                    <p className="font-medium">{lot.totalQty}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Available</p>
                    <p className="font-medium text-green-600">{lot.availableQty}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Reserved</p>
                    <p className="font-medium text-warning-600">{lot.reservedQty}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">In Transit</p>
                    <p className="font-medium text-blue-600">{lot.inTransitQty}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card.Body>
      </Card>

      {/* Stock Adjustment Form (organizer only - would be conditional) */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Available Stock Adjustment</h2>
        </Card.Header>
        <Card.Body>
          <p className="text-sm text-gray-600 mb-4">
            Note: Available stock adjustments require organizer approval. This form is for demonstration.
          </p>
          <Button variant="outlined">Stock Adjustment Form</Button>
        </Card.Body>
      </Card>

      {/* Create Lot Modal */}
      {showCreateForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <Card className="w-full max-w-md mx-4">
            <Card.Header>
              <h2 className="text-lg font-semibold">Add New Inventory Lot</h2>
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
                  <label className="block text-sm font-medium mb-1">Size</label>
                  <select
                    className="w-full"
                    value={formData.size}
                    onChange={(e) => setFormData({ ...formData, size: e.target.value })}
                  >
                    <option value="ADULT">Adult</option>
                    <option value="CHILD">Child</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Condition</label>
                  <select
                    className="w-full"
                    value={formData.condition}
                    onChange={(e) => setFormData({ ...formData, condition: e.target.value })}
                  >
                    <option value="NEW">New</option>
                    <option value="GOOD">Good</option>
                    <option value="FAIR">Fair</option>
                    <option value="DAMAGED">Damaged</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Total Quantity</label>
                  <Input
                    type="number"
                    value={formData.totalQty}
                    onChange={handleQuantityChange}
                    min="0"
                    placeholder="Enter quantity"
                  />
                </div>

                <div className="flex gap-2 justify-end">
                  <Button type="button" variant="outlined" onClick={() => setShowCreateForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Create Lot</Button>
                </div>
              </form>
            </Card.Body>
          </Card>
        </div>
      )}
    </div>
  );
}