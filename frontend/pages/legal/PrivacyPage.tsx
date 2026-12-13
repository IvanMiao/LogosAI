import { LegalContact } from './LegalContact';
import { LegalDocument } from './LegalDocument';

const sections = [
  {
    id: 'information',
    title: 'Data we collect',
    body: <>
      <ul>
        <li><strong>Account.</strong> Account ID, email, sign-in details, and basic profile info if you use Google or GitHub sign-in.</li>
        <li><strong>Reading workspace.</strong> Texts, passages, notes, annotations, AI responses, and preferences saved to sync across sessions.</li>
        <li><strong>API key.</strong> Your Gemini key, stored encrypted and decrypted only when processing an AI request.</li>
        <li><strong>Technical data.</strong> Basic request, session, error, and performance data needed to keep the service reliable and secure.</li>
      </ul>
      <p>We process this data to provide the service (contract), keep it secure and reliable (legitimate interests), and meet legal obligations.</p>
      <p><strong>Cookies and local storage.</strong> We use essential cookies to keep you signed in (no advertising cookies) and browser storage to restore your workspace locally. Clearing site data may sign you out and remove unsynced changes.</p>
    </>,
  },
  {
    id: 'ai-processing',
    title: 'AI processing',
    body: <>
      <p>AI features send text to Google Gemini using your API key. <strong>Even when you select a short passage, Gemini receives the full source text for context</strong>, along with your selection and language settings. One action may trigger multiple API requests.</p>
      <p>We do not use your reading content to train AI models. Google’s handling of requests depends on your API account under the <a href="https://ai.google.dev/gemini-api/terms">Gemini API terms</a> and <a href="https://policies.google.com/privacy">Google Privacy Policy</a>. Avoid sending confidential or sensitive material you do not have permission to share.</p>
    </>,
  },
  {
    id: 'providers',
    title: 'Third-party services',
    body: <>
      <ul>
        <li><a href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a>: hosting and database.</li>
        <li>Google Gemini: AI requests.</li>
        <li>Google and <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub</a>: optional sign-in.</li>
        <li><a href="https://sentry.io/privacy/">Sentry</a>: error and performance monitoring (configured to exclude reading content, notes, prompts, and credentials).</li>
        <li>Tally: optional feedback form submissions.</li>
      </ul>
      <p>These providers may process data internationally, including outside the European Economic Area.</p>
    </>,
  },
  {
    id: 'retention',
    title: 'Security and deletion',
    body: <>
      <p>We protect data with encrypted connections, access controls, and encrypted storage for saved API keys. Your workspace is not end-to-end encrypted, and no online service can guarantee absolute security.</p>
      <p>We keep your data while your account is active. You can delete individual readings or remove your API key anytime in Settings. To delete your account, reach out via <LegalContact /> with a return contact (never send passwords, API keys, or private texts).</p>
      <p>Account deletion does not automatically clear browser storage, data held by third-party providers, or short-lived backups and technical logs.</p>
    </>,
  },
  {
    id: 'rights',
    title: 'Your rights',
    body: <>
      <p>Depending on applicable law, you may request access, correction, deletion, or a portable copy of your data, or object to or restrict certain processing. We may verify your identity before acting, and you have the right to complain to a data protection authority.</p>
      <p>LogosAI is for users aged 18 and over. Contact us if you believe someone under 18 has submitted personal data.</p>
    </>,
  },
  {
    id: 'contact',
    title: 'Updates and contact',
    body: <p>We will post policy updates here and highlight significant changes in LogosAI where appropriate. For privacy questions or requests, use <LegalContact />. See also our <a href="/terms">Terms of Use</a>.</p>,
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      introduction={<p>Your reading is personal. We collect only what is needed to run LogosAI, and we never sell your data or use it for ads.</p>}
      sections={sections}
    />
  );
}
