import { SpeedNumber } from "@/components/common/SpeedNumber";
import { useEthPrice } from "@/hooks/useEthPrice";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

/**
 * Tailwind's `md` and up, minus viewports so short and narrow (phones held sideways) that the hero
 * text reaches the ticker. Not a CSS variant, because small screens shouldn't request the price at all.
 */
const DESKTOP_QUERY = "(min-width: 48rem) and (min-height: 35rem), (min-width: 64rem)";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
/** Like `usd`, without the dollar sign: the label above the number carries the meaning. */
const plainUsd = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

type EthPriceTickerProps = { className?: string };

/** Live ETH price, anchored to its right edge. Renders nothing on small screens, or until the first price has loaded. */
export function EthPriceTicker(props: EthPriceTickerProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);

  return isDesktop ? <LiveEthPrice {...props} /> : null;
}

function LiveEthPrice({ className }: EthPriceTickerProps) {
  const price = useEthPrice();
  if (price === null) return null;

  return (
    <div
      className={cn(
        "pointer-events-none text-right select-none animate-micro-scale-fade motion-reduce:animate-none",
        className,
      )}
    >
      {/* Deliberately not a live region: the price changes once a minute. */}
      <span className="sr-only">Ethereum price: {usd.format(price)}</span>
      <span aria-hidden className="mb-1 block text-sm font-medium tracking-wider uppercase text-foreground/60">
        ETH price
      </span>
      <SpeedNumber aria-hidden className="block text-3xl font-bold" value={price} format={plainUsd.format} />
    </div>
  );
}
