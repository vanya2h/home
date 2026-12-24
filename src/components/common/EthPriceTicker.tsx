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
      className={cn("pointer-events-none select-none animate-micro-scale-fade motion-reduce:animate-none", className)}
    >
      {/* Deliberately not a live region: the price changes every few seconds. */}
      <span className="sr-only">Ethereum price: {usd.format(price)}</span>
      <SpeedNumber
        aria-hidden
        className="block text-lg font-medium opacity-80"
        value={price}
        format={usd.format}
        label={<span className="mr-2 text-sm font-normal text-foreground/75">ETH</span>}
      />
    </div>
  );
}
