import { Document, Font, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { experiences, skills } from "./data";

Font.register({
  family: "BBH Bartle",
  src: "https://fonts.gstatic.com/s/bbhbartle/v1/zYXjKVYuMYMaN-IMqP3RSm4.ttf",
});

Font.register({
  family: "Inter",
  fonts: [
    {
      src: "https://fonts.gstatic.com/s/inter/v20/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuLyfMZg.ttf",
      fontWeight: 400,
    },
    {
      src: "https://fonts.gstatic.com/s/inter/v20/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuGKYMZg.ttf",
      fontWeight: 600,
    },
    {
      src: "https://fonts.gstatic.com/s/inter/v20/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuFuYMZg.ttf",
      fontWeight: 700,
    },
  ],
});

const c = {
  primary: "#373fb0",
  text: "#1a1a1a",
  muted: "#555555",
  border: "#1a1a1a",
};

const s = StyleSheet.create({
  page: {
    fontFamily: "Inter",
    fontSize: 9.5,
    color: c.text,
    paddingVertical: 40,
    paddingHorizontal: 48,
    lineHeight: 1.4,
  },

  // ── Header ──
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerLeft: {
    flex: 1,
  },
  name: {
    fontFamily: "BBH Bartle",
    fontSize: 22,
    letterSpacing: 0.5,
    color: c.text,
    textTransform: "uppercase",
  },
  titleLine: {
    fontSize: 11,
    fontWeight: 700,
  },
  circle: {
    width: 36,
    height: 36,
    backgroundColor: c.text,
    marginTop: 4,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    fontSize: 9,
    color: c.muted,
    marginBottom: 10,
    flexWrap: "wrap",
  },
  contactLink: {
    fontSize: 9,
    color: c.text,
    textDecoration: "none",
  },
  contactSep: {
    color: c.muted,
    paddingHorizontal: 5,
  },

  // ── Section headings ──
  sectionWrap: {
    borderBottomWidth: 1,
    borderBottomColor: c.border,
    paddingBottom: 2,
    marginTop: 12,
    marginBottom: 6,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    color: c.text,
  },

  // ── Summary ──
  paragraph: {
    fontSize: 9.5,
    lineHeight: 1.55,
    marginBottom: 4,
  },
  bold: {
    fontWeight: 700,
  },

  // ── Experience ──
  expItem: {
    marginBottom: 10,
  },
  expHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  expTitle: {
    fontSize: 10,
    fontWeight: 700,
    flex: 1,
  },
  period: {
    fontSize: 9,
    color: c.muted,
    marginLeft: 8,
    flexShrink: 0,
  },
  companyLine: {
    fontSize: 9,
    color: c.muted,
    marginBottom: 3,
  },
  description: {
    fontSize: 9.5,
    lineHeight: 1.5,
    marginBottom: 3,
  },
  bulletRow: {
    flexDirection: "row",
    gap: 5,
    marginBottom: 2,
    paddingLeft: 4,
  },
  bulletText: {
    fontSize: 9.5,
    flex: 1,
    lineHeight: 1.4,
  },
  techStack: {
    fontSize: 8.5,
    color: c.muted,
    marginTop: 2,
  },

  // ── Skills ──
  skillRow: {
    marginBottom: 4,
    fontSize: 9.5,
    lineHeight: 1.5,
  },

  // ── Education ──
  eduTitle: {
    fontSize: 10,
    fontWeight: 700,
    flex: 1,
  },
  eduSchool: {
    fontSize: 9.5,
    color: c.muted,
    marginTop: 1,
  },
});

export function CvPdfDocument() {
  return (
    <Document title="Ivan K. — Senior Fullstack Engineer" author="Ivan K.">
      <Page size="A4" style={s.page}>
        {/* ── Header ── */}
        <View style={s.headerRow}>
          <View style={s.headerLeft}>
            <View style={{ height: 36 }}>
              <Text style={s.name}>Ivan K.</Text>
            </View>
            <View style={{ marginBottom: 6 }}>
              <Text style={s.titleLine}>Senior Fullstack Engineer · Tech Lead · Product Builder</Text>
            </View>
            <View style={s.contactRow}>
              <Link src="https://linkedin.com/in/koryakovtsev" style={s.contactLink}>
                linkedin.com/in/koryakovtsev
              </Link>
              <Text style={s.contactSep}>|</Text>
              <Link src="mailto:hi@vanya2h.me" style={s.contactLink}>
                hi@vanya2h.me
              </Link>
              <Text style={s.contactSep}>|</Text>
              <Text>Ready for relocation to US</Text>
            </View>
          </View>
          <View style={s.circle} />
        </View>

        {/* ── Summary ── */}
        <SectionHeading>Summary</SectionHeading>
        <Text style={s.paragraph}>
          Senior fullstack developer and full-cycle product builder with{" "}
          <Text style={s.bold}>10+ years of experience</Text> taking apps from concept to production. Founding engineer
          at startups that raised $17M, working in DeFi since 2017 with an Ethereum/EVM focus.
        </Text>
        <Text style={s.paragraph}>
          Currently in fintech at Finom, owning onboarding and AI-driven experiences for a European business banking
          platform. Built RWA tokenization infrastructure to $200M TVL at Evergon (2024–2026). Founding engineer and
          Head of Frontend at Rarible (2019–2024): 5 blockchain ecosystems, 100K daily active users, and an SDK adopted
          by 100+ partners.
        </Text>

        {/* ── Professional Experience ── */}
        <SectionHeading>Professional Experience</SectionHeading>
        {experiences.map((exp) => (
          <View key={exp.company.name} style={s.expItem} wrap={false}>
            <View style={s.expHeader}>
              <Text style={s.expTitle}>
                {exp.role} — {exp.company.name}
              </Text>
              <Text style={s.period}>{exp.period}</Text>
            </View>
            <Text style={s.description}>{exp.description}</Text>
            {exp.responsibilities?.map((item, i) => (
              <View key={i} style={s.bulletRow}>
                <Text>•</Text>
                <Text style={s.bulletText}>{item}</Text>
              </View>
            ))}
            {exp.techStack && exp.techStack.length > 0 && (
              <Text style={s.techStack}>Technologies: {exp.techStack.join(", ")}</Text>
            )}
          </View>
        ))}

        {/* ── Skills ── */}
        <SectionHeading>Skills</SectionHeading>
        <View style={s.skillRow}>
          <Text>
            <Text style={s.bold}>Languages & Frameworks: </Text>
            {skills.frontend}
          </Text>
        </View>
        <View style={s.skillRow}>
          <Text>
            <Text style={s.bold}>Blockchain: </Text>
            {skills.dapps}
          </Text>
        </View>
        <View style={s.skillRow}>
          <Text>
            <Text style={s.bold}>Backend & Infra: </Text>
            {skills.backend}, {skills.infrastructure}
          </Text>
        </View>

        {/* ── Education ── */}
        <SectionHeading>Education</SectionHeading>
        <View>
          <View style={s.expHeader}>
            <Text style={s.eduTitle}>Undergraduate · Bachelor of Computer Science</Text>
            <Text style={s.period}>2013 — 2016</Text>
          </View>
          <Text style={s.eduSchool}>Kostroma State Technology University</Text>
        </View>
      </Page>
    </Document>
  );
}

function SectionHeading({ children }: { children: string }) {
  return (
    <View style={s.sectionWrap}>
      <Text style={s.sectionLabel}>{children}</Text>
    </View>
  );
}
