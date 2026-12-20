/**
 * Blanket Run - Claim Flow Page
 * Allows volunteer to claim a quantity from a compatible lot against a need via POST /api/v1/claims.
 */

import React from 'react';
import { Alert, Badge, Button, Card, Input, Loader } from '@aws-amplify/ui-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { InventoryLot, ShelterNeed } from '@blanket-run/shared';
import { api, ApiClientError } from '../services/api';

export default function ClaimFlow() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [lotId, setLotId] = React.useState(searchParams.get('lotId') || '');
  const [needId, setNeedId] = React.useState(searchParams.get('needId') || '');
  const [lots, setLots] = React.useState<InventoryLot[]>([]);
  const [needs, setNeeds] = React.useState<ShelterNeed[]>([]);
  const [loadingOptions, setLoadingOptions] = React.useState(true);
  const [needsNotice, setNeedsNotice] = React.useState<string | null>(null);

  const [quantity, setQuantity] = React.useState(1);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    async function loadOptions() {
      setLoadingOptions(true);
      const [lotsRes, needsRes] = await Promise.allSettled([
        api.browseLots({ availableOnly: true }),
        api.browseNeeds(),
      ]);

      if (!active) return;

      if (lotsRes.status === 'fulfilled') {
        setLots(lotsRes.value);
        if (!searchParams.get('lotId') && lotsRes.value.length > 0) {
          setLotId(lotsRes.value[0].lotId);
        }
      } else {
        setError(lotsRes.reason instanceof Error ? lotsRes.reason.message : 'Failed to load lots');
      }

      if (needsRes.status === 'fulfilled') {
        setNeeds(needsRes.value);
        if (!searchParams.get('needId') && needsRes.value.length > 0) {
          setNeedId(needsRes.value[0].needId);
        }
      } else if (needsRes.reason instanceof ApiClientError && needsRes.reason.isNotImplemented) {
        setNeedsNotice('Shelter needs list endpoint returned 501 NOT_IMPLEMENTED. Enter a valid Need ID manually below.');
      }

      setLoadingOptions(false);
    }

    void loadOptions();
    return () => {
      active = false;
    };
  }, [searchParams]);

  const selectedLot = lots.find((l) => l.lotId === lotId);
  const selectedNeed = needs.find((n) => n.needId === needId);

  const maxQuantity = React.useMemo(() => {
    if (selectedLot && selectedNeed) {
      return Math.max(0, Math.min(selectedLot.availableQty, selectedNeed.remainingQty));
    }
    if (selectedLot) return Math.max(0, selectedLot.availableQty);
    if (selectedNeed) return Math.max(0, selectedNeed.remainingQty);
    return 100;
  }, [selectedLot, selectedNeed]);

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    if (!isNaN(val) && val >= 1) {
      setQuantity(Math.min(val, Math.max(1, maxQuantity)));
    }
  };

  const handleSubmit = async () => {
    if (!lotId.trim() || !needId.trim()) {
      setError('Both Lot ID and Need ID are required.');
      return;
    }
    if (quantity < 1 || (maxQuantity > 0 && quantity > maxQuantity)) {
      setError(`Quantity must be between 1 and ${maxQuantity}`);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const idempotencyKey = crypto.randomUUID();
      const created = await api.createClaim(
        {
          lotId: lotId.trim(),
          needId: needId.trim(),
          quantity,
        },
        idempotencyKey
      );

      setSuccessMessage(`Reservation created (${created.claimId}), expires ${created.expiresAt}.`);
      navigate(`/claims?claimed=${encodeURIComponent(created.claimId)}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(`${err.code}: ${err.message}`);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to create claim');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loadingOptions) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-gray-600">
        <Loader /> Loading claim options...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Create Claim</h1>
        <p className="text-gray-600">Reserve inventory from a lot to a shelter need</p>
      </div>

      {/* Lot Selection / Information */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Source Lot</h2>
        </div>
        <div className="p-4 space-y-4">
          {lots.length > 0 ? (
            <div>
              <label htmlFor="lot-select" className="block text-sm font-medium mb-1">Select Lot</label>
              <select
                id="lot-select"
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                value={lotId}
                onChange={(e) => setLotId(e.target.value)}
              >
                <option value="">-- Choose an inventory lot --</option>
                {lots.map((lot) => (
                  <option key={lot.lotId} value={lot.lotId}>
                    {lot.lotId} — {lot.itemType} ({lot.size || 'Any'}) • {lot.availableQty} available
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor="lot-id-input" className="block text-sm font-medium mb-1">Lot ID</label>
              <Input
                id="lot-id-input"
                value={lotId}
                onChange={(e) => setLotId(e.target.value)}
                placeholder="Enter lot ID (e.g. lot_001)"
              />
            </div>
          )}

          {selectedLot && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center pt-2 border-t">
              <div>
                <p className="text-gray-500 text-sm">Lot ID</p>
                <p className="font-medium">{selectedLot.lotId}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Collection Point</p>
                <p className="font-medium">{selectedLot.cpId}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Item</p>
                <p className="font-medium">{selectedLot.itemType}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Available</p>
                <p className="font-medium">{selectedLot.availableQty}</p>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Need Selection / Information */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Destination Need</h2>
        </div>
        <div className="p-4 space-y-4">
          {needsNotice && <Alert variation="info">{needsNotice}</Alert>}
          {needs.length > 0 ? (
            <div>
              <label htmlFor="need-select" className="block text-sm font-medium mb-1">Select Shelter Need</label>
              <select
                id="need-select"
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                value={needId}
                onChange={(e) => setNeedId(e.target.value)}
              >
                <option value="">-- Choose a shelter need --</option>
                {needs.map((need) => (
                  <option key={need.needId} value={need.needId}>
                    {need.needId} — {need.shelterId} • {need.itemType} ({need.remainingQty} remaining)
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor="need-id-input" className="block text-sm font-medium mb-1">Need ID</label>
              <Input
                id="need-id-input"
                value={needId}
                onChange={(e) => setNeedId(e.target.value)}
                placeholder="Enter need ID (e.g. need_001)"
              />
            </div>
          )}

          {selectedNeed && (
            <div className="mt-4 grid grid-cols-3 gap-4 text-center pt-2 border-t">
              <div>
                <p className="text-gray-500 text-sm">Required</p>
                <p className="font-medium">{selectedNeed.requiredQty}</p>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Remaining</p>
                <Badge variation={selectedNeed.remainingQty > 0 ? 'success' : 'error'}>
                  {Math.max(0, selectedNeed.remainingQty)}
                </Badge>
              </div>
              <div>
                <p className="text-gray-500 text-sm">Item</p>
                <p className="font-medium">{selectedNeed.itemType}</p>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Claim Quantity */}
      <Card variation="outlined" padding="0" className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Claim Quantity</h2>
        </div>
        <div className="p-4">
          <div className="space-y-4">
            <div>
              <label htmlFor="claim-qty" className="block text-sm font-medium mb-1">
                Quantity to claim
              </label>
              <Input
                id="claim-qty"
                type="number"
                value={quantity}
                onChange={handleQuantityChange}
                min={1}
                max={Math.max(1, maxQuantity)}
                disabled={isSubmitting}
              />
              <p className="text-xs text-gray-500 mt-1">
                {selectedLot || selectedNeed
                  ? `You can claim 1 to ${maxQuantity} items`
                  : 'Enter positive integer quantity'}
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
        </div>
      </Card>

      {error && <Alert variation="error">{error}</Alert>}
      {successMessage && <Alert variation="success">{successMessage}</Alert>}

      <div className="sticky bottom-4 bg-gray-50 p-4 rounded-lg border-t">
        <div className="flex gap-3">
          <Button
            variation="primary"
            onClick={() => void handleSubmit()}
            disabled={isSubmitting || quantity < 1 || (Boolean(selectedLot || selectedNeed) && maxQuantity <= 0)}
            className="flex-1"
            size="large"
          >
            {isSubmitting ? 'Reserving...' : 'Confirm Reservation (3hr hold)'}
          </Button>
          <Button onClick={() => navigate(-1)} disabled={isSubmitting}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
