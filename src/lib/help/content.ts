// The help centre (Isaly App Foundation, "Help and documentation"): one typed file with categories,
// sections and blocks. Swedish only, like the rest of the app; the structure is plain so that a
// translation stays simple. Describe only what the app really does: no invented features, limits,
// prices or legal facts. When a feature changes, update its section in the same PR.
import { AI_FEATURE_LABELS, AI_FEATURES, aiMonthlyLimit, type AiPlan } from "@/lib/ai-plan";
import { APP_NAME, SUPPORT_EMAIL } from "@/lib/app-config";

export type HelpBlock =
  | { type: "p" | "h"; text: string }
  | { type: "ul" | "ol"; items: string[] }
  | { type: "callout"; tone: "info" | "warn" | "tip"; text: string }
  | { type: "faq"; q: string; a: string };

export type HelpSection = {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  blocks: HelpBlock[];
  /** Kept out of the public pages and the sitemap (only makes sense signed in). */
  signedInOnly?: boolean;
};

export type HelpCategory = { id: string; title: string; sections: HelpSection[] };

const p = (text: string): HelpBlock => ({ type: "p", text });
const h = (text: string): HelpBlock => ({ type: "h", text });
const ul = (...items: string[]): HelpBlock => ({ type: "ul", items });
const ol = (...items: string[]): HelpBlock => ({ type: "ol", items });
const callout = (tone: "info" | "warn" | "tip", text: string): HelpBlock => ({
  type: "callout",
  tone,
  text,
});
const faq = (q: string, a: string): HelpBlock => ({ type: "faq", q, a });

const PLAN: AiPlan = "beta";

export const HELP_CATEGORIES: HelpCategory[] = [
  {
    id: "kom-igang",
    title: "Kom igång",
    sections: [
      {
        id: "om-appen",
        title: `Vad ${APP_NAME} gör`,
        summary: "Appen håller reda på dina växter och visar vad som behöver göras.",
        tags: ["start", "översikt", "introduktion"],
        blocks: [
          p(
            "Du lägger in dina växter, inne och ute. Appen räknar ut vad som kan behöva göras och visar det på sidan Idag.",
          ),
          ul(
            "Se vad som behöver göras idag, vad som kommer snart och vilka växter som klarar sig.",
            "Identifiera en växt från ett foto.",
            "Få hjälp att förstå vad som är fel på en växt som inte mår bra.",
            "Spara skötsel, skördar och diagnoser i växtens historik.",
          ),
          callout(
            "info",
            "Råden är vägledning. Titta alltid på växten och känn på jorden innan du bestämmer dig.",
          ),
        ],
      },
      {
        id: "konto",
        title: "Konto och inloggning",
        summary: "Ett Isaly-konto för alla Isaly-appar: e-post och lösenord eller Google.",
        tags: ["konto", "logga in", "lösenord", "google", "registrera"],
        blocks: [
          p(
            "Du loggar in med e-post och lösenord eller med Google. Kontot är ett gemensamt Isaly-konto: har du redan ett konto i en annan Isaly-app loggar du in med samma uppgifter.",
          ),
          ul(
            "Ett nytt lösenord måste ha minst 8 tecken.",
            "När du skapar ett konto med e-post skickar vi en bekräftelselänk. Öppna den innan du loggar in.",
            "Glömt lösenordet? Välj Glömt lösenord på inloggningssidan så får du en länk för att välja ett nytt.",
          ),
          faq(
            "Jag försökte skapa konto men hamnade på Logga in. Varför?",
            "Det finns redan ett Isaly-konto med den e-postadressen, kanske från en annan Isaly-app. Logga in med ditt vanliga lösenord eller välj Glömt lösenord.",
          ),
        ],
      },
      {
        id: "lagg-till-vaxt",
        title: "Lägg till en växt",
        summary: "Tryck på plusknappen och fyll i namnet, eller börja med ett foto.",
        tags: ["ny växt", "plus", "växttyp", "exempeldata"],
        blocks: [
          ol(
            "Tryck på plusknappen längst ner.",
            "Skriv växtens namn, eller tryck på Identifiera med foto.",
            "Välj gärna en växttyp i databasen. Den ger automatiska rekommendationer.",
            "Ange om växten står inne eller ute och spara.",
          ),
          callout(
            "tip",
            "Utan växttyp får växten inga automatiska rekommendationer. Du kan fortfarande registrera skötsel själv.",
          ),
          p(
            "Vill du titta runt först? När du inte har några växter kan du välja exempeldata på sidan Idag.",
          ),
          faq(
            "Vad händer när jag tar bort en växt?",
            "Växten döljs från dina listor. Historik och skördar sparas. Vill du radera allt använder du Radera mina uppgifter under Inställningar.",
          ),
        ],
      },
    ],
  },
  {
    id: "skotsel",
    title: "Skötsel och skörd",
    sections: [
      {
        id: "idag",
        title: "Sidan Idag",
        summary: "Allt som är på gång, sorterat efter hur bråttom det är.",
        tags: ["idag", "vattna", "gödsla", "påminnelse", "rekommendation"],
        blocks: [
          ul(
            "Behöver göras idag: sådant som är dags nu.",
            "Snart: sådant som närmar sig.",
            "Inget att göra: växter som klarar sig.",
          ),
          p(
            "Appen räknar från växttypens vanliga intervall och från när du senast registrerade att du vattnat eller gödslat. Därför blir råden bättre ju mer du registrerar.",
          ),
          callout(
            "warn",
            "Väderdata är testdata tills en riktig vädertjänst kopplas in. Lita inte på appens råd om kyla och frost, utan kontrollera den vanliga väderprognosen.",
          ),
        ],
      },
      {
        id: "skotsel-och-kalender",
        title: "Registrera skötsel och se kalendern",
        summary: "Spara vad du gjort på växtens sida och se månaden i kalendern.",
        tags: ["vattning", "gödsling", "beskärning", "omplantering", "kalender", "historik"],
        blocks: [
          p(
            "Öppna en växt under Mina växter. På fliken Skötsel registrerar du till exempel vattning, gödsling, beskärning och omplantering. Fliken Historik visar det du gjort.",
          ),
          p("Kalendern samlar skötsel och skördar för alla växter, månad för månad."),
        ],
      },
      {
        id: "skord",
        title: "Skördar",
        summary: "Logga vad du skördat och se vad som är på gång.",
        tags: ["skörd", "frukt", "bär", "grönsaker"],
        blocks: [
          p(
            "På sidan Skörd ser du förväntad skördeperiod för växter där växttypen har en, och alla skördar du loggat.",
          ),
          p("Logga en skörd med datum, mängd och en egen kommentar om du vill."),
        ],
      },
      {
        id: "notiser",
        title: "Notiser",
        summary: "Push-notiser är inte aktiverade ännu.",
        tags: ["notis", "push", "påminnelse"],
        blocks: [
          p(
            "Appen skickar inga push-notiser till telefonen i dag. Öppna sidan Idag för att se vad som är på gång.",
          ),
        ],
      },
    ],
  },
  {
    id: "ai",
    title: "AI i appen",
    sections: [
      {
        id: "identifiera-vaxt",
        title: "Identifiera en växt med foto",
        summary: "AI föreslår vilken art det är. Du bekräftar innan växten sparas.",
        tags: ["foto", "bild", "art", "känna igen", "ai"],
        blocks: [
          ol(
            "Tryck på plusknappen och välj Identifiera med foto.",
            "Ta ett foto eller välj en bild.",
            "Se förslaget, hur säkert det är och vilka andra arter det kan vara.",
            "Välj rätt förslag, eller fortsätt manuellt om inget stämmer.",
          ),
          callout("tip", "Bäst blir det med en växt i taget, bra ljus och tydliga blad."),
          callout(
            "warn",
            "AI kan ha fel. Ät aldrig en växt eller svamp på grund av ett svar i appen.",
          ),
        ],
      },
      {
        id: "diagnos",
        title: "Ta reda på vad som är fel",
        summary: "Fotografera en växt som mår dåligt och få en trolig orsak och åtgärder.",
        tags: ["diagnos", "diagnostisera", "sjuk", "skadedjur", "gula blad", "näringsbrist", "ai"],
        blocks: [
          ol(
            "Öppna växten och välj Diagnostisera.",
            "Beskriv gärna vad du sett, till exempel gula fläckar.",
            "Ta ett foto eller välj en bild.",
            "Läs förslaget och spara det i växtens historik om du vill.",
          ),
          callout(
            "info",
            "Svaret är en bedömning av en bild, inte ett facit. Ibland räcker bilden inte, och då säger appen det.",
          ),
          callout(
            "warn",
            "Skriv inte personuppgifter i beskrivningen. Den skickas till AI-tjänsten.",
          ),
          p(
            "Fotot, växtens namn och art, om den står inne eller ute och din beskrivning skickas till Google Gemini. Mer finns i integritetspolicyn.",
          ),
        ],
      },
      {
        id: "ai-anvandning",
        title: "Gränser för AI",
        summary: "Hur många AI-analyser du har varje månad och vad som räknas.",
        tags: ["gräns", "kvar", "tokens", "månad", "ai-användning"],
        blocks: [
          p("Under betan har varje användare per kalendermånad:"),
          ul(
            ...AI_FEATURES.map(
              (f) => `${AI_FEATURE_LABELS[f]}: ${aiMonthlyLimit(f, PLAN)} analyser.`,
            ),
          ),
          p(
            "Under Inställningar och AI-användning ser du hur många du har använt, hur många som är kvar och när de fylls på. Det sker den 1:a varje månad, räknat i UTC. Oanvända analyser sparas inte.",
          ),
          h("Analyser och tokens"),
          p(
            "Gränsen räknar analyser: varje gång appen ber AI om något. Tokens är små bitar av text och bild som AI läser och skriver. De visas för insyn och begränsar inget.",
          ),
          faq(
            "Räknas ett misslyckat försök?",
            "Nej. Bara analyser som lyckas räknas. Om AI-tjänsten inte svarar, tar för lång tid eller ger ett svar som inte går att använda räknas inget.",
          ),
          faq(
            "Vad händer när gränsen är nådd?",
            "Du kan inte göra fler analyser av den typen förrän de fylls på. Allt annat fungerar som vanligt, och du kan alltid lägga till växter själv.",
          ),
        ],
      },
    ],
  },
  {
    id: "installera",
    title: "Installera appen",
    sections: [
      {
        id: "installera-appen",
        title: "Installera på mobil och dator",
        summary: "Lägg appen på hemskärmen på iPhone, Android eller datorn.",
        tags: ["installera", "hemskärm", "iphone", "android", "dator", "offline"],
        blocks: [
          h("iPhone och iPad"),
          ol("Öppna appen i Safari.", "Tryck på Dela-knappen.", "Välj Lägg till på hemskärmen."),
          h("Android"),
          p(
            "Öppna appen i Chrome. Tryck på Installera appen i rutan på sidan Idag, eller välj Installera app i Chromes meny.",
          ),
          h("Dator"),
          p(
            "I Chrome och Edge finns en installera-ikon i adressfältet. Klicka på den för att öppna appen i ett eget fönster.",
          ),
          h("Utan nätverk"),
          p(
            "Appen behöver internet för att visa och spara dina växter. Utan anslutning visas en sida som säger att du är offline. Inga personliga uppgifter sparas i appens cache.",
          ),
          p("När det finns en ny version visar appen en knapp för att uppdatera."),
        ],
      },
    ],
  },
  {
    id: "integritet",
    title: "Dina uppgifter",
    sections: [
      {
        id: "radera-data",
        title: "Radera dina uppgifter",
        summary: "Ta bort allt du sparat i appen, direkt och på egen hand.",
        tags: ["radera", "ta bort", "konto", "gdpr", "foton"],
        blocks: [
          ol(
            "Öppna Inställningar.",
            "Välj Radera mina uppgifter längre ner på sidan.",
            "Skriv RADERA i rutan och tryck på Radera allt.",
          ),
          p(
            "Växter, skötsel, skördar, diagnoser, AI-användning och foton tas bort direkt. Det går inte att ångra. Du loggas ut från den här enheten.",
          ),
          callout(
            "info",
            `Ditt Isaly-konto delas med andra Isaly-appar och finns kvar. Feedback du har skickat och användningsstatistik sparas separat och tas inte heller bort. Vill du ta bort hela kontot mejlar du ${SUPPORT_EMAIL}.`,
          ),
        ],
      },
    ],
  },
  {
    id: "support",
    title: "Hjälp och kontakt",
    sections: [
      {
        id: "feedback",
        title: "Skicka feedback",
        summary: "Använd feedbackknappen i appen och se svaren under Min feedback.",
        tags: ["feedback", "fel", "förslag", "bugg"],
        signedInOnly: true,
        blocks: [
          p(
            "Tryck på den runda feedbackknappen nere till höger för att rapportera ett fel eller föreslå något. Svaren finns under Inställningar och Min feedback.",
          ),
        ],
      },
      {
        id: "kontakta-support",
        title: "Kontakta supporten",
        summary: `Mejla ${SUPPORT_EMAIL}, även om du inte kan logga in.`,
        tags: ["support", "kontakt", "mejl", "hjälp"],
        blocks: [
          p(
            `Mejla ${SUPPORT_EMAIL} och beskriv vad som hände och vilken telefon eller dator du använder. Skicka aldrig ditt lösenord.`,
          ),
        ],
      },
    ],
  },
];

/** Anchor for a section: `<categoryId>--<sectionId>`. */
export function sectionAnchor(categoryId: string, sectionId: string): string {
  return `${categoryId}--${sectionId}`;
}

export function findSection(
  categoryId: string,
  sectionId: string,
): { category: HelpCategory; section: HelpSection } | null {
  const category = HELP_CATEGORIES.find((c) => c.id === categoryId);
  const section = category?.sections.find((s) => s.id === sectionId);
  return category && section ? { category, section } : null;
}

/** Sections that have their own public page (and sitemap entry). */
export function publicSections(): { category: HelpCategory; section: HelpSection }[] {
  return HELP_CATEGORIES.flatMap((category) =>
    category.sections.filter((s) => !s.signedInOnly).map((section) => ({ category, section })),
  );
}

export type HelpSearchEntry = {
  anchor: string;
  title: string;
  summary: string;
  /** Lower-cased tags, ranked above the summary and body text. */
  keywords: string;
  /** Lower-cased text of title, summary, tags and blocks. */
  haystack: string;
};

export function blockTexts(b: HelpBlock): string[] {
  switch (b.type) {
    case "p":
    case "h":
    case "callout":
      return [b.text];
    case "ul":
    case "ol":
      return b.items;
    case "faq":
      return [b.q, b.a];
  }
}

export function buildSearchIndex(): HelpSearchEntry[] {
  return HELP_CATEGORIES.flatMap((c) =>
    c.sections.map((s) => ({
      anchor: sectionAnchor(c.id, s.id),
      title: s.title,
      summary: s.summary,
      keywords: s.tags.join(" ").toLowerCase(),
      haystack: [s.title, s.summary, ...s.tags, ...s.blocks.flatMap(blockTexts)]
        .join(" ")
        .toLowerCase(),
    })),
  );
}

/** Entries matching every word of the query: title matches first, then tags, then summary. */
export function searchHelp(index: HelpSearchEntry[], query: string): HelpSearchEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const rank = (e: HelpSearchEntry) =>
    [e.title.toLowerCase(), e.keywords, e.summary.toLowerCase(), ""].findIndex(
      (text) => text === "" || words.some((w) => text.includes(w)),
    );
  return index
    .filter((e) => words.every((w) => e.haystack.includes(w)))
    .sort((a, b) => rank(a) - rank(b));
}

/** FAQPage JSON-LD for a section's FAQ blocks, or null when it has none. */
export function faqJsonLd(section: HelpSection): object | null {
  const faqs = section.blocks.filter(
    (b): b is Extract<HelpBlock, { type: "faq" }> => b.type === "faq",
  );
  if (faqs.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
