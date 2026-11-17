import React, { useState } from 'react';
import { Card } from './Card';
import { Button } from './Button';
import { Campaign, useCampaigns } from '../contexts/CampaignContext';
import { Loader2 } from 'lucide-react';

interface ActionBoxProps {
  campaign: Campaign;
  role: 'creator' | 'brand';
}

export function ActionBox({ campaign, role }: ActionBoxProps) {
  const { updateCampaign, updateCampaignStatus } = useCampaigns();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [isLocking, setIsLocking] = useState(false);
  const [showLockModal, setShowLockModal] = useState(false);

  const handleSendProposal = () => {
    if (!amount || isNaN(Number(amount))) return;
    
    updateCampaign(
      campaign.id,
      {
        status: 'payment_proposal',
        currentProposal: {
          amount: Number(amount),
          note,
          proposedBy: role,
        },
      },
      `${role === 'creator' ? 'Creator' : 'Brand'} proposed ₹${amount}`
    );
    setAmount('');
    setNote('');
  };

  const handleAcceptProposal = () => {
    if (!campaign.currentProposal) return;
    
    updateCampaign(
      campaign.id,
      {
        status: 'payment_lock_pending',
        finalAmount: campaign.currentProposal.amount,
      },
      `${role === 'creator' ? 'Creator' : 'Brand'} accepted the proposal of ₹${campaign.currentProposal.amount}`
    );
  };

  const handleLockPayment = () => {
    setIsLocking(true);
    // Simulate API call
    setTimeout(() => {
      setIsLocking(false);
      setShowLockModal(false);
      updateCampaignStatus(campaign.id, 'in_progress');
    }, 2500);
  };

  if (campaign.status === 'waiting' || campaign.status === 'declined') {
    return null; // Don't show action box for these states, or handle them in the main dashboard
  }

  return (
    <>
      <Card className="mb-8 border-black/10 shadow-sm bg-white">
        <div className="flex flex-col gap-4">
          <div className="border-b border-gray-100 pb-3">
            <h3 className="text-lg font-semibold text-black">Action Required</h3>
          </div>

          {/* STATE: Creator Accepted */}
          {campaign.status === 'accepted' && (
            <div>
              {role === 'creator' ? (
                <div className="space-y-4">
                  <p className="text-sm text-gray-600">Propose your payment terms for this campaign.</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Proposed Amount (₹)</label>
                      <input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 px-4 py-2 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                        placeholder="e.g. 50000"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Note (Optional)</label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 px-4 py-2 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                        placeholder="Any details..."
                      />
                    </div>
                  </div>
                  <Button onClick={handleSendProposal} disabled={!amount}>Send Proposal</Button>
                </div>
              ) : (
                <p className="text-sm text-gray-500">Waiting for the creator to propose payment terms.</p>
              )}
            </div>
          )}

          {/* STATE: Payment Proposal */}
          {campaign.status === 'payment_proposal' && campaign.currentProposal && (
            <div>
              {campaign.currentProposal.proposedBy !== role ? (
                <div className="space-y-4">
                  <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                    <p className="text-sm text-gray-500 mb-1">
                      {campaign.currentProposal.proposedBy === 'creator' ? 'Creator' : 'Brand'} proposed:
                    </p>
                    <p className="text-2xl font-bold text-black">₹{campaign.currentProposal.amount.toLocaleString()}</p>
                    {campaign.currentProposal.note && (
                      <p className="text-sm text-gray-600 mt-2">"{campaign.currentProposal.note}"</p>
                    )}
                  </div>
                  
                  <div className="space-y-4">
                    <div className="flex gap-3">
                      <Button onClick={handleAcceptProposal}>Accept Proposal</Button>
                      <Button variant="outline" onClick={() => setAmount(campaign.currentProposal?.amount.toString() || '')}>
                        Counter Offer
                      </Button>
                    </div>
                    
                    {amount !== '' && (
                      <div className="pt-4 border-t border-gray-100 grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Counter Amount (₹)</label>
                          <input
                            type="number"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            className="w-full rounded-xl border border-gray-200 px-4 py-2 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                            placeholder="e.g. 45000"
                          />
                        </div>
                        <div className="flex items-end">
                          <Button onClick={handleSendProposal} disabled={!amount}>Send Counter</Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-gray-500">You proposed: <span className="font-semibold text-black">₹{campaign.currentProposal.amount.toLocaleString()}</span></p>
                  <p className="text-sm text-gray-500">Waiting for {role === 'creator' ? 'brand' : 'creator'} to review your proposal.</p>
                </div>
              )}
            </div>
          )}

          {/* STATE: Payment Lock Pending */}
          {campaign.status === 'payment_lock_pending' && (
            <div>
              {role === 'brand' ? (
                <div className="space-y-4">
                  <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                    <p className="text-sm text-gray-500 mb-1">Agreed Amount:</p>
                    <p className="text-2xl font-bold text-black">₹{campaign.finalAmount?.toLocaleString()}</p>
                  </div>
                  <p className="text-sm text-gray-600">Please lock the payment in escrow to begin the campaign.</p>
                  <Button onClick={() => setShowLockModal(true)}>Lock Payment</Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-gray-500">Agreed Amount: <span className="font-semibold text-black">₹{campaign.finalAmount?.toLocaleString()}</span></p>
                  <p className="text-sm text-gray-500">Waiting for brand to lock payment in escrow.</p>
                </div>
              )}
            </div>
          )}

          {/* STATE: In Progress */}
          {campaign.status === 'in_progress' && (
            <div>
              {role === 'creator' ? (
                <div className="space-y-4">
                  <div className="bg-green-50 p-4 rounded-xl border border-green-100">
                    <p className="text-green-800 font-medium">₹{campaign.finalAmount?.toLocaleString()} securely locked. Begin work.</p>
                  </div>
                  <p className="text-sm text-gray-600">Submit your deliverables below for brand approval once completed.</p>
                </div>
              ) : (
                <p className="text-sm text-gray-500">Creator is currently working on the deliverables.</p>
              )}
            </div>
          )}

          {/* STATE: Awaiting Verification */}
          {campaign.status === 'awaiting_verification' && (
            <div>
              {role === 'brand' ? (
                <div className="space-y-4">
                  <p className="text-sm text-gray-600">Creator has submitted deliverables. Please review and verify them below.</p>
                </div>
              ) : (
                <p className="text-sm text-gray-500">Waiting for brand to verify deliverables and release payment.</p>
              )}
            </div>
          )}

          {/* STATE: Payment Released / Completed */}
          {(campaign.status === 'payment_released' || campaign.status === 'completed') && (
            <div>
              <div className="space-y-4">
                <div className="bg-green-50 p-4 rounded-xl border border-green-100">
                  <p className="text-green-800 font-medium">
                    {role === 'creator' 
                      ? `Payment received. Campaign completed.`
                      : `Payment of ₹${campaign.finalAmount?.toLocaleString()} has been released!`
                    }
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Lock Payment Modal */}
      {showLockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md space-y-6 bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-black">Lock Payment</h3>
            
            <div className="space-y-4">
              <div className="flex justify-between border-b border-gray-100 pb-2">
                <span className="text-gray-500">Brand</span>
                <span className="font-medium text-black">{campaign.brandName}</span>
              </div>
              <div className="flex justify-between border-b border-gray-100 pb-2">
                <span className="text-gray-500">Amount to Lock</span>
                <span className="font-bold text-black">₹{campaign.finalAmount?.toLocaleString()}</span>
              </div>
              
              <div className="rounded-xl bg-blue-50 p-4 text-sm text-blue-800">
                <p className="font-medium mb-1">Escrow Notice</p>
                <p>This amount will be securely held in escrow and will only be released to the creator upon your approval of the deliverables.</p>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button 
                variant="outline" 
                className="flex-1" 
                onClick={() => setShowLockModal(false)}
                disabled={isLocking}
              >
                Cancel
              </Button>
              <Button 
                className="flex-1" 
                onClick={handleLockPayment}
                disabled={isLocking}
              >
                {isLocking ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  'Confirm & Lock'
                )}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
