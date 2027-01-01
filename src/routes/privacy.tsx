import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, Todo, type LegalSection } from "@/components/legal/LegalPage";
import { APP_NAME, SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/app-config";
import { publicHead } from "@/lib/seo";

// Content reflects what the repository actually does. Anything Isaly must decide or confirm is
// marked with <Todo>. Do not remove a TODO without a legal/business decision behind the
// replacement text. List only subprocessors the code actually uses.

export const Route = createFileRoute("/privacy")({
  component: PrivacyPage,
  head: () =>
    publicHead({
      path: "/privacy",
      title: `Integritetspolicy – ${APP_NAME}`,
      description: `Hur ${APP_NAME} behandlar personuppgifter.`,
    }),
});

const sections: LegalSection[] = [
  {
    id: "personuppgiftsansvarig",
    heading: "Personuppgiftsansvarig",
    body: (
      <>
        <p>
          Personuppgiftsansvarig är Isaly AB, organisationsnummer 559472-5763, Grimmeredsvägen 45,
          426&nbsp;69 Västra Frölunda.
        </p>
        <p>
          Kontakt i integritetsfrågor: <a href={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</a> eller per post
          till Isaly AB, Grimmeredsvägen 45, 426&nbsp;69 Västra Frölunda.
        </p>
      </>
    ),
  },
  {
    id: "uppgifter",
    heading: "Vilka uppgifter vi behandlar",
    body: (
      <ul>
        <li>
          Konto: e-postadress och inloggningsuppgifter (lösenord lagras hashat av Supabase Auth).
        </li>
        <li>
          Dina växter, det du själv anger: namn, art, sort, foto, plats, om de står inne eller ute,
          inköpsdatum, ungefärlig ålder och anteckningar.
        </li>
        <li>Skötseluppgifter, skördar och notiser som skapas för dina växter.</li>
        <li>
          Foton du laddar upp, och resultat av växtidentifiering och växtdiagnos som sparas i din
          historik.
        </li>
        <li>Orter som används för väderbaserade skötselråd.</li>
        <li>Feedback du skickar via feedbackknappen, tillsammans med din e-postadress.</li>
        <li>
          AI-användning: tidpunkt, funktion, AI-modell, antal tokens och om anropet lyckades, för
          att räkna din månadsgräns och visa din AI-användning. Dina foton och AI-svaren finns inte
          i den här loggen.
        </li>
        <li>
          Användningsstatistik: vilka delar av appen du använder, till exempel att du besökt
          startsidan, skapat konto, loggat in eller lagt till din första växt. Händelserna kopplas
          till ett slumpmässigt anonymt id som sparas i din webbläsare (localStorage), ett
          sessions-id och, när du är inloggad, ditt användar-id i appen. Vi sparar också enhetstyp,
          webbläsare, operativsystem, språk och land eller region (härlett ur anslutningen utan att
          IP-adressen sparas), samt hur du kom till appen (hänvisande sida och eventuella
          UTM-parametrar). Händelserna innehåller inte din e-postadress, dina foton eller texter du
          skrivit.
        </li>
      </ul>
    ),
  },
  {
    id: "andamal",
    heading: "Ändamål och rättslig grund",
    body: (
      <p>
        Vi behandlar uppgifterna för att tillhandahålla tjänsten (skötselschema, identifiering och
        diagnos av växter) och för att felsöka och förbättra den. Användningsstatistiken används för
        att förstå hur appen används och förbättra den, inte för reklam.{" "}
        <Todo>RÄTTSLIG GRUND PER ÄNDAMÅL – BEKRÄFTA</Todo>{" "}
        <Todo>
          JURIST: BEDÖM OM ANVÄNDNINGSSTATISTIKEN KRÄVER SAMTYCKE (ANONYMT ID LAGRAS I WEBBLÄSAREN,
          ePRIVACY-REGLERNA) ELLER KAN GRUNDAS PÅ BERÄTTIGAT INTRESSE, OCH OM ETT VAL I APPEN BEHÖVS
        </Todo>
      </p>
    ),
  },
  {
    id: "underbitraden",
    heading: "Underbiträden",
    body: (
      <ul>
        <li>Supabase (databas, inloggning och fillagring av foton), EU-region (Stockholm).</li>
        <li>
          Vercel (drift och leverans av webbappen). Serverfunktionerna körs i Stockholm.{" "}
          <Todo>BEKRÄFTA ÖVERFÖRINGSMEKANISM FÖR VERCEL</Todo>
        </li>
        <li>
          Google (Gemini API): foton du laddar upp (nedskalade, utan EXIF-metadata som plats) samt
          växtens namn och art, inomhus/utomhus och din egen beskrivning av symptom skickas dit när
          du ber om växtidentifiering eller växtdiagnos. Skriv inte personuppgifter i
          symptombeskrivningen.{" "}
          <Todo>
            UNDER BETAN ANVÄNDS GOOGLES GRATIS GEMINI-NIVÅ: BEKRÄFTA MOT GOOGLES ORIGINALVILLKOR OM
            INNEHÅLL FÅR ANVÄNDAS FÖR PRODUKTFÖRBÄTTRING OCH GRANSKAS AV MÄNNISKOR, OCH TA STÄLLNING
            TILL OM ANVÄNDARNA SKA INFORMERAS. GDPR-BEDÖMNING – JURIDISK GRANSKNING KRÄVS
          </Todo>
        </li>
        <li>Isaly Feedback Hub (mottagning av feedback du skickar).</li>
        <li>
          Isaly Analytics Hub (mottagning av användningsstatistiken ovan). Händelserna skickas via
          appens egen server, som lägger på appens nyckel, vidare till Isaly Analytics Hub.
        </li>
        <li>
          Överföring utanför EU/EES:{" "}
          <Todo>
            BESKRIV VAR AI-LEVERANTÖRERNA BEHANDLAR UPPGIFTERNA OCH VILKET SKYDD SOM GÄLLER
          </Todo>
        </li>
      </ul>
    ),
  },
  {
    id: "aldersgrans",
    heading: "Åldersgräns",
    body: (
      <p>
        Åldersgränsen är 13 år, vilket är den svenska gränsen för barns eget samtycke till
        informationssamhällets tjänster. Vi skapar inte konton åt personer under 13 år, och om vi
        får veta att ett konto tillhör någon under 13 år raderar vi det.
      </p>
    ),
  },
  {
    id: "lagring",
    heading: "Hur länge uppgifterna sparas",
    body: (
      <p>
        Uppgifterna sparas så länge du har ett konto. Foton sparas tills du själv raderar dem eller
        ditt konto raderas, och tas bort automatiskt efter 12 månaders inaktivitet.{" "}
        <Todo>
          JURIST: BEKRÄFTA 12 MÅNADER OCH OM FÖRVARNING SKA SKICKAS; RETENTIONSTIDER FÖR
          AI-RESULTAT, LOGGAR OCH FEEDBACK
        </Todo>{" "}
        <Todo>BESLUTA OCH INFÖR GALLRINGSTID FÖR ANVÄNDNINGSSTATISTIK (T.EX. 24 MÅNADER)</Todo>
      </p>
    ),
  },
  {
    id: "rattigheter",
    heading: "Dina rättigheter",
    body: (
      <p>
        Du har rätt till tillgång, rättelse och, i den mån lagen tillåter, radering, begränsning och
        dataportabilitet. Kontakta <a href={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</a>. Vi svarar utan
        onödigt dröjsmål och senast inom en månad.
      </p>
    ),
  },
  {
    id: "radering",
    heading: "Radera ditt konto",
    body: (
      <p>
        Under <Link to="/installningar">Inställningar</Link> kan du själv radera alla dina uppgifter
        i {APP_NAME}: växter, skötsel, skördar, diagnoser, identifieringar och foton. Det går direkt
        och kan inte ångras. Ditt Isaly-konto delas med andra Isaly-appar, så en app får inte radera
        själva kontot; inloggningen finns kvar efter att du raderat uppgifterna här, tills du ber
        oss ta bort den i alla appar. Mejlar du <a href={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</a> i
        stället raderar vi appens uppgifter inom 30 dagar. Vill du att hela ditt Isaly-konto tas
        bort i alla appar, skriv det i mejlet; vi raderar då kontot och uppgifterna i samtliga appar
        inom 30 dagar. Det du skickat som feedback och användningsstatistiken ligger i Isaly
        Feedback Hub och Isaly Analytics Hub, separata tjänster, och tas inte bort när du raderar
        dina uppgifter här.{" "}
        <Todo>
          JURIST: BEKRÄFTA OM FEEDBACK OCH ANVÄNDNINGSSTATISTIK FÅR BEHÅLLAS EFTER RADERING
          (RÄTTSLIG GRUND, RADERINGSRÄTT, HUR LÄNGE)
        </Todo>{" "}
        <Todo>
          JURIST: bekräfta fristen, hur länge uppgifter får finnas kvar i säkerhetskopior, och hur
          Feedback Hub (separat tjänst) hanteras
        </Todo>
      </p>
    ),
  },
  {
    id: "andringar",
    heading: "Ändringar",
    body: (
      <p>
        Vi kan uppdatera den här policyn. Datumet högst upp visar när den senast ändrades. Se även
        våra <Link to="/terms">användarvillkor</Link>.
      </p>
    ),
  },
];

function PrivacyPage() {
  return (
    <LegalPage
      title="Integritetspolicy"
      lastUpdated="2027-01-01"
      intro={<p>Den här policyn beskriver hur {APP_NAME} behandlar personuppgifter.</p>}
      sections={sections}
    />
  );
}
