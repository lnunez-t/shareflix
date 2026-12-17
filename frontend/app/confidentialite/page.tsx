import type { Metadata } from "next";
import AuthShell from "@/components/AuthShell";

export const metadata: Metadata = {
  title: "Confidentialité et conditions · ShareFlix",
};

// Adresse de contact affichée (variable Vercel du frontend). Sans elle, on renvoie vers la personne
// qui a invité l'utilisateur : c'est une app entre amis, pas un service commercial.
const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

const UPDATED = "17 décembre 2026";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      <div className="flex flex-col gap-3 text-sm leading-relaxed text-[#C4C4CC]">{children}</div>
    </section>
  );
}

function Contact() {
  return CONTACT ? (
    <a href={`mailto:${CONTACT}`} className="font-medium text-[#FF3B6B] hover:underline">
      {CONTACT}
    </a>
  ) : (
    <>la personne qui t&apos;a invité·e sur ShareFlix</>
  );
}

export default function PrivacyPage() {
  return (
    <AuthShell backHref="/" showLogo={false}>
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">Confidentialité et conditions</h1>
        <p className="text-sm text-[#A1A1AA]">Mise à jour le {UPDATED}</p>
      </header>

      <Section title="En bref">
        <p>
          ShareFlix est une app personnelle, non commerciale, partagée entre amis pour choisir quoi regarder
          ensemble. Tes données servent uniquement à faire fonctionner l&apos;app : pas de publicité, pas de
          revente, pas d&apos;outil de mesure d&apos;audience ni de traceur.
        </p>
        <p>
          Responsable des données et contact : <Contact />.
        </p>
      </Section>

      <Section title="Ce que l'app enregistre">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong className="text-white">Ton compte</strong> : nom, pseudo, adresse e-mail, et ton mot de passe sous
            forme chiffrée irréversible (personne ne peut le relire, pas même l&apos;administratrice).
          </li>
          <li>
            <strong className="text-white">Ton profil</strong> : photo et bio, si tu en ajoutes. Les photos sont
            redimensionnées dans ton navigateur avant l&apos;envoi, ce qui retire leurs métadonnées (dont la position GPS).
          </li>
          <li>
            <strong className="text-white">Ce que tu fais dans l&apos;app</strong> : groupes et photos de groupe, films
            proposés, likes, avis et notes, listes, films vus, notifications.
          </li>
          <li>
            <strong className="text-white">La sécurité de tes sessions</strong> : adresse IP et type de navigateur de
            chaque connexion, pour détecter un vol de session. Ces informations sont effacées après l&apos;expiration de
            la session (7 jours au plus), dès ta connexion suivante.
          </li>
        </ul>
        <p>
          Cookies : uniquement ceux qui sont nécessaires pour rester connecté·e (aucun cookie publicitaire ou de
          mesure d&apos;audience), c&apos;est pourquoi l&apos;app ne te demande pas de consentement.
        </p>
      </Section>

      <Section title="Qui voit quoi">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Les membres de tes groupes voient ton nom, ton pseudo, ta photo, ta bio, tes propositions, tes likes et tes
            avis. Une personne qui ne partage aucun groupe avec toi ne peut pas voir ton profil.
          </li>
          <li>
            Tes listes sont privées par défaut. Une liste que tu rends publique est visible par les utilisateurs
            connectés qui en ont le lien.
          </li>
          <li>Ton adresse e-mail n&apos;est montrée à personne.</li>
          <li>
            L&apos;administratrice de l&apos;app a techniquement accès à la base de données. Elle ne la consulte que pour
            la maintenance.
          </li>
        </ul>
      </Section>

      <Section title="Où sont stockées tes données">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong className="text-white">Supabase</strong> : la base de données, hébergée en Irlande (Union européenne).
          </li>
          <li>
            <strong className="text-white">Vercel</strong> : le site et l&apos;API, exécutés à Dublin (Irlande). Vercel est
            une société américaine.
          </li>
          <li>
            <strong className="text-white">Brevo</strong> (France) : l&apos;envoi des e-mails (confirmation
            d&apos;adresse, mot de passe oublié). Il reçoit ton nom et ton adresse e-mail.
          </li>
          <li>
            <strong className="text-white">TMDB</strong> fournit les informations sur les films. Les recherches passent
            par notre serveur : TMDB ne reçoit pas tes données.
          </li>
          <li>
            <strong className="text-white">YouTube</strong> : quand tu lances une bande-annonce, elle est chargée depuis
            YouTube (mode « sans cookies »), qui reçoit alors ton adresse IP.
          </li>
        </ul>
      </Section>

      <Section title="Combien de temps">
        <p>
          Tes données sont conservées tant que ton compte existe. Quand tu supprimes ton compte, elles sont effacées
          immédiatement de l&apos;app. Des sauvegardes de la base sont faites de temps en temps : elles sont conservées
          30 jours au plus, puis supprimées.
        </p>
      </Section>

      <Section title="Tes droits">
        <p>
          Depuis <strong className="text-white">Profil → Paramètres</strong>, tu peux à tout moment modifier tes
          informations, télécharger toutes tes données (fichier JSON) et supprimer ton compte. Pour toute autre demande
          (accès, rectification, opposition), écris à <Contact />. Tu peux aussi saisir la CNIL (cnil.fr).
        </p>
      </Section>

      <Section title="Conditions d'utilisation">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>ShareFlix est réservé à un usage personnel, entre amis.</li>
          <li>
            Sois respectueux·se : pas de contenu illégal, haineux ou blessant, ni de photo d&apos;une personne sans son
            accord. L&apos;administratrice peut retirer un contenu ou un compte qui ne respecte pas ces règles.
          </li>
          <li>Garde ton mot de passe pour toi et ne partage le code d&apos;un groupe qu&apos;avec ses futurs membres.</li>
          <li>
            L&apos;app est fournie gratuitement, sans garantie de disponibilité : elle peut être interrompue ou
            modifiée à tout moment.
          </li>
        </ul>
      </Section>

      <Section title="Sources">
        <p>
          Les informations, affiches et bandes-annonces des films proviennent de{" "}
          <a
            href="https://www.themoviedb.org"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#FF3B6B] hover:underline"
          >
            The Movie Database (TMDB)
          </a>
          .
        </p>
        <p lang="en" className="text-[#A1A1AA]">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </Section>
    </AuthShell>
  );
}
