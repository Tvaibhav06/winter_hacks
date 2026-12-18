/**
 * Blanket Run - Claim Flow Page
 * Allows volunteer to claim a quantity from a compatible lot against a need.
 */

import React from 'react';
import { Card, Badge, Button, Input, Select, Alert } from '@aws-amplify/ui-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';

interface LotInfo {
  lotId: string;
  cp: string;
  itemType: string;
  size?: string;
  availableQty: number;
  totalQty: number;
}

interface NeedInfo {
  needId: string;
  shelter: string;
  itemType: string;
  size?: string;
  requiredQty: number;
  remainingQty: number;
}

// Mock data for MVP
const lotInfo: LotInfo = {
  lotId: 'lot_001',
  cp: 'North Collection Center',
  itemType: 'BLANKET',
  size: 'ADULT',
  availableQty: 25,
  totalQty: 40,
};

const needInfo: NeedInfo = {
  needId: 'need_001',
  shelter: 'North Shelter',
  itemType: 'BLANKET',
  size: 'ADULT',
  requiredQty: 25,
  remainingQty: 10,
};

export default function ClaimFlow() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const lotId = searchParams.get('lotId') || lotInfo.lotId;
  const needId = searchParams.get('needId') || needInfo.needId;

  const [quantity, setQuantity] = React.useState(1);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [maxQuantity, setMaxQuantity] = React.useState(0);

  // Calculate max claimable quantity
  const availableFromLot = lotInfo.availableQty;
  const availableFromNeed = Math.max(0, needInfo.remainingQty);
  const maxClaimable = Math.min(availableFromLot, availableFromNeed);

  React.useEffect(() => {
    setMaxQuantity(maxClaimable);
    setQuantity(Math.min(1, maxClaimable));
  }, [maxClaimable]);

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    if (!isNaN(val) && val >= 1 && val <= maxQuantity) {
      setQuantity(val);
    }
  };

  const handleSubmit = async () => {
    if (quantity < 1 || quantity > maxQuantity) {
      setError(`Quantity must be between 1 and ${maxQuantity}`);
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      // In production, this would call the actual API
      // const response = await axios.post('/api/v1/claims', {
      //   lotId,
      //   needId,
      //   quantity,
      // }, {
      //   headers: {
      //     'Idempotency-Key': crypto.randomUUID(),
      //   },
      // });

      // For MVP, simulate success
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Redirect to claims page
      navigate('/claims?claimed=true');
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Failed to create claim');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (maxQuantity <= 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-gray-900">Cannot Create Claim</h1>
        <Alert color="error">
          No stock available for this claim.
        </Alert>
        <Button onClick={() => navigate('/inventory')}>Browse Other Lots</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Create Claim</h1>
        <p className="text-gray-600">Reserve inventory from a lot to a shelter need</p>
      </div>

      {/* Lot Information */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Source Lot</h2>
        </Card.Header>
        <Card.Body>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div>
              <p className="text-gray-500 text-sm">Lot ID</p>
              <p className="font-medium">{lotInfo.lotId}</p>
            </div>
            <div>
              <p className="text-gray-500 text-sm">Location</p>
              <p className="font-medium">{lotInfo.cp}</p>
            </div>
            <div>
              <p className="text-gray-500 text-sm">Item</p>
              <p className="font-medium">{lotInfo.itemType}</p>
            </div>
            <div>
              <p className="text-gray-500 text-sm">Size</p>
              <p className="font-medium">{lotInfo.size || 'Any'}</p>
            </div>
          </div>
          <div className="mt-4 pt-4 border-t">
            <div className="flex justify-between">
              <span className="text-gray-600">Available Quantity</span>
              <span className="font-medium">{lotInfo.availableQty}</span>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Need Information */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Destination Need</h2>
        </Card.Header>
        <Card.Body>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-gray-500 text-sm">Shelter</p>
              <p className="font-medium">{needInfo.shelter}</p>
            </div>
            <div>
              <p className="text-gray-500 text-sm">Need ID</p>
              <p className="font-medium">{needInfo.needId}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-gray-500 text-sm">Required</p>
              <p className="font-medium">{needInfo.requiredQty}</p>
            </div>
            <div>
              <p className="text-gray-500 text-sm">Remaining</p>
              <Badge color={needInfo.remainingQty > 0 ? 'success' : 'danger'}>
                {Math.max(0, needInfo.remainingQty)}
              </Badge>
            </div>
            <div>
              <p className="text-gray-500 text-sm">Item</p>
              <p className="font-medium">{needInfo.itemType}</p>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Claim Quantity */}
      <Card>
        <Card.Header>
          <h2 className="text-lg font-semibold">Claim Quantity</h2>
        </Card.Header>
        <Card.Body>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                Quantity to claim
              </label>
              <Input
                type="number"
                value={quantity}
                onChange={handleQuantityChange}
                min={1}
                max={maxQuantity}
                disabled={isSubmitting}
              />
              <p className="text-xs text-gray-500 mt-1">
                You can claim 1 to {maxQuantity} items
              </p>
            </div>

            <div className="bg-blue-50 p-3 rounded">
              <h4 className="text-sm font-medium mb-2">Reservation Details</h4>
              <ul className="text-sm text-gray-600 space-y-1">
                <li>• Reservation holds for 3 hours</li>
                <li>• You must collect within the reservation period</li>
                <li>• After collection, report delivery quantity</li>
              </ul>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Error */}
      {error && (
        <Alert color="error">
          {error}
        </Alert>
      )}

      {/* Action Buttons */}
      <div className="sticky bottom-4 bg-gray-50 p-4 rounded-lg border-t">
        <div className="flex gap-3">
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || quantity < 1 || quantity > maxQuantity}
            className="flex-1"
            size="large"
          >
            {isSubmitting ? 'Reserving...' : 'Confirm Reservation (3hr hold)'}
          </Button>
          <Button
            onClick={() => navigate(-1)}
            disabled={isSubmitting}
            variant="outlined"
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}