import { AnimatePresence, motion, MotionConfig } from "motion/react";

/** Ethereum has no emoji of its own, so this is its logo, with a white edge like a sticker to stand out. */
const ETHEREUM = (
  <svg viewBox="-32 -32 320 481" className="mx-[0.1em] h-[1.15em] w-auto">
    <path
      fill="#fff"
      stroke="#fff"
      strokeWidth="60"
      strokeLinejoin="round"
      d="M127.96 0 256 212.32l-128.04 75.64L0 212.32zM0 236.59l127.96 75.6L256 236.59 127.96 416.91z"
    />
    <path fill="#8a92b2" d="M127.96 0 0 212.32l127.96 75.64z" />
    <path fill="#62688f" d="m127.96 0 127.96 212.32-127.96 75.64z" />
    <path fill="#62688f" d="m0 212.32 127.96-58.16v133.8z" />
    <path fill="#454a75" d="M127.96 154.16v133.8l127.96-75.64z" />
    <path fill="#8a92b2" d="M127.96 312.19 0 236.59l127.96 180.32z" />
    <path fill="#62688f" d="M127.96 312.19v104.72L256 236.59z" />
  </svg>
);

/** By the host a link leads to. */
const EMOJI: Record<string, React.ReactNode> = {
  "github.com": "🐙",
  "x.com": "🐦",
  "telegram.me": "💬",
  "t.me": "📈",
  "linkedin.com": "🤝",
  "cal.com": "📅",
  "cryptorank.io": "🤑",
  "ethereum.org": ETHEREUM,
  "rxfy.vanya2h.me": "⚡",
};
const FALLBACK = "👀";

function emojiFor(link: HTMLAnchorElement) {
  if (link.pathname === "/cv.pdf") return link.hasAttribute("download") ? "🎁" : "🧐";
  if (link.protocol === "mailto:") return "💌";
  return EMOJI[link.hostname] ?? FALLBACK;
}

/** Pops an emoji out next to the avatar while a link is active. */
export function LinkEmoji({ link }: { link: HTMLAnchorElement | null }) {
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {link && (
          <motion.span
            key={link.href}
            aria-hidden
            className="pointer-events-none absolute -left-3 -top-3 origin-bottom-right select-none text-5xl leading-none"
            initial={{ opacity: 0, scale: 0.2, rotate: 30, x: 24, y: 24 }}
            animate={{ opacity: 1, scale: 1, rotate: -10, x: 0, y: 0 }}
            exit={{ opacity: 0, scale: 0.4, transition: { duration: 0.12 } }}
            transition={{ type: "spring", stiffness: 520, damping: 18, opacity: { duration: 0.1 } }}
          >
            {emojiFor(link)}
          </motion.span>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
