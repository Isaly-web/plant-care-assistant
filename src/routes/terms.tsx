import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, Todo, type LegalSection } from "@/components/legal/LegalPage";
import { APP_NAME, SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/app-config";
import { publicHead } from "@/lib/seo";

// The wording comes from LEGAL-TEXTS.md in Isaly-web/isaly-app-foundation, except the parts about
// plants. Change a shared text there first, then here, with a new "last updated" date. The texts for
// paid plans are left out: this app sells nothing. A <Todo> is a placeholder, not a commitment.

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
          att tjänsten är felfri, alltid tillgänglig eller lämpar sig för ett visst ändamål.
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
    heading: "Pris under betaperioden",
    body: (
      <p>
        Tjänsten är kostnadsfri under betaperioden. Ingen betalning dras utan att du aktivt har
        godkänt pris och betalvillkor.
      </p>
    ),
  },
  {
    id: "andringar",
    heading: "Ändringar av villkoren",
    body: (
      <p>
        Vi kan ändra de här villkoren. Vid väsentliga ändringar meddelar vi dig via e-post eller i
        tjänsten minst 30 dagar innan ändringen börjar gälla. Godkänner du inte ändringen kan du
        sluta använda tjänsten och radera dina uppgifter innan den träder i kraft. Fortsätter du
        använda tjänsten efter att ändringen har trätt i kraft gäller de nya villkoren. Mindre
        ändringar som inte försämrar dina rättigheter, till exempel rättelser och förtydliganden,
        kan gälla direkt.
      </p>
    ),
  },
  {
    id: "tvister",
    heading: "Tvister och tillämplig lag",
    body: (
      <p>
        Svensk lag gäller för de här villkoren. Hör först av dig till oss på{" "}
        <a href={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</a> om du är missnöjd, så försöker vi lösa det. Är
        du konsument och vi inte kommer överens kan du vända dig till Allmänna reklamationsnämnden
        (ARN), Box 174, 101 23 Stockholm,{" "}
        <a href="https://www.arn.se" target="_blank" rel="noopener noreferrer">
          arn.se
        </a>
        . Isaly AB medverkar i nämndens prövning. Du har också alltid rätt att låta allmän domstol
        pröva tvisten. Som konsument behåller du alltid det skydd som tvingande
        konsumentlagstiftning ger dig.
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
];

function TermsPage() {
  return (
    <LegalPage
      title="Användarvillkor"
      lastUpdated="2027-01-02"
      intro={<p>Genom att använda {APP_NAME} godkänner du de här villkoren.</p>}
      sections={sections}
    />
  );
}
