export default function StripePaymentAttribution() {
  return <span className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600">
    Payment processed by
    <img src="/stripe-wordmark.png" alt="Stripe" width="72" height="30" className="h-6 w-auto" />
  </span>;
}
