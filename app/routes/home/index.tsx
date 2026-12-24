import { GitHubLogoIcon, LinkedInLogoIcon, TwitterLogoIcon } from "@radix-ui/react-icons";
import { idle } from "blobatar/expression";
import { Download, FileText, Send } from "lucide-react";
import React, { memo, useEffect, useRef } from "react";
import type { Route } from "./+types";

import { Blobatar, gaze } from "@/components/common/Blobatar";
import { Blog } from "@/components/common/Blog";
import { Containers, Row } from "@/components/common/Container";
import { DashedBorder } from "@/components/common/DashedBorder";
import { EthPriceTicker } from "@/components/common/EthPriceTicker";
import { MyProfile } from "@/components/common/MyProfile";
import { OpenSource } from "@/components/common/OpenSource";
import { AnchorUnderline, H1, Paragraph } from "@/components/typography";
import { GlitchCharReveal } from "@/components/typography/FlickerText";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import { buildHomeJsonLd, buildMeta, siteUrlFromMatches } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export function meta({ matches }: Route.MetaArgs) {
  const siteUrl = siteUrlFromMatches(matches);

  return [
    ...buildMeta({
      siteUrl,
      title: SITE.title,
      description: SITE.description,
      path: "/",
      card: SITE.card,
      imageAlt: `${SITE.card.title} — ${SITE.card.description}`,
    }),
    buildHomeJsonLd(siteUrl),
  ];
}

export default function Home() {
  return (
    <div className="flex flex-col">
      {/* The offsets mirror the fixed theme toggler in the opposite corner, and center the price on it. */}
      <Section overlay={<EthPriceTicker className="absolute bottom-7.5 right-6" />}>
        <HiJumbotronFull />
      </Section>
      <Section>
        <MyProfile />
      </Section>
      <Section className="hidden">
        <OpenSource />
      </Section>
      {/*<Section>
        <Blog />
      </Section>*/}
      <Section>
        <HireMeJumbotron />
      </Section>
    </div>
  );
}

type SectionProps = React.ComponentProps<"section"> & {
  /** Positioned against the dashed frame rather than the content column. */
  overlay?: React.ReactNode;
};

function Section({ className, children, overlay, ...restProps }: SectionProps) {
  return (
    <section className={cn("flex min-h-screen p-2 md:p-4", className)} {...restProps}>
      <div className="flex w-full relative">
        <div className="absolute inset-0 rounded-4xl overflow-hidden pointer-events-none">
          <DashedBorder />
        </div>
        <Containers>
          <Row className="relative">{children}</Row>
        </Containers>
        {overlay}
      </div>
    </section>
  );
}

const HiJumbotronFull = memo(function HiJumbotronFull() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const svg = containerRef.current?.querySelector<SVGSVGElement>("svg");
    if (!svg) return;
    const g = gaze(svg, { target: "pointer" });
    return () => g.stop();
  }, []);

  return (
    <div className="flex flex-col text-center items-center justify-center">
      <div
        ref={containerRef}
        className="relative mb-8 p-4 rounded-4xl overflow-hidden"
        style={{ "--mo-track-travel": "4px" } as React.CSSProperties}
      >
        <Blobatar
          expression={idle}
          contrast
          background="squircle"
          name="7"
          animate="hover"
          className="w-32 h-32 select-none animate-micro-scale-fade"
        />
        <DashedBorder className="animate-micro-scale-fade" />
      </div>
      <H1 className="text-3xl mb-4 text-foreground/90 tracking-wide font-primary">
        <GlitchCharReveal words="Vanya2h" />
      </H1>
      <Paragraph className="text-foreground/80 mb-4 animate-mask-reveal-up" style={{ animationDelay: "500ms" }}>
        Senior <span className="line-through">over</span>engineer, DeFi builder, cypherpunk enthusiast, occasional
        thinker and a little bit of writer. Based in <span className="text-foreground/50 line-through">Moscow</span> →
        Lisbon.
      </Paragraph>

      <div className="animate-micro-scale-fade" style={{ animationDelay: "800ms" }}>
        <span className="text-foreground/80 text-sm md:text-lg">
          <span className="text-nowrap">
            I push to{" "}
            <AnchorUnderline href="https://github.com/vanya2h" target="_blank">
              <GitHubLogoIcon className="inline align-middle w-[1em] h-[1em] mr-1 mb-0.5" />
              GitHub
            </AnchorUnderline>
          </span>{" "}
          ·{" "}
          <span className="text-nowrap">
            Write on{" "}
            <AnchorUnderline href="https://x.com/vanya2h4u" target="_blank">
              <TwitterLogoIcon className="inline align-middle w-[1em] h-[1em] mr-1 mb-0.5" /> X
            </AnchorUnderline>
          </span>{" "}
          ·{" "}
          <span className="text-nowrap">
            Chat in{" "}
            <AnchorUnderline href="https://telegram.me/kv9991" target="_blank">
              <Send className="inline align-middle w-[1em] h-[1em] mr-1 mb-0.5" />
              Telegram
            </AnchorUnderline>
          </span>{" "}
          ·{" "}
          <span className="text-nowrap">
            Post in{" "}
            <AnchorUnderline href="https://t.me/vanya2htrades" target="_blank">
              <Send className="inline align-middle w-[1em] h-[1em] mr-1 mb-0.5" />
              Telegram
            </AnchorUnderline>
          </span>{" "}
          ·{" "}
          <span className="text-nowrap">
            Connect on{" "}
            <AnchorUnderline href="https://linkedin.com/in/koryakovtsev" target="_blank">
              <LinkedInLogoIcon className="inline align-middle w-[1em] h-[1em] mr-1 mb-0.5" />
              LinkedIn
            </AnchorUnderline>
          </span>{" "}
          ·{" "}
          <span className="text-nowrap">
            You can{" "}
            <AnchorUnderline href={`/cv.pdf?v=${__CV_BUILD_VERSION__}`} target="_blank">
              <FileText className="inline align-middle w-[1em] h-[1em] mr-1 mb-0.5" />
              View my CV
            </AnchorUnderline>
          </span>{" "}
          ·{" "}
          <span className="text-nowrap">
            Or{" "}
            <AnchorUnderline href={`/cv.pdf?v=${__CV_BUILD_VERSION__}`} download="Ivan_Koriakovtcev_CV.pdf">
              <Download className="inline align-middle w-[1em] h-[1em] mr-1 mb-0.5" />
              Download my CV
            </AnchorUnderline>
          </span>
        </span>
      </div>
    </div>
  );
});

function HireMeJumbotron({ ...restProps }: React.ComponentProps<"div">) {
  const { ref, state } = useScrollReveal();

  const lines = [
    <p>Let's connect, I will design</p>,
    <p className="text-nowrap">
      UI = ƒ(query)(data) <span className="text-foreground/40">&</span> query = ƒ(state)
    </p>,
    <p>
      Say <AnchorUnderline href="mailto:hi@vanya2h.me">hi@vanya2h.me</AnchorUnderline> or{" "}
      <span className="text-nowrap">
        DM me in{" "}
        <AnchorUnderline href="https://telegram.me/kv9991" target="_blank">
          Telegram
        </AnchorUnderline>
      </span>
    </p>,
  ];

  return (
    <div ref={ref} className="flex flex-col items-center" {...restProps}>
      <div className="text-center text-lg md:text-2xl">
        {lines.map((line, i) =>
          React.cloneElement(line, {
            key: i,
            className: cn(line.props.className, state === "visible" && "animate-mask-reveal-up"),
            style:
              state === "hidden"
                ? { opacity: 0 }
                : state === "visible"
                  ? { animationDelay: `${i * 120}ms` }
                  : undefined,
          }),
        )}
      </div>
    </div>
  );
}
