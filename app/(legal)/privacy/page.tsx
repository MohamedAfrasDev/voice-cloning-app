import type { Metadata } from "next";
import { LegalDocument, LegalSection } from "@/components/legal/legal-document";
import { CONTACT_URL } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      intro="This explains what Live Voice collects, why, who else handles it, and what you can do about it. A voice recording can identify a person, so we treat voice samples as sensitive."
    >
      <LegalSection title="What we collect">
        <ul>
          <li>
            <strong>Account:</strong> your name, email address and a hashed
            password; your workspace and its members and roles.
          </li>
          <li>
            <strong>Sessions:</strong> a session token, plus the IP address and
            browser details the sign-in system records.
          </li>
          <li>
            <strong>Voice samples:</strong> the audio you upload or record, with
            the name, category, language and description you give it, and a
            record of the consent you confirmed (who, when, which version of the
            terms).
          </li>
          <li>
            <strong>Generations:</strong> the text you submit, the settings you
            chose, the voice used, and the audio produced.
          </li>
          <li>
            <strong>Billing:</strong> your workspace id and the number of
            characters generated, sent to our payment provider. We do not see or
            store card details.
          </li>
          <li>
            <strong>Errors:</strong> technical error reports tied to a user id.
            We configure error monitoring to leave out request bodies, cookies
            and query strings, and session replays mask text and block media.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Why we use it">
        <p>
          To run the service you asked for: sign you in, clone voices, generate
          and play speech, enforce limits, bill usage and fix faults. We do not
          sell your data, use it for advertising, or use your voice samples or
          text to train models.
        </p>
      </LegalSection>

      <LegalSection title="Who else handles it">
        <ul>
          <li>
            Database hosting (Neon): accounts, workspaces, voice and generation
            records.
          </li>
          <li>
            Object storage (Cloudflare R2): voice samples and generated audio.
          </li>
          <li>
            Speech generation (Modal): receives your text and reads the voice
            sample to produce audio.
          </li>
          <li>Payments (Polar): subscription and usage billing.</li>
          <li>Error monitoring (Sentry): error reports as described above.</li>
          <li>
            Email delivery (Resend): your email address and the content of
            account emails, such as verification and password reset links.
          </li>
          <li>Application hosting: serves the app and processes requests.</li>
        </ul>
        <p>
          Providers handle data under their own terms. Storage and database
          providers state that they encrypt data at rest; connections to them
          use TLS.
        </p>
      </LegalSection>

      <LegalSection title="Who can see your voices">
        <p>
          Voices you create are visible only to members of your workspace.
          System voices are shared with all users. Staff with database or
          storage access could technically reach stored data; access is limited
          to running the service.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <p>
          Voices are kept until you delete them. Generations and their audio are
          removed automatically 90 days after they are made, and activity log
          entries after 12 months. Expired sessions and sign-in codes are
          cleared daily. Sooner than that, workspace owners and admins can
          delete voices and generations from Settings, owners can delete a
          workspace, and anyone can delete their account.
        </p>
        <ul>
          <li>
            Deleting a voice or a generation removes its record and its stored
            audio.
          </li>
          <li>
            Deleting a workspace removes its voices, generations and stored
            audio, cancels its subscription and anonymizes its billing customer.
          </li>
          <li>
            Deleting your account removes it, and any workspace where you are
            the only member. You cannot delete an account that is the only owner
            of a workspace with other members until another owner is named or
            the workspace is deleted.
          </li>
          <li>
            Voices you created in a shared workspace stay with that workspace.
            Their consent record keeps only an anonymous user id.
          </li>
        </ul>
        <p>
          Providers may keep copies for a short time, for example in backups.
          Billing records may be kept as the law requires.
        </p>
      </LegalSection>

      <LegalSection title="Your choices">
        <p>
          You can delete your data yourself as described above, or ask for a
          copy of it or a correction. If you are in a region with data
          protection rights such as the GDPR, those rights apply. Withdrawing
          consent for a voice means deleting it.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          The service is not for people under 16. Do not upload a child&apos;s
          voice without the consent of their parent or guardian.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          For requests or questions:{" "}
          <a href={CONTACT_URL} target="_blank" rel="noreferrer">
            open an issue on the project repository
          </a>
          . Please do not post personal information in a public issue; say you
          have a private request and we will arrange another way.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
