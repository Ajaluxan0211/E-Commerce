import React from 'react';
import OrderTrackingView from '../components/OrderTrackingView';

export default function TrackOrder() {
  return (
    <div className="pt-28 pb-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
      <OrderTrackingView embedded={false} />
    </div>
  );
}
