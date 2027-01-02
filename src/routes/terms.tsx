import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, Todo, type LegalSection } from "@/components/legal/LegalPage";
import { APP_NAME, SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/app-config";
import { publicHead } from "@/lib/seo";

// Structure only — the binding legal/business wording must come from Isaly.
// Everything marked <Todo> is a placeholder, not a commitment.

export const Route = createFileRoute("/terms")({
  component: TermsPage,
  head: () =>
    publicHead({
      path: "/terms",
      title: `Användarvillkor – ${APP_NAME}`,
      description: `Villkor för att använda ${APP_NAME}.`,
    }),
});

const sections: LegalSection[] = [
  {
    id: "om-tjansten",
    heading: "Om tjänsten",
    body: (
      <>
        <p>{APP_NAME} tillhandahålls av Isaly AB, organisationsnummer 559472-5763.</p>
        <p>
          Tjänsten hjälper dig att hålla koll på dina växter: skötselschema, påminnelser, skörd samt
          identifiering och diagnos utifrån foton.
        </p>
      </>
    ),
  },
  {
    id: "bedomningar",
    heading: "Automatiska bedömningar",
    body: (
      <>
        <p>
          Växtidentifiering, diagnos och skötselråd är automatiska bedömningar som kan vara
          felaktiga. Du ansvarar för hur du använder dem, särskilt innan du äter eller ger bort
          något du odlat.
        </p>
      </>
    ),
  },
  {
    id: "beta-ansvar",
    heading: "Betatjänst och ansvar",
    body: (
      <>
        <p>
          {APP_NAME} är en betatjänst. Den tillhandahålls i befintligt skick och utan garantier för
          att den är felfri, alltid tillgänglig eller lämpar sig för ett visst ändamål.
        </p>
        <p>
          Isaly AB:s ansvar för skada är begränsat så långt lagen tillåter. Begränsningen gäller
          aldrig skada som orsakats med uppsåt eller av grov vårdslöshet.
        </p>
        <p>
          Om du är konsument gäller dina rättigheter enligt tvingande konsumentlagstiftning oavsett
          vad som står i dessa villkor. Ingenting i villkoren inskränker dem.
        </p>
        <p>Särskilt för {APP_NAME}:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            AI-resultat: Resultat som skapas med hjälp av AI kan innehålla fel eller vara
            ofullständiga och ska kontrolleras innan du förlitar dig på dem. Det gäller
            växtidentifiering, diagnos och skötselråd. Ät eller ge inte bort något du odlat enbart
            på grund av en identifiering i appen.
          </li>
        </ul>
        <p>
          <Todo>JURIST SKA GRANSKA AVSNITTET BETATJÄNST OCH ANSVAR (INKL. KONSUMENTSKYDD)</Todo>
        </p>
      </>
    ),
  },
  {
    id: "konto",
    heading: "Konto",
    body: (
      <p>
        Du ansvarar för ditt konto och för att hålla dina inloggningsuppgifter hemliga. Din
        inloggning delas med andra Isaly-appar.
      </p>
    ),
  },
  {
    id: "alder",
    heading: "Ålderskrav",
    body: (
      <p>
        Du måste vara minst 13 år för att skapa konto och använda {APP_NAME}. När du skapar konto
        intygar du att du uppfyller kravet. Vi får radera konton som tillhör personer under 13 år.
      </p>
    ),
  },
  {
    id: "pris",
    heading: "Pris och betalning",
    body: (
      <p>
        Tjänsten är kostnadsfri under betaperioden.{" "}
        <Todo>PRISMODELL OCH BETALVILLKOR EFTER BETAPERIODEN</Todo>
      </p>
    ),
  },
  {
    id: "support",
    heading: "Support",
    body: (
      <p>
        Frågor? Kontakta <a href={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</a>. Se även vår{" "}
        <Link to="/privacy">integritetspolicy</Link>.
      </p>
    ),
  },
  {
    id: "andringar",
    heading: "Ändringar och uppsägning",
    body: (
      <p>
        <Todo>VILLKOR FÖR ÄNDRINGAR AV VILLKOREN OCH AVSLUT AV KONTO</Todo>
      </p>
    ),
  },
];

function TermsPage() {
  return (
    <LegalPage
      title="Användarvillkor"
      lastUpdated="2026-11-05"
      intro={<p>Genom att använda {APP_NAME} godkänner du de här villkoren.</p>}
      sections={sections}
    />
  );
}
