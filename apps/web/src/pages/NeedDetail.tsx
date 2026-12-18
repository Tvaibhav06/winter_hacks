/**
 * Blanket Run - Need Detail Page
 * Shows full details of a specific shelter need.
 */

import React from 'react';
import { Card, Badge, Button } from '@aws-amplify/ui-react';
import { useParams, Link } from 'react-router-dom';

// Mock need data
const needData = {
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
  isOverCommitted: false,
};

export default function NeedDetail() {
  const { needId } = useParams<{ needId: string }>();

  const handleEdit = () => {
    // Open edit modal
  };

  const handleWithdraw = () => {
    // Confirm and withdraw need
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Need Details</h1>
        <Link to="/needs">
          <Button variant="outlined">Back to Needs</Button>
        </Link>
      </div>

      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Need {needData.needId}</h2>
        </Card.Header>
        <Card.Body>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-medium mb-3">Need Information</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-gray-500">Shelter</dt>
                  <dd>{needData.shelter}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Item Type</dt>
                  <dd>{needData.itemType}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Size Constraint</dt>
                  <dd>{needData.size || 'Any size'}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Status</dt>
                  <dd>
                    <Badge color={needData.status === 'OPEN' ? 'success' : 'warning'}>
                      {needData.status}
                    </Badge>
                  </dd>
                </div>
                {needData.deadline && (
                  <div>
                    <dt className="text-gray-500">Deadline</dt>
                    <dd>{needData.deadline}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div>
              <h3 className="font-medium mb-3">Quantity Tracking</h3>
              <dl className="space-y-2">
                <div>
                  <dt className="text-gray-500">Required</dt>
                  <dd className="font-medium text-lg">{needData.requiredQty}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Reserved</dt>
                  <dd className="font-medium text-warning-600">{needData.reservedQty}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">In Transit</dt>
                  <dd className="font-medium text-blue-600">{needData.inTransitQty}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Delivered</dt>
                  <dd className="font-medium text-green-600">{needData.deliveredQty}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Remaining</dt>
                  <dd className={`font-medium text-lg ${needData.remainingQty < 0 ? 'text-danger-600' : 'text-success-600'}`}>
                    {Math.max(0, needData.remainingQty)}
                    {needData.remainingQty < 0 && ` (over: ${Math.abs(needData.remainingQty)})`}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Over-commitment warning */}
          {needData.isOverCommitted && (
            <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded">
              <p className="text-sm text-yellow-800">
                <strong>Warning:</strong> Over-committed need. More items are reserved/in-transit than required.
              </p>
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Actions */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Actions</h2>
        </Card.Header>
        <Card.Body>
          <div className="flex gap-3">
            <Button>Claim from Available Lots</Button>
            <Button variant="outlined">View Claims</Button>
            <Button variant="outlined" onClick={handleEdit}>Edit</Button>
            <Button color="danger" variant="outlined" onClick={handleWithdraw}>Withdraw</Button>
          </div>
        </Card.Body>
      </Card>
    </div>
  );
}