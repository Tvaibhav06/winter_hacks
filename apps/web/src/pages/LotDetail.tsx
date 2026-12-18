/**
 * Blanket Run - Lot Detail Page
 * Shows inventory buckets, attributes, and compatible needs.
 */

import React from 'react';
import { Card, Badge, Button, Progress } from '@aws-amplify/ui-react';
import { useParams, Link } from 'react-router-dom';

// Mock lot data for MVP
const lotData = {
  lotId: 'lot_001',
  cp: 'North Collection Center',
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
  compatibleNeeds: [
    { needId: 'need_001', shelter: 'North Shelter', remaining: 10, priority: 1 },
  ],
};

export default function LotDetail() {
  const { lotId } = useParams<{ lotId: string }>();

  // Calculate percentages for visual display
  const total = lotData.totalQty;
  const availablePercent = (lotData.availableQty / total) * 100;
  const reservedPercent = (lotData.reservedQty / total) * 100;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Inventory Lot Details</h1>
        <p className="text-gray-600">Lot: {lotData.lotId}</p>
      </div>

      {/* Inventory Summary */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Stock Summary</h2>
        </Card.Header>
        <Card.Body>
          <div className="space-y-4">
            {/* Bucket visualization */}
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-sm font-medium">Available</span>
                <span className="text-sm">{lotData.availableQty} / {lotData.totalQty}</span>
              </div>
              <Progress value={availablePercent} color="success" borderRadius="lg">
                {lotData.availableQty}
              </Progress>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-sm font-medium">Reserved</span>
                <span className="text-sm">{lotData.reservedQty}</span>
              </div>
              <Progress value={reservedPercent} color="warning" borderRadius="lg">
                {lotData.reservedQty}
              </Progress>
            </div>

            <div className="grid grid-cols-3 gap-4 text-center mt-4">
              <div>
                <p className="text-xs text-gray-500">In Transit</p>
                <p className="font-medium">{lotData.inTransitQty}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Delivered</p>
                <p className="font-medium">{lotData.deliveredQty}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Written Off</p>
                <p className="font-medium">{lotData.writtenOffQty}</p>
              </div>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Lot Details */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Lot Details</h2>
        </Card.Header>
        <Card.Body>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="font-medium mb-2">Attributes</h3>
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-gray-500">Collection Point</dt>
                  <dd>{lotData.cp}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Item Type</dt>
                  <dd>{lotData.itemType}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Size</dt>
                  <dd>{lotData.size || 'Any'}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Condition</dt>
                  <dd>{lotData.condition}</dd>
                </div>
              </dl>
            </div>
            <div>
              <h3 className="font-medium mb-2">Audit</h3>
              <p className="text-sm text-gray-600">
                Created: {lotData.createdAt}
              </p>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Compatible Needs */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Compatible Needs</h2>
        </Card.Header>
        <Card.Body>
          {lotData.compatibleNeeds.length > 0 ? (
            <div className="space-y-3">
              {lotData.compatibleNeeds.map((need) => (
                <Link key={need.needId} to={`/needs/${need.needId}`} className="block">
                  <div className="border rounded-lg p-3 hover:bg-gray-50">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-medium">{need.shelter}</h3>
                        <p className="text-sm text-gray-600">
                          Priority {need.priority} • {need.remaining} remaining
                        </p>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">No compatible open needs found</p>
          )}
        </Card.Body>
      </Card>

      {/* Claim Button (only if has available stock) */}
      {lotData.availableQty > 0 && (
        <div className="sticky bottom-4">
          <Link to={`/claim?lotId=${lotData.lotId}`}>
            <Button className="w-full text-lg py-3" size="large">
              Claim {lotData.availableQty} Available
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
}