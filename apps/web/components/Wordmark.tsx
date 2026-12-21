export function Wordmark({ compact = false }: { compact?: boolean }) {
  return compact ? (
    <span
      data-ui=""
      role="img"
      aria-label="ShopifyGEO"
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-semibold tracking-normal text-primary-foreground"
      translate="no"
    >
      S
    </span>
  ) : (
    <span
      data-ui=""
      className="inline-flex items-center whitespace-nowrap tracking-normal"
      translate="no"
    >
      <span className="text-[15px] font-semibold tracking-tight text-foreground">
        Shopify
      </span>
      <span
        data-slot="wordmark-tag"
        className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
      >
        GEO
      </span>
    </span>
  );
}
