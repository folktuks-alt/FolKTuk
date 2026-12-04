export default function PrivacyPage() {
  return (
    <article className="prose max-w-3xl">
      <p className="text-sm font-bold text-moss">DRAFT — Privacy Policy v1.0; effective date pending approval</p>
      <h1>Privacy Policy</h1>
      <h2>1. Introduction</h2>
      <p>This draft describes the information practices currently reflected in FolkTuk&apos;s implementation. It is not effective until approved.</p>
      <h2>2. Information We Collect</h2>
      <p>Registration asks for first and last names to generate a Folk ID; those name details are used transiently and are not stored as separate profile fields. Registration also collects a display name, the generated Folk ID, email address, date of birth, a securely hashed password, and mandatory policy acceptance records. Profile setup collects a legal name, which is returned only in the authenticated user&apos;s own profile data and is omitted from public profile projections. Registration rate limiting also stores a hash of the client network address. Rate-limit records do not yet have a cleanup schedule. The implemented platform also stores profiles, posts, comments, reactions, communities, notifications, and interaction records. Direct messages, opportunities, applications, device data, and support communications are not confirmed by the current implementation.</p>
      <h2>3. How We Use Information</h2>
      <p>Information is used for account creation, authentication, email verification, security, feeds, connections, communities, notifications, moderation, and fraud prevention. No additional use is claimed here.</p>
      <h2>4. Public and Private Information</h2>
      <p>Profiles may be Public, Connections, or Private. Community visibility and post audiences affect access. Email, date of birth, and policy records are not public profile fields.</p>
      <h2>5. Information Sharing</h2>
      <p>Information is shown according to visibility settings and may be sent to a configured email-delivery service. Access by authorized operators or authorities is not specified by the current implementation and requires approval before being described as a policy claim.</p>
      <h2>6. Cookies and Similar Technologies</h2>
      <p>The web client keeps its access token in application memory. The API uses an HttpOnly refresh cookie for authenticated refresh operations. Additional analytics or advertising cookies are not confirmed.</p>
      <h2>7. Information Security</h2>
      <p>Safeguards include password hashing, hashed verification tokens, JWT verification, shared database rate limits, explicit access controls, and privacy-aware data projections. No system can guarantee absolute security.</p>
      <h2>8. Data Retention</h2>
      <p>Authentication and verification records follow the documented retention controls, including approved audit-retention limits. Account deletion, external backup, moderation-record, and legal-hold schedules are governed separately and must be verified before publication as final policy commitments.</p>
      <h2>9. Deactivation and Deletion</h2>
      <p>The implementation supports temporary deactivation, deletion requests, cancellation during the approved 30-day grace period, and legal-hold protection. Shared-content treatment, community-owned content, and external backup completion remain subject to approved operational and legal procedures.</p>
      <h2>10. Children&apos;s and Younger Users&apos; Privacy</h2>
      <p>FolkTuk requires users to be at least 15, subject to higher local requirements. No certification or unsupported compliance claim is made.</p>
      <h2>11. Privacy Rights</h2>
      <p>The implementation provides owner account/profile controls and personal-data export availability. Access, correction, deletion, objection, restriction, consent withdrawal, and complaint processes remain subject to verified applicable rights and approved procedures.</p>
      <h2>12. International Transfers</h2>
      <p>International transfers depend on providers and infrastructure that have not yet been verified.</p>
      <h2>13. Policy Updates</h2>
      <p>Policy versions and material updates will be identified and communicated where required.</p>
      <h2>14. Contact</h2>
      <p>Official contact details will be published when verified.</p>
    </article>
  );
}
