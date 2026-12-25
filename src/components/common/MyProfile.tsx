import { motion, useMotionTemplate, useScroll, useTransform } from "motion/react";
import { useRef } from "react";

import { AnchorUnderline, InlineBadge, Paragraph } from "@/components/typography";

const MotionParagraph = motion.create(Paragraph);

/** Opacity of a paragraph the reader hasn't got to yet. */
const DIMMED = 0.25;
/** How far down the screen a paragraph lights up, as a share of the screen height. */
const LIGHT_LINE = 0.9;

/**
 * Lights up with the scroll while sliding in from the right: starts when its top crosses the light line and is done when its bottom
 * does. So the paragraphs take turns, however long they are and however tall the screen is.
 */
function ScrollLitParagraph({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: [`start ${LIGHT_LINE}`, `end ${LIGHT_LINE}`] });
  const opacity = useTransform(scrollYProgress, [0, 1], [DIMMED, 1]);
  const remaining = useTransform(scrollYProgress, [0, 1], [1, 0]);
  // Not a transform: the selection frame leaves those out when it measures where a link is.
  const left = useMotionTemplate`calc(var(--slide) * ${remaining})`;

  return (
    <MotionParagraph
      ref={ref}
      // The slide fits in the page's side padding, so it can't make the page scroll sideways.
      className="relative [--slide:1.5rem] md:[--slide:3rem] motion-reduce:[--slide:0rem]!"
      style={{ opacity, left }}
    >
      {children}
    </MotionParagraph>
  );
}

export function MyProfile() {
  return (
    <div className="leading-relaxed space-y-3 lg:space-y-6">
      {(
        [
          <>
            Hi, I'm <InlineBadge>Ivan</InlineBadge> — a software engineer with 10+ years of experience building
            well-designed, production-grade codebases. Many systems I've built from scratch are still running in
            production today. I've been a founding engineer at startups that{" "}
            <AnchorUnderline href="https://cryptorank.io/ico/rarible" target="_blank">
              raised $17M
            </AnchorUnderline>{" "}
            in funding and are still operating.
          </>,
          <>
            Most of my career has been spent building decentralized applications on{" "}
            <AnchorUnderline target="_blank" href="https://ethereum.org/">
              Ethereum
            </AnchorUnderline>
            . I'm deeply invested in the decentralization technologies — not just as a technology stack, but as a new
            rails that makes finance open, permissionless, and censorship-resistant. I've been building developer-facing{" "}
            <InlineBadge>SDKs and APIs</InlineBadge>, <InlineBadge>client-side applications</InlineBadge>, and{" "}
            <InlineBadge>backend services</InlineBadge> in this space.
          </>,
          <>
            I'm strong in <InlineBadge>system and codebase architecture</InlineBadge> and{" "}
            <InlineBadge>design engineering</InlineBadge>. I do my best work as a full-cycle individual contributor,
            solving non-trivial problems and shipping products to production.
          </>,
          <>
            I follow SOLID principles with a strong focus on static type-safety using{" "}
            <InlineBadge>TypeScript</InlineBadge>. I combine <InlineBadge>functional-reactive programming</InlineBadge>{" "}
            and <InlineBadge>pragmatic OOP</InlineBadge> to keep codebases lean and easy to extend. I'm especially fond
            of RxJS and currently building my own model/store/state management framework focused on functional
            reactivity and state normalization —{" "}
            <AnchorUnderline href="https://rxfy.vanya2h.me" target="_blank">
              rxfy
            </AnchorUnderline>
            .
          </>,
        ] as React.ReactNode[]
      ).map((content, i) => (
        <ScrollLitParagraph key={i}>{content}</ScrollLitParagraph>
      ))}
    </div>
  );
}
