import { GitHubLogoIcon, LinkedInLogoIcon, TwitterLogoIcon } from "@radix-ui/react-icons";
import { CalendarDays, Download, FileText, Send } from "lucide-react";
import React, { memo } from "react";
import type { Route } from "./+types";

import { Blog } from "@/components/common/Blog";
import { Containers, Row } from "@/components/common/Container";
import { DashedBorder } from "@/components/common/DashedBorder";
import { INLINE_OUTSET, Selectable, SelectionGroup } from "@/components/common/DirectionalSelection";
import { EthPriceTicker } from "@/components/common/EthPriceTicker";
import { HeroAvatar } from "@/components/common/HeroAvatar";
import { MyProfile } from "@/components/common/MyProfile";
import { OpenSource } from "@/components/common/OpenSource";
import { AnchorUnderline, H1, InlineBadge, Paragraph, TEXT_SIZE } from "@/components/typography";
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
    <SelectionGroup className="flex flex-col">
      {/* Equal margins from the frame's bottom and right edges. */}
      <Section overlay={<EthPriceTicker className="absolute bottom-6 right-6" />}>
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
    </SelectionGroup>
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
        {/* Wider only from `xl`: below that the text would run under the avatar in the corner. */}
        <Containers className="xl:max-w-4xl">
          <Row className="relative">{children}</Row>
        </Containers>
        {overlay}
      </div>
    </section>
  );
}

function SelectableWord({ children }: { children: React.ReactNode }) {
  return (
    <Selectable outset={INLINE_OUTSET} focusable={false}>
      <InlineBadge className="whitespace-nowrap">{children}</InlineBadge>
    </Selectable>
  );
}

const HiJumbotronFull = memo(function HiJumbotronFull() {
  return (
    <div className="relative flex flex-col text-center items-center justify-center">
      {/* The avatar only stays here with reduced motion on. Otherwise it drifts off, so it gets no frame or room. */}
      <div className="relative mb-8 p-4 rounded-4xl overflow-hidden motion-safe:absolute motion-safe:bottom-full motion-safe:mb-0">
        <HeroAvatar />
        <DashedBorder className="motion-safe:hidden" />
      </div>
      <Selectable>
        <H1 className="text-3xl mb-4 text-foreground/90 tracking-wide font-primary">
          <GlitchCharReveal words="Vanya2h" />
        </H1>
      </Selectable>
      <Selectable>
        <Paragraph
          className="group text-foreground/80 data-selected:text-foreground transition-colors duration-300 mb-4 animate-mask-reveal-up"
          style={{ animationDelay: "500ms" }}
        >
          Senior{" "}
          <SelectableWord>
            <span className="line-through">over</span>engineer
          </SelectableWord>
          , <SelectableWord>DeFi builder</SelectableWord>, <SelectableWord>cypherpunk</SelectableWord> enthusiast,
          occasional thinker and a little bit of writer. Based in{" "}
          <span className="text-foreground/50 group-data-selected:text-foreground/90 transition-colors duration-300 line-through">
            Moscow
          </span>{" "}
          → <SelectableWord>Lisbon</SelectableWord>.
        </Paragraph>
      </Selectable>

      <div className="animate-micro-scale-fade" style={{ animationDelay: "800ms" }}>
        <span className={cn("text-foreground/80", TEXT_SIZE)}>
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
            Meet me in{" "}
            <AnchorUnderline href="https://cal.com/ivan.k/15min" target="_blank">
              <CalendarDays className="inline align-middle w-[1em] h-[1em] mr-1 mb-0.5" />
              Cal.com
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
      <div className={cn("text-center", TEXT_SIZE)}>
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
