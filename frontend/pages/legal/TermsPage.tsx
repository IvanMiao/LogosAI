import { LegalContact } from './LegalContact';
import { LegalDocument } from './LegalDocument';

const sections = [
  {
    id: 'using-logosai',
    title: 'Using LogosAI',
    body: <>
      <p>You must be at least 18 to use LogosAI. Keep your account and API keys secure, use the service lawfully, and do not disrupt the service or access others’ data.</p>
      <p>You can stop using LogosAI anytime and <a href="/privacy#retention">request account deletion</a>. We may restrict or suspend access if needed to handle violations, prevent abuse, or comply with the law.</p>
    </>,
  },
  {
    id: 'content',
    title: 'Your content and ours',
    body: <>
      <p>You keep ownership of the texts, notes, and annotations you add. Make sure you have permission to upload them and send them to an AI provider. You grant us a limited license only to store, process, and display your content to run the service.</p>
      <p>LogosAI’s name, design, interface, and original materials remain protected by intellectual property law and may not be copied or commercially exploited without permission.</p>
    </>,
  },
  {
    id: 'ai',
    title: 'AI features and API keys',
    body: <>
      <p>AI features currently require your own Google Gemini API key. Google may charge for API usage even while LogosAI is free. You are responsible for your usage, spending limits, costs, and compliance with the <a href="https://ai.google.dev/gemini-api/terms">Gemini API Terms</a>.</p>
      <p>AI explanations, translations, and analyses can contain errors or omissions and may vary between requests. Always verify important details against the original text.</p>
    </>,
  },
  {
    id: 'pricing',
    title: 'Pricing',
    body: <p>LogosAI is currently free. We may introduce paid plans, features, or usage limits in the future. Prices and terms will be shown upfront, and we will only charge you with your explicit agreement.</p>,
  },
  {
    id: 'availability',
    title: 'Availability and liability',
    body: <p>LogosAI is provided as-is. We may change, limit, or discontinue features and cannot guarantee uninterrupted access or permanent storage. Keep your own backups of important work. Nothing in these terms limits rights or liabilities that cannot be excluded by law.</p>,
  },
  {
    id: 'contact',
    title: 'Updates and legal info',
    body: <>
      <p>We may update these terms here and notify users of significant changes where appropriate.</p>
      <p>LogosAI is hosted by Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, United States. Contact us via <LegalContact />, and see our <a href="/privacy">Privacy Policy</a> for how we handle personal data.</p>
    </>,
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of Use"
      introduction={<p>LogosAI helps you read and analyze complex texts with AI. By using the service, you agree to these terms.</p>}
      sections={sections}
    />
  );
}
