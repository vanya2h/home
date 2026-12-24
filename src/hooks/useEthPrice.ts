import { useEffect, useState } from "react";

const TICKER_URL = "https://api.binance.com/api/v3/ticker/price?symbol=ETHUSDT";
const POLL_MS = 60_000;
const MAX_BACKOFF_MS = 60_000;

async function fetchEthPrice(signal: AbortSignal): Promise<number> {
  const response = await fetch(TICKER_URL, { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`ETH price request failed: ${response.status}`);

  const body: { price?: unknown } | null = await response.json();
  const price = Number(body?.price);
  if (!Number.isFinite(price) || price <= 0) throw new Error("ETH price response has no usable price");

  return price;
}

/**
 * Polls the ETH price in USDT from Binance (≈ USD) for as long as the calling component is mounted,
 * pausing while the tab is hidden. Null until the first successful response. A failed update keeps
 * the last price and slows the polling down until a request succeeds again.
 */
export function useEthPrice(): number | null {
  const [price, setPrice] = useState<number | null>(null);

  useEffect(() => {
    let timer: number | undefined;
    let request: AbortController | undefined;
    let delay = POLL_MS;

    const stop = () => {
      window.clearTimeout(timer);
      request?.abort();
      request = undefined;
    };

    const poll = async () => {
      const current = new AbortController();
      request = current;
      // A stalled request would otherwise end the polling for good.
      const timeout = window.setTimeout(() => current.abort(), MAX_BACKOFF_MS / 4);

      try {
        const next = await fetchEthPrice(current.signal);
        if (request !== current) return;
        setPrice(next);
        delay = POLL_MS;
      } catch {
        if (request !== current) return;
        delay = Math.min(delay * 2, MAX_BACKOFF_MS);
      } finally {
        window.clearTimeout(timeout);
      }

      timer = window.setTimeout(poll, delay);
    };

    const sync = () => {
      stop();
      if (!document.hidden) void poll();
    };

    sync();
    document.addEventListener("visibilitychange", sync);

    return () => {
      document.removeEventListener("visibilitychange", sync);
      stop();
    };
  }, []);

  return price;
}
