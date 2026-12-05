import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, LegalSection } from "@/components/legal/legal-document";
import { CONTACT_URL } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of Service"
      intro="These terms apply when you use Live Voice to clone a voice and generate speech. By creating an account or using the service you agree to them."
    >
      <LegalSection title="1. Your account">
        <p>
          You must give accurate information and keep your password secure. You
          are responsible for activity in your account and in the workspaces
          (organizations) you create. Members you invite can use that workspace
          within the roles you give them.
        </p>
      </LegalSection>

      <LegalSection title="2. Cloning a voice requires permission">
        <p>
          Before you upload or record a voice sample you must confirm, for each
          voice, that it is <strong>your own voice</strong> or that the speaker
          has given you <strong>explicit permission</strong> to clone it and to
          generate speech with it. We record that confirmation with your user,
          the time and the version of these terms.
        </p>
        <p>
          You are responsible for being able to show that permission. If a
          speaker withdraws it, delete the voice and stop using speech generated
          from it.
        </p>
      </LegalSection>

      <LegalSection title="3. What you may not do">
        <ul>
          <li>Clone or imitate a person without their permission.</li>
          <li>
            Impersonate someone, or present generated speech as a real
            recording, in order to deceive, defraud or harass anyone.
          </li>
          <li>
            Create sexual content of a real person, content that targets or
            exploits children, or deceptive political or election content.
          </li>
          <li>
            Upload a sample of a child without the consent of their parent or
            guardian.
          </li>
          <li>
            Break the law, infringe others&apos; rights, or attempt to bypass
            usage limits, access other workspaces&apos; data, or disrupt the
            service.
          </li>
        </ul>
        <p>
          We may remove a voice or generation, or suspend an account, that we
          believe breaks these rules.
        </p>
      </LegalSection>

      <LegalSection title="4. Your content">
        <p>
          You keep your rights in the voice samples and text you provide and in
          the audio generated from them, subject to the rules above. You give us
          the permission needed to store and process them to run the service
          for you, including sending text and voice samples to our speech
          provider (see the{" "}
          <Link href="/privacy">Privacy Policy</Link>).
        </p>
        <p>
          Shared system voices are provided for use within the service only.
        </p>
      </LegalSection>

      <LegalSection title="5. Plans, usage and billing">
        <p>
          Creating voices and generating speech needs an active subscription,
          handled by our payment provider, Polar. Generation is metered by
          character. We apply per-workspace and site-wide limits to keep costs
          and abuse in check, so a request can be refused when a limit is
          reached.
        </p>
      </LegalSection>

      <LegalSection title="6. Availability and changes">
        <p>
          The service is provided as is, without any promise that it will be
          available, accurate or fit for a particular purpose. We may change or
          end features. When these terms change in a way that matters, we update
          the date above and the version recorded for new voices.
        </p>
      </LegalSection>

      <LegalSection title="7. Liability">
        <p>
          To the extent the law allows, we are not liable for indirect or
          consequential loss, or for loss of data or profit, arising from your
          use of the service, and our total liability is limited to what you
          paid us in the 12 months before the claim.
        </p>
      </LegalSection>

      <LegalSection title="8. Ending your use">
        <p>
          You can stop using the service at any time. From Settings, owners and
          admins can delete voices and generations, owners can delete a
          workspace, and anyone can delete their account. Deleting is
          permanent.
        </p>
      </LegalSection>

      <LegalSection title="9. Contact">
        <p>
          Questions, takedown requests or reports of misuse:{" "}
          <a href={CONTACT_URL} target="_blank" rel="noreferrer">
            open an issue on the project repository
          </a>
          .
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
